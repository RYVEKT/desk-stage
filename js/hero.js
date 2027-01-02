import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, BED, MIN_TEXT, drawText } from "./products.js?v=20270102-11";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const PRINT_SEC = 8.5;
const HOLD_SEC = 5.5;

const SHOWCASE = [
  {
    id: "stand",
    prompt: "「スマホとケーブル3本を置けるスタンド」",
    values: { width: 120, slots: 3 },
    text: "DESK DOCK",
    colorId: "terracotta",
    view: { yaw: -0.56, pitch: 0.32 },
  },
  {
    id: "tray",
    prompt: "「鍵と印鑑を分けて置ける名入れトレイ」",
    values: { layout: "split", width: 145, depth: 95 },
    text: "HOME KEYS",
    colorId: "sage",
    view: { yaw: -0.46, pitch: 0.42 },
  },
  {
    id: "stage",
    prompt: "「高さ90mmのアクスタ用ミニ舞台」",
    values: { width: 150, figure: 90 },
    text: "BIRTHDAY 05.14",
    colorId: "cobalt",
    view: { yaw: -0.5, pitch: 0.3 },
  },
];

/** ヒーローの見本。依頼文に応じた3Dモデルを下から積層し、検証結果を添える。 */
export function initHero() {
  const $ = (id) => document.getElementById(id);
  const canvas = $("demo-canvas");
  const playBtn = $("demo-play");
  const buttons = Array.from(document.querySelectorAll("[data-demo]"));
  if (!canvas) return;

  const viewer = createViewer(canvas);
  if (!viewer) {
    canvas.hidden = true;
    $("demo-fallback").hidden = false;
    document.querySelectorAll(".demo-checks, .demo-controls, .demo-hint").forEach((el) => (el.hidden = true));
    return;
  }

  const textCanvas = document.createElement("canvas");
  let index = 0;
  let models = [];
  let layers = 0;
  let t = 0;
  let shown = -1;
  let paused = false;
  let picked = false; // 自分で選んだあとは、勝手に次へ進めない

  function loadItem(nextIdx) {
    index = (nextIdx + SHOWCASE.length) % SHOWCASE.length;
    const item = SHOWCASE[index];
    const color = COLORS.find((c) => c.id === item.colorId) || COLORS[0];
    const text = { value: item.text, metrics: drawText(textCanvas, item.text) };
    models = [false, true].map((goods) => PRODUCTS[item.id](item.values, color, text, goods));
    const { piece, size } = models[0];
    layers = Math.ceil(piece[2] / LAYER);
    Object.assign(viewer.view, item.view);

    $("demo-prompt").textContent = item.prompt;
    $("demo-size").textContent = `${piece.map(Math.round).join(" × ")} mm`;
    const fits = piece.every((v) => v <= BED);
    $("demo-fit").textContent = fits ? "収まる" : "超過";
    $("demo-fit").classList.toggle("is-ok", fits);
    $("demo-text").textContent = `${size.toFixed(1)} mm`;
    $("demo-text").classList.toggle("is-ok", size >= MIN_TEXT);
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.demo === item.id)));

    t = still.matches || paused ? PRINT_SEC : 0; // 停止中に選んだら完成形を見せる
    shown = -1;
    draw();
  }

  function draw() {
    if (!models.length) return;
    const done = still.matches || t >= PRINT_SEC;
    if (shown !== Number(done)) {
      shown = Number(done);
      viewer.setModel(models[shown], textCanvas);
    }
    models[0].mesh.full = models[1].mesh.full;
    const ratio = done ? 1 : Math.max(0, Math.min(1, t / PRINT_SEC));
    viewer.view.clip = ratio;
    viewer.render();
    $("demo-progress").style.width = `${(ratio * 100).toFixed(1)}%`;
    $("demo-layer").textContent = done ? `完了 · 全${layers}層` : `印刷中 · ${Math.round(ratio * layers)} / ${layers}層`;
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      picked = true;
      loadItem(SHOWCASE.findIndex((s) => s.id === btn.dataset.demo));
    });
  });

  playBtn.addEventListener("click", () => {
    paused = !paused;
    if (!paused && t >= PRINT_SEC) t = 0;
    playBtn.textContent = paused ? "再生" : "一時停止";
    playBtn.setAttribute("aria-pressed", String(paused));
    draw();
  });

  const syncMotion = () => (playBtn.hidden = still.matches);
  syncMotion();

  enableRotate(canvas, viewer, draw);
  whileVisible(canvas, (dt) => {
    if (still.matches || paused) return;
    t += dt;
    if (!picked && t >= PRINT_SEC + HOLD_SEC) {
      loadItem(index + 1);
      return;
    }
    if (picked && shown === 1) return;
    draw();
  });
  still.addEventListener("change", () => {
    syncMotion();
    loadItem(index);
  });
  new ResizeObserver(draw).observe(canvas);
  loadItem(0);

  document.fonts?.load?.('600 40px "Noto Sans JP"', "DESK HOME").then(() => loadItem(index), () => {});
}
