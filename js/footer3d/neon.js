/**
 * 壁のネオン「DESK STAGE」。ガラス管を1文字ずつ曲げ、支えと電線で壁に留める。
 * 点灯は、始動のちらつき → 全灯 → 開演中は1文字ずつ流れるカム点滅。
 */
import * as THREE from "three";
import { createBatch, bevelBox } from "./kit.js?v=20261231-2";
import { hash, ramp, ease } from "./timeline.js?v=20261231-2";

// 高さ1の単線文字。L=直線 C=曲線
const GLYPHS = {
  D: [[0, 0, "L", 0, 1, "L", 0.22, 1, "C", 0.74, 1, 0.74, 0, 0.22, 0, "L", 0.03, 0]],
  E: [[0.52, 1, "L", 0, 1, "L", 0, 0, "L", 0.52, 0], [0.05, 0.51, "L", 0.42, 0.51]],
  S: [[0.55, 0.82, "C", 0.48, 1.08, 0.04, 1.06, 0.04, 0.75, "C", 0.04, 0.42, 0.58, 0.58, 0.58, 0.25, "C", 0.58, -0.07, 0.08, -0.08, 0, 0.19]],
  K: [[0, 1, "L", 0, 0], [0.54, 1, "L", 0.06, 0.46, "L", 0.58, 0]],
  T: [[0, 1, "L", 0.62, 1], [0.31, 0.94, "L", 0.31, 0]],
  A: [[0, 0, "L", 0.32, 1, "L", 0.64, 0], [0.15, 0.33, "L", 0.49, 0.33]],
  G: [[0.6, 0.8, "C", 0.5, 1.09, 0, 1.08, 0, 0.5, "C", 0, -0.08, 0.6, -0.1, 0.6, 0.42, "L", 0.36, 0.42]],
};

function strokePoints(cmd) {
  const pts = [{ x: cmd[0], y: cmd[1], corner: false }];
  for (let i = 2; i < cmd.length; ) {
    const last = pts[pts.length - 1];
    if (cmd[i] === "L") {
      last.corner = pts.length > 1;
      pts.push({ x: cmd[i + 1], y: cmd[i + 2], corner: false });
      i += 3;
    } else {
      const c = new THREE.CubicBezierCurve(new THREE.Vector2(last.x, last.y), new THREE.Vector2(cmd[i + 1], cmd[i + 2]), new THREE.Vector2(cmd[i + 3], cmd[i + 4]), new THREE.Vector2(cmd[i + 5], cmd[i + 6]));
      c.getPoints(18).slice(1).forEach((p) => pts.push({ x: p.x, y: p.y, corner: false }));
      i += 7;
    }
  }
  // 角は火で曲げたガラスのように丸める
  const out = [];
  pts.forEach((p, i) => {
    if (!p.corner || i === 0 || i === pts.length - 1) return out.push(new THREE.Vector3(p.x, p.y, 0));
    const a = pts[i - 1];
    const b = pts[i + 1];
    const cut = (q) => {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      const k = Math.min(0.09, d * 0.45) / d;
      return [p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k];
    };
    const [ax, ay] = cut(a);
    const [bx, by] = cut(b);
    for (let s = 0; s <= 6; s++) {
      const u = s / 6;
      out.push(new THREE.Vector3((1 - u) ** 2 * ax + 2 * u * (1 - u) * p.x + u * u * bx, (1 - u) ** 2 * ay + 2 * u * (1 - u) * p.y + u * u * by, 0));
    }
    return undefined;
  });
  return out;
}

class Polyline extends THREE.Curve {
  constructor(points) {
    super();
    this.points = points;
    this.len = [0];
    for (let i = 1; i < points.length; i++) this.len.push(this.len[i - 1] + points[i].distanceTo(points[i - 1]));
  }
  getPoint(u, target = new THREE.Vector3()) {
    const d = u * this.len[this.len.length - 1];
    let i = 1;
    while (i < this.len.length - 1 && this.len[i] < d) i++;
    return target.lerpVectors(this.points[i - 1], this.points[i], (d - this.len[i - 1]) / (this.len[i] - this.len[i - 1] || 1));
  }
}

const TUBE = 0.036;

function word(text, color, size, mats, batch, offsetX, offsetY) {
  const letters = [];
  const widths = { D: 0.62, E: 0.52, S: 0.58, K: 0.58, T: 0.62, A: 0.64, G: 0.6 };
  const gap = 0.24;
  const total = [...text].reduce((s, c) => s + widths[c] + gap, -gap);
  let x = -total / 2;
  const group = new THREE.Group();
  [...text].forEach((ch) => {
    const mat = new THREE.MeshBasicMaterial({ color: "#000000" });
    const base = new THREE.Color(color);
    GLYPHS[ch].forEach((cmd) => {
      const pts = strokePoints(cmd).map((p) => p.multiplyScalar(size));
      const curve = new Polyline(pts);
      const len = curve.len[curve.len.length - 1];
      const seg = Math.max(12, Math.round(len * 34));
      const core = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, TUBE * 0.72, 8), mat);
      const glass = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, TUBE, 10), mats.neonGlass);
      core.position.x = glass.position.x = x * size;
      group.add(core, glass);
      // 両端の電極と、壁から浮かせる支え
      const put = (geo, m, p, rot, z = 0) => batch.add(geo, m, [offsetX + x * size + p.x, offsetY + p.y, z], rot);
      for (const end of [pts[0], pts[pts.length - 1]]) {
        put(new THREE.CylinderGeometry(TUBE * 1.05, TUBE * 1.05, 0.05, 12), mats.black, end, [Math.PI / 2, 0, 0], -0.02);
        put(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), mats.black, end, [Math.PI / 2, 0, 0], -0.11);
      }
      const holds = Math.max(1, Math.round(len / 0.9));
      for (let i = 0; i < holds; i++) {
        const p = curve.getPoint((i + 0.5) / holds);
        put(new THREE.CylinderGeometry(0.014, 0.022, 0.17, 10), mats.clear, p, [Math.PI / 2, 0, 0], -0.1);
        put(new THREE.TorusGeometry(TUBE * 1.15, 0.006, 6, 14), mats.steel, p, [0, Math.PI / 2, 0], 0);
      }
    });
    letters.push({ mat, base });
    x += widths[ch] + gap;
  });
  group.position.set(offsetX, offsetY, 0);
  return { group, letters, width: total * size };
}

