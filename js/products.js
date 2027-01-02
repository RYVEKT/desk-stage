/**
 * Easy3DPrint のパラメトリック3Dモデル群。単位はすべて mm。
 * しきい値（文字の高さ・すき間・印刷範囲 180 mm）は構想デモ用の仮の値。
 * footer3d との互換性のため stage / tv / phones もエクスポートを維持する。
 */
import { createMesh, circle, roundRect, GOODS } from "./model3d.js?v=20261231-2";

export const BED = 180; // 小型の家庭用プリンターの印刷範囲（幅・奥行き・高さ）
export const LAYER = 0.2;
export const MIN_TEXT = 4;

export const COLORS = [
  { id: "terracotta", name: "テラコッタと白", main: "#E05A36", sub: "#F4EFE6", ink: "#FFFFFF" },
  { id: "sage", name: "セージと生成り", main: "#4D8B74", sub: "#F4EDD8", ink: "#FFFFFF" },
  { id: "cobalt", name: "コバルトとサンド", main: "#3A63D8", sub: "#F3EFE8", ink: "#FFFFFF" },
  { id: "mustard", name: "マスタードと紺", main: "#E6B33D", sub: "#2A345C", ink: "#FFF4CC" },
  { id: "charcoal", name: "チャコールと白", main: "#2E2C29", sub: "#F1EEE8", ink: "#FFFFFF" },
];

const DARK = "#232220";

/** 文字の縦横比を測り、テクスチャを描く。 */
export function drawText(canvas, text) {
  const g = canvas.getContext("2d");
  canvas.width = 1024;
  canvas.height = 256;
  const font = (px) => `600 ${px}px "Plus Jakarta Sans", "Noto Sans JP", "Hiragino Sans", sans-serif`;
  g.font = font(200);
  const width = Math.max(1, g.measureText(text || " ").width);
  const px = Math.min(200, (200 * 1000) / width);
  const inkW = (width * px) / 200;
  g.clearRect(0, 0, 1024, 256);
  g.font = font(px);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.fillText(text, 512, 132);
  return { ratio: inkW / px, pxRatio: 1024 / px, pyRatio: 256 / px };
}

/** 使える幅と高さに収まる文字の大きさ（mm）。 */
function fitText(text, m, maxW, maxH) {
  if (!text) return 0;
  return Math.min(maxH, maxW / m.ratio);
}

function putText(mesh, face, c, size, m, depth, color) {
  if (size > 0) mesh.text(face, c, m.pxRatio * size, m.pyRatio * size, depth, color);
}

/** 正面向きの星。扇形に分けて押し出す。 */
function star(mesh, x, z, r, y0, y1, style) {
  const p = (t, q) => [x + Math.cos(t) * q, z + Math.sin(t) * q, Math.cos(t), Math.sin(t)];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 5;
    mesh.prism([[x, z, 0, 0], p(a - Math.PI / 5, r * 0.45), p(a, r), p(a + Math.PI / 5, r * 0.45)], "y", y0, y1, style);
  }
}

function acrylic(mesh, x, y, z, h) {
  const w = h * 0.52;
  const glass = { color: "#E4F2FF", alpha: 0.3, kind: GOODS };
  mesh.box(x - w * 0.3, y - 1.5, z, x + w * 0.3, y + 1.5, z + h * 0.08, glass);
  mesh.prism(roundRect(x - w / 2, z + h * 0.06, x + w / 2, z + h, w * 0.32), "y", y - 1.5, y + 1.5, glass);
  star(mesh, x, z + h * 0.56, w * 0.32, y - 0.6, y + 0.6, { color: "#FFE58A", kind: GOODS });
}

