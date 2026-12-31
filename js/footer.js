/**
 * フッターの3Dシーンの読み込みと操作。
 * three.js は、フッターが画面に近づいてから読み込む。使えない環境では静止画のまま表示する。
 */
import { still } from "./viewer-ui.js?v=20261231-2";

const SCENE = "./footer3d/index.js?v=20261231-2";
const START = 7; // 印刷の途中から始める
const STILL_AT = 57.5; // 動きを減らす設定のときに見せる、開演中の1コマ

export function initFooter() {
  const footer = document.getElementById("footer");
  const canvas = document.getElementById("footer-canvas");
  const stage = document.getElementById("footer-stage");
  const clock = document.getElementById("day-clock");
  const label = document.getElementById("day-label");
  const pause = document.getElementById("footer-pause");
  const views = Array.from(document.querySelectorAll("[data-view]"));
  if (!footer || !canvas || typeof IntersectionObserver !== "function") return;

  let scene = null;
  let loading = false;
  let visible = false;
  let frozen = false;
  let paused = still.matches;
  let t = still.matches ? STILL_AT : START;
  let raf = 0;
  let touched = 0;
  let last = 0;
  const slow = { sum: 0, n: 0, warm: 0 };

  function onMoment(m) {
    if (clock.textContent !== m.clock) clock.textContent = m.clock;
    if (label.textContent !== m.label) {
      label.textContent = m.label;
      label.classList.toggle("is-proposed", m.accent);
    }
  }

  // 2.5秒ごとに平均を見て、重ければ画質を下げる。最も軽くしても動かないときは静止画にする
  function watch(ms) {
    // 見えていない間の空きは sync() が数え直すので、ここに来る長い間隔は本当に重いとき
    slow.warm += ms;
    if (slow.warm < 1200) return;
    slow.sum += ms;
    slow.n += 1;
    if (slow.sum < 2500) return;
    const mean = slow.sum / slow.n;
    if (mean > 27 && !scene.lower() && mean > 110) freeze();
    slow.sum = slow.n = slow.warm = 0;
  }

  function freeze() {
    frozen = true;
    footer.classList.remove("is-3d");
    cancelAnimationFrame(raf);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const ms = now - last;
    if (ms < 14) return;
    last = now;
    watch(ms);
    if (frozen) return;
    const dt = Math.min(ms, 100) / 1000;
    if (!paused) t += dt;
    // 止めているあいだは、操作の動きが落ち着いたら描くのもやめる
    else if (!scene.drag.held && now - touched > 4000) return;
    scene.render(t, dt);
  }

  function sync() {
    cancelAnimationFrame(raf);
    if (!scene || frozen) return;
    if (visible && !document.hidden && !still.matches) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    } else if (still.matches) {
      scene.render(t, 0);
    }
  }

  function setPaused(on) {
    paused = on;
    touched = performance.now();
    pause.setAttribute("aria-pressed", String(on));
    pause.textContent = on ? "動かす" : "止める";
  }

  async function load() {
    if (scene || loading) return;
    loading = true;
    try {
      const { mountFooterScene } = await import(SCENE);
      const made = mountFooterScene({ canvas, stage, onMoment });
      await made.prepare();
      scene = made;
      scene.render(t, 0);
      footer.classList.add("is-3d");
      new ResizeObserver(() => {
        if (frozen) return;
        scene.resize();
        scene.render(t, 0);
      }).observe(canvas);
      sync();
    } catch (error) {
      // 静止画のままにする。操作ボタンは出さない
      console.info("3D footer is unavailable:", error && error.message);
    }
  }

  // 文字の区画の高さ。列の折り返しで変わるので、測って暗がりの高さを合わせる
  const shade = footer.querySelector(".footer-shade");
  new ResizeObserver(() => {
    const head = stage.getBoundingClientRect().top - footer.getBoundingClientRect().top;
    shade.style.setProperty("--head", `${Math.round(head)}px`);
  }).observe(footer);

  new IntersectionObserver(([entry], io) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    load();
  }, { rootMargin: "900px 0px" }).observe(footer);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  document.addEventListener("visibilitychange", sync);
  still.addEventListener("change", () => {
    if (still.matches) t = STILL_AT;
    setPaused(still.matches);
    sync();
  });

  pause.addEventListener("click", () => {
    if (still.matches) return;
    setPaused(!paused);
  });
  pause.hidden = still.matches;
  views.forEach((b) => {
    b.addEventListener("click", () => {
      views.forEach((x) => {
        x.classList.toggle("active", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
      if (!scene) return;
      touched = performance.now();
      scene.setPreset(b.dataset.view);
      if (still.matches) scene.render(t, 0);
    });
  });

  // 横になぞると回り込める。縦のスクロールはそのまま通す
  let from = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!scene) return;
    from = [e.clientX, e.clientY];
    scene.drag.held = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!from) return;
    const d = scene.drag;
    d.yaw = Math.max(-1.1, Math.min(1.1, d.yaw - (e.clientX - from[0]) * 0.004));
    d.pitch = Math.max(-0.1, Math.min(0.7, d.pitch + (e.clientY - from[1]) * 0.003));
    from = [e.clientX, e.clientY];
    if (still.matches) scene.render(t, 0);
  });
  const release = () => {
    from = null;
    touched = performance.now();
    if (scene) scene.drag.held = false;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  // 検証用。任意の時刻の1コマを描く
  footer.sceneAt = (time) => {
    cancelAnimationFrame(raf);
    t = time;
    return scene && scene.render(time, 0) && scene.info();
  };
}
