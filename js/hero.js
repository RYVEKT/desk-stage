import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-11";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const HOLD_SEC = 5;
const PREVIEW = "design"; // 作った形の確認
const CAMERA = "camera"; // 本体の中

const ICONS = {
  done: `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.3L4.9 8.6L9.5 3.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  you: `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2.6V6.6M6 9.1H6.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  none: "",
};

/**
 * 場面ごとの「頼んだこと」とAIの返答、および本体への操作。
 * step: [見出し, 秒数, 本体の状態, 画面, 追加指定]
 * 追加指定 print: 積層を進める / stuck: 失敗した状態を映す / you: 人の手作業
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
    view: { yaw: -0.46, pitch: 0.52 },
    steps: [
      ["3Dデータを作成", 1.6, "待機中", PREVIEW],
      ["印刷の設定を決定", 1.6, "待機中", PREVIEW],
      ["本体を準備", 1.8, "予熱中", CAMERA],
      ["印刷して見守る", 7, "印刷中", CAMERA, { print: true }],
      ["完了を知らせる", 0.6, "完了", CAMERA],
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
    view: { yaw: -0.56, pitch: 0.4 },
    steps: [
      ["状態を確認", 1.8, "停止中", CAMERA, { stuck: true }],
      ["原因を判断", 1.6, "停止中", CAMERA, { stuck: true }],
      ["設定を直す", 1.8, "予熱中", CAMERA],
      ["もう一度印刷", 7, "印刷中", CAMERA, { print: true }],
      ["完了を知らせる", 0.6, "完了", CAMERA],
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
    view: { yaw: -0.5, pitch: 0.34 },
    steps: [
      ["ノズルを温める", 1.6, "予熱中", PREVIEW],
      ["古い材料を送り出す", 1.6, "交換中", PREVIEW],
      ["あなたの番です", 2.6, "手作業を待機", PREVIEW, { you: true }],
      ["色が切り替わるまで流す", 1.6, "交換中", PREVIEW],
      ["印刷して見守る", 7, "印刷中", CAMERA, { print: true }],
    ],
  },
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** ヒーローの操作イメージ。上部にプレビュー、下部に会話と縦並びの進捗を表示する。 */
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
  if (!viewer) {
    canvas.hidden = true;
    $("demo-fallback").hidden = false;
  }

  const textCanvas = document.createElement("canvas");
  let index = 0;
  let models = [];
  let steps = [];
  let stepStarts = [];
  let printAt = -1;
  let taskItems = [];
  let layers = 0;
  let total = 0;
  let t = 0;
  let shownModel = -1;
  let picked = false; // 自分で選んだあとは、勝手に次へ進めない

  function buildTaskItems() {
    taskItems = steps.map(([title, , , , opt = {}]) => {
      const li = el("li", "demo-task-step");
      const rail = el("span", "demo-task-rail");
      rail.setAttribute("aria-hidden", "true");
      const node = el("span", "demo-task-node");
      rail.append(node, el("span", "demo-task-line"));

      const body = el("div", "demo-task-body");
      const row = el("div", "demo-task-row");
      const metaEl = el("span", "demo-task-meta");
      row.append(el("span", "demo-task-title", title), metaEl);
      body.append(row);

      let meterEl = null;
      let fillEl = null;
      let layersEl = null;
      if (opt.print) {
        meterEl = el("div", "demo-task-meter");
        meterEl.hidden = true;
        const track = el("span", "demo-task-track");
        fillEl = el("span", "demo-task-fill");
        track.appendChild(fillEl);
        layersEl = el("span", "demo-task-layers");
        meterEl.append(track, layersEl);
        body.appendChild(meterEl);
      }

      li.append(rail, body);
      return { li, node, metaEl, meterEl, fillEl, layersEl, opt, iconKey: "none" };
    });
    taskList.replaceChildren(...taskItems.map((item) => item.li));
  }

  function renderTaskList(current, finished, percent, currentLayers) {
    taskItems.forEach((item, i) => {
      const done = finished || i < current;
      const active = !finished && i === current;
      const stepYou = active && Boolean(item.opt.you);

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
            ? (item.opt.print ? `${percent}%` : "実行中")
            : "";

      if (item.meterEl) {
        const showMeter = active && Boolean(item.opt.print);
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
    models = [false, true].map((goods) => PRODUCTS[scene.product](scene.values, color, text, goods));
    const { piece } = models[0];
    layers = Math.ceil(piece[2] / LAYER);
    if (viewer) Object.assign(viewer.view, scene.view);

    steps = scene.steps;
    stepStarts = [];
    let acc = 0;
    for (const step of steps) {
      stepStarts.push(acc);
      acc += step[1];
    }
    total = acc;
    printAt = steps.findIndex((step) => Boolean(step[4]?.print));

    buildTaskItems();
    promptEl.textContent = scene.prompt;
    replyEl.textContent = scene.reply;
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.demo === scene.id)));

    t = still.matches ? total : 0;
    shownModel = -1;
    draw();
  }

  function draw() {
    if (!steps.length) return;
    const finished = still.matches || t >= total;
    let current = 0;
    while (current < steps.length - 1 && t >= stepStarts[current] + steps[current][1]) current++;
    if (finished) current = steps.length - 1;

    const [, sec, status, screen, opt = {}] = steps[current];
    let ratio = 0; // 本体の中に積み上がった割合
    if (finished || (printAt >= 0 && current > printAt)) ratio = 1;
    else if (current === printAt) ratio = Math.min(1, Math.max(0, (t - stepStarts[current]) / sec));
    const percent = Math.round(ratio * 100);
    const currentLayers = Math.round(ratio * layers);
    const printing = !finished && Boolean(opt.print);

    renderTaskList(current, finished, percent, currentLayers);
    viewEl.textContent = !finished && screen === PREVIEW ? "設計プレビュー" : "本体カメラ";
    statusEl.textContent = finished ? "完了" : printing ? `印刷中 ${percent}%（${currentLayers} / ${layers}層）` : status;

    if (!viewer) return;
    const which = Number(finished || status === "完了"); // 完成後は、使っている様子の小物を添える
    if (shownModel !== which) {
      shownModel = which;
      viewer.setModel(models[which], textCanvas);
    }
    models[0].mesh.full = models[1].mesh.full;
    viewer.view.clip = !finished && screen === PREVIEW ? 1 : opt.stuck ? 0.12 : ratio;
    viewer.render();
    canvas.style.opacity = viewer.view.clip > 0 ? "1" : "0"; // 印刷前の台には何も載っていない
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      picked = true;
      loadScene(SCENES.findIndex((s) => s.id === btn.dataset.demo));
    });
  });

  if (viewer) enableRotate(canvas, viewer, draw);
  whileVisible(root, (dt) => {
    if (still.matches || (picked && t >= total)) return;
    t += dt;
    if (!picked && t >= total + HOLD_SEC) {
      loadScene(index + 1);
      return;
    }
    draw();
  });
  still.addEventListener("change", () => loadScene(index));
  new ResizeObserver(draw).observe(canvas);
  loadScene(0);

  document.fonts?.load?.('600 40px "Noto Sans JP"', "DESK HOME").then(() => loadScene(index), () => {});
}
