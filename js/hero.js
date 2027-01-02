import { createViewer } from "./model3d.js?v=20261231-2";
import { PRODUCTS, COLORS, LAYER, drawText } from "./products.js?v=20270102-11";
import { enableRotate, still, whileVisible } from "./viewer-ui.js?v=20261231-2";

const HOLD_SEC = 5;
const PREVIEW = "design"; // 作った形の確認
const CAMERA = "camera"; // 本体の中

/**
 * 場面ごとの「頼んだこと」と、AIの応答・本体操作。
 * step: { title, detail, reply, sec, status, screen, telemetry, print?, stuck?, you?, preheat? }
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
      {
        title: "3Dデータを作成",
        detail: `${size}・名前入り`,
        reply: "幅145mm・名前入りで設計しました。設定を合わせて印刷を始めます。",
        sec: 1.8,
        status: "設計中",
        screen: PREVIEW,
        telemetry: () => `設計サイズ ${size}`,
      },
      {
        title: "印刷の設定を決定",
        detail: `PLA・1層 ${LAYER} mm・支えなし`,
        reply: "PLA素材に合わせて最適な厚みと速度を設定しました。",
        sec: 1.8,
        status: "設定完了",
        screen: PREVIEW,
        telemetry: () => `PLA ・ 1層 ${LAYER} mm ・ サポートなし`,
      },
      {
        title: "本体を準備",
        detail: "台の水平を補正して予熱",
        reply: "本体の水平を合わせて予熱しています。準備ができ次第、印刷を始めます。",
        sec: 2.2,
        status: "予熱中",
        screen: CAMERA,
        preheat: true,
        telemetry: (p) => {
          const noz = Math.round(145 + p * 70);
          const bed = Math.round(38 + p * 22);
          return `ノズル ${noz} / 215 °C ・ 台 ${bed} / 60 °C`;
        },
      },
      {
        title: "印刷して見守る",
        detail: "カメラで確認中（異常なし）",
        reply: "印刷中です。カメラで見守っているので、このままお待ちください。",
        sec: 7,
        status: "印刷中",
        screen: CAMERA,
        print: true,
        telemetry: (_, layer, totalLayers) => `ノズル 215 °C ・ 台 60 °C ・ ${layer}/${totalLayers}層`,
      },
      {
        title: "完了を知らせる",
        detail: "「冷めたら取り出してください」",
        reply: "印刷が終わりました。冷めたら取り出してください。",
        sec: 0.8,
        status: "完了",
        screen: CAMERA,
        telemetry: () => "ノズル 38 °C ・ 台 32 °C ・ 完了",
      },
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
      {
        title: "状態を確認",
        detail: "カメラと記録から1層目の浮きを検知",
        reply: "カメラと記録を確認しました。1層目の端が少し浮いています。",
        sec: 2.0,
        status: "停止中",
        screen: CAMERA,
        stuck: true,
        telemetry: () => "ノズル 215 °C ・ 台 55 °C ・ 1層目の浮きを検知",
      },
      {
        title: "原因を判断",
        detail: "台への定着が足りないようです",
        reply: "台への定着が足りないようです。温度と1層目の速度を調整します。",
        sec: 1.8,
        status: "原因を特定",
        screen: CAMERA,
        stuck: true,
        telemetry: () => "原因: 初期層の定着不足 ・ 補正プランを作成",
      },
      {
        title: "設定を直す",
        detail: "台 55→60 °C・1層目を低速に変更",
        reply: "台の温度を60 °Cに上げ、1層目をゆっくり塗る設定で予熱しています。",
        sec: 2.0,
        status: "予熱中",
        screen: CAMERA,
        preheat: true,
        telemetry: (p) => {
          const bed = Math.round(55 + p * 5);
          return `ノズル 215 °C ・ 台 ${bed} / 60 °C ・ 1層目 50%速`;
        },
      },
      {
        title: "もう一度印刷",
        detail: "1層目の定着を確認して続行",
        reply: "1層目がしっかり定着しました。このまま最後まで印刷を続けます。",
        sec: 7,
        status: "印刷中",
        screen: CAMERA,
        print: true,
        telemetry: (_, layer, totalLayers) => `ノズル 215 °C ・ 台 60 °C ・ ${layer}/${totalLayers}層`,
      },
      {
        title: "完了を知らせる",
        detail: "「今度は最後まで印刷できました」",
        reply: "今度は最後まで綺麗に印刷できました。",
        sec: 0.8,
        status: "完了",
        screen: CAMERA,
        telemetry: () => "ノズル 38 °C ・ 台 32 °C ・ 完了",
      },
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
      {
        title: "ノズルを温める",
        detail: "今の材料が抜ける温度まで加熱",
        reply: "大丈夫です。まずノズルを温めて古い材料を自動で抜きますね。",
        sec: 1.8,
        status: "予熱中",
        screen: PREVIEW,
        telemetry: (p) => `ノズル ${Math.round(130 + p * 85)} / 215 °C ・ 交換準備中`,
      },
      {
        title: "古い材料を送り出す",
        detail: "本体が自動で排出",
        reply: "古い材料を自動で排出しています。もうすぐ差し込めます。",
        sec: 1.8,
        status: "交換中",
        screen: PREVIEW,
        telemetry: () => "ノズル 215 °C ・ 旧フィラメント排出中",
      },
      {
        title: "あなたの番です",
        detail: "青の材料を奥まで差し込んでください",
        reply: "準備できました。青の材料を奥まで差し込んでください。",
        sec: 2.8,
        status: "手作業を待機",
        screen: PREVIEW,
        you: true,
        telemetry: () => "挿入口を開放中 ・ 青の材料を待機",
      },
      {
        title: "色が切り替わるまで流す",
        detail: "前の色が混ざらないよう排出",
        reply: "確認できました。色が完全に青へ切り替わるまで少し流します。",
        sec: 1.8,
        status: "交換中",
        screen: PREVIEW,
        telemetry: () => "ノズル 215 °C ・ 色切替パージ中",
      },
      {
        title: "印刷して見守る",
        detail: "青で印刷中（異常なし）",
        reply: "色の切り替えが終わりました。青で印刷を進めています。",
        sec: 7,
        status: "印刷中",
        screen: CAMERA,
        print: true,
        telemetry: (_, layer, totalLayers) => `ノズル 215 °C ・ 台 60 °C ・ ${layer}/${totalLayers}層`,
      },
    ],
  },
];

/** ヒーローの操作イメージ。会話と連動しながら、AIが本体を順に操作する様子を再生する。 */
export function initHero() {
  const $ = (id) => document.getElementById(id);
  const root = $("demo");
  const canvas = $("demo-canvas");
  const stage = $("demo-stage");
  const log = $("demo-log");
  const replyEl = $("demo-reply");
  const telemetryEl = $("demo-telemetry");
  const replayBtn = $("demo-replay");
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
  let stepStarts = [];
  let rows = [];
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
    stepStarts = [];
    let acc = 0;
    for (const s of steps) {
      stepStarts.push(acc);
      acc += s.sec;
    }
    total = acc;

    rows = steps.map((step, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "demo-step-btn";
      const b = document.createElement("b");
      const span = document.createElement("span");
      b.textContent = step.title;
      span.textContent = step.detail;
      btn.append(b, span);
      btn.addEventListener("click", () => {
        picked = true;
        t = stepStarts[i] + 0.01;
        draw();
      });
      li.append(btn);
      li.classList.toggle("is-you", Boolean(step.you));
      return li;
    });
    log.replaceChildren(...rows);
    $("demo-prompt").textContent = scene.prompt;
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.demo === scene.id)));

    t = still.matches ? total : 0;
    shownModel = -1;
    draw();
  }

  function draw() {
    if (!steps.length) return;
    const finished = still.matches || t >= total;
    let current = 0;
    while (current < steps.length - 1 && t >= stepStarts[current] + steps[current].sec) current++;
    if (finished) current = steps.length - 1;

    rows.forEach((li, i) => {
      li.classList.toggle("is-pending", i > current);
      li.classList.toggle("is-active", !finished && i === current);
    });

    const step = steps[current];
    const stepProgress = finished ? 1 : Math.min(1, Math.max(0, (t - stepStarts[current]) / step.sec));
    const printAt = steps.findIndex((s) => s.print);
    let ratio = 0; // 本体の中に積み上がった割合
    if (finished || current > printAt) ratio = 1;
    else if (current === printAt) ratio = stepProgress;
    const percent = Math.round(ratio * 100);
    const currentLayer = Math.max(1, Math.round(ratio * layers));
    const printing = !finished && Boolean(step.print);
    const isCamera = step.screen === CAMERA;

    if (replyEl) {
      replyEl.textContent = step.reply;
      replyEl.classList.toggle("is-you", Boolean(step.you) && !finished);
    }
    if (stage) stage.classList.toggle("is-camera", isCamera);
    $("demo-view").textContent = !isCamera ? "設計プレビュー" : "本体カメラ";
    $("demo-status").textContent = finished ? "完了" : printing ? `印刷中 ${percent}%` : step.status;
    if (telemetryEl) telemetryEl.textContent = step.telemetry(stepProgress, currentLayer, layers);
    $("demo-progress").style.width = `${percent}%`;

    if (!viewer) return;
    const which = Number(finished || step.status === "完了"); // 完成後は、使っている様子の小物を添える
    if (shownModel !== which) {
      shownModel = which;
      viewer.setModel(models[which], textCanvas);
    }
    models[0].mesh.full = models[1].mesh.full;

    // 空ステージをなくす：予熱中は造形ガイドとして半透明表示、印刷中も1層目から表示
    if (!isCamera || finished) {
      viewer.view.clip = 1;
      canvas.style.opacity = "1";
    } else if (step.stuck) {
      viewer.view.clip = 0.14;
      canvas.style.opacity = "1";
    } else if (step.preheat) {
      viewer.view.clip = 1;
      canvas.style.opacity = "0.34";
    } else {
      viewer.view.clip = Math.max(0.05, ratio);
      canvas.style.opacity = "1";
    }
    viewer.render();
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      picked = true;
      loadScene(SCENES.findIndex((s) => s.id === btn.dataset.demo));
    });
  });

  if (replayBtn) {
    replayBtn.addEventListener("click", () => {
      t = 0;
      draw();
    });
  }

  if (viewer) enableRotate(canvas, viewer, draw);
  whileVisible(root, (dt) => {
    if (still.matches) return;
    if (t < total) {
      t += dt;
      draw();
      return;
    }
    if (!picked) {
      t += dt;
      if (t >= total + HOLD_SEC) loadScene(index + 1);
    }
  });
  still.addEventListener("change", () => loadScene(index));
  new ResizeObserver(draw).observe(canvas);
  loadScene(0);

  document.fonts?.load?.('600 40px "Noto Sans JP"', "DESK HOME").then(() => loadScene(index), () => {});
}
