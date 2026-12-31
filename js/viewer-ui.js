/** 画面内にある間だけ動かすループと、指・マウス・矢印キーでの回転。 */

export const still = window.matchMedia("(prefers-reduced-motion: reduce)");

export function whileVisible(el, frame, fps = 30) {
  let raf = 0;
  let last = 0;
  let visible = false;
  const step = 1000 / fps;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = now - last;
    if (dt < step - 2) return;
    last = now;
    frame(Math.min(dt, 200) / 1000);
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    if (visible && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => {
      visible = Boolean(entry && entry.isIntersecting);
      sync();
    }).observe(el);
  } else {
    visible = true;
    sync();
  }
  document.addEventListener("visibilitychange", sync);
}

export function enableRotate(canvas, viewer, onChange) {
  let start = null;
  const turn = (dx, dy) => {
    viewer.view.yaw -= dx;
    viewer.view.pitch = Math.min(1.35, Math.max(-0.1, viewer.view.pitch + dy));
    onChange();
  };
  canvas.addEventListener("pointerdown", (e) => {
    start = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!start) return;
    turn((e.clientX - start[0]) * 0.009, (e.clientY - start[1]) * 0.007);
    start = [e.clientX, e.clientY];
  });
  const end = () => {
    start = null;
    canvas.classList.remove("is-dragging");
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!move) return;
    e.preventDefault();
    turn(...move);
  });
}
