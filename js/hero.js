import { createViewer } from "./model3d.js?v=20270102-23";
import { createHeroSceneRenderer } from "./hero-scenes.js?v=20270102-23";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-23";
import { still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const HOLD_SEC = 5;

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
 * 工程ごとのカメラワーク（開始姿勢 → 終了姿勢）。
 * yaw: 水平角度 / pitch: 見下ろし角 / zoom: 拡大倍率 / offset: 注視点の移動 [x, y, z] (mm)
 */
function getTargetCamera(sceneId, mode, progress) {
  const k = smooth(progress);
  const blend = (a, b) => ({
    yaw: lerp(a.yaw, b.yaw, k),
    pitch: lerp(a.pitch, b.pitch, k),
    zoom: lerp(a.zoom, b.zoom, k),
    offset: [
      lerp(a.offset[0], b.offset[0], k),
      lerp(a.offset[1], b.offset[1], k),
      lerp(a.offset[2], b.offset[2], k),
    ],
  });

  if (mode === "cad") {
    return blend(
      { yaw: -0.26, pitch: 0.22, zoom: 1.02, offset: [0, 0, 0] },
      { yaw: -0.1, pitch: 0.16, zoom: 1.32, offset: [-12, 0, 8] }
    );
  }
  if (mode === "slice") {
    return blend(
      { yaw: -0.1, pitch: 0.17, zoom: 1.28, offset: [-4, 0, 8] },
      { yaw: 0.16, pitch: 0.22, zoom: 1.18, offset: [6, 0, 6] }
    );
  }
  if (mode === "diagnose") {
    return blend(
      { yaw: -0.22, pitch: 0.2, zoom: 1.05, offset: [0, 0, 4] },
      { yaw: 0.08, pitch: 0.18, zoom: 1.28, offset: [-2, 0, 8] }
    );
  }
  if (mode === "prep") {
    return blend(
      { yaw: -0.5, pitch: 0.34, zoom: 1.02, offset: [0, 0, -10] },
      { yaw: -0.26, pitch: 0.46, zoom: 1.3, offset: [-10, 0, -56] }
    );
  }
  if (mode === "inspect") {
    return blend(
      { yaw: -0.44, pitch: 0.34, zoom: 1.06, offset: [-8, 0, -28] },
      { yaw: -0.58, pitch: 0.44, zoom: 1.5, offset: [-28, -10, -58] }
    );
  }
  if (mode === "recal") {
    return blend(
      { yaw: -0.34, pitch: 0.42, zoom: 1.22, offset: [-10, 0, -56] },
      { yaw: -0.5, pitch: 0.48, zoom: 1.34, offset: [-10, 0, -56] }
    );
  }
  if (mode === "heat") {
    return blend(
      { yaw: -0.42, pitch: 0.32, zoom: 1.04, offset: [-4, 0, -8] },
      { yaw: -0.24, pitch: 0.22, zoom: 1.54, offset: [-10, 0, -18] }
    );
  }
  if (mode === "unload") {
    return blend(
      { yaw: -0.24, pitch: 0.22, zoom: 1.44, offset: [-8, 0, -14] },
      { yaw: -0.18, pitch: 0.24, zoom: 1.16, offset: [28, 4, 24] }
    );
  }
  if (mode === "swap_user") {
    return blend(
      { yaw: -0.18, pitch: 0.24, zoom: 1.18, offset: [28, 4, 22] },
      { yaw: -0.3, pitch: 0.28, zoom: 1.24, offset: [22, 2, 16] }
    );
  }
  if (mode === "purge") {
    return blend(
      { yaw: -0.32, pitch: 0.3, zoom: 1.2, offset: [8, 0, -6] },
      { yaw: -0.5, pitch: 0.42, zoom: 1.58, offset: [-44, -6, -64] }
    );
  }
  if (mode === "print") {
    if (sceneId === "make") {
      return blend(
        { yaw: -0.28, pitch: 0.46, zoom: 1.34, offset: [-10, 0, -58] },
        { yaw: -0.5, pitch: 0.34, zoom: 1.14, offset: [-10, 0, -44] }
      );
    }
    if (sceneId === "fix") {
      return blend(
        { yaw: -0.5, pitch: 0.44, zoom: 1.32, offset: [-10, 0, -54] },
        { yaw: -0.32, pitch: 0.3, zoom: 1.08, offset: [-10, 0, -24] }
      );
    }
    return blend(
      { yaw: -0.46, pitch: 0.34, zoom: 1.22, offset: [-12, 0, -34] },
      { yaw: -0.3, pitch: 0.26, zoom: 1.04, offset: [-10, 0, -14] }
    );
  }
  // done
  if (sceneId === "make") {
    return blend(
      { yaw: -0.44, pitch: 0.36, zoom: 1.22, offset: [-10, -10, -46] },
      { yaw: -0.3, pitch: 0.32, zoom: 1.28, offset: [-10, -12, -46] }
    );
  }
  if (sceneId === "fix") {
    return blend(
      { yaw: -0.36, pitch: 0.28, zoom: 1.16, offset: [-10, -10, -24] },
      { yaw: -0.22, pitch: 0.26, zoom: 1.2, offset: [-10, -10, -22] }
    );
  }
  return blend(
    { yaw: -0.36, pitch: 0.26, zoom: 1.12, offset: [-10, -10, -16] },
    { yaw: -0.24, pitch: 0.24, zoom: 1.16, offset: [-10, -10, -16] }
  );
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
      { title: "3Dデータを作成", sec: 2.6, status: "設計中", view: "AI設計モニター", mode: "cad" },
      { title: "印刷の設定を決定", sec: 2.4, status: "スライス中", view: "AIスライス設定", mode: "slice" },
      { title: "本体を準備", sec: 2.8, status: "自動整備・予熱", view: "本体カメラ（自動準備）", mode: "prep" },
      { title: "印刷して見守る", sec: 6.5, status: "印刷中", view: "本体カメラ（見守り中）", mode: "print", print: true },
      { title: "完了を知らせる", sec: 1.2, status: "完了", view: "本体カメラ", mode: "done" },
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
      { title: "状態を確認", sec: 2.4, status: "停止・スキャン中", view: "本体カメラ（異常検知）", mode: "inspect" },
      { title: "原因を判断", sec: 2.4, status: "原因を分析中", view: "AI原因分析", mode: "diagnose" },
      { title: "設定を直す", sec: 2.6, status: "温度・高さを再調整", view: "本体カメラ（再調整）", mode: "recal" },
      { title: "もう一度印刷", sec: 6.5, status: "再印刷中", view: "本体カメラ（見守り中）", mode: "print", print: true },
      { title: "完了を知らせる", sec: 1.2, status: "完了", view: "本体カメラ", mode: "done" },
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
      { title: "ノズルを温める", sec: 2.2, status: "ノズル予熱中", view: "本体カメラ（予熱中）", mode: "heat" },
      { title: "古い材料を送り出す", sec: 2.4, status: "自動排出中", view: "本体カメラ（自動排出）", mode: "unload" },
      { title: "あなたの番です", sec: 3.0, status: "青い材料をセット", view: "交換ガイド", mode: "swap_user", you: true },
      { title: "色が切り替わるまで流す", sec: 2.4, status: "色切り替え中", view: "本体カメラ（パージ中）", mode: "purge" },
      { title: "印刷して見守る", sec: 6.5, status: "印刷中", view: "本体カメラ（見守り中）", mode: "print", print: true },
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
  const cam = { yaw: -0.26, pitch: 0.22, zoom: 1, offset: [0, 0, 0] };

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
        camSnap = true;
        draw(0);
      });
      return { li, node, metaEl, meterEl, fillEl, layersEl, step, iconKey: "none" };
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
      const f = 1 - Math.exp(-dt * 4.8);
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
    const targetCam = getTargetCamera(scene.id, renderMode, stepProgress);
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

  whileVisible(root, (dt) => {
    if (still.matches || (picked && t >= total)) return;
    t += dt;
    if (!picked && t >= total + HOLD_SEC) {
      loadScene(index + 1);
      return;
    }
    draw(dt);
  });
  still.addEventListener("change", () => loadScene(index));
  new ResizeObserver(() => draw(0)).observe(canvas);
  loadScene(0);

  document.fonts?.load?.('600 40px "Noto Sans JP"', "DESK HOME").then(() => loadScene(index), () => {});
}
