/**
 * フッターの3Dシーン「机の上の1日」。three.js r170。
 * 画面に近づいたときに読み込まれ、見えているあいだだけ描く。画像や音は読み込まない。
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { bevelBox, createBatch, canvasTexture, grainTexture, woodTextures, bakeRoomEnvironment } from "./kit.js?v=20261231-2";
import { AT, LOOP, momentAt, ramp, ease, mix } from "./timeline.js?v=20261231-2";
import { buildPrinter, PRINTER, BED_TOP, PIECE_H } from "./printer.js?v=20261231-2";
import { buildProduct, buildAcrylic, buildPhoto } from "./models.js?v=20261231-2";
import { buildPlush } from "./plush.js?v=20261231-2";
import { buildNeon } from "./neon.js?v=20261231-2";
import { buildBeams, buildConfetti, buildDust, buildGloss } from "./effects.js?v=20261231-2";
import { createCameraRig } from "./camera.js?v=20261231-2";

const NIGHT = 0x0a1230; // フッターの背景と同じ色

/** 端末の力に合わせた3段階。描画が重いと、動かしながら下げる。 */
const LEVELS = [
  { dpr: 2, shadow: 2048, shells: 18, gloss: 0.5, samples: 4 },
  { dpr: 1.5, shadow: 1024, shells: 12, gloss: 0.4, samples: 4 },
  { dpr: 1, shadow: 1024, shells: 12, gloss: 0, samples: 0 },
];

function createMaterials() {
  const grain = grainTexture(128, [5, 5]);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    alu: std({ color: "#c3cad6", metalness: 0.92, roughness: 0.34 }),
    steel: std({ color: "#dfe5ee", metalness: 1, roughness: 0.18 }),
    brass: std({ color: "#d9a24a", metalness: 1, roughness: 0.26 }),
    dark: new THREE.MeshPhysicalMaterial({ color: "#2a3150", roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.5, bumpMap: grain, bumpScale: 0.25 }),
    black: std({ color: "#15171f", roughness: 0.55, metalness: 0.2, bumpMap: grain, bumpScale: 0.25 }),
    accent: std({ color: "#ff6f9f", roughness: 0.4 }),
    fan: std({ color: "#3a4266", roughness: 0.45, side: THREE.DoubleSide }),
    spool: new THREE.MeshPhysicalMaterial({ color: "#1c2036", roughness: 0.35, clearcoat: 0.5 }),
    filamentA: new THREE.MeshPhysicalMaterial({ color: "#ff7ba5", roughness: 0.32, clearcoat: 0.6 }),
    filamentB: new THREE.MeshPhysicalMaterial({ color: "#f06a96", roughness: 0.32, clearcoat: 0.6 }),
    ptfe: new THREE.MeshPhysicalMaterial({ color: "#eef3ff", roughness: 0.3, transparent: true, opacity: 0.62 }),
    neonGlass: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, envMapIntensity: 1.4, depthWrite: false }),
    clear: new THREE.MeshPhysicalMaterial({ color: "#dfe8ff", roughness: 0.1, transparent: true, opacity: 0.5 }),
    railPaint: std({ color: "#1b2446", roughness: 0.6, metalness: 0.3 }),
    eye: new THREE.MeshPhysicalMaterial({ color: "#120c0a", roughness: 0.08, clearcoat: 1 }),
    ribbon: std({ color: "#3f63e0", roughness: 0.7, side: THREE.DoubleSide }),
  };
}

