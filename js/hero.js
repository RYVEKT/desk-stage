import { createViewer } from "./model3d.js?v=20270102-25";
import { createHeroSceneRenderer } from "./hero-scenes.js?v=20270102-25";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-23";
import { still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const HOLD_SEC = 7.5;

const ICONS = {
  done: `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.3L4.9 8.6L9.5 3.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  you: `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2.6V6.6M6 9.1H6.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  none: "",
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

const isMonitorMode = (mode) => mode === "cad" || mode === "slice" || mode === "diagnose";

/**
 * キーフレーム配列 [{ p, yaw, pitch, zoom, offset }, ...] を滑らかに補間する。
 */
function sampleTrack(frames, progress) {
  const p = clamp(progress, 0, 1);
  if (p <= frames[0].p) {
    const f0 = frames[0];
    return { yaw: f0.yaw, pitch: f0.pitch, zoom: f0.zoom, offset: [...f0.offset] };
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (p <= b.p) {
      const span = b.p - a.p || 1;
      const k = smooth((p - a.p) / span);
      return {
        yaw: lerp(a.yaw, b.yaw, k),
        pitch: lerp(a.pitch, b.pitch, k),
        zoom: lerp(a.zoom, b.zoom, k),
        offset: [
          lerp(a.offset[0], b.offset[0], k),
          lerp(a.offset[1], b.offset[1], k),
          lerp(a.offset[2], b.offset[2], k),
        ],
      };
    }
  }
  const last = frames[frames.length - 1];
  return { yaw: last.yaw, pitch: last.pitch, zoom: last.zoom, offset: [...last.offset] };
}

/**
 * 工程ごとの落ち着いた一方向のカメラワーク。
 * 左右の往復・揺れを避け、各工程の注目点へ滑らかに寄り・回り込みを行う。
 * yaw: 水平角度 / pitch: 見下ろし角 / zoom: 拡大倍率 / offset: 注視点の移動 [x, y, z] (mm)
 */
function getTargetCamera(sceneId, mode, progress, holdElapsed) {
  if (mode === "cad") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.34, pitch: 0.22, zoom: 1.14, offset: [2, 0, 8] },
        { p: 1.0, yaw: 0.06, pitch: 0.14, zoom: 1.48, offset: [-4, 0, 14] },
      ],
      progress
    );
  }
  if (mode === "slice") {
    return sampleTrack(
      [
        { p: 0.0, yaw: 0.08, pitch: 0.14, zoom: 1.48, offset: [-4, 0, 14] },
        { p: 1.0, yaw: -0.24, pitch: 0.2, zoom: 1.3, offset: [2, 0, 10] },
      ],
      progress
    );
  }
  if (mode === "diagnose") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.28, pitch: 0.2, zoom: 1.16, offset: [2, 0, 8] },
        { p: 1.0, yaw: 0.08, pitch: 0.14, zoom: 1.46, offset: [0, 0, 14] },
      ],
      progress
    );
  }
  if (mode === "prep") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.56, pitch: 0.34, zoom: 1.1, offset: [-8, 0, -4] },
        { p: 0.65, yaw: -0.26, pitch: 0.42, zoom: 1.54, offset: [-16, 0, -42] },
        { p: 1.0, yaw: -0.1, pitch: 0.28, zoom: 1.66, offset: [-6, 10, -50] },
      ],
      progress
    );
  }
  if (mode === "inspect") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.24, pitch: 0.28, zoom: 1.1, offset: [-12, 0, -2] },
        { p: 1.0, yaw: -0.62, pitch: 0.2, zoom: 1.76, offset: [-44, -14, -48] },
      ],
      progress
    );
  }
  if (mode === "recal") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.52, pitch: 0.36, zoom: 1.44, offset: [-22, 0, -38] },
        { p: 1.0, yaw: 0.08, pitch: 0.3, zoom: 1.62, offset: [-16, 0, -48] },
      ],
      progress
    );
  }
  if (mode === "heat") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.48, pitch: 0.3, zoom: 1.1, offset: [-6, 0, 0] },
        { p: 1.0, yaw: -0.08, pitch: 0.16, zoom: 1.68, offset: [-18, 0, -16] },
      ],
      progress
    );
  }
  if (mode === "unload") {
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.08, pitch: 0.18, zoom: 1.64, offset: [-14, 0, -12] },
        { p: 0.5, yaw: 0.28, pitch: 0.24, zoom: 1.4, offset: [36, 2, 42] },
        { p: 1.0, yaw: 0.58, pitch: 0.24, zoom: 1.46, offset: [72, 6, 18] },
      ],
      progress
    );
  }
  if (mode === "swap_user") {
    return sampleTrack(
      [
        { p: 0.0, yaw: 0.58, pitch: 0.24, zoom: 1.5, offset: [76, 6, 18] },
        { p: 0.55, yaw: 0.44, pitch: 0.26, zoom: 1.42, offset: [62, 4, 18] },
        { p: 1.0, yaw: 0.04, pitch: 0.26, zoom: 1.24, offset: [12, 0, 12] },
      ],
      progress
    );
  }
  if (mode === "purge") {
    return sampleTrack(
      [
        { p: 0.0, yaw: 0.04, pitch: 0.26, zoom: 1.26, offset: [-14, 0, -14] },
        { p: 1.0, yaw: -0.56, pitch: 0.2, zoom: 1.8, offset: [-58, -4, -46] },
      ],
      progress
    );
  }
  if (mode === "print") {
    // 造形物の高さ上昇に合わせて注視点を持ち上げつつ、下部に余白が出ない位置で一方向に回り込む
    const zStart = sceneId === "make" ? -52 : sceneId === "fix" ? -48 : -44;
    const zMid = sceneId === "make" ? -46 : sceneId === "fix" ? -38 : -30;
    const zEnd = sceneId === "make" ? -42 : sceneId === "fix" ? -30 : -20;
    const zoomStart = sceneId === "make" ? 1.62 : sceneId === "fix" ? 1.56 : 1.48;
    const zoomMid = sceneId === "make" ? 1.46 : sceneId === "fix" ? 1.4 : 1.32;
    const zoomEnd = sceneId === "make" ? 1.36 : sceneId === "fix" ? 1.3 : 1.22;
    return sampleTrack(
      [
        { p: 0.0, yaw: -0.46, pitch: 0.26, zoom: zoomStart, offset: [-20, -4, zStart] },
        { p: 0.52, yaw: -0.14, pitch: 0.34, zoom: zoomMid, offset: [-16, -2, zMid] },
        { p: 1.0, yaw: 0.16, pitch: 0.28, zoom: zoomEnd, offset: [-16, -6, zEnd] },
      ],
      progress
    );
  }

  // done：完成品（グッズ付き）を主役に、一方向へゆったり回り込んで落ち着く
  const zFocus = sceneId === "make" ? -44 : sceneId === "fix" ? -32 : -20;
  const baseZoom = sceneId === "make" ? 1.52 : sceneId === "fix" ? 1.42 : 1.3;
  const basePitch = sceneId === "make" ? 0.32 : sceneId === "fix" ? 0.28 : 0.26;
  const intro = sampleTrack(
    [
      { p: 0.0, yaw: 0.16, pitch: basePitch - 0.02, zoom: baseZoom - 0.08, offset: [-16, -12, zFocus] },
      { p: 1.0, yaw: -0.16, pitch: basePitch + 0.02, zoom: baseZoom + 0.04, offset: [-18, -20, zFocus] },
    ],
    progress
  );
  if (holdElapsed > 0) {
    // 左右に揺れ戻らず、一方向へ穏やかに減衰しながら落ち着く
    const drift = 1 - Math.exp(-holdElapsed * 0.32);
    intro.yaw -= drift * 0.2;
    intro.zoom += drift * 0.04;
  }
  return intro;
}