// ---------- A. デスク整理：スマホ＆ケーブルスタンド ----------
function buildStand(v, color, text, goods) {
  const mesh = createMesh();
  const W = v.width;
  const D = 84;
  const baseH = 15;
  const backH = 78;
  const slots = v.slots;
  const main = { color: color.main };
  const sub = { color: color.sub };

  // ベース本体（角丸）
  mesh.prism(roundRect(0, 0, W, D, 10), "z", 0, baseH, main);
  // 前面のネームプレート帯
  mesh.box(10, -2.5, 2, W - 10, 0.5, baseH - 2, sub);

  // スマホを載せる背もたれと受けリップ
  const padX = Math.max(12, W * 0.14);
  mesh.prism(roundRect(padX, D - 24, W - padX, D - 8, 6), "z", baseH, backH, main);
  mesh.box(padX + 6, D - 27, baseH + 8, W - padX - 6, D - 24, backH - 10, sub);
  // 手前のスマホ受けリップ（すき間 13 mm）
  mesh.prism(roundRect(padX, D - 44, W - padX, D - 37, 3), "z", baseH, baseH + 9, sub);

  // 手前のケーブルガイド（スロットごとに突起を並べる）
  const guideW = Math.min(W - 24, slots * 16 + 10);
  const gx0 = (W - guideW) / 2;
  const pitch = guideW / slots;
  const slotGap = 6.5;
  for (let i = 0; i <= slots; i++) {
    const cx = gx0 + i * pitch;
    const postW = Math.max(3.6, (pitch - slotGap) * 0.8);
    mesh.box(cx - postW / 2, 10, baseH, cx + postW / 2, 26, baseH + 11, sub);
    mesh.cylinder("y", cx, baseH + 11, postW / 2, 10, 26, sub, 14);
  }

  // 文字（前面プレート）
  const size = fitText(text.value, text.metrics, W - 32, 9.5);
  putText(mesh, "front", [W / 2, -2.5, baseH / 2], size, text.metrics, 1, color.ink === "#FFFFFF" ? DARK : color.ink);

  // 使用イメージ（スマホとケーブル）
  if (goods) {
    const phoneW = Math.min(W - padX * 2 + 12, 74);
    const px0 = (W - phoneW) / 2;
    const body = { color: "#2D3038", kind: GOODS };
    const screen = { color: "#DCE8F7", alpha: 0.72, kind: GOODS };
    mesh.prism(roundRect(px0, baseH + 3, px0 + phoneW, baseH + 118, 9), "y", D - 35, D - 26, body);
    mesh.box(px0 + 4, D - 35.6, baseH + 9, px0 + phoneW - 4, D - 35, baseH + 112, screen);

    const cable = { color: "#E6E2D8", kind: GOODS };
    const tip = { color: "#8C877E", kind: GOODS };
    for (let i = 0; i < slots; i++) {
      const cx = gx0 + (i + 0.5) * pitch;
      mesh.cylinder("y", cx, baseH + 4, 2.3, -10, 24, cable, 12);
      mesh.box(cx - 2.6, 22, baseH + 1.5, cx + 2.6, 30, baseH + 6.5, tip);
    }
  }

  const b = mesh.bounds;
  return {
    mesh,
    axis: "z",
    size,
    parts: 1,
    piece: b.max.map((m, i) => m - b.min[i]),
    gapNote: `スマホ溝 13 mm · ケーブル溝 ${slotGap} mm × ${slots}本`,
  };
}

