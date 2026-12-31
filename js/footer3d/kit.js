/** 形とテクスチャを作るための小さな道具。 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hash } from "./timeline.js?v=20261231-2";

/** 角を落とした箱。width=x, height=y, depth=z。 */
export function bevelBox(w, h, d, r = 0.03, seg = 2) {
  const shape = new THREE.Shape();
  const x = w / 2 - r;
  const y = h / 2 - r;
  shape.moveTo(-x, -y - r);
  shape.lineTo(x, -y - r);
  shape.absarc(x, -y, r, -Math.PI / 2, 0);
  shape.lineTo(x + r, y);
  shape.absarc(x, y, r, 0, Math.PI / 2);
  shape.lineTo(-x, y + r);
  shape.absarc(-x, y, r, Math.PI / 2, Math.PI);
  shape.lineTo(-x - r, -y);
  shape.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
  const b = Math.min(r * 0.6, d * 0.24);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: seg, curveSegments: 5 });
  geo.translate(0, 0, -d / 2 + b);
  return geo;
}

/** 同じ材質の部品をまとめて1回で描く。 */
export function createBatch(root, { cast = true, receive = true } = {}) {
  const groups = new Map();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  return {
    add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      Object.keys(g.attributes).forEach((k) => ["position", "normal", "uv"].includes(k) || g.deleteAttribute(k));
      const s = Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale);
      g.applyMatrix4(m.compose(new THREE.Vector3(...pos), q.setFromEuler(e.set(...rot)), s));
      if (!groups.has(mat)) groups.set(mat, []);
      groups.get(mat).push(g);
    },
    build() {
      groups.forEach((list, mat) => {
        const mesh = new THREE.Mesh(mergeGeometries(list), mat);
        list.forEach((g) => g.dispose());
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        root.add(mesh);
      });
      return root;
    },
  };
}

export function canvasTexture(w, h, paint, { color = true, repeat } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  tex.anisotropy = 8;
  return tex;
}

/** 木目。色と粗さの2枚を同じ模様から作る。 */
export function woodTextures() {
  const paint = (rough) => (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const board = Math.floor((y / h) * 4);
        const wob = Math.sin((x / w) * Math.PI * 2 + board * 2.1) * 5 + Math.sin((x / w) * Math.PI * 6 + board) * 1.6;
        const v = y + wob;
        const ring = 0.5 + 0.5 * Math.sin(v * 0.33 + Math.sin(v * 0.071 + board * 5) * 4);
        const fine = hash(Math.floor(v * 1.7) * 13 + Math.floor(x / 90) + board * 71);
        const seam = y % (h / 4) < 2 ? 0.45 : 1;
        const k = (0.62 + ring * 0.26 + fine * 0.16 + hash(board + 40) * 0.12) * seam;
        const i = (y * w + x) * 4;
        if (rough) {
          const r = 92 + (1 - k) * 90;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = r;
        } else {
          img.data[i] = 118 * k;
          img.data[i + 1] = 72 * k;
          img.data[i + 2] = 48 * k;
        }
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  };
  return {
    map: canvasTexture(1024, 512, paint(false), { repeat: [3, 1] }),
    roughnessMap: canvasTexture(1024, 512, paint(true), { color: false, repeat: [3, 1] }),
  };
}

/** 細かいざらつき。壁・樹脂・布の凹凸に使う。 */
export function grainTexture(size, repeat, soft = 1) {
  return canvasTexture(size, size, (g) => {
    const img = g.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const v = 128 + (hash(i * 1.37) - 0.5) * 120 * soft + (hash(Math.floor(i / 3) * 2.1) - 0.5) * 60 * soft;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { color: false, repeat });
}

/** 金属の映り込みに使う、部屋を模した環境マップ。画像は読み込まない。 */
export function bakeRoomEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x05070f);
  const trash = [];
  const panel = (w, h, color, k, pos) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
    trash.push(geo, mat);
  };
  panel(9, 5, "#ffd9a8", 5, [-7, 8, 5]);
  panel(4, 9, "#7aa2ff", 2.6, [11, 3, 3]);
  panel(12, 1.2, "#ffffff", 3.2, [0, 9, -3]);
  panel(7, 2, "#ff6f9f", 1.8, [2, 5, -11]);
  panel(26, 26, "#2a1a12", 0.8, [0, -7, 0]);
  const tex = pmrem.fromScene(room, 0.03).texture;
  trash.forEach((x) => x.dispose());
  pmrem.dispose();
  return tex;
}

/**
 * 積層の筋を持つ樹脂。uTop より上は描かず、内側には充填の格子、いちばん上の層には熱の色を出す。
 * 筋は高さ(ワールド座標のy)から作るので、どの部品でも同じ向きにそろう。
 */
export function layeredPlastic(params, { pitch = 0.017, axis = "y", bump = 0.5 } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, ...params });
  const uniforms = { uTop: { value: 1e5 }, uBase: { value: 0 }, uHeat: { value: 0 } };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLayer; varying vec3 vUpView;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvLayer = position; vUpView = normalMatrix * vec3(${axis === "z" ? "0.,0.,1." : "0.,1.,0."});`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLayer; varying vec3 vUpView; uniform float uTop; uniform float uBase; uniform float uHeat;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\nfloat layerH = vLayer.${axis}; if (layerH > uTop) discard;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          float ph = layerH / ${pitch.toFixed(4)};
          float fade = 1.0 - smoothstep(0.25, 0.7, fwidth(ph));
          float side = 1.0 - abs(dot(normal, normalize(vUpView)));
          float slope = (fract(ph) - 0.5) * 2.0;
          normal = normalize(normal + normalize(vUpView) * slope * ${bump.toFixed(2)} * fade * side);
        }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        if (!gl_FrontFacing) {
          vec2 q = vLayer.xz * 16.0;
          float cell = max(step(0.86, fract(q.x + q.y)), step(0.86, fract(q.x - q.y)));
          diffuseColor.rgb *= mix(0.32, 0.95, cell);
        }
        float hot = exp(-(uTop - layerH) * 26.0) * uHeat;
        totalEmissiveRadiance += vec3(1.0, 0.42, 0.12) * hot * 0.9;`);
  };
  mat.customProgramCacheKey = () => `layer-${axis}-${pitch}-${bump}`;
  return mat;
}