/**
 * 場面ごとの「頼んだこと」とAIの返答、および本体への操作。
 * step: { title, sec, status, view, mode, print?, you? }
 */
const SCENES = [
  {
    id: "make",
    prompt: "鍵と印鑑を分けて置けるトレイを作って",
    reply: "幅145mm・名前入りで設計して、設定から印刷まで進めます。",
    product: "tray",
    values: { layout: "split", width: 145, depth: 95 },
    text: "HOME KEYS",
    colorId: "sage",
    steps: [
      { title: "3Dデータを作成", sec: 4.2, status: "設計中", view: "AI設計モニター", mode: "cad" },
      { title: "印刷の設定を決定", sec: 3.8, status: "スライス中", view: "AIスライス設定", mode: "slice" },
      { title: "本体を準備", sec: 4.4, status: "自動整備・予熱", view: "本体カメラ（自動準備）", mode: "prep" },
      { title: "印刷して見守る", sec: 7.5, status: "印刷中", view: "本体カメラ（見守り中）", mode: "print", print: true },
      { title: "完了を知らせる", sec: 2.2, status: "完了", view: "本体カメラ", mode: "done" },
    ],
  },
  {
    id: "fix",
    prompt: "さっきの印刷、途中で剥がれちゃった",
    reply: "1層目の浮きを確認しました。台の温度と速度を調整してやり直します。",
    product: "stand",
    values: { width: 120, slots: 3 },
    text: "DESK DOCK",
    colorId: "terracotta",
    steps: [
      { title: "状態を確認", sec: 4.2, status: "停止・スキャン中", view: "本体カメラ（異常検知）", mode: "inspect" },
      { title: "原因を判断", sec: 4.0, status: "原因を分析中", view: "AI原因分析", mode: "diagnose" },
      { title: "設定を直す", sec: 4.2, status: "温度・高さを再調整", view: "本体カメラ（再調整）", mode: "recal" },
      { title: "もう一度印刷", sec: 7.5, status: "再印刷中", view: "本体カメラ（見守り中）", mode: "print", print: true },
      { title: "完了を知らせる", sec: 2.2, status: "完了", view: "本体カメラ", mode: "done" },
    ],
  },
  {
    id: "swap",
    prompt: "次は青がいい。材料の替え方がわからない",
    reply: "今の材料を自動で抜いてから、青へ切り替えて印刷します。",
    product: "stage",
    values: { width: 150, figure: 90 },
    text: "BIRTHDAY 05.14",
    colorId: "cobalt",
    prevColorId: "terracotta",
    steps: [
      { title: "ノズルを温める", sec: 3.6, status: "ノズル予熱中", view: "本体カメラ（予熱中）", mode: "heat" },
      { title: "古い材料を送り出す", sec: 4.0, status: "自動排出中", view: "本体カメラ（自動排出）", mode: "unload" },
      { title: "あなたの番です", detail: "青い材料をセットして、奥まで差し込んでください", sec: 5.2, status: "青い材料をセット", view: "交換ガイド", mode: "swap_user", you: true },
      { title: "色が切り替わるまで流す", sec: 4.0, status: "色切り替え中", view: "本体カメラ（パージ中）", mode: "purge" },
      { title: "印刷して見守る", sec: 7.5, status: "印刷中", view: "本体カメラ（見守り中）", mode: "print", print: true },
    ],
  },
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** ヒーローの操作イメージ。工程ごとにカメラが自動で寄り・引き・視点移動する3Dプレビュー。 */
export function initHero() {
  const $ = (id) => document.getElementById(id);
  const root = $("demo");
  const canvas = $("demo-canvas");
  const taskList = $("demo-task-list");
  const promptEl = $("demo-prompt");
  const replyEl = $("demo-reply");
  const viewEl = $("demo-view");
  const statusEl = $("demo-status");
  const buttons = Array.from(document.querySelectorAll("[data-demo]"));
  if (!root || !canvas || !taskList) return;

  const viewer = createViewer(canvas);
  const sceneRenderer = viewer ? createHeroSceneRenderer(viewer) : null;
  if (!viewer) {
    canvas.hidden = true;
    $("demo-fallback").hidden = false;
  }

  const textCanvas = document.createElement("canvas");
  let index = 0;
  let steps = [];
  let stepStarts = [];
  let printAt = -1;
  let taskItems = [];
  let layers = 0;
  let total = 0;
  let t = 0;
  let picked = false; // 自分で選んだあとは、勝手に次へ進めない
  let lastStageKind = "";
  let camSnap = true;
  const cam = { yaw: -0.34, pitch: 0.22, zoom: 1.14, offset: [2, 0, 8] };

  function buildTaskItems() {
    taskItems = steps.map((step, stepIdx) => {
      const li = el("li", "demo-task-step");
      const rail = el("span", "demo-task-rail");
      rail.setAttribute("aria-hidden", "true");
      const node = el("span", "demo-task-node");
      rail.append(node, el("span", "demo-task-line"));

      const body = el("div", "demo-task-body");
      const row = el("div", "demo-task-row");
      const metaEl = el("span", "demo-task-meta");
      row.append(el("span", "demo-task-title", step.title), metaEl);
      body.append(row);
      let detailEl = null;
      if (step.detail) {
        detailEl = el("p", "demo-task-detail", step.detail);
        detailEl.hidden = true;
        body.append(detailEl);
      }

      let meterEl = null;
      let fillEl = null;
      let layersEl = null;
      if (step.print) {
        meterEl = el("div", "demo-task-meter");
        meterEl.hidden = true;
        const track = el("span", "demo-task-track");
        fillEl = el("span", "demo-task-fill");
        track.appendChild(fillEl);
        layersEl = el("span", "demo-task-layers");
        meterEl.append(track, layersEl);
        body.append(meterEl);
      }

      li.append(rail, body);
      li.addEventListener("click", () => {
        picked = true;
        t = stepStarts[stepIdx] + 0.01;
        draw(0.016);
      });
      return { li, node, metaEl, detailEl, meterEl, fillEl, layersEl, step, iconKey: "none" };
    });
    taskList.replaceChildren(...taskItems.map((item) => item.li));
  }

  function renderTaskList(current, finished, percent, currentLayers) {
    taskItems.forEach((item, i) => {
      const done = finished || i < current;
      const active = !finished && i === current;
      const stepYou = active && Boolean(item.step.you);

      item.li.classList.toggle("is-done", done);
      item.li.classList.toggle("is-active", active);
      item.li.classList.toggle("is-you", stepYou);
      item.li.setAttribute("aria-current", active ? "step" : "false");

      const nextIcon = done ? "done" : stepYou ? "you" : "none";
      if (item.iconKey !== nextIcon) {
        item.iconKey = nextIcon;
        item.node.innerHTML = ICONS[nextIcon];
      }

      item.metaEl.textContent = done
        ? "完了"
        : stepYou
          ? "あなたの操作"
          : active
            ? (item.step.print ? `${percent}%` : "実行中")
            : "";

      if (item.detailEl) {
        item.detailEl.hidden = !active;
      }

      if (item.meterEl) {
        const showMeter = active && Boolean(item.step.print);
        item.meterEl.hidden = !showMeter;
        if (showMeter) {
          item.fillEl.style.width = `${percent}%`;
          item.layersEl.textContent = `${currentLayers} / ${layers}層`;
        }
      }
    });
  }

  function loadScene(nextIdx) {
    index = (nextIdx + SCENES.length) % SCENES.length;
    const scene = SCENES[index];
    const color = COLORS.find((c) => c.id === scene.colorId) || COLORS[0];
    const text = { value: scene.text, metrics: drawText(textCanvas, scene.text) };
    const model = PRODUCTS[scene.product](scene.values, color, text, true);
    layers = Math.ceil(model.piece[2] / LAYER);

    if (sceneRenderer) {
      sceneRenderer.setProduct(model, scene.colorId, color.main, scene.text, layers);
    }

    steps = scene.steps;
    stepStarts = [];
    let acc = 0;
    for (const step of steps) {
      stepStarts.push(acc);
      acc += step.sec;
    }
    total = acc;
    printAt = steps.findIndex((step) => Boolean(step.print));

    buildTaskItems();
    promptEl.textContent = scene.prompt;
    replyEl.textContent = scene.reply;
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.demo === scene.id)));

    t = still.matches ? total : 0;
    lastStageKind = "";
    camSnap = true;
    draw(0);
  }

  function applyCamera(target, stageKind, dt) {
    const stageChanged = stageKind !== lastStageKind;
    lastStageKind = stageKind;

    if (camSnap || stageChanged || still.matches || dt <= 0) {
      cam.yaw = target.yaw;
      cam.pitch = target.pitch;
      cam.zoom = target.zoom;
      cam.offset = [...target.offset];
      camSnap = false;
    } else {
      const f = 1 - Math.exp(-dt * 4.5);
      cam.yaw = lerp(cam.yaw, target.yaw, f);
      cam.pitch = lerp(cam.pitch, target.pitch, f);
      cam.zoom = lerp(cam.zoom, target.zoom, f);
      cam.offset = [
        lerp(cam.offset[0], target.offset[0], f),
        lerp(cam.offset[1], target.offset[1], f),
        lerp(cam.offset[2], target.offset[2], f),
      ];
    }

    viewer.view.yaw = cam.yaw;
    viewer.view.pitch = cam.pitch;
    viewer.view.zoom = cam.zoom;
    viewer.view.offset = cam.offset;
  }

  function draw(dt = 0) {
    if (!steps.length) return;
    const scene = SCENES[index];
    const finished = still.matches || t >= total;
    let current = 0;
    while (current < steps.length - 1 && t >= stepStarts[current] + steps[current].sec) current++;
    if (finished) current = steps.length - 1;

    const step = steps[current];
    const stepProgress = finished
      ? 1
      : Math.min(1, Math.max(0, (t - stepStarts[current]) / step.sec));
    const holdElapsed = !still.matches && finished ? Math.max(0, t - total) : 0;

    let printRatio = 0;
    if (finished || (printAt >= 0 && current > printAt)) printRatio = 1;
    else if (current === printAt) printRatio = stepProgress;
    const percent = Math.round(printRatio * 100);
    const currentLayers = Math.round(printRatio * layers);
    const printing = !finished && Boolean(step.print);

    renderTaskList(current, finished, percent, currentLayers);
    viewEl.textContent = finished ? "完了プレビュー" : step.view;
    statusEl.textContent = finished
      ? "完了"
      : printing
        ? `印刷中 ${percent}%（${currentLayers} / ${layers}層）`
        : step.status;

    if (!viewer || !sceneRenderer) return;
    const renderMode = finished ? "done" : step.mode;
    const stageKind = isMonitorMode(renderMode) ? "monitor" : "printer";
    const targetCam = getTargetCamera(scene.id, renderMode, stepProgress, holdElapsed);
    applyCamera(targetCam, stageKind, dt);

    sceneRenderer.renderStep({
      mode: renderMode,
      progress: stepProgress,
      timeSec: t,
      textCanvas,
      prevColorId: scene.prevColorId || "terracotta",
    });
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      picked = true;
      loadScene(SCENES.findIndex((s) => s.id === btn.dataset.demo));
    });
  });

  whileVisible(
    root,
    (dt) => {
      if (still.matches) return;
      t += dt;
      if (!picked && t >= total + HOLD_SEC) {
        loadScene(index + 1);
        return;
      }
      draw(dt);
    },
    60
  );
  still.addEventListener("change", () => loadScene(index));
  new ResizeObserver(() => draw(0)).observe(canvas);
  loadScene(0);

  document.fonts?.load?.('600 40px "Noto Sans JP"', "DESK HOME").then(() => loadScene(index), () => {});
}
