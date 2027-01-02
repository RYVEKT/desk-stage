/**
 * スクロール連動とインタラクティブ図解の制御。
 * - [data-reveal]: 画面に入ると静かに現れ、図解バーのアニメーションを開始する
 * - #flow-board: 「これまで（5工程）」と「Easy3DPrint（2ステップ）」の比較を切り替え
 * - #story: スクロール位置や操作に応じて 01 → 02 → 03 のステージを切り替える
 */
export function initScrollStory() {
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Scroll-triggered diagram / section reveals
  const reveals = Array.from(document.querySelectorAll("[data-reveal]"));
  if (reveals.length) {
    if (reduced || typeof IntersectionObserver !== "function") {
      reveals.forEach((el) => el.classList.add("is-visible"));
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -10% 0px", threshold: 0.12 }
      );
      reveals.forEach((el) => io.observe(el));
    }
  }

  // 2. Interactive workflow compression switcher (#flow-board)
  const flowBoard = document.getElementById("flow-board");
  const flowCount = document.getElementById("flow-count");
  const flowButtons = Array.from(document.querySelectorAll("[data-flow-mode]"));
  if (flowBoard && flowButtons.length) {
    const setFlowMode = (mode) => {
      flowBoard.dataset.mode = mode;
      flowButtons.forEach((btn) => {
        const active = btn.dataset.flowMode === mode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      if (flowCount) {
        flowCount.textContent = mode === "before" ? "5 工程の壁" : "2 ステップへ圧縮";
      }
    };
    flowButtons.forEach((btn) => {
      btn.addEventListener("click", () => setFlowMode(btn.dataset.flowMode));
    });
    setFlowMode(flowBoard.dataset.mode || "after");
  }

  // 3. Scroll-driven sticky story (#story)
  const story = document.getElementById("story");
  if (!story) return;

  const steps = Array.from(story.querySelectorAll(".story-step"));
  const scenes = Array.from(story.querySelectorAll(".story-scene"));
  const pills = Array.from(story.querySelectorAll(".stage-pill"));
  const labelEl = document.getElementById("stage-label");
  const barFill = document.getElementById("story-progress-fill");
  if (!steps.length || !scenes.length) return;

  const LABELS = ["01 / PROMPT", "02 / VERIFY", "03 / PRINT"];
  let activeIndex = 0;

  function setActive(idx) {
    const next = Math.max(0, Math.min(steps.length - 1, idx));
    if (next === activeIndex && story.dataset.activeStep === String(next + 1)) return;
    activeIndex = next;
    story.dataset.activeStep = String(next + 1);
    if (labelEl) labelEl.textContent = LABELS[next] || "";
    steps.forEach((s, i) => {
      const on = i === next;
      s.classList.toggle("is-active", on);
      s.setAttribute("aria-current", on ? "step" : "false");
    });
    scenes.forEach((sc, i) => {
      const on = i === next;
      sc.classList.toggle("is-active", on);
      sc.setAttribute("aria-hidden", String(!on));
    });
    pills.forEach((p, i) => {
      const on = i === next;
      p.classList.toggle("is-active", on);
      p.setAttribute("aria-pressed", String(on));
    });
  }

  steps.forEach((step, i) => {
    step.addEventListener("click", () => setActive(i));
  });
  pills.forEach((pill, i) => {
    pill.addEventListener("click", () => {
      setActive(i);
      if (window.innerWidth > 960) {
        steps[i].scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      }
    });
    pill.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = (i + 1) % pills.length;
        setActive(next);
        pills[next].focus();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = (i - 1 + pills.length) % pills.length;
        setActive(prev);
        pills[prev].focus();
      }
    });
  });

  // Scroll tracking (throttled via requestAnimationFrame)
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = window.innerHeight || 800;
      const anchor = vh * 0.45;

      let bestIdx = activeIndex;
      let bestDist = Infinity;
      steps.forEach((step, i) => {
        const rect = step.getBoundingClientRect();
        const center = rect.top + rect.height * 0.5;
        const dist = Math.abs(center - anchor);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      });

      const sRect = story.getBoundingClientRect();
      if (window.innerWidth > 960 && sRect.top < vh * 0.85 && sRect.bottom > vh * 0.15) {
        setActive(bestIdx);
      }

      if (barFill && steps.length > 1) {
        const firstCenter = steps[0].getBoundingClientRect().top + steps[0].offsetHeight * 0.5;
        const lastCenter = steps[steps.length - 1].getBoundingClientRect().top + steps[steps.length - 1].offsetHeight * 0.5;
        const span = Math.max(1, lastCenter - firstCenter);
        const pct = Math.max(0, Math.min(1, (anchor - firstCenter) / span));
        barFill.style.setProperty("--story-p", `${(pct * 100).toFixed(1)}%`);
      }
    });
  }

  setActive(0);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();
}
