/**
 * フッターのピクセルアニメーション「机の上の1日」。
 * 3Dプリンターがミニ舞台を印刷し、手がアクスタを立て、夜になると小さな公演が始まる。
 * 描画はすべて時刻 t(秒) の純関数なので、任意の時点を再現できる。
 * 壁の上端色 NIGHT (#0a1230) をフッター背景と同色にして継ぎ目なくつなぐ。
 */

const H = 120;
const DESK = 98; // 机の天板の上端
const NIGHT = "#0a1230";

/** 画面での秒数 / 時刻（分） / していること */
const DAY = [
  { sec: 3, from: 780, act: "ready", label: "名前と寸法を入力" },
  { sec: 18, from: 795, act: "print", label: "ミニ舞台を印刷" },
  { sec: 6, from: 1000, act: "move", label: "机に飾る" },
  { sec: 5, from: 1020, act: "stand", label: "アクスタを立てる" },
  { sec: 5, from: 1050, act: "wear", label: "ぬいにヘッドホン" },
  { sec: 3, from: 1110, act: "dusk", label: "日が暮れる" },
  { sec: 18, from: 1140, act: "show", label: "机の上で開演", kind: "show" },
  { sec: 6, from: 1290, act: "sleep", label: "おやすみ" },
];
const DAY_END = 1440;
export const LOOP = DAY.reduce((sum, s) => sum + s.sec, 0);
const startOf = (act) => DAY.slice(0, DAY.findIndex((s) => s.act === act)).reduce((sum, s) => sum + s.sec, 0);
const T = Object.fromEntries(DAY.map((s) => [s.act, startOf(s.act)]));

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const ease = (p) => p * p * (3 - 2 * p);
const mix = (a, b, p) => a + (b - a) * p;
const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function momentAt(rawT) {
  const t = ((rawT % LOOP) + LOOP) % LOOP;
  let start = 0;
  let i = 0;
  while (t >= start + DAY[i].sec) {
    start += DAY[i].sec;
    i += 1;
  }
  const step = DAY[i];
  const next = DAY[i + 1];
  const p = (t - start) / step.sec;
  return { t, p, act: step.act, label: step.label, kind: step.kind || "", min: mix(step.from, next ? next.from : DAY_END, p) };
}