// ---------- B. 暮らしの小物：名入れキートレイ ----------
function buildTray(v, color, text, goods) {
  const mesh = createMesh();
  const W = v.width;
  const D = v.depth;
  const H = 24;
  const wall = 4.5;
  const main = { color: color.main };
  const sub = { color: color.sub };

  // 底面 + 外周リム（角丸）
  mesh.prism(roundRect(0, 0, W, D, 12), "z", 0, 5, main);
  mesh.band(roundRect(0, 0, W, D, 12), roundRect(wall, wall, W - wall, D - wall, 8), "z", 5, H, main);
  // 上縁のアクセントリング
  mesh.band(roundRect(0.6, 0.6, W - 0.6, D - 0.6, 11.4), roundRect(wall - 0.6, wall - 0.6, W - wall + 0.6, D - wall + 0.6, 8.4), "z", H - 2.5, H + 0.5, sub);

  // 仕切り（オプション）
  if (v.layout === "split") {
    const sx = W * 0.62;
    mesh.box(sx - 1.8, wall, 5, sx + 1.8, D - wall, H - 5, sub);
  } else if (v.layout === "triple") {
    const sx = W * 0.58;
    mesh.box(sx - 1.8, wall, 5, sx + 1.8, D - wall, H - 5, sub);
    mesh.box(sx, D * 0.5 - 1.8, 5, W - wall, D * 0.5 + 1.8, H - 5, sub);
  }

  // 前面ネームプレート
  const plateW = Math.min(W - 28, 96);
  mesh.box((W - plateW) / 2, -2.2, 5, (W + plateW) / 2, 0.5, H - 5, sub);
  const size = fitText(text.value, text.metrics, plateW - 12, 10);
  putText(mesh, "front", [W / 2, -2.2, H / 2], size, text.metrics, 1, color.ink === "#FFFFFF" ? DARK : color.ink);

  // 使用イメージ（鍵と印鑑）
  if (goods) {
    const brass = { color: "#D6B25E", kind: GOODS };
    const ring = { color: "#B8B4AC", kind: GOODS };
    const stamp = { color: "#4A4540", kind: GOODS };
    // 鍵
    mesh.cylinder("z", W * 0.24, D * 0.52, 9, 5.5, 9, brass, 20);
    mesh.box(W * 0.24 + 6, D * 0.52 - 3, 6, W * 0.24 + 34, D * 0.52 + 3, 8.5, brass);
    mesh.box(W * 0.24 + 24, D * 0.52 + 2.5, 6, W * 0.24 + 32, D * 0.52 + 6, 8.5, brass);
    mesh.cylinder("z", W * 0.24 - 11, D * 0.52, 5.5, 6.2, 8.2, ring, 16);
    // 印鑑（右側スペース）
    mesh.cylinder("y", W * 0.78, 12, 6.2, Math.max(wall + 8, D * 0.22), Math.min(D - wall - 8, D * 0.78), stamp, 18);
  }

  const b = mesh.bounds;
  const layoutName = v.layout === "none" ? "仕切りなし" : v.layout === "split" ? "2分割" : "3分割";
  return {
    mesh,
    axis: "z",
    size,
    parts: 1,
    piece: b.max.map((m, i) => m - b.min[i]),
    gapNote: `壁厚 ${wall} mm · ${layoutName}`,
  };
}

// ---------- C. 推し活ユースケース例：拡張式ミニ舞台 ----------
function buildStage(v, color, text, goods) {
  const mesh = createMesh();
  const W = v.width;
  const D = 80;
  const F = 20;
  const H = F + v.figure + 24;
  const parts = Math.ceil(W / BED);
  const gap = parts > 1 ? 1.6 : 0;
  const tile = W / parts;
  const main = { color: color.main };
  const sub = { color: color.sub };
  for (let i = 0; i < parts; i++) {
    const x0 = i * tile + (i ? gap / 2 : 0);
    const x1 = (i + 1) * tile - (i < parts - 1 ? gap / 2 : 0);
    mesh.box(x0, 0, 0, x1, D, F, main);
    mesh.box(x0, -4, 0, x1, 0, F - 1, sub);
    mesh.box(x0, D - 5, F, x1, D, H, main);
    mesh.box(x0, 6, H - 13, x1, 16, H, sub);
    mesh.box(x0, 16, H - 3, x1, D - 5, H, main);
    const bulbs = Math.max(2, Math.round((x1 - x0) / 20));
    for (let b = 0; b < bulbs; b++) {
      mesh.cylinder("y", x0 + ((b + 0.5) * (x1 - x0)) / bulbs, H - 6.5, 2.6, 4.6, 6, { color: "#FFF2C4" }, 18);
    }
    if (i > 0) {
      star(mesh, (x0 + x1) / 2, (F - 1) / 2, 6, -5, -4, { color: color.ink === "#FFFFFF" ? DARK : color.ink });
    }
  }
  mesh.box(0, 6, F, 8, 16, H - 13, sub);
  mesh.box(W - 8, 6, F, W, 16, H - 13, sub);
  mesh.box(W * 0.22, D * 0.56, F, W * 0.78, D - 5, F + 9, sub);
  mesh.box(W * 0.5 - v.figure * 0.17, D * 0.36 - 1.8, F, W * 0.5 + v.figure * 0.17, D * 0.36 + 1.8, F + 0.4, { color: DARK });
  const size = fitText(text.value, text.metrics, tile - 16, 12);
  putText(mesh, "front", [tile / 2, -4, (F - 1) / 2], size, text.metrics, 1, color.ink === "#FFFFFF" ? DARK : color.ink);
  if (goods) acrylic(mesh, W / 2, D * 0.36, F, v.figure);
  return { mesh, axis: "z", size, parts, piece: [tile, D + 4, H], gapNote: "アクスタの差し込み口 3.6 mm" };
}

