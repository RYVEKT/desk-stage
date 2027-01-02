import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-11";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const HOLD_SEC = 5;
const PREVIEW = "design"; // 作った形の確認
const CAMERA = "camera"; // 本体の中

/**
 * 場面ごとの「頼んだこと」とAIの返答、および本体への操作。
 * step: [見出し, 内容, 秒数, 本体の状態, 画面, 追加指定]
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
    steps: (size) => [
      ["3Dデータを作成", `${size}・名前入り`, 1.6, "待機中", PREVIEW],
      ["印刷の設定を決定", `PLA・1層 ${LAYER} mm・支えなし`, 1.6, "待機中", PREVIEW],
      ["本体を準備", "台の水平を補正して予熱", 1.8, "予熱中", CAMERA],
      ["印刷して見守る", "カメラで確認中（異常なし）", 7, "印刷中", CAMERA, { print: true }],
      ["完了を知らせる", "「冷めたら取り出してください」", 0.6, "完了", CAMERA],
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
    steps: () => [
      ["状態を確認", "カメラと記録から1層目の浮きを検知", 1.8, "停止中", CAMERA, { stuck: true }],
      ["原因を判断", "台への定着が足りないようです", 1.6, "停止中", CAMERA, { stuck: true }],
      ["設定を直す", "台 55→60 °C・1層目を低速に変更", 1.8, "予熱中", CAMERA],
      ["もう一度印刷", "1層目の定着を確認して続行", 7, "印刷中", CAMERA, { print: true }],
      ["完了を知らせる", "「今度は最後まで印刷できました」", 0.6, "完了", CAMERA],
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
    steps: () => [
      ["ノズルを温める", "今の材料が抜ける温度まで加熱", 1.6, "予熱中", PREVIEW],
      ["古い材料を送り出す", "本体が自動で排出", 1.6, "交換中", PREVIEW],
      ["あなたの番です", "青の材料を奥まで差し込んでください", 2.6, "手作業を待機", PREVIEW, { you: true }],
      ["色が切り替わるまで流す", "前の色が混ざらないよう排出", 1.6, "交換中", PREVIEW],
      ["印刷して見守る", "青で印刷中（異常なし）", 7, "印刷中", CAMERA, { print: true }],
    ],
  },
];

/** ヒーローの操作イメージ。上部にプレビュー、下部に会話とコンパクトな進捗を表示する。 */
export function initHero() {
  const $ = (id) => document.getElementById(id);
  const root = $("demo");
  const canvas = $("demo-canvas");
  const activity = $("demo-activity");
  const stepTitle = $("demo-step-title");
  const stepDetail = $("demo-step-detail");
  const stepCount = $("demo-step-count");
  const stepsBar = $("demo-steps-bar");
  const buttons = Array.from(document.querySelectorAll("[data-demo]"));
  if (!root || !canvas) return;

  const viewer = createViewer(canvas);
  if (!viewer) {
    canvas.hidden = true;
    $("demo-fallback").hidden = false;
  }

  const textCanvas = document.createElement("canvas");
  let index = 0;
  let models = [];
  let steps = [];
  let bars = [];
  let layers = 0;
  let total = 0;
  let t = 0;
  let shownModel = -1;
  let picked = false; // 自分で選んだあとは、勝手に次へ進めない

  function loadScene(nextIdx) {
    index = (nextIdx + SCENES.length) % SCENES.length;
    const scene = SCENES[index];
    const color = COLORS.find((c) => c.id === scene.colorId) || COLORS[0];
    const text = { value: scene.text, metrics: drawText(textCanvas, scene.text) };
    models = [false, true].map((goods) => PRODUCTS[scene.product](scene.values, color, text, goods));
    const { piece } = models[0];
    layers = Math.ceil(piece[2] / LAYER);
    if (viewer) Object.assign(viewer.view, scene.view);

    steps = scene.steps(`${piece.map(Math.round).join(" × ")} mm`);
    total = steps.reduce((sum, s) => sum + s[2], 0);
    bars = steps.map(() => document.createElement("li"));
    stepsBar.replaceChildren(...bars);

    $("demo-prompt").textContent = scene.prompt;
    $("demo-reply").textContent = scene.reply;
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.demo === scene.id)));

    t = still.matches ? total : 0;
    shownModel = -1;
    draw();
  }

  function draw() {
    if (!steps.length) return;
    const finished = still.matches || t >= total;
    let current = 0;
    let start = 0;
    while (current < steps.length - 1 && t >= start + steps[current][2]) start += steps[current++][2];
    if (finished) current = steps.length - 1;

    const [title, detail, sec, status, screen, opt = {}] = steps[current];
    const printAt = steps.findIndex((s) => s[5]?.print);
    let ratio = 0; // 本体の中に積み上がった割合
    if (finished || current > printAt) ratio = 1;
    else if (current === printAt) ratio = Math.min(1, (t - start) / sec);
    const percent = Math.round(ratio * 100);
    const printing = !finished && opt.print;

    stepTitle.textContent = title;
    stepDetail.textContent = detail;
    stepCount.textContent = `${current + 1} / ${steps.length}`;
    activity.classList.toggle("is-done", finished);
    activity.classList.toggle("is-you", !finished && Boolean(opt.you));
    bars.forEach((li, i) => {
      li.classList.toggle("is-done", finished || i < current);
      li.classList.toggle("is-active", !finished && i === current);
    });

    $("demo-view").textContent = !finished && screen === PREVIEW ? "設計プレビュー" : "本体カメラ";
    $("demo-status").textContent = finished ? "完了" : printing ? `印刷中 ${percent}%（${Math.round(ratio * layers)} / ${layers}層）` : status;
    $("demo-progress").style.width = `${percent}%`;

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