export function clockText(min) {
  const m = Math.floor(min / 10) * 10;
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

const C = { blue: "#4d74ee", blueD: "#3355c4", blueL: "#7f9bf7", pink: "#ff8db0", pinkD: "#dd668c", bulb: "#fff2c4" };

/** ミニ舞台 56x46。下から rows 行だけ描くと、印刷の途中になる。 */
const SW = 56;
const SH = 46;
function stagePixel(x, y) {
  // y=0 が一番下
  if (y < 9) {
    if (y >= 2 && y <= 6 && x >= 12 && x < 44 && (x - 12) % 5 < 3 && !((y === 4) && (x - 12) % 10 < 5)) return "#ffffff";
    return y === 0 ? C.pinkD : C.pink;
  }
  if (y < 11) return y === 10 ? C.blueL : C.blue;
  if (y >= SH - 7) {
    if (y === SH - 4 && x % 6 === 2) return "bulb";
    return y === SH - 7 ? C.pinkD : C.pink;
  }
  if (x < 4 || x >= SW - 4) return x === 3 || x === SW - 1 ? C.pinkD : C.pink;
  if (y < 15 && x >= 14 && x < SW - 14) return y === 14 ? "#ffb4ca" : C.pink;
  return (y >> 1) % 2 ? C.blue : C.blueD;
}

export function createScene(canvas) {
  const g = canvas.getContext("2d");
  let W = 0;
  let at = {};
  let light = 1;
  const wall = document.createElement("canvas");
  let wallKey = "";

  const px = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const lit = (hex, k = light) => {
    const night = rgb("#0c1438");
    return `rgb(${rgb(hex).map((v, n) => Math.round(mix(night[n], v, k))).join(",")})`;
  };

  function resize() {
    const cssW = canvas.clientWidth || 960;
    const cssH = canvas.clientHeight || 360;
    const scale = Math.max(2, Math.round(cssH / H));
    W = Math.max(150, Math.round(cssW / scale));
    canvas.width = W;
    canvas.height = H;
    wallKey = "";
    const desk = Math.min(W, 340);
    const left = Math.round((W - desk) / 2);
    at = {
      left,
      right: left + desk,
      printer: left + Math.round(mix(3, 34, ramp(desk, 180, 340))),
      stage: left + Math.round(mix(desk * 0.36, desk * 0.4, ramp(desk, 180, 340))),
      plush: left + Math.round(desk * mix(0.8, 0.72, ramp(desk, 180, 340))),
      tv: left + Math.round(desk * 0.86),
      wide: desk > 270,
    };
  }

  function lightAt(m) {
    const t = m.t;
    if (t < T.ready + 2) return mix(0.25, 1, ease(ramp(t, 0, 2)));
    if (t < T.dusk) return mix(1, 0.86, ramp(t, T.move, T.dusk));
    return mix(0.86, 0.3, ease(ramp(t, T.dusk, T.show)));
  }

  function drawWall(m) {
    const key = `${W}:${Math.round(light * 40)}`;
    if (key !== wallKey) {
      wallKey = key;
      wall.width = W;
      wall.height = H;
      const b = wall.getContext("2d");
      const img = b.createImageData(W, H);
      const top = rgb(NIGHT);
      const midC = rgb("#33508f");
      const low = rgb("#e9c9a4");
      const N = rgb("#141c48");
      const BANDS = 10;
      const bands = Array.from({ length: BANDS + 1 }, (_, i) => {
        const p = i / BANDS;
        const day = top.map((v, n) => (p < 0.55 ? mix(v, midC[n], p / 0.55) : mix(midC[n], low[n], (p - 0.55) / 0.45)));
        const dark = top.map((v, n) => mix(v, N[n], p));
        return day.map((v, n) => mix(dark[n], v, clamp((light - 0.28) / 0.72)));
      });
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const v = clamp((y - 4) / (DESK - 4)) * BANDS;
          const i = Math.floor(v);
          const c = bands[Math.min(BANDS, i + (v - i > bayer(x, y) ? 1 : 0))];
          const k = (y * W + x) * 4;
          img.data[k] = c[0];
          img.data[k + 1] = c[1];
          img.data[k + 2] = c[2];
          img.data[k + 3] = 255;
        }
      }
      b.putImageData(img, 0, 0);
    }
    g.drawImage(wall, 0, 0);

    // 窓。外の空が時刻で変わる
    const wx = at.right - (at.wide ? 78 : 50);
    const ww = at.wide ? 58 : 42;
    const wy = at.wide ? 0 : -8; // 狭い画面では、ぬいに重ならないよう上げる
    g.save();
    g.translate(0, wy);
    const night = ramp(m.min, 1080, 1150) * (1 - ramp(m.t, 0, 2) * Number(m.t < 2));
    px(wx - 2, 26, ww + 4, 36, lit("#f4f1ea"));
    const sky = [["#7db8f0", "#101a4c"], ["#a9d3f4", "#17235c"], ["#f3d2a6", "#22306e"]];
    sky.forEach(([d, n], i) => {
      const a = rgb(d);
      const b = rgb(n);
      const dawn = m.t < 2 ? 1 - m.t / 2 : night;
      px(wx, 28 + i * 11, ww, i === 2 ? 10 : 11, `rgb(${a.map((v, k) => Math.round(mix(v, b[k], dawn))).join(",")})`);
    });
    if (night > 0.5) {
      for (let i = 0; i < 9; i++) if (Math.sin(m.t * 2 + i * 2.3) > -0.4) px(wx + 2 + rnd(i) * (ww - 4), 30 + rnd(i + 9) * 18, 1, 1, "#e6f0ff");
      px(wx + ww - 14, 32, 5, 5, "#f6f0d6");
      px(wx + ww - 15, 31, 4, 4, "#101a4c");
    }
    for (let i = 0; i < 7; i++) {
      const bw = ww / 7;
      const bh = 4 + Math.floor(rnd(i + 30) * 9);
      px(wx + i * bw, 60 - bh, bw, bh, lit("#5d7bb0", clamp(1 - night * 0.55)));
      if (night > 0.4 && rnd(i + 50) > 0.35) px(wx + i * bw + 2, 62 - bh, 1, 1, "#ffe39a");
    }
    px(wx + ww / 2 - 1, 28, 2, 32, lit("#f4f1ea"));
    px(wx - 4, 62, ww + 8, 2, lit("#d9d3c6"));
    g.restore();

    // 壁のポスター（図形だけ）
    if (at.wide) {
      const x = at.left + 10;
      px(x, 26, 20, 28, lit("#f7f6fa"));
      px(x + 1, 27, 18, 26, lit("#cf5f8b"));
      for (let i = 0; i < 4; i++) px(x + 4 + i * 3, 46 - i * 5, 3, 7 + i * 5, lit(i % 2 ? "#ffd3e0" : "#ffb0c8"));
    }
  }

  function drawDesk() {
    px(0, DESK, W, 1, lit("#f3d9b4"));
    px(0, DESK + 1, W, 4, lit("#cf9f6d"));
    px(0, DESK + 5, W, 2, lit("#8f6440"));
    px(0, DESK + 7, W, H - DESK - 7, NIGHT);
    for (let x = 0; x < W; x++) if (bayer(x, 2) > 0.55) px(x, DESK + 7, 1, 1, lit("#8f6440"));
    // 机の両脇。広い画面では本と植木が増える
    for (let i = 0, x = at.left - 16; x > -10; i++) {
      const h = 14 + Math.floor(rnd(i + 3) * 10);
      const w = 4 + Math.floor(rnd(i + 13) * 3);
      if (i % 9 === 8) {
        drawPlant(x - 6, DESK);
        x -= 24;
      } else {
        px(x, DESK - h, w, h, lit(["#5b76c9", "#cf5f8b", "#e0b04f", "#4f9c86", "#e8e4da"][i % 5]));
        px(x, DESK - h + 3, w, 1, lit("#f7f6fa"));
        x -= w + (i % 9 === 7 ? 10 : 0);
      }
    }
    for (let i = 0, x = at.right + 12; x < W + 10; i++, x += 46) {
      if (i % 2) drawPlant(x, DESK);
      else {
        for (let k = 0; k < 4; k++) px(x - 10 + k, DESK - 3 - k * 3, 22 - (k % 2) * 3, 3, lit(["#5b76c9", "#e8e4da", "#cf5f8b", "#4f9c86"][k]));
      }
    }
  }

  function drawPlant(x, y) {
    px(x - 5, y - 8, 11, 8, lit("#e8e4da"));
    px(x - 6, y - 9, 13, 2, lit("#cfc9bb"));
    for (let i = 0; i < 7; i++) {
      const a = -1.35 + i * 0.45;
      for (let k = 0; k < 11; k++) px(x + Math.sin(a) * k, y - 9 - Math.cos(a) * k * 1.1, 2, 2, lit(i % 2 ? "#3f8f63" : "#58ad79"));
    }
  }

  /** 舞台を下から rows 行ぶん描く。x は左端、y は底。 */
  function drawStage(x, y, rows, glow, t) {
    const k = glow ? 1 : light;
    for (let r = 0; r < Math.min(SH, rows); r++) {
      let run = 0;
      while (run < SW) {
        const c = stagePixel(run, r);
        let end = run + 1;
        while (end < SW && stagePixel(end, r) === c) end++;
        const color = c === "bulb" ? (glow && (Math.floor(t * 4) + Math.floor(run / 6)) % 2 ? "#ffffff" : C.bulb) : c;
        px(x + run, y - 1 - r, end - run, 1, lit(color, c === "bulb" && glow ? 1 : k * (glow ? 0.92 : 1)));
        run = end;
      }
    }
  }

  function drawPrinter(m) {
    const x = at.printer;
    const w = 66;
    const printing = m.act === "print";
    const p = printing ? m.p : 0;
    const rows = printing ? Math.floor(p * SH) : m.t >= T.print && m.t < T.move + 2 ? SH : 0;
    const bed = DESK - 7;
    // 台と柱
    px(x, DESK - 5, w, 5, lit("#3b4260"));
    px(x + 4, DESK - 4, 7, 2, printing ? "#7dffb0" : lit("#8c96bb"));
    px(x + 3, bed, w - 6, 2, lit("#8c96bb"));
    px(x, DESK - 66, 3, 62, lit("#525b80"));
    px(x + w - 3, DESK - 66, 3, 62, lit("#525b80"));
    px(x, DESK - 68, w, 3, lit("#6b75a0"));
    // フィラメント
    const spin = printing ? m.t * 3 : 0;
    const sx = x + w - 14;
    for (let yy = -6; yy <= 6; yy++) {
      const half = Math.floor(Math.sqrt(40 - yy * yy));
      px(sx - half, DESK - 76 + yy, half * 2 + 1, 1, lit(C.pink));
    }
    px(sx - 1, DESK - 77, 3, 3, lit("#f7f6fa"));
    px(sx + Math.cos(spin) * 4, DESK - 76 + Math.sin(spin) * 4, 1, 1, lit("#f7f6fa"));
    if (rows) drawStage(x + 5, bed, rows, false, m.t);
    // ノズル
    const top = bed - rows;
    const nx = printing ? x + 6 + (0.5 + 0.5 * Math.sin(m.t * 7)) * (w - 14) : x + w - 12;
    const ny = printing ? top : DESK - 58;
    px(x + 2, ny - 9, w - 4, 2, lit("#8c96bb"));
    px(nx - 3, ny - 11, 7, 7, lit("#e8ecf8"));
    px(nx - 1, ny - 4, 3, 2, lit("#c9a35a"));
    px(nx, ny - 2, 1, 2, "#fff2c4");
  }

  /** 上から来る手。指先が (x, y)。 */
  function drawHand(x, y) {
    const skin = lit("#f2c39d");
    const shade = lit("#d9a37c");
    const sleeve = lit("#f7f6fa");
    px(x - 5, y - 14, 11, 9, skin);
    for (let i = 0; i < 4; i++) px(x - 5 + i * 3, y - 6, 2, i === 0 || i === 3 ? 4 : 6, skin);
    px(x - 3, y - 8, 1, 4, shade);
    px(x + 3, y - 8, 1, 4, shade);
    px(x - 7, y - 11, 3, 6, skin);
    px(x - 5, y - 20, 11, 6, skin);
    px(x - 7, -2, 15, y - 17, sleeve);
    px(x - 7, y - 21, 15, 2, lit("#c7cbe0"));
  }

  function drawAcrylic(x, y, t, showing) {
    const bob = showing && Math.sin(t * 7) > 0 ? 1 : 0;
    const k = showing ? 1 : light;
    px(x - 6, y - 1, 13, 1, lit("#cfe6ff", k));
    px(x - 5, y - 21 - bob, 11, 20, lit("#cfe6ff", k * 0.95));
    px(x - 4, y - 22 - bob, 9, 1, lit("#e9f4ff", k));
    // 絵は星の印だけ
    [[0, 1], [0, 1], [3, 7], [2, 5], [1, 3], [1, 3], [-2, 2]].forEach(([half, w], i) => {
      const yy = y - 16 - bob + i;
      if (half < 0) [-2, 1].forEach((d) => px(x + d, yy, 2, 1, lit("#cf1f5c", k)));
      else px(x - half, yy, w, 1, lit("#cf1f5c", k));
    });
  }

  function drawPlush(m) {
    const x = at.plush;
    const showing = m.act === "show";
    const sway = showing ? Math.round(Math.sin(m.t * 3.5)) : 0;
    const k = showing ? 0.72 : light;
    const fur = lit("#e3c9ab", k);
    const soft = lit("#fbf1e4", k);
    const y = DESK;
    px(x - 8, y - 14, 17, 12, fur);
    px(x - 4, y - 12, 9, 9, soft);
    px(x - 11, y - 5, 8, 5, fur);
    px(x + 4, y - 5, 8, 5, fur);
    px(x - 10 , y - 3, 4, 2, soft);
    px(x + 7, y - 3, 4, 2, soft);
    const hx = x + sway;
    px(hx - 11, y - 34, 6, 6, fur);
    px(hx + 6, y - 34, 6, 6, fur);
    px(hx - 9, y - 32, 3, 3, soft);
    px(hx + 7, y - 32, 3, 3, soft);
    px(hx - 10, y - 30, 21, 14, fur);
    px(hx - 9, y - 32, 19, 18, fur);
    const closed = m.act === "sleep" || (m.t * 0.7) % 3 < 0.15;
    px(hx - 5, y - 23, 2, closed ? 1 : 2, lit("#3a2e2a", Math.max(k, 0.6)));
    px(hx + 4, y - 23, 2, closed ? 1 : 2, lit("#3a2e2a", Math.max(k, 0.6)));
    px(hx - 3, y - 21, 7, 4, soft);
    px(hx - 1, y - 21, 3, 1, lit("#3a2e2a", Math.max(k, 0.6)));
    // 腕と、開演中のペンライト
    const wave = showing ? Math.sin(m.t * 5) : 0;
    if (showing) {
      const lx = x - 13 + Math.round(wave * 3);
      for (let i = 0; i < 6; i++) px(mix(x - 10, lx, i / 5), y - 11 - i, 4, 3, fur);
      for (let i = 0; i < 8; i++) px(lx + 1 + Math.round((wave * i) / 3), y - 18 - i, 2, 1, i > 5 ? "#ffffff" : "#ff8db0");
    } else {
      px(x - 11, y - 13, 4, 7, fur);
    }
    px(x + 8, y - 13, 4, 7, fur);
    // ヘッドホン
    const on = m.t >= T.wear ? ease(ramp(m.t, T.wear + 0.4, T.wear + 2.4)) : 0;
    if (m.t >= T.wear) {
      const drop = Math.round((1 - on) * -64);
      const c = lit(C.blue, k);
      const cl = lit(C.pink, k);
      px(hx - 8, y - 35 + drop, 17, 2, c);
      px(hx - 11, y - 33 + drop, 3, 4, c);
      px(hx + 9, y - 33 + drop, 3, 4, c);
      px(hx - 13, y - 29 + drop, 4, 8, cl);
      px(hx + 10, y - 29 + drop, 4, 8, cl);
      px(hx - 13, y - 29 + drop, 1, 8, c);
      px(hx + 13, y - 29 + drop, 1, 8, c);
      const leave = ease(ramp(m.t, T.wear + 2.6, T.wear + 4.6));
      if (leave < 1) drawHand(hx, y - 34 + drop - leave * 90);
    }
  }

  function drawTv(m) {
    if (!at.wide) return;
    const x = at.tv;
    const k = Math.max(light, m.act === "show" ? 0.6 : light);
    const y = DESK;
    px(x - 11, y - 3, 3, 3, lit(C.pink, k));
    px(x + 9, y - 3, 3, 3, lit(C.pink, k));
    px(x - 14, y - 32, 29, 29, lit("#f7f6fa", k));
    px(x - 10, y - 29, 17, 20, lit("#dfe3ee", k));
    px(x - 9, y - 28, 15, 13, lit("#a9c7ff", Math.max(k, 0.8)));
    px(x - 9, y - 20, 15, 5, lit("#f6a9c1", Math.max(k, 0.8)));
    px(x + 10, y - 27, 2, 2, lit(C.pinkD, k));
    px(x + 10, y - 22, 2, 2, lit(C.pinkD, k));
    for (let i = 0; i < 8; i++) {
      px(x - 1 - i * 0.7, y - 33 - i, 1, 1, lit("#c7cbe0", k));
      px(x + 1 + i * 0.7, y - 33 - i, 1, 1, lit("#c7cbe0", k));
    }
  }

  function drawShow(m, x) {
    const on = m.act === "show" ? ease(ramp(m.p, 0, 0.06)) * (1 - ease(ramp(m.p, 0.93, 1))) : 0;
    if (on <= 0) return;
    const base = DESK - 11;
    const beams = [
      [x + 10, "255,141,176"],
      [x + SW / 2, "255,242,196"],
      [x + SW - 10, "127,170,255"],
    ];
    beams.forEach(([bx, c], i) => {
      const swing = Math.sin(m.t * 1.6 + i * 2) * 11;
      for (let k = 0; k < 28; k++) {
        const p = k / 28;
        const w = 3 + p * 13;
        const cx = mix(bx, x + SW / 2 + swing, p);
        const from = clamp(cx - w / 2, x + 4, x + SW - 4);
        const to = clamp(cx + w / 2, x + 4, x + SW - 4);
        px(from, base - 28 + k, to - from, 1, `rgba(${c},${(0.3 * on * (1 - p * 0.4)).toFixed(2)})`);
      }
    });
    // 舞台からもれる光と、舞い上がる音符と紙吹雪
    for (let i = 0; i < 18; i++) {
      const f = (m.t * (0.13 + rnd(i) * 0.12) + rnd(i + 5)) % 1;
      const cx = x + SW / 2 + (rnd(i + 11) - 0.5) * 110 + Math.sin(m.t * 2 + i) * 4;
      const cy = 24 + f * (DESK - 28);
      px(cx, cy, 1 + (i % 2), 1, `rgba(${["255,141,176", "255,242,196", "143,180,255", "255,255,255"][i % 4]},${(on * Math.sin(f * Math.PI)).toFixed(2)})`);
    }
    for (let i = 0; i < 4; i++) {
      const f = (m.t * 0.22 + i / 4) % 1;
      const nx = x + (i % 2 ? SW + 6 : -10) + Math.sin(f * 8 + i) * 4;
      const ny = DESK - 44 - f * 34;
      const a = `rgba(255,255,255,${(on * Math.sin(f * Math.PI)).toFixed(2)})`;
      px(nx, ny, 1, 6, a);
      px(nx - 2, ny + 5, 3, 2, a);
      px(nx + 1, ny, 2, 1, a);
    }
    for (let k = 0; k < 5; k++) px(x - 6 - k * 3, DESK, SW + 12 + k * 6, 1, `rgba(255,214,160,${(0.1 * on).toFixed(2)})`);
  }

  function render(rawT) {
    if (!W) resize();
    const m = momentAt(rawT);
    light = lightAt(m);
    drawWall(m);
    drawDesk();
    drawPrinter(m);
    drawTv(m);

    // 舞台を印刷機から机の中央へ運ぶ
    const from = [at.printer + 5, DESK - 7];
    const to = [at.stage, DESK];
    let sx = to[0];
    const placed = m.t >= T.move + 2;
    if (placed) {
      const p = ease(ramp(m.t, T.move + 2, T.move + 4.6));
      sx = Math.round(mix(from[0], to[0], p));
      const lift = Math.sin(p * Math.PI) * 14;
      const sy = Math.round(mix(from[1], to[1], p) - lift);
      drawStage(sx, sy, SH, m.act === "show", m.t);
      const leave = ease(ramp(m.t, T.move + 4.7, T.move + 6));
      if (m.t < T.move + 6) drawHand(sx + SW / 2, sy - SH + 4 - leave * 90);
    } else if (m.act === "move") {
      const come = ease(ramp(m.t, T.move, T.move + 1.8));
      drawHand(from[0] + SW / 2, from[1] - SH + 4 - (1 - come) * 90);
    }
    drawShow(m, sx);
    if (m.t >= T.stand) {
      const p = ease(ramp(m.t, T.stand + 0.2, T.stand + 2.4));
      const y = DESK - 11 - Math.round((1 - p) * 70);
      drawAcrylic(sx + SW / 2, y, m.t, m.act === "show");
      const leave = ease(ramp(m.t, T.stand + 2.6, T.stand + 4.6));
      if (leave < 1) drawHand(sx + SW / 2, y - 18 - leave * 90);
    }
    drawPlush(m);

    // 朝にいったん暗くなり、机が片づいた状態から始まる
    const fade = Math.max(ramp(m.t, LOOP - 1.6, LOOP), 1 - ramp(m.t, 0, 1.4));
    if (fade > 0) px(0, 0, W, H, `rgba(10,18,48,${fade.toFixed(2)})`);
    return m;
  }

  return { resize, render };
}