// ---------- footer3d 互換用モデル（ミニテレビ・ぬい用ヘッドホン） ----------
export const FILMS = {
  mini: { name: "ミニ", w: 54, h: 86, iw: 46, ih: 62 },
  square: { name: "スクエア", w: 72, h: 86, iw: 62, ih: 62 },
  wide: { name: "ワイド", w: 108, h: 86, iw: 99, ih: 62 },
};

function buildTv(v, color, text, goods) {
  const mesh = createMesh();
  const film = FILMS[v.film];
  const pocket = film.w + 1.2;
  const W = pocket + 24;
  const leg = v.leg;
  const panel = 24;
  const z0 = leg;
  const z1 = z0 + panel;
  const top = z1 + film.h + 9;
  const D = 30;
  const main = { color: color.main };
  const sub = { color: color.sub };
  const x0 = -W / 2;
  const x1 = W / 2;
  const win = film.w / 2 - 2;
  mesh.band(roundRect(x0, z0, x1, top, 12), roundRect(-win, z1 + 1, win, top - 11, 5), "y", 0, 5, main);
  mesh.prism(roundRect(x0, z0, x1, top, 12), "y", 8, D, main);
  mesh.band(roundRect(x0, z0, x1, top, 12), roundRect(-pocket / 2, z1 - 1, pocket / 2, top - 8, 1), "y", 5, 8, main);
  mesh.band(roundRect(-win - 3, z1 - 2, win + 3, top - 8, 7), roundRect(-win, z1 + 1, win, top - 11, 5), "y", -1.6, 0, sub);
  for (const s of [-1, 1]) {
    for (const y of [4, D - 10]) mesh.box(s * (W / 2 - 18) - 4, y, 0, s * (W / 2 - 18) + 4, y + 6, z0 + 0.5, sub);
    mesh.rod(s * 3, top - 1, s * W * 0.3, top + 24, D / 2, 1.5, sub);
    mesh.cylinder("y", s * W * 0.3, top + 24, 3.4, D / 2 - 3, D / 2 + 3, sub, 18);
  }
  mesh.cylinder("y", x1 - 13, z0 + panel / 2, 5, -3, 0, sub, 24);
  mesh.box(x1 - 13.7, -3.6, z0 + panel / 2 - 0.5, x1 - 12.3, -3, z0 + panel / 2 + 4.4, { color: color.ink === "#FFFFFF" ? DARK : color.ink });
  const avail = W - 40;
  const size = fitText(text.value, text.metrics, avail, 11);
  putText(mesh, "front", [x0 + 12 + avail / 2, 0, z0 + panel / 2], size, text.metrics, 1, color.sub);
  if (goods) {
    const c = { color: "#FFFFFF", kind: GOODS };
    mesh.box(-film.w / 2, 5.6, z1 - 0.6, film.w / 2, 6.4, z1 - 0.6 + film.h, c);
    const iz0 = z1 - 0.6 + 17;
    mesh.box(-film.iw / 2, 5.2, iz0, film.iw / 2, 5.6, iz0 + film.ih * 0.42, { color: "#F6A9C1", kind: GOODS });
    mesh.box(-film.iw / 2, 5.2, iz0 + film.ih * 0.42, film.iw / 2, 5.6, iz0 + film.ih, { color: "#A9C7FF", kind: GOODS });
    mesh.cylinder("y", film.iw * 0.12, iz0 + film.ih * 0.48, film.ih * 0.2, 4.9, 5.2, { color: "#FFF3C9", kind: GOODS }, 30);
  }
  const b = mesh.bounds;
  return { mesh, axis: "z", size, parts: 1, piece: b.max.map((m, i) => m - b.min[i]), gapNote: "写真のまわりのすき間 0.6 mm" };
}