export function buildNeon(mats, stacked) {
  const root = new THREE.Group();
  const batch = createBatch(root, { cast: false });
  const size = stacked ? 0.84 : 0.96;
  const a = word("DESK", "#ff4f8b", size, mats, batch, stacked ? 0 : -2.02, stacked ? 1.16 : 0);
  const b = word("STAGE", "#4f86ff", size, mats, batch, stacked ? 0 : 1.7, 0);
  root.add(a.group, b.group);
  const letters = [...a.letters, ...b.letters];

  // 下線の管と、両端の星
  const span = stacked ? 3.5 : 7.3;
  const lineMat = new THREE.MeshBasicMaterial({ color: "#000000" });
  const line = [new THREE.Vector3(-span / 2, -0.26, 0), new THREE.Vector3(span / 2, -0.26, 0)];
  root.add(new THREE.Mesh(new THREE.TubeGeometry(new Polyline(line), 60, TUBE * 0.6, 8), lineMat), new THREE.Mesh(new THREE.TubeGeometry(new Polyline(line), 60, TUBE * 0.9, 10), mats.neonGlass));
  const stars = [];
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const q = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 0.085 : 0.2;
      pts.push(new THREE.Vector3(Math.cos(q) * r, Math.sin(q) * r, 0));
    }
    const mat = new THREE.MeshBasicMaterial({ color: "#000000" });
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new Polyline(pts), 80, TUBE * 0.66, 8), mat), new THREE.Mesh(new THREE.TubeGeometry(new Polyline(pts), 80, TUBE * 0.9, 8), mats.neonGlass));
    g.position.set(s * (span / 2 + 0.3), stacked ? 1.5 : 0.48, 0);
    if (stacked) g.position.x = s * 1.86;
    root.add(g);
    stars.push(mat);
  }
  // 壁の取り付けレールと変圧器
  for (const y of stacked ? [0.12, 0.72, 1.28, 1.88] : [0.14, 0.82]) batch.add(bevelBox(span, 0.05, 0.03, 0.01), mats.railPaint, [0, y, -0.19]);
  batch.add(bevelBox(0.62, 0.24, 0.16, 0.03), mats.railPaint, [0, -0.52, -0.14]);
  batch.build();

  const pinkLight = new THREE.PointLight("#ff4f8b", 0, 9, 1.7);
  const blueLight = new THREE.PointLight("#4f86ff", 0, 9, 1.7);
  pinkLight.position.set(stacked ? -0.6 : -1.9, stacked ? 1.5 : 0.4, 0.5);
  blueLight.position.set(stacked ? 0.6 : 1.7, 0.4, 0.5);
  root.add(pinkLight, blueLight);

  const hot = new THREE.Color();
  const glow = (mat, base, k) => {
    // 消えているときも、管の中の塗料がうっすら見える
    mat.color.copy(base).multiplyScalar(0.05 + 3 * k).lerp(hot.setScalar(k * 3), 0.09 * k);
  };
  const yellow = new THREE.Color("#ffc44d");
  const white = new THREE.Color("#ffe3ec");
  function update(m) {
    const n = letters.length;
    let pink = 0;
    let blue = 0;
    letters.forEach((l, i) => {
      const own = ramp(m.neon, (i / n) * 0.72, (i / n) * 0.72 + 0.28);
      // 始動: 放電が安定するまで細かくちらつく
      let k = own <= 0 ? 0 : own < 1 ? (hash(Math.floor(m.t * 22) + i * 17) < own * 1.1 ? 0.35 + own * 0.65 : 0.04) : 1;
      if (m.show > 0) {
        const beat = m.t * 2.0;
        const phase = Math.floor(beat / 8) % 3;
        let cam = 1;
        if (phase === 0) cam = Math.floor(beat * 2) % (n + 3) >= i ? 1 : 0.12;
        if (phase === 1) cam = Math.floor(beat) % 2 === (i < 4 ? 0 : 1) ? 1 : 0.18;
        if (phase === 2) cam = 0.72 + 0.28 * Math.sin(beat * Math.PI - i * 0.7);
        k *= 1 + (cam - 1) * m.show;
      }
      if (m.act === "close") k *= 1 - ease(ramp(m.p, 0.05 + (i / n) * 0.3, 0.2 + (i / n) * 0.3));
      k *= 0.985 + 0.015 * Math.sin(m.t * 57 + i);
      glow(l.mat, l.base, k);
      if (i < 4) pink += k / 4;
      else blue += k / 5;
    });
    const tail = m.act === "close" ? 1 - ease(ramp(m.p, 0.2, 0.55)) : 1;
    const s = ramp(m.neon, 0.86, 1) * tail;
    glow(lineMat, white, s * 0.62);
    stars.forEach((mat, i) => glow(mat, yellow, s * (m.show > 0.5 ? (Math.floor(m.t * 4) % 2 === i ? 1 : 0.25) : 0.9)));
    pinkLight.intensity = 11 * pink;
    blueLight.intensity = 12 * blue;
  }
  return { root, update };
}
