/**
 * Easy3DPrint のパラメトリック3Dモデル群。単位はすべて mm。
 * しきい値（文字の高さ・すき間・印刷範囲 180 mm）は構想デモ用の仮の値。
 */
import { createMesh, circle, roundRect, GOODS } from "./model3d.js?v=20270102-22";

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

/** 1パーツで印刷するモデルの返り値。piece は外寸（mm）。 */
function printed(mesh, size) {
  const b = mesh.bounds;
  return { mesh, axis: "z", size, parts: 1, piece: b.max.map((m, i) => m - b.min[i]) };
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
    const screen = { color: "#36455A", kind: GOODS };
    const screenHi = { color: "#6E85A3", kind: GOODS };
    mesh.prism(roundRect(px0, baseH + 3, px0 + phoneW, baseH + 118, 9), "y", D - 35, D - 26, body);
    mesh.box(px0 + 4, D - 35.6, baseH + 9, px0 + phoneW - 4, D - 34.8, baseH + 112, screen);
    mesh.box(px0 + phoneW * 0.34, D - 36.0, baseH + 105, px0 + phoneW * 0.66, D - 35.5, baseH + 108, body);
    mesh.box(px0 + 12, D - 35.9, baseH + 22, px0 + phoneW - 12, D - 35.5, baseH + 25.5, screenHi);

    const cable = { color: "#E6E2D8", kind: GOODS };
    const tip = { color: "#8C877E", kind: GOODS };
    for (let i = 0; i < slots; i++) {
      const cx = gx0 + (i + 0.5) * pitch;
      mesh.cylinder("y", cx, baseH + 4, 2.3, -10, 24, cable, 12);
      mesh.box(cx - 2.6, 22, baseH + 1.5, cx + 2.6, 30, baseH + 6.5, tip);
    }
  }

  return printed(mesh, size);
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

  return printed(mesh, size);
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
  return { mesh, axis: "z", size, parts, piece: [tile, D + 4, H] };
}

// ---------- D. 贈りもの：名入れ迷子札 ----------
function buildTag(v, color, text) {
  const mesh = createMesh();
  const W = v.width;
  const H = W * 0.46;
  const main = { color: color.main };
  const sub = { color: color.sub };
  mesh.prism(roundRect(0, 0, W, H, H * 0.42), "y", 0, 6, main);
  mesh.band(circle(-5, H / 2, 10), circle(-5, H / 2, 5.5), "y", 1.5, 4.5, sub);
  const size = fitText(text.value, text.metrics, W - 22, H * 0.4);
  putText(mesh, "front", [W / 2, 0, H / 2], size, text.metrics, 1.2, color.sub);
  return printed(mesh, size);
}

export const PRODUCTS = {
  stand: buildStand,
  tray: buildTray,
  stage: buildStage,
  tag: buildTag,
};