/**
 * フッターのキャンバスと、時刻の表示を初期化する。
 * 画面内にある間だけ 15fps で描き、prefers-reduced-motion では開演中の1コマを静止表示する。
 */
export function initDeskFooter() {
  const canvas = document.getElementById("desk-scene");
  const clock = document.getElementById("day-clock");
  const label = document.getElementById("day-label");
  if (!canvas) return;

  const FRAME = 1000 / 15;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scene = createScene(canvas);
  let t = T.print + 9; // 印刷の途中から始める
  let last = 0;
  let raf = 0;
  let visible = false;

  const draw = () => {
    const m = scene.render(t);
    if (clock) clock.textContent = clockText(m.min);
    if (label && label.textContent !== m.label) {
      label.textContent = m.label;
      label.classList.toggle("is-proposed", m.kind === "show");
    }
  };
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = now - last;
    if (dt < FRAME - 2) return;
    last = now;
    t += Math.min(dt, 200) / 1000;
    draw();
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    if (still.matches) t = T.show + 6;
    draw();
    if (visible && !still.matches) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => {
      visible = Boolean(entry && entry.isIntersecting);
      sync();
    }).observe(canvas);
  } else {
    visible = true;
    sync();
  }
  still.addEventListener("change", sync);
  let width = canvas.clientWidth;
  new ResizeObserver(() => {
    if (canvas.clientWidth === width) return;
    width = canvas.clientWidth;
    scene.resize();
    draw();
  }).observe(canvas);
}