/** 机・壁・作業マット・道具。動かないものは材質ごとにまとめて描く。 */
function buildRoom(mats) {
  const root = new THREE.Group();
  const wood = woodTextures();
  const deskMat = new THREE.MeshPhysicalMaterial({ ...wood, bumpMap: wood.roughnessMap, bumpScale: 0.35, clearcoat: 0.45, clearcoatRoughness: 0.32 });
  const desk = new THREE.Mesh(new THREE.BoxGeometry(26, 0.26, 5.1), deskMat);
  desk.position.set(0, -0.13, -0.05);
  desk.receiveShadow = true;
  root.add(desk);
  const wallMat = new THREE.MeshStandardMaterial({ color: "#2b3a78", roughness: 0.94, bumpMap: grainTexture(256, [22, 9]), bumpScale: 0.9 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 18), wallMat);
  wall.position.set(0, 5, -2.5);
  wall.receiveShadow = true;
  root.add(wall);

  const props = createBatch(root);
  // 作業マット
  const matTex = canvasTexture(1024, 640, (g, w, h) => {
    g.fillStyle = "#16235a";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i <= 64; i++) {
      g.strokeStyle = i % 4 ? "rgba(143,180,255,.12)" : "rgba(143,180,255,.42)";
      g.lineWidth = i % 4 ? 1 : 2;
      const k = 32 + i * 15;
      g.beginPath();
      if (k <= w - 32) {
        g.moveTo(k, 32);
        g.lineTo(k, h - 32);
      }
      if (k <= h - 32) {
        g.moveTo(32, k);
        g.lineTo(w - 32, k);
      }
      g.stroke();
    }
  });
  const mat = new THREE.Mesh(bevelBox(4.4, 2.5, 0.03, 0.12), new THREE.MeshStandardMaterial({ color: "#16235a", roughness: 0.8 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(1.0, 0.006, 0.62);
  mat.receiveShadow = true;
  root.add(mat);
  const matTop = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.4), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.82, bumpMap: grainTexture(128, [20, 12]), bumpScale: 0.3 }));
  matTop.rotation.x = -Math.PI / 2;
  matTop.position.set(1.0, 0.0225, 0.62);
  matTop.receiveShadow = true;
  root.add(matTop);

  // 予備の糸巻き
  const ring = new THREE.TorusGeometry(0.36, 0.13, 14, 48);
  [["#4d74ee", 0], ["#f6ebd2", 0.32], ["#ff8db0", 0.64]].forEach(([color, y]) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.5, bumpMap: canvasTexture(8, 64, (g) => {
      for (let i = 0; i < 64; i++) {
        const v = 128 + 120 * Math.sin((i / 64) * Math.PI * 2);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(0, i, 8, 1);
      }
    }, { color: false, repeat: [1, 12] }), bumpScale: 1.2 });
    props.add(ring, m, [4.95, 0.16 + y, -0.9], [Math.PI / 2, 0, 0], [1, 1, 0.95]);
    for (const s of [-1, 1]) props.add(new THREE.CylinderGeometry(0.55, 0.55, 0.018, 48), mats.spool, [4.95, 0.16 + y + s * 0.14, -0.9]);
  });
  // ノギス
  props.add(bevelBox(1.5, 0.12, 0.03, 0.02), mats.steel, [-0.85, 0.02, 1.62], [-Math.PI / 2, 0, 0.16]);
  props.add(bevelBox(0.3, 0.26, 0.07, 0.03), mats.black, [-0.98, 0.04, 1.62], [-Math.PI / 2, 0, 0.16]);
  props.add(bevelBox(0.06, 0.42, 0.03, 0.015), mats.steel, [-1.55, 0.02, 1.62], [-Math.PI / 2, 0, 0.16]);
  // ペン立て
  props.add(new THREE.CylinderGeometry(0.26, 0.23, 0.6, 32, 1, true), mats.railPaint, [-5.15, 0.3, -0.7]);
  ["#ff8db0", "#ffd36b", "#7f9bf7", "#f7f6fa"].forEach((c, i) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 });
    props.add(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 10), m, [-5.15 + Math.sin(i * 1.7) * 0.12, 0.62, -0.7 + Math.cos(i * 1.7) * 0.1], [Math.cos(i * 1.7) * 0.2, 0, -Math.sin(i * 1.7) * 0.2]);
  });
  // デスクライト
  const lampRoot = new THREE.Group();
  lampRoot.position.set(-1.0, 0, -1.45);
  lampRoot.scale.setScalar(0.72);
  root.add(lampRoot);
  const lamp = createBatch(lampRoot);
  lamp.add(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 40), mats.dark, [0, 0.04, 0]);
  lamp.add(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 14), mats.alu, [-0.18, 1.13, 0], [0, 0, 0.17]);
  lamp.add(new THREE.SphereGeometry(0.075, 20, 14), mats.dark, [-0.37, 2.2, 0]);
  lamp.add(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 14), mats.alu, [0.24, 2.62, 0.12], [0.16, 0, -0.98]);
  lamp.add(new THREE.CylinderGeometry(0.1, 0.36, 0.36, 40, 1, true), new THREE.MeshPhysicalMaterial({ color: "#3f63e0", roughness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide }), [0.95, 2.92, 0.3], [0.3, 0, 0.32]);
  props.build();
  lamp.build();
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), bulbMat);
  bulb.position.set(0.99, 2.82, 0.33);
  lampRoot.add(bulb);
  const bulbAt = bulb.position.clone().multiplyScalar(0.72).add(lampRoot.position);
  return { root, bulbAt, bulbMat };
}

