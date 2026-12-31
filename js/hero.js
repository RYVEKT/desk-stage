import { createViewer } from "./model3d.js?v=20261231-1";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20261231-1";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-1";

const PRINT_SEC = 10;
const HOLD_SEC = 7;

/** ヒーローの見本。ミニ舞台を下から印刷し、できたらアクスタが立つ。 */
export function initHero() {
  const canvas = document.getElementById("hero-canvas");
  const layer = document.getElementById("hero-layer");
  if (!canvas) return;
  const viewer = createViewer(canvas);
  if (!viewer) {
    canvas.hidden = true;
    document.getElementById("hero-fallback").hidden = false;
    return;
  }
  const textCanvas = document.createElement("canvas");
  const p = PRODUCTS.stage;
  let models;
  const build = () => {
    const value = "BIRTHDAY 05.14";
    const text = { value, metrics: drawText(textCanvas, value) };
    const v = { width: 150, figure: 90 };
    models = [false, true].map((goods) => p.build(v, COLORS[0], text, goods));
  };
  build();
  Object.assign(viewer.view, { yaw: -0.5, pitch: 0.3 });
  const layers = Math.ceil(models[0].piece[2] / LAYER);
  let t = 0;
  let shown = -1;

  const draw = () => {
    const done = still.matches || t >= PRINT_SEC;
    if (shown !== Number(done)) {
      shown = Number(done);
      viewer.setModel(models[shown], textCanvas);
    }
    // 空の印刷台でも同じ大きさに見えるように、枠は完成形に合わせる
    models[0].mesh.full = models[1].mesh.full;
    viewer.view.clip = done ? 1 : t / PRINT_SEC;
    viewer.render();
    layer.textContent = done ? `LAYER ${layers} / ${layers}` : `LAYER ${String(Math.round((t / PRINT_SEC) * layers)).padStart(3, "0")} / ${layers}`;
  };

  enableRotate(canvas, viewer, draw);
  whileVisible(canvas, (dt) => {
    if (still.matches) return;
    t = (t + dt) % (PRINT_SEC + HOLD_SEC);
    draw();
  });
  still.addEventListener("change", draw);
  new ResizeObserver(draw).observe(canvas);
  draw();
  if (document.fonts && document.fonts.load) {
    document.fonts.load('600 40px "Noto Sans JP"', "BIRTHDAY").then(() => {
      build();
      shown = -1;
      draw();
    }, () => {});
  }
}
