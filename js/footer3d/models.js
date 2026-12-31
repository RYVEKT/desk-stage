/** デモと同じ設計データ(products.js)から、舞台・ミニテレビ・ヘッドホンを three.js の形に移す。 */
import * as THREE from "three";
import { PRODUCTS, COLORS, drawText } from "../products.js?v=20261231-2";
import { layeredPlastic, canvasTexture } from "./kit.js?v=20261231-2";

const S = 0.01; // 1単位 = 100mm
const STRIDE = 13;

/** 元のデータは x=幅 y=奥行き z=高さ。three.js の y=高さ に回し、面の向きをそろえる。 */
function toGeometry(data, wanted) {
  const pos = [];
  const nor = [];
  const col = [];
  const uv = [];
  const c = new THREE.Color();
  for (let i = 0; i < data.length; i += STRIDE * 3) {
    if (data[i + 12] !== wanted) continue;
    const v = [0, 1, 2].map((k) => {
      const o = i + k * STRIDE;
      c.setRGB(data[o + 6], data[o + 7], data[o + 8], THREE.SRGBColorSpace);
      return {
        p: new THREE.Vector3(data[o] * S, data[o + 2] * S, -data[o + 1] * S),
        n: new THREE.Vector3(data[o + 3], data[o + 5], -data[o + 4]),
        c: [c.r, c.g, c.b],
        t: [data[o + 10], data[o + 11]],
      };
    });
    const face = new THREE.Vector3().crossVectors(v[1].p.clone().sub(v[0].p), v[2].p.clone().sub(v[0].p));
    if (face.lengthSq() < 1e-12) continue;
    if (face.dot(v[0].n.clone().add(v[1].n).add(v[2].n)) < 0) v.reverse();
    v.forEach((x) => {
      pos.push(x.p.x, x.p.y, x.p.z);
      nor.push(x.n.x, x.n.y, x.n.z);
      col.push(...x.c);
      uv.push(...x.t);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export function buildProduct(id, values, colorIndex, value, layer = {}) {
  const color = COLORS[colorIndex];
  const canvas = document.createElement("canvas");
  const metrics = drawText(canvas, value);
  const result = PRODUCTS[id].build(values, color, { value, metrics }, false);
  const group = new THREE.Group();
  const body = layeredPlastic({ vertexColors: true }, layer);
  const mesh = new THREE.Mesh(toGeometry(result.mesh.solid, 0), body);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.anisotropy = 8;
  const ink = layeredPlastic({ color: layer.ink || color.ink, map: tex, alphaTest: 0.5, clearcoat: 0 }, { ...layer, bump: 0.2 });
  ink.userData.uniforms = body.userData.uniforms; // 印刷の進みを本体と共有する
  const label = new THREE.Mesh(toGeometry(result.mesh.solid, 2), ink);
  group.add(label);
  return { group, uniforms: body.userData.uniforms, size: result.piece.map((v) => v * S) };
}

/** 手持ちのアクスタ。絵は特定の人物やキャラクターではない、虹色の星。 */
export function buildAcrylic() {
  const group = new THREE.Group();
  const w = 0.47;
  const h = 0.86;
  const r = 0.15;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, 0.05);
  shape.lineTo(w / 2 - r, 0.05);
  shape.quadraticCurveTo(w / 2, 0.05, w / 2, 0.05 + r);
  shape.lineTo(w / 2, h - r);
  shape.quadraticCurveTo(w / 2, h, w / 2 - r, h);
  shape.lineTo(-w / 2 + r, h);
  shape.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
  shape.lineTo(-w / 2, 0.05 + r);
  shape.quadraticCurveTo(-w / 2, 0.05, -w / 2 + r, 0.05);
  const glass = new THREE.MeshPhysicalMaterial({ color: "#dff0ff", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.24, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
  const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 10 }), glass);
  plate.position.z = -0.011;
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.024), glass);
  tab.position.y = 0.03;

  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? 0.075 : 0.165;
    star[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  star.closePath();
  const foil = new THREE.MeshPhysicalMaterial({ color: "#fff1b8", metalness: 0.7, roughness: 0.22, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 620], emissive: "#ff8db0", emissiveIntensity: 0.12, side: THREE.DoubleSide });
  const art = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.006, bevelSegments: 2 }), foil);
  art.position.set(0, 0.5, -0.006);
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.74),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(256, 448, (g, cw, ch) => {
        const lg = g.createLinearGradient(0, 0, cw, ch);
        lg.addColorStop(0, "rgba(141,180,255,.75)");
        lg.addColorStop(0.5, "rgba(255,255,255,.12)");
        lg.addColorStop(1, "rgba(255,141,176,.8)");
        g.fillStyle = lg;
        g.beginPath();
        g.roundRect(6, 6, cw - 12, ch - 12, 80);
        g.fill();
        g.globalCompositeOperation = "destination-out";
        g.fillStyle = "rgba(0,0,0,.42)";
        for (let i = 0; i < 14; i += 2) {
          g.beginPath();
          g.moveTo(cw / 2, ch * 0.42);
          g.arc(cw / 2, ch * 0.42, 400, (i * Math.PI) / 7, ((i + 1) * Math.PI) / 7);
          g.fill();
        }
      }),
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rays.position.set(0, 0.455, 0);
  group.add(rays, art, plate, tab);
  art.castShadow = true;
  return { group, foil };
}

/** ミニテレビに差し込むチェキ。空と光だけの絵。 */
export function buildPhoto() {
  const tex = canvasTexture(324, 516, (g, w, h) => {
    g.fillStyle = "#fbfaf6";
    g.fillRect(0, 0, w, h);
    const x = 24;
    const y = 42;
    const iw = w - 48;
    const ih = 372;
    const sky = g.createLinearGradient(0, y, 0, y + ih);
    sky.addColorStop(0, "#26367f");
    sky.addColorStop(0.5, "#c065a3");
    sky.addColorStop(0.78, "#ffb08a");
    sky.addColorStop(1, "#ffe0a8");
    g.fillStyle = sky;
    g.fillRect(x, y, iw, ih);
    g.fillStyle = "#fff4d0";
    g.beginPath();
    g.arc(w * 0.6, y + ih * 0.66, 46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(38,28,72,.82)";
    for (let i = 0; i < 16; i++) g.fillRect(x + (i * iw) / 16, y + ih - 34 - ((i * 37) % 48), iw / 16 + 1, 90);
    g.fillStyle = "#fbfaf6";
    g.fillRect(0, y + ih, w, h);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.86), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.35, roughness: 0.25 }));
}
