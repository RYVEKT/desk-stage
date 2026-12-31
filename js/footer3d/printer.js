/**
 * 3Dプリンター。特定の製品ではない、門型・テーブル前後移動の一般的な構造。
 * ヘッドは左右、テーブルは前後に動き、いま描いている断面の輪郭をノズルがたどる。
 */
import * as THREE from "three";
import { bevelBox, createBatch, canvasTexture, grainTexture } from "./kit.js?v=20261231-2";
import { AT, ramp, ease, mix, easeOut } from "./timeline.js?v=20261231-2";

export const PRINTER = { x: -2.95, z: -0.15 };
export const BED_TOP = 0.62;
const NOZZLE_Z = 0.12; // ノズルの奥行きは動かない
const PW = 1.5;
const PD = 0.84;
export const PIECE_H = 1.34;

/** 断面ごとの、ノズルの通り道（造形物の左前を原点にした x, z）。 */
function makePath(rects) {
  const pts = [];
  rects.forEach(([x0, z0, x1, z1, fill]) => {
    pts.push([x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]);
    const step = 0.075;
    if (!fill) return;
    let flip = false;
    for (let x = x0 + step; x < x1; x += step) {
      pts.push([x, flip ? z1 : z0], [x, flip ? z0 : z1]);
      flip = !flip;
    }
  });
  pts.push(pts[0]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) + 0.004);
  return (d) => {
    const total = len[len.length - 1];
    const k = d % total;
    let lo = 0;
    let hi = len.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (len[mid] <= k) lo = mid;
      else hi = mid;
    }
    const p = (k - len[lo]) / (len[hi] - len[lo]);
    return [mix(pts[lo][0], pts[hi][0], p), mix(pts[lo][1], pts[hi][1], p)];
  };
}
const PATHS = [
  [0.2, makePath([[0, 0, PW, PD, true]])],
  [0.29, makePath([[0, 0.1, 0.08, 0.2], [0.33, 0.45, 1.17, 0.75, true], [0, 0.75, PW, 0.8], [1.42, 0.1, 1.5, 0.2]])],
  [1.21, makePath([[0, 0.1, 0.08, 0.2], [0, 0.75, PW, 0.8], [1.42, 0.1, 1.5, 0.2]])],
  [9, makePath([[0, 0.06, PW, 0.8, true]])],
];

