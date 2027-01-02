import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-11";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const HOLD_SEC = 5;
const PREVIEW = "design"; // 作った形の確認
const CAMERA = "camera"; // 本体の中

/**
 * 場面ごとの「頼んだこと」と、AIが本体に対して行う操作。
 * step: [見出し, 内容, 秒数, 本体の状態, 画面, 追加指定]
 * 追加指定 print: 積層を進める / stuck: 失敗した状態を映す / you: 人の手作業
 */
const SCENES = [
  {
    id: "make",
    prompt: "鍵と印鑑を分けて置けるトレイを作って",
    product: "tray",
    values: { layout: "split", width: 145, depth: 95 },
    text: "HOME KEYS",
    colorId: "sage",
    view: { yaw: -0.46, pitch: 0.52 },
    steps: (size) => [
      ["3Dデータを作成", `${size}、名前入り`, 1.6, "待機中", PREVIEW],
      ["印刷の設定を決定", `PLA・1層 ${LAYER} mm・支えなし`, 1.6, "待機中", PREVIEW],
      ["本体を準備", "台の水平を補正して予熱", 1.8, "予熱中", CAMERA],
      ["印刷して見守る", "カメラで確認、異常なし", 7, "印刷中", CAMERA, { print: true }],
      ["完了を知らせる", "「冷めたら取り出してください」", 0.6, "完了", CAMERA],
    ],
  },
  {
    id: "fix",
    prompt: "さっきの印刷、途中で剥がれちゃった",
    product: "stand",
    values: { width: 120, slots: 3 },
    text: "DESK DOCK",
    colorId: "terracotta",
    view: { yaw: -0.56, pitch: 0.4 },
    steps: () => [
      ["状態を確認", "カメラと記録から、1層目の浮きを発見", 1.8, "停止中", CAMERA, { stuck: true }],
      ["原因を判断", "台への定着が足りないようです", 1.6, "停止中", CAMERA, { stuck: true }],
      ["設定を直す", "台を 55→60 °C、1層目はゆっくり", 1.8, "予熱中", CAMERA],
      ["もう一度印刷", "1層目の定着を確認して続行", 7, "印刷中", CAMERA, { print: true }],
      ["完了を知らせる", "「今度は最後まで印刷できました」", 0.6, "完了", CAMERA],
    ],
  },
  {
    id: "swap",
    prompt: "次は青がいい。材料の替え方がわからない",
    product: "stage",
    values: { width: 150, figure: 90 },
    text: "BIRTHDAY 05.14",
    colorId: "cobalt",
    view: { yaw: -0.5, pitch: 0.34 },
    steps: () => [
      ["ノズルを温める", "今の材料が抜ける温度まで", 1.6, "予熱中", PREVIEW],
      ["古い材料を送り出す", "本体が自動で排出", 1.6, "交換中", PREVIEW],
      ["あなたの番です", "青の材料を、奥まで差し込んでください", 2.6, "手作業を待機", PREVIEW, { you: true }],
      ["色が切り替わるまで流す", "前の色が混ざらなくなるまで", 1.6, "交換中", PREVIEW],
      ["印刷して見守る", "青で印刷、異常なし", 7, "印刷中", CAMERA, { print: true }],
    ],
  },
];

/** ヒーローの操作イメージ。頼むと、AIが本体を順に操作していく様子を再生する。 */
export function initHero() {
  const $ = (id) => document.getElementById(id);
  const root = $("demo");
  const canvas = $("demo-canvas");
  const playBtn = $("demo-play");
  const log = $("demo-log");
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
  let rows = [];
  let layers = 0;
  let total = 0;
  let t = 0;
  let shownModel = -1;
  let paused = false;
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
    rows = steps.map(([title, detail, , , , opt]) => {
      const li = document.createElement("li");
      const b = document.createElement("b");
      const span = document.createElement("span");
      b.textContent = title;
      span.textContent = detail;
      li.append(b, span);
      li.classList.toggle("is-you", Boolean(opt?.you));
      return li;
    });
    log.replaceChildren(...rows);
    $("demo-prompt").textContent = scene.prompt;
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.demo === scene.id)));

    t = still.matches || paused ? total : 0; // 停止中に選んだら結果を見せる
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

    rows.forEach((li, i) => {
      li.classList.toggle("is-pending", i > current);
      li.classList.toggle("is-active", !finished && i === current);
    });

    const [, , sec, status, screen, opt = {}] = steps[current];
    const printAt = steps.findIndex((s) => s[5]?.print);
    let ratio = 0; // 本体の中に積み上がった割合
    if (finished || current > printAt) ratio = 1;
    else if (current === printAt) ratio = Math.min(1, (t - start) / sec);
    const percent = Math.round(ratio * 100);
    const printing = !finished && opt.print;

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

  playBtn.addEventListener("click", () => {
    paused = !paused;
    if (!paused && t >= total) t = 0;
    playBtn.textContent = paused ? "再生" : "一時停止";
    playBtn.setAttribute("aria-pressed", String(paused));
    root.classList.toggle("is-paused", paused);
    draw();
  });

  const syncMotion = () => (playBtn.hidden = still.matches);
  syncMotion();

  if (viewer) enableRotate(canvas, viewer, draw);
  whileVisible(root, (dt) => {
    if (still.matches || paused || (picked && t >= total)) return;
    t += dt;
    if (!picked && t >= total + HOLD_SEC) {
      loadScene(index + 1);
      return;
    }
    draw();
  });
  still.addEventListener("change", () => {
    syncMotion();
    loadScene(index);
  });
  new ResizeObserver(draw).observe(canvas);
  loadScene(0);

  document.fonts?.load?.('600 40px "Noto Sans JP"', "DESK HOME").then(() => loadScene(index), () => {});
}