function buildPhones(v, color, text, goods) {
  const mesh = createMesh();
  const hw = v.head;
  const clear = 1.5;
  const inner = hw / 2 + clear;
  const thick = 3 + hw * 0.035;
  const depth = Math.max(6, hw * 0.15);
  const r = hw * 0.2;
  const cup = Math.max(6, hw * 0.1);
  const main = { color: color.main };
  const sub = { color: color.sub };
  mesh.band(circle(0, 0, inner + thick, 48, 0, Math.PI), circle(0, 0, inner, 48, 0, Math.PI), "y", -depth / 2, depth / 2, main, true);
  for (const s of [-1, 1]) {
    const a = s * inner;
    const x = (p, q) => (s > 0 ? [a + p, a + q] : [a - q, a - p]);
    mesh.cylinder("x", 0, 0, r * 0.84, ...x(-0.2, cup * 0.45), sub);
    mesh.cylinder("x", 0, 0, r, ...x(cup * 0.45, cup * 1.25), main);
    mesh.cylinder("x", 0, 0, r * 0.76, ...x(cup * 1.25, cup * 1.4), sub);
  }
  const face = inner + cup * 1.4;
  const size = fitText(text.value, text.metrics, r * 1.3, r * 0.95);
  putText(mesh, "side", [face, 0, 0], size, text.metrics, 1, color.ink);
  if (goods) {
    const fur = { color: "#EBD9C4", kind: GOODS };
    const soft = { color: "#FBF1E4", kind: GOODS };
    const eye = { color: "#3A2E2A", kind: GOODS };
    mesh.ellipsoid(0, 0, 0, hw / 2, hw * 0.44, hw * 0.45, fur);
    for (const s of [-1, 1]) {
      mesh.ellipsoid(s * hw * 0.34, -hw * 0.2, hw * 0.35, hw * 0.13, hw * 0.07, hw * 0.13, fur);
      mesh.ellipsoid(s * hw * 0.34, -hw * 0.25, hw * 0.35, hw * 0.07, hw * 0.035, hw * 0.07, soft);
      mesh.ellipsoid(s * hw * 0.17, -hw * 0.405, hw * 0.03, hw * 0.035, hw * 0.025, hw * 0.045, eye, 16);
    }
    mesh.ellipsoid(0, -hw * 0.4, -hw * 0.11, hw * 0.13, hw * 0.075, hw * 0.09, soft);
    mesh.ellipsoid(0, -hw * 0.47, -hw * 0.075, hw * 0.035, hw * 0.02, hw * 0.024, eye, 16);
  }
  const b = mesh.bounds;
  return { mesh, axis: "y", size, parts: 1, piece: b.max.map((m, i) => m - b.min[i]), gapNote: `頭のまわりのゆとり 左右${clear} mmずつ` };
}