/** アルミフレーム。溝のある断面を押し出す。 */
function extrusion(len) {
  const a = 0.1;
  const s = new THREE.Shape();
  const side = [[-a, -a], [-0.034, -a], [-0.034, -a + 0.028], [-0.058, -a + 0.05], [0.058, -a + 0.05], [0.034, -a + 0.028], [0.034, -a]];
  for (let k = 0; k < 4; k++) {
    const c = Math.cos((k * Math.PI) / 2);
    const q = Math.sin((k * Math.PI) / 2);
    side.forEach(([x, y], i) => s[k + i ? "lineTo" : "moveTo"](x * c - y * q, x * q + y * c));
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  return g;
}

function threadedRod(r, len) {
  const g = new THREE.CylinderGeometry(r, r, len, 14, Math.round(len / 0.02));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + 0.16 * Math.sin(p.getY(i) * 95 + a);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export function buildPrinter(mats) {
  const root = new THREE.Group();
  root.position.set(PRINTER.x, 0, PRINTER.z);
  const frame = createBatch(root);
  const { alu, dark, steel, black, brass, accent } = mats;
  const HW = 1.62;
  const TOP = 3.5;

  // 土台
  frame.add(bevelBox(3.3, 0.26, 2.7, 0.08), dark, [0, 0.19, 0]);
  frame.add(bevelBox(3.34, 0.05, 2.74, 0.02), black, [0, 0.33, 0]);
  for (const x of [-1.4, 1.4]) for (const z of [-1.1, 1.1]) frame.add(new THREE.CylinderGeometry(0.12, 0.14, 0.07, 20), black, [x, 0.035, z]);
  // 柱と梁
  const post = extrusion(TOP - 0.3);
  for (const s of [-1, 1]) {
    frame.add(post, alu, [s * HW, 0.3 + (TOP - 0.3) / 2, -0.35], [Math.PI / 2, 0, 0]);
    frame.add(bevelBox(0.3, 0.16, 0.32, 0.03), black, [s * HW, 0.42, -0.35]);
    frame.add(bevelBox(0.26, 0.14, 0.26, 0.03), black, [s * HW, TOP + 0.02, -0.35]);
    frame.add(threadedRod(0.04, TOP - 0.8), steel, [s * (HW - 0.2), 0.5 + (TOP - 0.8) / 2, -0.35]);
    // モーター
    frame.add(bevelBox(0.36, 0.34, 0.36, 0.05), black, [s * (HW - 0.2), 0.52, -0.35]);
    frame.add(bevelBox(0.365, 0.08, 0.365, 0.05), steel, [s * (HW - 0.2), 0.64, -0.35]);
  }
  frame.add(extrusion(HW * 2 + 0.2), alu, [0, TOP, -0.35], [0, Math.PI / 2, 0]);
  // テーブルのレールと軸
  for (const x of [-0.62, 0.62]) frame.add(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 14), steel, [x, 0.44, 0], [Math.PI / 2, 0, 0]);
  // 糸巻きの支え
  frame.add(bevelBox(0.12, 0.6, 0.1, 0.03), black, [0.75, TOP + 0.3, -0.35]);
  frame.add(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 16), steel, [0.75, TOP + 0.55, -0.35], [Math.PI / 2, 0, 0]);
  frame.build();

  // LEDバー
  const led = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 0.06), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  led.position.set(0, TOP - 0.13, -0.3);
  root.add(led);

  // 操作パネル
  const screen = document.createElement("canvas");
  screen.width = 512;
  screen.height = 208;
  const sg = screen.getContext("2d");
  const screenTex = new THREE.CanvasTexture(screen);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Group();
  const panelBatch = createBatch(panel);
  panelBatch.add(bevelBox(1.12, 0.54, 0.12, 0.05), dark);
  panelBatch.add(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 28), steel, [0.44, 0, 0.08], [Math.PI / 2, 0, 0]);
  panelBatch.build();
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.317), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  display.position.set(-0.1, 0, 0.064);
  panel.add(display);
  panel.position.set(0.72, 0.4, 1.42);
  panel.rotation.x = -0.62;
  root.add(panel);

  // テーブル
  const bed = new THREE.Group();
  const bedBatch = createBatch(bed);
  bedBatch.add(bevelBox(1.9, 0.05, 1.9, 0.05), alu, [0, BED_TOP - 0.06, 0]);
  bedBatch.add(bevelBox(1.4, 0.07, 1.2, 0.05), black, [0, 0.5, 0]);
  for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) bedBatch.add(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 14), brass, [x, 0.5, z]);
  bedBatch.add(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24), black, [0, 0.46, 0.92], [0, 0, 0], [0.4, 1, 0.3]);
  bedBatch.build();
  const sheet = new THREE.Mesh(
    bevelBox(1.86, 0.02, 1.86, 0.04),
    new THREE.MeshPhysicalMaterial({
      color: "#3a3430",
      roughness: 0.62,
      metalness: 0.35,
      bumpMap: grainTexture(128, [6, 6]),
      bumpScale: 0.6,
    })
  );
  sheet.position.y = BED_TOP - 0.02;
  sheet.receiveShadow = true;
  bed.add(sheet);
  const gridTex = canvasTexture(512, 512, (g, w) => {
    g.strokeStyle = "rgba(255,214,150,.5)";
    g.lineWidth = 2;
    for (let i = 0; i <= 9; i++) {
      const k = 16 + (i * (w - 32)) / 9;
      g.beginPath();
      g.moveTo(k, 16);
      g.lineTo(k, w - 16);
      g.moveTo(16, k);
      g.lineTo(w - 16, k);
      g.stroke();
    }
    g.fillStyle = "rgba(255,226,180,.8)";
    g.font = "600 26px monospace";
    g.fillText("180 mm", 26, w - 28);
  });
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshStandardMaterial({ map: gridTex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = BED_TOP - 0.009;
  grid.receiveShadow = true;
  bed.add(grid);
  root.add(bed);

  // 横軸（上下する）
  const gantry = new THREE.Group();
  const gb = createBatch(gantry);
  gb.add(extrusion(HW * 2 - 0.1), alu, [0, 0.34, -0.12], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) {
    gb.add(bevelBox(0.34, 0.44, 0.16, 0.04), black, [s * (HW - 0.06), 0.34, -0.18]);
    for (const [dx, dy] of [[-0.1, 0.17], [0.12, 0.17], [-0.1, -0.17], [0.12, -0.17]]) gb.add(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), steel, [s * HW + dx, 0.34 + dy, -0.07], [Math.PI / 2, 0, 0]);
    gb.add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16), brass, [s * (HW - 0.2), 0.34, -0.35]);
  }
  gb.add(bevelBox(0.34, 0.34, 0.3, 0.05), black, [-HW + 0.1, 0.62, -0.16]);
  gb.build();
  const beltTex = canvasTexture(32, 8, (g) => {
    g.fillStyle = "#15161c";
    g.fillRect(0, 0, 32, 8);
    g.fillStyle = "#3a3d49";
    g.fillRect(0, 0, 14, 8);
  }, { repeat: [90, 1] });
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 - 0.4, 0.05), new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.7 }));
  belt.position.set(0, 0.34, -0.012);
  gantry.add(belt);
  root.add(gantry);

  // ヘッド
  const head = new THREE.Group();
  const hb = createBatch(head);
  hb.add(bevelBox(0.44, 0.5, 0.26, 0.06), dark, [0, 0.42, 0.02]);
  hb.add(bevelBox(0.45, 0.05, 0.27, 0.02), accent, [0, 0.6, 0.022]);
  for (let i = 0; i < 6; i++) hb.add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20), alu, [0, 0.13 + i * 0.022, 0]);
  hb.add(bevelBox(0.17, 0.07, 0.13, 0.02), brass, [0, 0.085, 0]);
  hb.add(new THREE.CylinderGeometry(0.045, 0.012, 0.055, 18), brass, [0, 0.028, 0]);
  for (const s of [-1, 1]) hb.add(bevelBox(0.06, 0.2, 0.16, 0.02), black, [s * 0.17, 0.12, 0.03], [0, 0, s * 0.28]);
  hb.add(new THREE.TorusGeometry(0.155, 0.02, 10, 32), black, [0, 0.4, 0.155]);
  hb.build();
  const fan = new THREE.Group();
  const blade = new THREE.Shape();
  blade.moveTo(0.03, -0.02);
  blade.quadraticCurveTo(0.09, -0.07, 0.14, -0.03);
  blade.lineTo(0.135, 0.045);
  blade.quadraticCurveTo(0.08, 0.02, 0.03, 0.03);
  const bladeGeo = new THREE.ShapeGeometry(blade);
  const fb = createBatch(fan, { cast: false });
  for (let i = 0; i < 7; i++) fb.add(bladeGeo, mats.fan, [0, 0, 0.005], [0, 0, (i * Math.PI * 2) / 7]);
  fb.add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20), black, [0, 0, 0], [Math.PI / 2, 0, 0]);
  fb.build();
  fan.position.set(0, 0.4, 0.158);
  head.add(fan);
  const tip = new THREE.PointLight("#ffb070", 0, 1.6, 2);
  tip.position.set(0, 0.02, 0.1);
  head.add(tip);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff8a3c").multiplyScalar(3) }));
  drop.position.y = -0.004;
  head.add(drop);
  root.add(head);

  // 糸巻き
  const spool = new THREE.Group();
  const sb = createBatch(spool);
  for (const z of [-0.2, 0.2]) {
    const disc = new THREE.Shape();
    disc.absarc(0, 0, 0.62, 0, Math.PI * 2);
    for (let i = 0; i < 5; i++) {
      const hole = new THREE.Path();
      const a = (i * Math.PI * 2) / 5;
      hole.absarc(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.11, 0, Math.PI * 2, true);
      disc.holes.push(hole);
    }
    const bore = new THREE.Path();
    bore.absarc(0, 0, 0.14, 0, Math.PI * 2, true);
    disc.holes.push(bore);
    sb.add(new THREE.ExtrudeGeometry(disc, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 40 }), mats.spool, [0, 0, z - 0.015]);
  }
  sb.add(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 32, 1, true), mats.spool, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const wind = new THREE.TorusGeometry(0.5, 0.016, 8, 56);
  for (let i = 0; i < 12; i++) sb.add(wind, i % 2 ? mats.filamentA : mats.filamentB, [0, 0, -0.176 + i * 0.032]);
  sb.add(new THREE.CylinderGeometry(0.49, 0.49, 0.36, 48, 1, true), mats.filamentA, [0, 0, 0], [Math.PI / 2, 0, 0]);
  sb.build();
  spool.position.set(0.75, TOP + 0.55, -0.12);
  root.add(spool);

  // 糸巻きからヘッドへ渡るチューブ。形はコマごとに頂点を書き換える
  const N = 30;
  const R = 7;
  const tube = new THREE.BufferGeometry();
  tube.setAttribute("position", new THREE.BufferAttribute(new Float32Array((N + 1) * (R + 1) * 3), 3));
  tube.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((N + 1) * (R + 1) * 3), 3));
  const idx = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
    const a = i * (R + 1) + j;
    idx.push(a, a + R + 1, a + 1, a + 1, a + R + 1, a + R + 2);
  }
  tube.setIndex(idx);
  const tubeMesh = new THREE.Mesh(tube, mats.ptfe);
  tubeMesh.frustumCulled = false;
  tubeMesh.castShadow = true;
  root.add(tubeMesh);
  const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  const v = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  function layTube(hx, hy) {
    curve.v0.set(0.27, TOP + 0.42, -0.12);
    curve.v1.set(-0.2, TOP + 1.0, 0.05);
    curve.v2.set(hx * 0.9, hy + 1.35, 0.1);
    curve.v3.set(hx, hy + 0.66, NOZZLE_Z);
    const p = tube.attributes.position;
    const n = tube.attributes.normal;
    for (let i = 0; i <= N; i++) {
      curve.getPoint(i / N, v);
      curve.getTangent(i / N, tan);
      side.set(0, 0, 1).cross(tan).normalize();
      up.crossVectors(tan, side);
      for (let j = 0; j <= R; j++) {
        const a = (j / R) * Math.PI * 2;
        const nx = side.x * Math.cos(a) + up.x * Math.sin(a);
        const ny = side.y * Math.cos(a) + up.y * Math.sin(a);
        const nz = side.z * Math.cos(a) + up.z * Math.sin(a);
        const k = i * (R + 1) + j;
        p.setXYZ(k, v.x + nx * 0.022, v.y + ny * 0.022, v.z + nz * 0.022);
        n.setXYZ(k, nx, ny, nz);
      }
    }
    p.needsUpdate = true;
    n.needsUpdate = true;
  }

  let shownLayer = -1;
  function drawScreen(layer, total, act) {
    const key = act === "print" ? layer : -10 - (act === "move" ? 1 : 0);
    if (key === shownLayer) return;
    shownLayer = key;
    sg.fillStyle = "#070d22";
    sg.fillRect(0, 0, 512, 208);
    sg.fillStyle = "#8fb0ff";
    sg.font = "600 30px 'JetBrains Mono', monospace";
    sg.fillText(act === "print" ? "PRINTING" : act === "move" ? "DONE" : "READY", 28, 52);
    sg.fillStyle = "#ffffff";
    sg.font = "600 62px 'JetBrains Mono', monospace";
    sg.fillText(act === "print" ? `${String(layer).padStart(3, "0")}/${total}` : "MINI STAGE", 26, 126);
    sg.fillStyle = "#1c2a5c";
    sg.fillRect(28, 156, 456, 18);
    sg.fillStyle = "#ff8db0";
    sg.fillRect(28, 156, 456 * (act === "print" ? layer / total : 1), 18);
    screenTex.needsUpdate = true;
  }

  const out = { bedZ: 0, height: 0, nozzle: new THREE.Vector3() };
  /** 造形物は bed の上、左前の角が (-PW/2, PD/2)。奥へ向かって z が減る。 */
  function update(m) {
    const { t } = m;
    const printing = m.act === "print" && m.print > 0 && m.print < 1;
    const h = m.print * PIECE_H;
    const path = PATHS.find(([limit]) => h < limit)[1];
    const [px, pz] = path(t * 2.6);
    // 印刷の前後は、ヘッドを右上へ退避させ、テーブルを手前に出す
    const start = ease(ramp(t, 0.1, 0.8));
    const done = ease(ramp(t, 20.5, 21.8));
    const on = start * (1 - done);
    const hx = mix(1.1, px - PW / 2, on);
    const lift = mix(PIECE_H + 0.5, h, t < 5 ? start : 1 - easeOut(ramp(t, 20.5, 21.4)));
    const work = NOZZLE_Z - (PD / 2 - pz);
    const back = ease(ramp(t, AT.move + 2.4, AT.move + 4.4));
    out.bedZ = mix(mix(0, 0.42, done) * (1 - back), work, on);
    out.height = h;
    bed.position.z = out.bedZ;
    gantry.position.y = BED_TOP + lift;
    head.position.set(hx, BED_TOP + lift, NOZZLE_Z);
    fan.rotation.z = -t * (printing ? 34 : 6);
    spool.rotation.z = -m.print * 9;
    drop.visible = printing;
    tip.intensity = printing ? 0.55 : 0;
    led.material.color.setScalar(mix(0.12, 1.5, m.room));
    layTube(hx, BED_TOP + lift);
    drawScreen(Math.round((m.print * 670) / 5) * 5, 670, m.act);
    out.nozzle.set(PRINTER.x + hx, BED_TOP + lift, PRINTER.z + NOZZLE_Z);
    return out;
  }
  return { root, update };
}
