/**
 * くまのぬい。毛は、同じ形を少しずつふくらませて重ねる「シェル法」で描く。
 * 決まったキャラクターではない、一般的なくまの形。
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createBatch } from "./kit.js?v=20261231-2";
import { buildProduct } from "./models.js?v=20261231-2";
import { AT, ramp, ease, mix } from "./timeline.js?v=20261231-2";

function blob(rx, ry, rz, pos, rot = 0, soft = 0) {
  const g = new THREE.SphereGeometry(1, 30, 20);
  const uv = g.attributes.uv;
  const k = (rx + ry + rz) / 3;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(300 * k + 1), uv.getY(i) * Math.round(150 * k + 1));
  g.scale(rx, ry, rz);
  g.rotateZ(rot);
  g.translate(...pos);
  g.computeVertexNormals();
  g.setAttribute("aSoft", new THREE.Float32BufferAttribute(new Float32Array(uv.count).fill(soft), 1));
  return g;
}

function furMaterial(length) {
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, envMapIntensity: 0.5 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uLen = { value: length };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aShell; attribute float aSoft; uniform float uLen; varying float vShell; varying float vSoft; varying vec2 vFur;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vShell = aShell; vSoft = aSoft; vFur = uv;
        vec3 lean = vec3(sin(position.y * 31.0 + position.x * 17.0), -1.0, cos(position.x * 27.0)) * aShell * aShell * 0.55;
        transformed += (normalize(normal) + lean * 0.6) * uLen * aShell;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying float vShell; varying float vSoft; varying vec2 vFur;
        float furHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 cell = floor(vFur); vec2 f = fract(vFur) - 0.5;
        float h = furHash(cell);
        vec2 off = (vec2(furHash(cell + 7.0), furHash(cell + 13.0)) - 0.5) * 0.4;
        float d = length(f - off);
        if (vShell > 0.001 && (h < vShell * 0.92 || d > 0.6 * (1.0 - vShell * 0.7))) discard;
        vec3 tan0 = mix(vec3(0.52, 0.31, 0.19), vec3(0.86, 0.62, 0.42), vShell);
        vec3 cream = mix(vec3(0.72, 0.55, 0.42), vec3(1.0, 0.90, 0.76), vShell);
        diffuseColor.rgb = mix(tan0, cream, vSoft) * (0.62 + 0.38 * vShell) * (0.88 + 0.24 * h);`);
  };
  mat.customProgramCacheKey = () => "plush-fur";
  return mat;
}

function furry(parts, shells, mat) {
  const geo = mergeGeometries(parts);
  const inst = new THREE.InstancedMesh(geo, mat, shells);
  const a = new Float32Array(shells);
  for (let i = 0; i < shells; i++) {
    a[i] = i / (shells - 1);
    inst.setMatrixAt(i, new THREE.Matrix4());
  }
  geo.setAttribute("aShell", new THREE.InstancedBufferAttribute(a, 1));
  inst.receiveShadow = true;
  inst.frustumCulled = false;
  const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  core.castShadow = true;
  const g = new THREE.Group();
  g.add(inst, core);
  return { group: g, inst };
}

export function buildPlush(mats, shells) {
  const root = new THREE.Group();
  const fur = furMaterial(0.045);
  const body = furry([
    blob(0.4, 0.4, 0.34, [0, 0.4, 0]),
    blob(0.27, 0.28, 0.1, [0, 0.4, 0.27], 0, 1),
    blob(0.17, 0.15, 0.25, [-0.31, 0.15, 0.28]),
    blob(0.17, 0.15, 0.25, [0.31, 0.15, 0.28]),
    blob(0.115, 0.105, 0.05, [-0.31, 0.16, 0.5], 0, 1),
    blob(0.115, 0.105, 0.05, [0.31, 0.16, 0.5], 0, 1),
    blob(0.12, 0.25, 0.13, [0.4, 0.5, 0.08], 0.5),
  ], shells, fur);
  const head = furry([
    blob(0.425, 0.385, 0.375, [0, 0, 0]),
    blob(0.125, 0.125, 0.075, [-0.29, 0.325, 0.12]),
    blob(0.125, 0.125, 0.075, [0.29, 0.325, 0.12]),
    blob(0.07, 0.07, 0.03, [-0.29, 0.325, 0.18], 0, 1),
    blob(0.07, 0.07, 0.03, [0.29, 0.325, 0.18], 0, 1),
    blob(0.145, 0.1, 0.08, [0, -0.09, 0.345], 0, 1),
  ], shells, fur);
  const arm = furry([blob(0.115, 0.24, 0.12, [0, -0.17, 0])], shells, fur);

  const headRoot = new THREE.Group();
  headRoot.position.set(0, 1.08, 0.03);
  const face = createBatch(headRoot);
  for (const s of [-1, 1]) face.add(new THREE.SphereGeometry(0.042, 20, 14), mats.eye, [s * 0.155, 0.03, 0.375], [0, 0, 0], [1, 1.15, 0.6]);
  face.add(new THREE.SphereGeometry(0.045, 20, 14), mats.eye, [0, -0.055, 0.445], [0, 0, 0], [1.15, 0.75, 0.7]);
  face.build();
  headRoot.add(head.group);

  const phones = buildProduct("phones", { head: 85 }, 0, "M", { axis: "z", pitch: 0.012, bump: 0.35 });
  headRoot.add(phones.group);

  // 縫い付けのリボン
  const bow = createBatch(root);
  for (const side of [-1, 1]) {
    const wing = new THREE.SphereGeometry(1, 28, 18);
    const q = wing.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const out = (q.getX(i) + 1) / 2; // 0=結び目 1=外側
      const fold = 1 + 0.16 * Math.cos(q.getY(i) * 9) * out;
      q.setXYZ(i, q.getX(i) * 0.115, q.getY(i) * mix(0.03, 0.105, out), q.getZ(i) * mix(0.03, 0.06, out) * fold);
    }
    wing.computeVertexNormals();
    bow.add(wing, mats.ribbon, [side * 0.135, 0.735, 0.375], [0, side > 0 ? 0 : Math.PI, side * -0.12]);
    bow.add(new THREE.CapsuleGeometry(0.026, 0.13, 4, 12), mats.ribbon, [side * 0.07, 0.62, 0.385], [0.15, 0, side * 0.42], [1.25, 1, 0.45]);
  }
  bow.add(new THREE.SphereGeometry(0.042, 18, 12), mats.ribbon, [0, 0.735, 0.4], [0, 0, 0], [0.95, 1.15, 0.9]);
  bow.build();

  const armRoot = new THREE.Group();
  armRoot.position.set(-0.33, 0.68, 0.08);
  armRoot.add(arm.group);
  // ペンライト
  const stick = new THREE.Group();
  const sb = createBatch(stick);
  sb.add(new THREE.CylinderGeometry(0.03, 0.026, 0.2, 16), mats.black, [0, 0, 0]);
  sb.build();
  const glowMat = new THREE.MeshBasicMaterial({ color: "#000" });
  const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.34, 6, 14), glowMat);
  tube.position.y = 0.3;
  stick.add(tube);
  stick.position.set(0, -0.4, 0.07);
  stick.rotation.x = Math.PI * 0.92;
  armRoot.add(stick);
  root.add(armRoot, body.group, headRoot);

  const furs = [body, head, arm].map((f) => f.inst);
  const glow = new THREE.Color("#ff5d95");
  function update(m) {
    const { t } = m;
    const beat = Math.sin(t * Math.PI * 1.0 * 2) * m.show;
    root.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * 0.035 * m.show;
    headRoot.rotation.z = beat * 0.09 + Math.sin(t * 0.6) * 0.012;
    headRoot.rotation.y = mix(-0.28 * ramp(t, AT.move, AT.move + 2), -0.42, m.show) + Math.sin(t * 0.43) * 0.05;
    headRoot.rotation.x = -0.04 + 0.05 * Math.sin(t * Math.PI * 4) * m.show;
    const wave = m.show;
    armRoot.rotation.z = mix(-0.5, -2.35 + beat * 0.38, ease(wave));
    armRoot.rotation.x = mix(-0.15, -0.35, wave);
    stick.visible = t > AT.neon && m.act !== "close" ? true : wave > 0.02;
    glowMat.color.copy(glow).multiplyScalar(0.06 + 3.2 * wave);
    // ヘッドホンは上から降りて、頭にはまる
    const on = ease(ramp(t, AT.wear + 0.3, AT.wear + 3.2));
    phones.group.visible = t > AT.wear + 0.2;
    phones.group.position.set(0, (1 - on) * 2.6, 0);
    phones.group.rotation.y = (1 - on) * 1.6;
    phones.group.rotation.z = Math.sin(on * Math.PI) * 0.12;
  }
  return {
    root,
    update,
    thin(on) {
      furs.forEach((f) => (f.count = on ? 5 : shells));
    },
  };
}
