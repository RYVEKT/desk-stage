import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-2";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const PRINT_SEC = 8.5;
const HOLD_SEC = 5.5;

const SHOWCASE = [
  {
    id: "stand",
    label: "スマホスタンド",
    prompt: "「スマホとケーブル3本を置けるスタンド」",
    values: { width: 120, slots: 3 },
    text: "DESK DOCK",
    colorId: "terracotta",
    view: { yaw: -0.56, pitch: 0.32 },
  },
  {
    id: "tray",
    label: "キートレイ",
    prompt: "「鍵と印鑑を分けて置ける名入れトレイ」",
    values: { layout: "split", width: 145, depth: 95 },
    text: "HOME KEYS",
    colorId: "sage",
    view: { yaw: -0.46, pitch: 0.42 },
  },
  {
    id: "stage",
    label: "推し活ミニ舞台",
    prompt: "「高さ90mmのアクスタ用ミニ舞台」",
    values: { width: 150, figure: 90 },
    text: "BIRTHDAY 05.14",
    colorId: "cobalt",
    view: { yaw: -0.5, pitch: 0.3 },
  },
];

/** ヒーローの見本。AIへの要望に応じて3Dモデルを切り替えながら下から積層印刷する。 */
export function initHero() {
  const canvas = document.getElementById("hero-canvas");
  const layer = document.getElementById("hero-layer");
  const promptEl = document.getElementById("hero-prompt-text");
  const progressFill = document.getElementById("hero-progress-fill");
  const playBtn = document.getElementById("hero-toggle-play");
  const buttons = Array.from(document.querySelectorAll("[data-hero-item]"));
  if (!canvas) return;

  const viewer = createViewer(canvas);
  if (!viewer) {
    canvas.hidden = true;
    document.getElementById("hero-fallback").hidden = false;
    return;
  }

  const textCanvas = document.createElement("canvas");
  let index = 0;
  let models = [];
  let layers = 0;
  let t = 0;
  let shown = -1;
  let paused = false;

  function updatePlayButton() {
    if (!playBtn) return;
    playBtn.textContent = paused ? "再生" : "一時停止";
    playBtn.setAttribute("aria-pressed", String(paused));
  }

  function setPromptText(nextText) {
    if (!promptEl) return;
    if (promptEl.textContent === nextText) return;
    promptEl.classList.add("is-switching");
    setTimeout(() => {
      promptEl.textContent = nextText;
      promptEl.classList.remove("is-switching");
    }, 140);
  }

  function loadItem(nextIdx) {
    index = (nextIdx + SHOWCASE.length) % SHOWCASE.length;
    const item = SHOWCASE[index];
    const p = PRODUCTS[item.id];
    const color = COLORS.find((c) => c.id === item.colorId) || COLORS[0];
    const text = { value: item.text, metrics: drawText(textCanvas, item.text) };
    models = [false, true].map((goods) => p.build(item.values, color, text, goods));
    layers = Math.ceil(models[0].piece[2] / LAYER);
    Object.assign(viewer.view, item.view);
    setPromptText(item.prompt);
    buttons.forEach((btn) => {
      const active = btn.dataset.heroItem === item.id;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    t = still.matches ? PRINT_SEC : 0;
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
    if (progressFill) {
      progressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    }
    if (layer) {
      layer.textContent = done ? `完了 · 全${layers}層` : `印刷中 · ${Math.round(ratio * layers)} / ${layers}層`;
    }
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = SHOWCASE.findIndex((s) => s.id === btn.dataset.heroItem);
      if (idx >= 0) loadItem(idx);
    });
  });

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      paused = !paused;
      if (!paused && t >= PRINT_SEC) t = 0;
      updatePlayButton();
      draw();
    });
    updatePlayButton();
  }

  enableRotate(canvas, viewer, draw);
  whileVisible(canvas, (dt) => {
    if (still.matches || paused) return;
    t += dt;
    if (t >= PRINT_SEC + HOLD_SEC) {
      loadItem(index + 1);
      return;
    }
    draw();
  });
  still.addEventListener("change", () => loadItem(index));
  new ResizeObserver(draw).observe(canvas);
  loadItem(0);

  if (document.fonts && document.fonts.load) {
    document.fonts.load('600 40px "Noto Sans JP"', "DESK HOME").then(() => {
      loadItem(index);
    }, () => {});
  }
}
