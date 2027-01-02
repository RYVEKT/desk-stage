import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, drawText, inspect } from "./products.js?v=20270102-2";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const $ = (id) => document.getElementById(id);
const mm = (v) => Math.round(v);

const DEMO_IDS = ["stand", "tray", "stage"];

export function initDemo() {
  const canvas = $("demo-canvas");
  if (!canvas) return;
  const viewer = createViewer(canvas);
  const textCanvas = document.createElement("canvas");
  const range = $("print-range");
  const play = $("print-play");
  const goodsBox = $("goods-toggle");
  const input = $("text-input");
  const tabs = Array.from(document.querySelectorAll(".domain-tab"));

  if (!viewer) {
    canvas.parentElement.hidden = true;
    $("demo-fallback").hidden = false;
    document.querySelector(".print-bar").hidden = true;
  }

  // カテゴリごとに入力状態を保持
  const state = {};
  for (const id of DEMO_IDS) {
    const p = PRODUCTS[id];
    const firstPreset = p.presets && p.presets[0];
    state[id] = {
      text: p.text.value,
      color: p.defaultColor || "terracotta",
      presetIndex: 0,
      aiNote: firstPreset ? firstPreset.aiNote : p.note,
      ...Object.fromEntries(p.fields.map((f) => [f.key, f.value])),
    };
  }
  let current = "stand";
  let progress = 1;
  let playing = false;

  const draw = () => viewer && viewer.render();

  function setProgress(v) {
    progress = Math.min(1, Math.max(0, v));
    range.value = String(Math.round(progress * 100));
    range.style.setProperty("--p", `${progress * 100}%`);
    const layers = Number(range.dataset.layers || 0);
    const now = Math.round(layers * progress);
    $("print-layer").textContent = progress >= 1 ? `全${layers}層` : `${now} / ${layers}層`;
    range.setAttribute("aria-valuetext", progress >= 1 ? "印刷完了" : `${now}層目`);
    if (viewer) viewer.view.clip = progress;
    draw();
  }

  function setPlaying(on) {
    playing = on;
    play.setAttribute("aria-pressed", String(on));
    play.querySelector(".play-label").textContent = on ? "止める" : "印刷を見る";
    play.querySelector(".play-icon").innerHTML = on
      ? '<path d="M3 2h3v8H3zM7 2h3v8H7z"/>'
      : '<path d="M3 1.5v9l7.5-4.5z"/>';
  }

  function update() {
    const p = PRODUCTS[current];
    const s = state[current];
    const color = COLORS.find((c) => c.id === s.color) || COLORS[0];
    const value = s.text.trim();
    const metrics = drawText(textCanvas, value);
    const result = p.build(s, color, { value, metrics }, goodsBox.checked);
    const layers = Math.ceil((result.axis === "y" ? result.piece[1] : result.piece[2]) / LAYER);
    range.dataset.layers = String(layers);

    const b = result.mesh.bounds;
    const size = b.max.map((m, i) => mm(m - b.min[i]));
    $("out-size").textContent = `${size[0]} × ${size[1]} × ${size[2]} mm`;
    $("out-layers").textContent = `${layers}層（1層 ${LAYER} mm）`;
    $("out-text").textContent = value ? `高さ ${result.size.toFixed(1)} mm` : "文字なし";
    $("out-gap").textContent = result.gapNote;
    $("ai-note-text").textContent = s.aiNote;

    const verdict = inspect(result, value);
    const boxEl = $("verdict");
    boxEl.classList.toggle("warn", !verdict.ok);
    $("verdict-kicker").textContent = verdict.ok ? "印刷できます" : "印刷前にAIが止めます";
    if ($("verdict-title").textContent !== verdict.title) $("verdict-title").textContent = verdict.title;
    $("verdict-reason").textContent = verdict.reason;

    canvas.setAttribute(
      "aria-label",
      `${p.name}の立体プレビュー。${size[0]}×${size[1]}×${size[2]}ミリ、${color.name}${value ? `、文字は「${value}」` : ""}。左右の矢印キーで回せます`
    );
    if (viewer) viewer.setModel(result, textCanvas);
    setProgress(progress);
  }

  function markCustom() {
    state[current].presetIndex = -1;
    state[current].aiNote = "手動の微調整に合わせて、構造と印刷可否（180 mm 範囲・文字サイズ）をリアルタイムで再検証しています。";
    const chips = $("prompt-chips");
    if (chips) {
      chips.querySelectorAll(".prompt-chip").forEach((c) => {
        c.classList.remove("active");
        c.setAttribute("aria-pressed", "false");
      });
    }
  }

  function renderPrompts() {
    const p = PRODUCTS[current];
    const s = state[current];
    const root = $("prompt-chips");
    if (!root) return;
    root.textContent = "";
    (p.presets || []).forEach((preset, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "prompt-chip" + (s.presetIndex === idx ? " active" : "");
      b.textContent = preset.label;
      b.setAttribute("aria-pressed", String(s.presetIndex === idx));
      b.addEventListener("click", () => {
        Object.assign(s, preset.values);
        s.presetIndex = idx;
        s.aiNote = preset.aiNote;
        input.value = s.text;
        renderPrompts();
        renderFields();
        renderColors();
        setPlaying(false);
        setProgress(1);
        update();
      });
      root.append(b);
    });
  }

  function renderFields() {
    const p = PRODUCTS[current];
    const s = state[current];
    const root = $("fields");
    root.textContent = "";
    p.fields.forEach((f) => {
      const row = document.createElement("div");
      row.className = "field";
      if (f.options) {
        row.innerHTML = `<div class="field-head"><span id="label-${f.key}">${f.label}</span></div><div class="segmented" role="group" aria-labelledby="label-${f.key}"></div>`;
        f.options.forEach((o) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "seg-btn";
          b.textContent = o.name;
          const mark = () => {
            row.querySelectorAll(".seg-btn").forEach((x) => {
              const on = x === b;
              x.classList.toggle("active", on);
              x.setAttribute("aria-pressed", String(on));
            });
          };
          b.setAttribute("aria-pressed", "false");
          b.addEventListener("click", () => {
            s[f.key] = o.id;
            mark();
            markCustom();
            update();
          });
          row.lastElementChild.append(b);
          if (s[f.key] === o.id) mark();
        });
      } else {
        row.innerHTML = `<div class="field-head"><label for="f-${f.key}">${f.label}</label><output class="tabular" for="f-${f.key}">${s[f.key]} ${f.unit}</output></div><input type="range" id="f-${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${s[f.key]}">`;
        const el = row.querySelector("input");
        const paint = () => el.style.setProperty("--p", `${((el.value - f.min) / (f.max - f.min)) * 100}%`);
        paint();
        el.addEventListener("input", () => {
          s[f.key] = Number(el.value);
          row.querySelector("output").textContent = `${el.value} ${f.unit}`;
          paint();
          markCustom();
          update();
        });
      }
      root.append(row);
    });
  }

  function renderColors() {
    const root = $("colors");
    root.textContent = "";
    COLORS.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.setAttribute("aria-label", c.name);
      b.setAttribute("aria-pressed", String(state[current].color === c.id));
      b.style.setProperty("--a", c.main);
      b.style.setProperty("--b", c.sub);
      b.addEventListener("click", () => {
        state[current].color = c.id;
        root.querySelectorAll(".swatch").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        $("color-name").textContent = c.name;
        update();
      });
      root.append(b);
    });
    const activeColor = COLORS.find((c) => c.id === state[current].color) || COLORS[0];
    $("color-name").textContent = activeColor.name;
  }

  function select(id, focus) {
    current = id;
    const p = PRODUCTS[id];
    tabs.forEach((t) => {
      const on = t.dataset.product === id;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      if (on) {
        $("demo-panel").setAttribute("aria-labelledby", t.id);
        if (focus) t.focus();
      }
    });
    $("product-note").textContent = p.note;
    $("text-label").textContent = p.text.label;
    $("goods-label").textContent = p.goodsLabel;
    input.maxLength = p.text.max;
    input.value = state[id].text;
    if (viewer) Object.assign(viewer.view, p.view);
    setPlaying(false);
    progress = 1;
    renderPrompts();
    renderFields();
    renderColors();
    update();
  }

  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t.dataset.product));
    t.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      select(tabs[(i + d + tabs.length) % tabs.length].dataset.product, true);
    });
  });
  input.addEventListener("input", () => {
    state[current].text = input.value;
    markCustom();
    update();
  });
  goodsBox.addEventListener("change", update);
  range.addEventListener("input", () => {
    setPlaying(false);
    setProgress(Number(range.value) / 100);
  });
  play.addEventListener("click", () => {
    if (!playing && progress >= 1) setProgress(0);
    setPlaying(!playing);
  });

  if (viewer) {
    enableRotate(canvas, viewer, draw);
    whileVisible(canvas, (dt) => {
      if (!playing) return;
      setProgress(progress + dt / (still.matches ? 3 : 9));
      if (progress >= 1) setPlaying(false);
    });
    new ResizeObserver(draw).observe(canvas);
  }
  select("stand");
  if (document.fonts && document.fonts.load) {
    document.fonts.load('600 40px "Noto Sans JP"', "あDESK HOME").then(update, () => {});
  }
}