export const PRODUCTS = {
  stand: {
    name: "スマホ＆ケーブルスタンド",
    note: "机の散らかりやすい充電ケーブルとスマホを1か所にまとめるスタンド。要望に合わせて溝の本数と幅をAIが自動で設計します。",
    text: { label: "前面に入れる文字", value: "DESK DOCK", max: 16 },
    goodsLabel: "スマホとケーブルを置く",
    defaultColor: "terracotta",
    fields: [
      { key: "width", label: "スタンドの幅", min: 90, max: 200, step: 5, value: 120, unit: "mm" },
      { key: "slots", label: "ケーブル溝の本数", min: 2, max: 5, step: 1, value: 3, unit: "本" },
    ],
    presets: [
      {
        label: "「スマホとケーブル3本をすっきり置きたい」",
        values: { width: 120, slots: 3, text: "DESK DOCK", color: "terracotta" },
        aiNote: "ケース付きスマホ（厚み13 mm）とUSB-Cケーブル3本が干渉しない幅120 mmで自動設計しました。",
      },
      {
        label: "「省スペースで2本だけ留めたい」",
        values: { width: 95, slots: 2, text: "MINI", color: "sage" },
        aiNote: "狭い机の端にも置ける幅95 mmに縮小し、倒れにくい重心バランスに調整しました。",
      },
      {
        label: "「家族みんなで5本まとめて充電（範囲外テスト）」",
        values: { width: 195, slots: 5, text: "FAMILY CHARGE", color: "charcoal" },
        aiNote: "幅195 mmは小型プリンターの180 mm範囲を超えるため、印刷前に自動で止めて縮小を提案します。",
      },
    ],
    view: { yaw: -0.56, pitch: 0.32 },
    build: buildStand,
  },
  tray: {
    name: "玄関キートレイ",
    note: "鍵や印鑑、イヤホンなど毎日使う小物の定位置をつくるトレイ。入れるものに合わせて仕切りと外寸をAIが提案します。",
    text: { label: "前面プレートの文字", value: "HOME KEYS", max: 16 },
    goodsLabel: "鍵と印鑑を並べる",
    defaultColor: "sage",
    fields: [
      {
        key: "layout",
        label: "仕切りの構成",
        options: [
          { id: "none", name: "なし" },
          { id: "split", name: "2分割" },
          { id: "triple", name: "3分割" },
        ],
        value: "split",
      },
      { key: "width", label: "トレイの幅", min: 95, max: 205, step: 5, value: 145, unit: "mm" },
      { key: "depth", label: "奥行き", min: 75, max: 150, step: 5, value: 95, unit: "mm" },
    ],
    presets: [
      {
        label: "「玄関に鍵と印鑑を分けて置きたい」",
        values: { layout: "split", width: 145, depth: 95, text: "HOME KEYS", color: "sage" },
        aiNote: "鍵束と印鑑が混ざらない2分割構造にし、壁厚4.5 mmで割れにくい強度を確保しました。",
      },
      {
        label: "「イヤホンと小物も3つに整理したい」",
        values: { layout: "triple", width: 165, depth: 110, text: "ENTRY 01", color: "cobalt" },
        aiNote: "小物が取り出しやすい高さ24 mmの角丸リムと、3分割ポケットを自動生成しました。",
      },
      {
        label: "「仕切りなしでシンプルに使いたい」",
        values: { layout: "none", width: 120, depth: 85, text: "ROOM", color: "terracotta" },
        aiNote: "シンプルな1室トレイに切り替え、印刷時間を抑えた形状に最適化しました。",
      },
    ],
    view: { yaw: -0.46, pitch: 0.42 },
    build: buildTray,
  },
  stage: {
    name: "拡張式ミニ舞台（推し活の例）",
    note: "趣味・推し活の活用例。手持ちのアクスタの高さや飾りたい幅を伝えると、差し込み口や分割印刷までAIが自動で計算します。",
    text: { label: "正面に入れる文字", value: "BIRTHDAY 05.14", max: 20 },
    goodsLabel: "アクスタを立てる",
    defaultColor: "cobalt",
    fields: [
      { key: "width", label: "舞台の幅", min: 90, max: 320, step: 5, value: 150, unit: "mm" },
      { key: "figure", label: "アクスタの高さ", min: 60, max: 145, step: 5, value: 90, unit: "mm" },
    ],
    presets: [
      {
        label: "「高さ90mmのアクスタ用ミニ舞台を作って」",
        values: { width: 150, figure: 90, text: "BIRTHDAY 05.14", color: "cobalt" },
        aiNote: "厚み3 mmのアクリル板に合う差し込み口（3.6 mm）と、照明枠の高さを自動で合わせました。",
      },
      {
        label: "「棚いっぱいのワイド舞台（自動分割）」",
        values: { width: 260, figure: 100, text: "LIVE STAGE", color: "mustard" },
        aiNote: "180 mmを超えるため、小型プリンターでも作れるよう同じ規格の2パーツ分割へ自動変換しました。",
      },
      {
        label: "「デスク隅に置けるコンパクトサイズ」",
        values: { width: 105, figure: 75, text: "MINI", color: "terracotta" },
        aiNote: "文字が潰れない最小サイズ（4 mm以上）を保ちつつ、省スペース幅105 mmに収めました。",
      },
    ],
    view: { yaw: -0.52, pitch: 0.3 },
    build: buildStage,
  },
  tv: {
    name: "チェキを差すミニテレビ",
    note: "写真を差し込むと完成する置物です。",
    text: { label: "画面の下に入れる文字", value: "FIRST LIVE", max: 16 },
    goodsLabel: "写真を差し込む",
    defaultColor: "cobalt",
    fields: [
      { key: "film", label: "フィルムの種類", options: Object.entries(FILMS).map(([id, f]) => ({ id, name: f.name })), value: "mini" },
      { key: "leg", label: "脚の高さ", min: 4, max: 40, step: 1, value: 12, unit: "mm" },
    ],
    presets: [],
    view: { yaw: -0.48, pitch: 0.2 },
    build: buildTv,
  },
  phones: {
    name: "ぬい用ヘッドホン",
    note: "ぬいの頭の幅に合わせて変わるヘッドホンです。",
    text: { label: "耳あてに入れる文字", value: "M", max: 8 },
    goodsLabel: "ぬいに着ける",
    defaultColor: "cobalt",
    fields: [{ key: "head", label: "ぬいの頭の幅", min: 40, max: 170, step: 1, value: 85, unit: "mm" }],
    presets: [],
    view: { yaw: 0.72, pitch: 0.2 },
    build: buildPhones,
  },
};

/** 寸法から、印刷できるかどうかと直し方を決める。 */
export function inspect(result, text) {
  const { piece, size, parts } = result;
  const over = piece.some((v) => v > BED);
  if (over) {
    return {
      ok: false,
      title: "小型プリンターの印刷範囲を超えています",
      reason: `1パーツが ${BED} mm を超えるため印刷を止めています。幅や高さを少し小さくするとそのまま印刷できます。`,
    };
  }
  if (text && size < MIN_TEXT) {
    return {
      ok: false,
      title: "文字が小さすぎて潰れやすい状態です",
      reason: `文字の高さが ${size.toFixed(1)} mm です。文字数を減らすか本体を少し広げると ${MIN_TEXT} mm 以上でくっきり印刷できます。`,
    };
  }
  if (parts > 1) {
    return {
      ok: true,
      title: `${parts}パーツに自動分割して印刷できます`,
      reason: `幅が ${BED} mm を超えるため、小型プリンターでも出力できる ${parts}分割の連結構造に自動で切り替えました。`,
    };
  }
  return {
    ok: true,
    title: "このままワンタップで印刷できます",
    reason: `本体サイズ・文字の高さ・すき間が、小型プリンター（${BED} mm角）の基準に収まっています。`,
  };
}
