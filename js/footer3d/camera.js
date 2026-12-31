/** カメラの見どころと、時間に沿った動き。ドラッグした分は、手を離すとゆっくり戻る。 */
import * as THREE from "three";
import { AT, LOOP, ease, ramp, mix } from "./timeline.js?v=20261231-2";
import { PRINTER, BED_TOP } from "./printer.js?v=20261231-2";

const FOV = 28;

export function createCameraRig(stagePos, plushPos) {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  let narrow = false;
  let region = 0.6; // キャンバスの高さのうち、文字に重ならない下側の割合

  /** 目標点・向き・そこで見せたい幅と高さ。 */
  const shots = {
    all: (m) => ({ at: narrow ? [stagePos.x + 0.62, 1.95, 0] : [0.1, 1.8, 0], yaw: -0.07 + Math.sin(m.t * 0.13) * 0.05, pitch: 0.1, w: narrow ? 4.5 : 10.6, h: narrow ? 4.9 : 5.3 }),
    printer: (m) => ({ at: [PRINTER.x, 2.0, 0], yaw: 0.5 + Math.sin(m.t * 0.2) * 0.12, pitch: 0.17, w: 4.3, h: 4.3 }),
    nozzle: (m) => ({ at: [PRINTER.x + 0.1, BED_TOP + 0.3 + m.print * 1.0, 0.1], yaw: 0.3 + m.print * 0.55, pitch: 0.3 - m.print * 0.12, w: 2.7, h: 2.15 }),
    stage: (m) => ({ at: [stagePos.x, 0.85, stagePos.z - 0.3], yaw: -0.42 + Math.sin(m.t * 0.25) * 0.12, pitch: 0.14, w: 2.7, h: 2.3 }),
    plush: (m) => ({ at: [plushPos.x, 0.95, plushPos.z], yaw: 0.3 + Math.sin(m.t * 0.3) * 0.1, pitch: 0.1, w: 2.6, h: 2.4 }),
    show: (m) => ({ at: narrow ? [stagePos.x + 0.66, 1.95, 0] : [0.4, 1.78, 0], yaw: narrow ? Math.sin((m.t - AT.show) * 0.3) * 0.13 : 0.07 + Math.sin((m.t - AT.show) * 0.3) * 0.17, pitch: 0.09 + Math.sin((m.t - AT.show) * 0.21) * 0.04, w: narrow ? 4.4 : 10.8, h: narrow ? 4.9 : 5.0 }),
  };
  const auto = [
    [0, "all"],
    [4, "nozzle"],
    [15, "printer"],
    [AT.move + 1.2, "all"],
    [AT.stand - 0.6, "stage"],
    [AT.wear - 0.2, "plush"],
    [AT.neon - 0.6, "show"],
    [LOOP - 0.05, "all"],
  ];
  const BLEND = 2.6;

  const flat = (s) => [...s.at, s.yaw, s.pitch, s.w, s.h];
  function autoShot(m) {
    let i = auto.length - 1;
    while (auto[i][0] > m.t) i -= 1;
    // 縦長の画面では引きの絵に印刷機が入りきらないので、始まりは印刷機に寄る
    const name = (k) => (narrow && k === 0 ? "printer" : auto[k][1]);
    const now = flat(shots[name(i)](m));
    if (i === 0) return now;
    const p = ease(ramp(m.t, auto[i][0], auto[i][0] + BLEND));
    const before = flat(shots[name(i - 1)](m));
    return now.map((v, k) => mix(before[k], v, p));
  }

  let preset = "auto";
  let state = null;
  const drag = { yaw: 0, pitch: 0, held: false };
  const target = new THREE.Vector3();

  function update(m, dt) {
    const want = preset === "auto" ? autoShot(m) : flat(shots[preset](m));
    if (!state || dt === 0) state = want.slice();
    else {
      const k = 1 - Math.exp(-dt * 4.5);
      state = state.map((v, i) => v + (want[i] - v) * k);
    }
    if (!drag.held && dt) {
      const back = Math.exp(-dt * 0.55);
      drag.yaw *= back;
      drag.pitch *= back;
    }
    const [x, y, z, yaw, pitch, w, h] = state;
    const half = Math.tan((FOV * Math.PI) / 360);
    const dist = Math.max(w / (2 * half * camera.aspect), h / (2 * half * region));
    const a = yaw + drag.yaw;
    const b = Math.min(1.1, Math.max(0.03, pitch + drag.pitch));
    target.set(x, y, z);
    camera.position.set(x + Math.sin(a) * Math.cos(b) * dist, y + Math.sin(b) * dist, z + Math.cos(a) * Math.cos(b) * dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return dist;
  }

  return {
    camera,
    drag,
    update,
    setPreset(v) {
      preset = v;
    },
    resize(width, height, stageHeight, below) {
      camera.aspect = width / height;
      narrow = width / stageHeight < 1.1;
      region = Math.min(1, stageHeight / height);
      // 絵の中心を、文字の下に空けた区画の中央へずらす
      camera.setViewOffset(width, height, 0, -Math.round((height - stageHeight) / 2 - below), width, height);
      camera.updateProjectionMatrix();
      return narrow;
    },
  };
}
