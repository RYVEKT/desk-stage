/** 光の筋・紙吹雪・ほこり・天板への映り込み。 */
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { hash, mix } from "./timeline.js?v=20261231-2";

/** 舞台の上から客席へ伸びる光。空気中の筋は、加算の円すいで描く。 */
export function buildBeams(stagePos) {
  const root = new THREE.Group();
  const shafts = new THREE.Group();
  root.add(shafts);
  const beams = [];
  const geo = new THREE.ConeGeometry(1, 1, 40, 12, true);
  geo.translate(0, -0.5, 0);
  geo.rotateX(-Math.PI / 2); // 先端が原点、+z へ広がる
  const colors = ["#ff5f98", "#ffd9a0", "#6f9bff", "#ff8db0", "#8fb4ff"];
  colors.forEach((color, i) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: 0 }, uT: { value: 0 } },
      vertexShader: `
        varying float vD; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){
          vD = position.z;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uK; uniform float uT;
        varying float vD; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        float n3(vec3 p){ return sin(p.x*3.1+uT*.7)*sin(p.y*2.7-uT*.5)*sin(p.z*3.7+uT*.6); }
        void main(){
          float edge = pow(abs(dot(vN, vV)), 2.2);
          float fall = pow(1.0 - clamp(vD, 0.0, 1.0), 1.6);
          float haze = 0.72 + 0.28 * n3(vW * 1.4) ;
          gl_FragColor = vec4(uColor * edge * fall * haze * uK, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(stagePos.x + (i - 2) * 0.62, 4.1, stagePos.z - 1.2);
    mesh.scale.set(0.62, 0.62, 5.4);
    mesh.frustumCulled = false;
    shafts.add(mesh);
    beams.push({ mesh, mat });
  });
  const spots = ["#ff6fa0", "#7ea4ff"].map((c, i) => {
    const s = new THREE.SpotLight(c, 0, 9, 0.26, 0.6, 1.4);
    s.position.set(stagePos.x + (i ? 1.5 : -1.5), 4.1, stagePos.z + 1.6);
    s.target.position.set(stagePos.x, 0.5, stagePos.z);
    root.add(s, s.target);
    return s;
  });
  const target = new THREE.Vector3();
  function update(m) {
    // 灯数が変わると全材質の作り直しで引っかかるので、照明は消さずに強さだけ変える
    shafts.visible = m.show > 0.001;
    beams.forEach(({ mesh, mat }, i) => {
      const a = m.t * 0.9 + i * 1.3;
      target.set(stagePos.x + Math.sin(a) * 1.5 + (i - 2) * 0.35, 0, stagePos.z + 0.9 + Math.cos(a * 0.8) * 0.8);
      mesh.lookAt(target);
      const pulse = 0.55 + 0.45 * Math.sin(m.t * Math.PI + i * 1.1);
      mat.uniforms.uK.value = 0.42 * m.show * pulse;
      mat.uniforms.uT.value = m.t;
    });
    spots.forEach((s, i) => {
      s.intensity = 34 * m.show * (0.7 + 0.3 * Math.sin(m.t * Math.PI * 2 + i * Math.PI));
      s.target.position.x = stagePos.x + Math.sin(m.t * 1.1 + i * 2) * 0.35;
    });
  }
  return { root, update };
}

/** 紙吹雪。1枚ずつ回りながら落ち、机に積もってから消える。 */
export function buildConfetti(count, center) {
  const geo = new THREE.PlaneGeometry(0.055, 0.085);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.35, metalness: 0.3 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const palette = ["#ff8db0", "#ffd36b", "#7f9bf7", "#ffffff", "#ff5f98"].map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) mesh.setColorAt(i, palette[i % palette.length]);
  const o = new THREE.Object3D();
  function update(m, showStart) {
    mesh.visible = m.show > 0.01 || (m.act === "close" && m.p < 0.99);
    if (!mesh.visible) return;
    const since = m.t - showStart;
    for (let i = 0; i < count; i++) {
      const born = 1.2 + hash(i) * 11;
      const age = since - born;
      const fall = 0.62 + hash(i + 300) * 0.3;
      const y0 = 3.9 + hash(i + 80) * 0.8;
      const y = y0 - age * fall;
      const rest = 0.012 + hash(i + 7) * 0.006;
      const land = y < rest;
      const life = land ? (y0 - rest) / fall : age;
      const swing = Math.sin(life * 2.2 + i) * 0.16;
      o.position.set(center.x + (hash(i + 21) - 0.5) * 6.6 + swing, Math.max(rest, y), center.z + (hash(i + 55) - 0.35) * 2.6 + Math.cos(life * 1.7 + i) * 0.12);
      if (land) o.rotation.set(-Math.PI / 2, 0, i);
      else o.rotation.set(life * 3.1 + i, life * 2.3 + i * 2, life * 1.3);
      o.scale.setScalar(age < 0 ? 0 : Math.min(1, age * 3));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}

/** 光の中に浮かぶ細かいほこり。 */
export function buildDust(count, dpr) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    p[i * 3] = (hash(i) - 0.5) * 11;
    p[i * 3 + 1] = hash(i + 500) * 4.6;
    p[i * 3 + 2] = (hash(i + 900) - 0.5) * 4.4;
  }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uK: { value: 0.3 }, uPx: { value: dpr } },
    vertexShader: `
      uniform float uT; uniform float uPx; varying float vA;
      void main(){
        vec3 q = position;
        q.x += sin(uT * .21 + position.y * 5.0) * .3; q.y = mod(q.y + uT * .035, 4.6); q.z += cos(uT * .17 + position.x * 3.0) * .25;
        vec4 mv = modelViewMatrix * vec4(q, 1.0);
        vA = .35 + .65 * sin(uT * .9 + position.x * 21.0) * .5 + .3;
        gl_PointSize = uPx * 13.0 / -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uK; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.0, .88, .74) * smoothstep(.5, .1, d) * vA * uK, 1.0); }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return {
    points,
    update(m) {
      mat.uniforms.uT.value = m.t;
      mat.uniforms.uK.value = mix(0.1, 0.24, m.room);
    },
  };
}

/** 塗装した天板への映り込み。斜めから見るほど強く、木目に沿って少しにじむ。 */
export function buildGloss(w, d, size) {
  const reflector = new Reflector(new THREE.PlaneGeometry(w, d), {
    textureWidth: size[0],
    textureHeight: size[1],
    clipBias: 0.002,
    multisample: 0,
    shader: {
      name: "DeskGloss",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uK: { value: 0.42 } },
      vertexShader: `
        uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float uK; varying vec4 vUv; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec3 eye = normalize(cameraPosition - vW);
          float fres = 0.10 + 0.90 * pow(1.0 - max(eye.y, 0.0), 3.2);
          vec2 uv = vUv.xy / vUv.w;
          float r = (h(floor(vW.xz * 90.0)) - 0.5) * 0.004;
          vec3 c = vec3(0.0); float s = 0.0;
          for (int i = -3; i <= 3; i++) {
            float k = float(i); float g = exp(-k * k * 0.16);
            c += texture2D(tDiffuse, uv + vec2(k * 0.0016 + r, k * 0.0046 + r)).rgb * g; s += g;
          }
          gl_FragColor = vec4(min(c / s, vec3(4.0)) * fres * uK, 1.0);
        }`,
    },
  });
  reflector.material.transparent = true;
  reflector.material.blending = THREE.AdditiveBlending;
  reflector.material.depthWrite = false;
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.003;
  return reflector;
}