const Finish = {
  uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uSeed: { value: 0 }, uNight: { value: new THREE.Color(NIGHT).convertLinearToSRGB() } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uFade; uniform float uSeed; uniform vec3 uNight; varying vec2 vUv;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c, c);
      vec2 s = c * r2 * .0022;
      vec3 col = vec3(texture2D(tDiffuse, vUv + s).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - s).b);
      col = mix(col, col * col * (3.0 - 2.0 * col), .14);
      col *= 1.0 - smoothstep(.12, .62, r2) * .34;
      col += (h(gl_FragCoord.xy + uSeed) - .5) * .022;
      gl_FragColor = vec4(mix(col, uNight, uFade), 1.0);
    }`,
};

export function mountFooterScene({ canvas, stage, onMoment }) {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  let level = coarse || (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 0;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setClearColor(NIGHT, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.Fog(NIGHT, 14, 34);
  scene.environment = bakeRoomEnvironment(renderer);

  const mats = createMaterials();
  const stagePos = new THREE.Vector3(0.1, 0.024, 0.5);
  const plushPos = new THREE.Vector3(2.02, 0.024, 0.42);

  const room = buildRoom(mats);
  scene.add(room.root);
  const printer = buildPrinter(mats);
  scene.add(printer.root);

  const mini = buildProduct("stage", { width: 150, figure: 90 }, 0, "BIRTHDAY 05.14");
  scene.add(mini.group);
  const acrylic = buildAcrylic();
  scene.add(acrylic.group);

  const tv = buildProduct("tv", { film: "mini", leg: 12 }, 2, "FIRST LIVE", { ink: "#f6ebd2" });
  tv.group.position.set(3.42, 0, -0.2);
  tv.group.rotation.y = -0.34;
  const photo = buildPhoto();
  photo.position.set(0, 0.79, -0.057);
  tv.group.add(photo);
  scene.add(tv.group);

  const plush = buildPlush(mats, LEVELS[level].shells);
  const plushRoot = new THREE.Group();
  plushRoot.position.copy(plushPos);
  plushRoot.rotation.y = -0.12;
  plushRoot.add(plush.root);
  scene.add(plushRoot);

  const signs = [buildNeon(mats, false), buildNeon(mats, true)];
  signs[0].root.scale.setScalar(0.88);
  signs[0].root.position.set(1.82, 2.95, -2.26);
  signs[1].root.position.set(0.82, 2.3, -2.26);
  signs.forEach((s) => scene.add(s.root));

  const beams = buildBeams(stagePos);
  const confetti = buildConfetti(coarse ? 140 : 240, stagePos);
  const dust = buildDust(coarse ? 120 : 240, 2);
  scene.add(beams.root, confetti.mesh, dust.points);

  // 照明。影を落とすのは机のライト1灯だけ
  const key = new THREE.SpotLight("#ffd2a0", 120, 16, 0.82, 0.75, 1.7);
  key.position.set(-0.4, 5.4, 3.6);
  key.target.position.set(0, 0.4, -0.2);
  key.castShadow = true;
  key.shadow.camera.near = 1.5;
  key.shadow.camera.far = 13;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key, key.target);
  const lamp = new THREE.PointLight("#ffc890", 0, 7, 1.8);
  lamp.position.copy(room.bulbAt).add(new THREE.Vector3(0.05, -0.25, 0.1));
  scene.add(lamp);
  const moon = new THREE.DirectionalLight("#6f94ff", 0.7);
  moon.position.set(7, 6, 5);
  scene.add(moon);
  const hemi = new THREE.HemisphereLight("#7c97ff", "#2b1a14", 0.5);
  scene.add(hemi);
  const ledLight = new THREE.PointLight("#dfe8ff", 0, 5, 1.6);
  ledLight.position.set(PRINTER.x, 3.0, 0.4);
  scene.add(ledLight);

  const rig = createCameraRig(stagePos, plushPos);
  const half = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  let composer = null;
  let bloom = null;
  let finish = null;
  let gloss = null;

  function buildPipeline() {
    const q = LEVELS[level];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    if (composer) composer.dispose();
    const target = new THREE.WebGLRenderTarget(4, 4, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: q.samples });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, rig.camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.62, 1.55);
    // 青い光は輝度が低く、標準の判定ではにじまない。いちばん強い色で判定する
    bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(/float v = [^;]+;/, "float v = max( texel.r, max( texel.g, texel.b ) );");
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    finish = new ShaderPass(Finish);
    composer.addPass(finish);
    key.shadow.mapSize.set(q.shadow, q.shadow);
    if (key.shadow.map) {
      key.shadow.map.dispose();
      key.shadow.map = null;
    }
    if (gloss) {
      scene.remove(gloss);
      gloss.dispose();
      gloss = null;
    }
    if (q.gloss) {
      const w = Math.min(1600, Math.round(canvas.clientWidth * renderer.getPixelRatio() * q.gloss));
      const h = Math.min(1200, Math.round(canvas.clientHeight * renderer.getPixelRatio() * q.gloss));
      gloss = buildGloss(26, 5.1, [Math.max(64, w), Math.max(64, h)]);
      gloss.position.z = -0.05;
      // 映り込みの中では、毛の枚数とほこりを省いて軽くする
      const reflect = gloss.onBeforeRender;
      gloss.onBeforeRender = (...args) => {
        plush.thin(true);
        dust.points.visible = false;
        reflect(...args);
        dust.points.visible = true;
        plush.thin(false);
      };
      scene.add(gloss);
    }
    resize();
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    const pr = renderer.getPixelRatio();
    bloom.setSize((w * pr) / 2, (h * pr) / 2);
    // 文字の下に空けた区画に、絵の中心を合わせる
    const box = stage.getBoundingClientRect();
    const below = canvas.getBoundingClientRect().bottom - box.bottom;
    const narrow = rig.resize(w, h, box.height || h, Math.max(0, below));
    signs[0].root.visible = !narrow;
    signs[1].root.visible = narrow;
  }

  const place = new THREE.Vector3();
  const home = new THREE.Vector3();
  function render(t, dt = 0) {
    const m = momentAt(t);
    const p = printer.update(m);

    // 造形物: テーブルの上で積み上がり、できたら机の中央へ移る
    const height = m.print * PIECE_H;
    mini.uniforms.uTop.value = m.print >= 1 ? 1e5 : height;
    mini.uniforms.uHeat.value = m.print > 0 && m.print < 1 ? 1 : 0;
    mini.group.visible = m.print > 0.002;
    home.set(PRINTER.x - 0.75, BED_TOP - 0.008, PRINTER.z + p.bedZ + 0.42);
    if (t % LOOP < AT.move) mini.group.position.copy(home);
    else {
      const go = ease(ramp(m.t, AT.move + 0.6, AT.move + 4.8));
      const lift = Math.sin(Math.PI * Math.min(1, go * 1.04)) * 1.0 + ease(ramp(go, 0, 0.25)) * (1 - ease(ramp(go, 0.6, 1))) * 0.5;
      place.set(stagePos.x - 0.75, stagePos.y, stagePos.z + 0.42);
      mini.group.position.set(mix(home.x, place.x, go), mix(BED_TOP - 0.008, place.y, go) + lift, mix(PRINTER.z + 0.42 + 0.42, place.z, go));
      mini.group.rotation.z = Math.sin(go * Math.PI * 2) * 0.05;
    }
    if (m.act === "print") mini.group.rotation.z = 0;

    // アクスタ: 上から降りて、差し込み口にはまる
    const s = ease(ramp(m.t, AT.stand + 0.3, AT.stand + 3.4));
    acrylic.group.visible = m.t > AT.stand + 0.2;
    const bounce = Math.sin(ramp(m.t, AT.stand + 3.4, AT.stand + 4.2) * Math.PI * 2) * 0.012 * (1 - ramp(m.t, AT.stand + 3.4, AT.stand + 4.2));
    acrylic.group.position.set(stagePos.x, stagePos.y + 0.2 + (1 - s) * 2.6 + bounce, stagePos.z + 0.42 - 0.288);
    acrylic.group.rotation.y = (1 - s) * Math.PI * 1.5 + Math.sin(m.t * 1.6) * 0.1 * m.show;
    acrylic.foil.emissiveIntensity = mix(0.12, 0.85, m.show * (0.6 + 0.4 * Math.sin(m.t * Math.PI * 2)));

    plush.update(m);
    signs.forEach((x) => x.root.visible && x.update(m));
    beams.update(m);
    confetti.update(m, AT.show);
    dust.update(m);

    key.intensity = mix(7, 120, m.room) + 34 * m.show;
    key.color.set("#ffd2a0").lerp(new THREE.Color("#a9b8ff"), 1 - m.room);
    lamp.intensity = 4.5 * m.room;
    room.bulbMat.color.set("#ffd9a8").multiplyScalar(mix(0.08, 4.2, m.room));
    ledLight.intensity = 7 * m.room;
    moon.intensity = mix(0.55, 0.8, m.room);
    hemi.intensity = mix(0.16, 0.55, m.room);
    scene.environmentIntensity = mix(0.28, 0.6, m.room);
    photo.material.emissiveIntensity = mix(0.95, 0.35, m.room);
    renderer.toneMappingExposure = 1.05;

    finish.uniforms.uFade.value = m.fade;
    finish.uniforms.uSeed.value = Math.floor(m.t * 24) % 97;
    bloom.strength = mix(0.62, 0.38, m.room);
    // かすみは被写体より奥だけにかける。画面が細いほどカメラが離れるため
    const away = rig.update(m, dt);
    scene.fog.near = away + 3;
    scene.fog.far = away + 24;
    renderer.info.reset();
    composer.render();
    if (onMoment) onMoment(m);
    return m;
  }

  buildPipeline();
  return {
    LOOP,
    AT,
    render,
    resize() {
      resize();
    },
    setPreset: rig.setPreset,
    drag: rig.drag,
    level: () => level,
    /** 最初の1コマの前に、材質の準備を裏で済ませる。 */
    async prepare() {
      renderer.setRenderTarget(composer.renderTarget1);
      const done = renderer.compileAsync(scene, rig.camera);
      renderer.setRenderTarget(null);
      await done;
    },
    /** 重いときに画質を1段下げる。下げられなければ false。 */
    lower() {
      if (level >= LEVELS.length - 1) return false;
      level += 1;
      buildPipeline();
      return true;
    },
    info: () => ({ level, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs.length }),
    dispose() {
      renderer.dispose();
    },
  };
}
