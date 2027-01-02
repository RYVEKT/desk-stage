/**
 * ヒーロー3Dプレビュー用の具体的なシーン群（3Dモニター・3Dプリンター本体・各ステップ演出）。
 * 外部ライブラリは使わず、model3d.js のプリミティブと座標変換だけで構成する。
 *
 * 機械構造の整合性:
 * - Xガントリーは Z軸支柱に沿って上下し、プリントヘッドは常に Xガントリー上（Y=0）を左右移動する。
 * - ビルドプレート（造形物・プローブ点・パージ等を含む）は下部のY軸リニアレール上を前後スライドする（ベッドスリンガー方式）。
 * - フレーム高さ（Z=258mm）は最大造形物＋付属品（134mm）＋ヘッド高（56mm）に対して干渉ゼロのクリアランスを確保する。
 * - フィラメント経路はスプール上端から支柱外側のガイドリングを経由し、3次ベジェ曲線でヘッド上部へ滑らかに接続する。
 */
import {
  createViewer,
  createMesh,
  circle,
  roundRect,
  PROP,
  GLOW,
  mat4Mul,
  mat4Translate,
  mat4Scale,
  mat4RotateX,
  mat4RotateY,
  mat4RotateZ,
} from "./model3d.js?v=20270102-25";

const BED_Z = 34; // ビルドプレート上面の高さ (mm)
const FRAME_TOP_Z = 258;
const SPOOL_POS = [132, 8, 152];
const GUIDE_RING_POS = [114, 4, 260];

const MONITOR_BOUNDS = { min: [-150, -78, -8], max: [150, 74, 190] };
const VP_BOUNDS = { min: [-68, -68, -10], max: [68, 68, 72] };
const PRINTER_BOUNDS = { min: [-126, -108, -2], max: [164, 108, 274] };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const easeInOut = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
};

function composeMat(tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let m = mat4Translate(tx, ty, tz);
  if (rz) m = mat4Mul(m, mat4RotateZ(rz));
  if (ry) m = mat4Mul(m, mat4RotateY(ry));
  if (rx) m = mat4Mul(m, mat4RotateX(rx));
  if (sx !== 1 || sy !== 1 || sz !== 1) m = mat4Mul(m, mat4Scale(sx, sy, sz));
  return m;
}

/** 3次ベジェ曲線上の点 (t: 0..1)。 */
function cubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return [
    uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0],
    uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1],
    uuu * p0[2] + 3 * uu * t * p1[2] + 3 * u * tt * p2[2] + ttt * p3[2],
  ];
}

/** 3Dデスクトップモニター（接地影・デスクマット・スタンド・画面フレーム・キーボード）を作る。 */
function buildMonitorMesh() {
  const m = createMesh();
  const shadow = { color: "#3A3127", alpha: 0.12, kind: GLOW };
  const desk = { color: "#E6DDD0", kind: PROP };
  const metal = { color: "#B8B2A8", kind: PROP };
  const stand = { color: "#3A3734", kind: PROP };
  const bezel = { color: "#23211F", kind: PROP };
  const back = { color: "#D7D0C5", kind: PROP };
  const keyBody = { color: "#F4EFE6", kind: PROP };
  const keyCap = { color: "#D8D1C6", kind: PROP };

  // 接地シャドウ & デスクマット
  m.prism(roundRect(-147, -75, 147, 69, 14), "z", -4.6, -4.1, shadow);
  m.prism(roundRect(-144, -72, 144, 66, 12), "z", -4, 0, desk);

  // モニタースタンド台座＆支柱
  m.prism(roundRect(-42, 16, 42, 58, 8), "z", 0, 5, stand);
  m.box(-10, 34, 5, 10, 46, 98, stand);
  m.box(-16, 30, 86, 16, 38, 110, metal);

  // モニター筐体（背面シェル + 前面ベゼル）
  m.prism(roundRect(-132, 28, 132, 184, 8), "y", 28, 36, back);
  m.prism(roundRect(-132, 28, 132, 184, 8), "y", 24, 29, bezel);

  // スクリーン面（16:10 相当、244 × 140 mm）
  m.screenQuad(
    [-122, 23.6, 36],
    [122, 23.6, 36],
    [122, 23.6, 176],
    [-122, 23.6, 176],
    [0, -1, 0]
  );

  // 電源LED（右下）
  m.box(112, 23.2, 30.5, 120, 24.2, 32.2, { color: "#4ADE80", kind: GLOW });

  // 手前のコンパクトキーボード
  m.prism(roundRect(-64, -58, 38, -24, 4), "z", 0, 4, keyBody);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 8; col++) {
      const kx = -58 + col * 11.4;
      const ky = -53 + row * 9.2;
      m.box(kx, ky, 4, kx + 9.4, ky + 7.2, 5.8, keyCap);
    }
  }
  // 右側のマウス
  m.prism(roundRect(52, -52, 74, -26, 9), "z", 0, 6, keyBody);

  return m;
}

/** 3Dプリンター本体の固定フレーム（ベース・Y軸レール・Z支柱・トップビーム・AIカメラ・スプール腕）。 */
function buildPrinterBaseMesh() {
  const m = createMesh();
  const shadow = { color: "#3A3127", alpha: 0.14, kind: GLOW };
  const body = { color: "#F5F0E7", kind: PROP };
  const dark = { color: "#282624", kind: PROP };
  const trim = { color: "#3A3734", kind: PROP };
  const steel = { color: "#C6C1B9", kind: PROP };
  const accent = { color: "#E05A36", kind: PROP };

  // 接地シャドウ & ゴム足＋下部シャシー
  m.prism(roundRect(-119, -89, 119, 89, 14), "z", -0.6, -0.1, shadow);
  m.prism(roundRect(-114, -84, 114, 84, 12), "z", 0, 6, dark);
  m.prism(roundRect(-116, -86, 116, 86, 12), "z", 6, 25, body);

  // 前面の操作パネル枠 & 電源ボタン
  m.box(-96, -87.2, 10, -44, -85.5, 22, dark);
  m.box(-92, -87.6, 13, -52, -87.0, 19, { color: "#1C242E", kind: PROP });
  m.cylinder("y", 88, 16, 3.2, -87.2, -85.6, trim, 16);

  // ベース上面のY軸リニアレール（ベッドが前後スライドする機構）
  m.box(-88, -74, 24.8, 88, 74, 25.6, trim);
  m.cylinder("y", -52, 26.8, 2.0, -72, 72, steel, 14);
  m.cylinder("y", 52, 26.8, 2.0, -72, 72, steel, 14);

  // 左右Z軸支柱＆トップビーム（最大造形物＋ヘッド高に十分な Z=258mm）
  m.prism(roundRect(-112, -14, -98, 16, 4), "z", 24, FRAME_TOP_Z - 2, dark);
  m.prism(roundRect(98, -14, 112, 16, 4), "z", 24, FRAME_TOP_Z - 2, dark);
  m.prism(roundRect(-112, -14, 112, 16, 4), "z", FRAME_TOP_Z - 16, FRAME_TOP_Z, dark);
  // トップビーム前面のアクセントライン
  m.box(-92, -14.8, FRAME_TOP_Z - 10, 92, -13.6, FRAME_TOP_Z - 6, accent);

  // Z軸リードスクリュー＆上部ベアリングキャップ
  m.cylinder("z", -93, 2, 2.4, 25, FRAME_TOP_Z - 14, steel, 14);
  m.cylinder("z", 93, 2, 2.4, 25, FRAME_TOP_Z - 14, steel, 14);
  m.box(-98, -4, 25, -88, 8, 33, trim);
  m.box(88, -4, 25, 98, 8, 33, trim);

  // 左上コーナーのAI見守りカメラ
  const camZ = FRAME_TOP_Z - 30;
  m.box(-98, -22, camZ, -80, -10, camZ + 14, trim);
  m.cylinder("y", -89, camZ + 7, 4.5, -24, -21, steel, 16);
  m.cylinder("y", -89, camZ + 7, 2.8, -24.6, -23.5, { color: "#151920", kind: PROP }, 14);

  // 右上フィラメントガイドアーム（支柱の外側から上部へ滑らかに導く）
  m.box(106, -1, FRAME_TOP_Z - 8, 120, 9, FRAME_TOP_Z - 2, trim);
  m.band(circle(GUIDE_RING_POS[0], GUIDE_RING_POS[2], 5.5, 20), circle(GUIDE_RING_POS[0], GUIDE_RING_POS[2], 3.2, 20), "y", 2, 6, steel);

  // 右側面スプールホルダー腕
  m.box(110, 3, SPOOL_POS[2] - 5, 134, 13, SPOOL_POS[2] + 5, trim);
  m.cylinder("x", SPOOL_POS[1], SPOOL_POS[2], 6.5, 112, 152, steel, 16);

  return m;
}

/** Y軸に沿って前後スライドするビルドプレート単体（ローカル Y=0 中心）。 */
function buildBedMesh() {
  const m = createMesh();
  const steel = { color: "#B8B3AA", kind: PROP };
  const trim = { color: "#3A3734", kind: PROP };
  const plate = { color: "#33312E", kind: PROP };
  const plateGrid = { color: "#4A4742", kind: PROP };

  // Y軸リニアキャリッジ脚
  m.box(-57, -28, 25.4, -47, 28, 29.5, trim);
  m.box(47, -28, 25.4, 57, 28, 29.5, trim);
  // アルミベース + PEI磁気ビルドプレート
  m.box(-94, -64, 28.5, 94, 64, 30.8, steel);
  m.prism(roundRect(-96, -66, 96, 66, 5), "z", 30.8, BED_Z, plate);
  // 前面のプレート持ち手タブ
  m.prism(roundRect(-24, -74, 24, -65, 3), "z", 31.2, BED_Z, plate);
  // プレート上のグリッド線
  for (let gx = -80; gx <= 80; gx += 20) {
    m.box(gx - 0.45, -62, BED_Z, gx + 0.45, 62, BED_Z + 0.35, plateGrid);
  }
  for (let gy = -60; gy <= 60; gy += 20) {
    m.box(-90, gy - 0.45, BED_Z, 90, gy + 0.45, BED_Z + 0.35, plateGrid);
  }
  return m;
}

/** Z軸に沿って上下するXガントリー（Y=0 中心、基準 z=0 がレール下端）。 */
function buildGantryMesh() {
  const m = createMesh();
  const dark = { color: "#2D2B29", kind: PROP };
  const rail = { color: "#B8B3AA", kind: PROP };
  m.box(-102, -8, -4, -90, 12, 14, dark);
  m.box(90, -8, -4, 102, 12, 14, dark);
  m.box(-94, -4, 1, 94, 8, 10, rail);
  return m;
}

/** プリントヘッド本体（ノズル先端がローカル原点 0,0,0。常に Y=0 のXガントリー上に装着）。 */
function buildHeadBodyMesh() {
  const m = createMesh();
  const body = { color: "#2A2826", kind: PROP };
  const shroud = { color: "#F5F0E7", kind: PROP };
  const metal = { color: "#B8B4AC", kind: PROP };
  const accent = { color: "#E05A36", kind: PROP };

  // Xガントリー背面キャリッジ接続部
  m.box(-16, 4, 21, 16, 13, 37, body);

  // ヒートブロック & ヒートシンク
  m.box(-7, -6, 7, 7, 6, 13, metal);
  m.cylinder("z", 0, 0, 4.5, 13, 18, metal, 14);

  // エクストルーダー筐体 & 前面カバー
  m.prism(roundRect(-14, -12, 14, 10, 4), "z", 16, 44, body);
  m.prism(roundRect(-12, -14, 12, -9, 3), "z", 18, 42, shroud);
  // 冷却ファンリング
  m.cylinder("y", 0, 30, 8, -15, -13.5, body, 18);
  m.cylinder("y", 0, 30, 3.2, -15.4, -14.5, accent, 14);
  // 上部フィラメント差込口（PTFEカプラー）
  m.cylinder("z", 0, 0, 4.2, 44, 51, metal, 14);
  m.cylinder("z", 0, 0, 2.2, 51, 56, accent, 12);

  return m;
}

/** 真鍮ノズル単体（加熱で赤熱させるために別パーツ化、先端が z=0）。 */
function buildNozzleMesh() {
  const m = createMesh();
  m.coneZ(0, 0, 0, 1.3, 7.2, 4.4, { color: "#D6A74F", kind: PROP }, 16);
  return m;
}

/** フィラメントスプール（ローカル原点中心、X軸回転）。 */
function buildSpoolMesh(filamentHex) {
  const m = createMesh();
  const flange = { color: "#2D2B29", kind: PROP };
  const spoke = { color: "#4D4944", kind: PROP };
  const fil = { color: filamentHex, kind: PROP };

  m.band(circle(0, 0, 36, 28), circle(0, 0, 11, 28), "x", -15, -12, flange);
  m.band(circle(0, 0, 36, 28), circle(0, 0, 11, 28), "x", 12, 15, flange);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const u = Math.cos(a) * 23;
    const v = Math.sin(a) * 23;
    m.cylinder("x", u, v, 3.4, 14.5, 16, spoke, 10);
  }
  m.cylinder("x", 0, 0, 29, -12, 12, fil, 28);
  return m;
}

/** 汎用エフェクトパーツ群（LEDバー・発熱プレート・プローブ点・スキャン光・矢印など）。 */
function buildFxMeshes(viewer) {
  const mk = (fn) => {
    const m = createMesh();
    fn(m);
    return viewer.uploadMesh(m);
  };

  const camZ = FRAME_TOP_Z - 23;

  return {
    ledBar: mk((m) => m.box(-34, -87.2, 14, 72, -85.6, 18.5, { color: "#FFFFFF", kind: GLOW })),
    bedGlow: mk((m) => m.box(-90, -60, BED_Z + 0.5, 90, 60, BED_Z + 1.0, { color: "#FF6A24", alpha: 0.48, kind: GLOW })),
    probeDot: mk((m) => {
      m.cylinder("z", 0, 0, 5.2, 0, 0.9, { color: "#34D399", alpha: 0.9, kind: GLOW }, 18);
      m.band(circle(0, 0, 9.5, 22), circle(0, 0, 7.6, 22), "z", 0, 0.8, { color: "#34D399", alpha: 0.55, kind: GLOW });
    }),
    hotTip: mk((m) => m.ellipsoid(0, 0, 0, 3.4, 3.4, 3.4, { color: "#FFAE42", alpha: 0.88, kind: GLOW }, 14)),
    heatRing: mk((m) => m.band(circle(0, 0, 12, 22), circle(0, 0, 10, 22), "z", -0.8, 0.8, { color: "#FF7B2E", alpha: 0.72, kind: GLOW })),
    camCone: mk((m) => {
      const tip = [-89, -22, camZ];
      const base = [
        [-66, -42, BED_Z + 1],
        [46, -42, BED_Z + 1],
        [46, 42, BED_Z + 1],
        [-66, 42, BED_Z + 1],
      ];
      const st = { color: "#34D399", alpha: 0.14, kind: GLOW };
      for (let i = 0; i < 4; i++) {
        const a = base[i];
        const b = base[(i + 1) % 4];
        m.quad(tip, a, b, tip, [0, -1, 0], st);
      }
    }),
    warnBox: mk((m) => {
      const st = { color: "#EF4444", alpha: 0.9, kind: GLOW };
      const r = 1.1;
      const x0 = -24, x1 = 24, y0 = -22, y1 = 22, z0 = 0, z1 = 26;
      m.box(x0, y0, z0, x1, y0 + r, z0 + r, st);
      m.box(x0, y1 - r, z0, x1, y1, z0 + r, st);
      m.box(x0, y0, z0, x0 + r, y1, z0 + r, st);
      m.box(x1 - r, y0, z0, x1, y1, z0 + r, st);
      m.box(x0, y0, z1 - r, x1, y0 + r, z1, st);
      m.box(x0, y1 - r, z1 - r, x1, y1, z1, st);
      m.box(x0, y0, z1 - r, x0 + r, y1, z1, st);
      m.box(x1 - r, y0, z1 - r, x1, y1, z1, st);
      m.box(x0, y0, z0, x0 + r, y0 + r, z1, st);
      m.box(x1 - r, y0, z0, x1, y0 + r, z1, st);
      m.box(x0, y1 - r, z0, x0 + r, y1, z1, st);
      m.box(x1 - r, y1 - r, z0, x1, y1, z1, st);
    }),
    spaghetti: mk((m) => {
      const st = { color: "#E05A36", kind: PROP };
      m.rod(-14, 4, -2, 13, -14, 0.9, st);
      m.rod(-2, 13, 10, 7, -12, 0.9, st);
      m.rod(-18, 9, -6, 17, -8, 0.85, st);
      m.rod(-8, 3, 6, 15, -16, 0.85, st);
    }),
    brimFrame: mk((m) => {
      const st = { color: "#E05A36", alpha: 0.72, kind: GLOW };
      m.band(roundRect(-72, -52, 72, 52, 12), roundRect(-64, -44, 64, 44, 9), "z", BED_Z + 0.5, BED_Z + 1.2, st);
    }),
    purgeLine: mk((m) => m.box(0, -1.6, 0, 1, 1.6, 1.4, { color: "#FFFFFF", kind: GLOW })),
    arrowDown: mk((m) => {
      const st = { color: "#E05A36", alpha: 0.95, kind: GLOW };
      m.coneZ(0, 0, 0, 0.5, 14, 9, st, 14);
      m.cylinder("z", 0, 0, 3.6, 14, 30, st, 14);
    }),
    guideRing: mk((m) => m.band(circle(0, 0, 44, 28), circle(0, 0, 39, 28), "x", -2, 2, { color: "#E05A36", alpha: 0.85, kind: GLOW })),
    unitCyl: mk((m) => m.cylinder("z", 0, 0, 1, 0, 1, { color: "#FFFFFF", kind: GLOW }, 14)),
    cadPad: mk((m) => {
      const st = { color: "#38BDF8", alpha: 0.42, kind: GLOW };
      m.band(roundRect(-52, -36, 52, 36, 6), roundRect(-50, -34, 50, 34, 5), "z", -0.5, 0.5, st);
      for (let x = -40; x <= 40; x += 20) m.box(x - 0.35, -34, -0.2, x + 0.35, 34, 0.2, st);
      for (let y = -20; y <= 20; y += 20) m.box(-50, y - 0.35, -0.2, 50, y + 0.35, 0.2, st);
    }),
    cadScanRing: mk((m) => m.band(roundRect(-50, -34, 50, 34, 5), roundRect(-47, -31, 47, 31, 4), "z", -0.8, 0.8, { color: "#38BDF8", alpha: 0.85, kind: GLOW })),
  };
}

/** 3Dモニター画面に描くライブ2D UI（CAD設計 / AIスライス / 原因分析）。 */
function drawMonitorScreen(ctx, w, h, mode, p, sceneMeta, vpCanvas = null, scale = 1) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = "#161B22";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#212832";
  ctx.fillRect(0, 0, w, 34);
  ["#EF4444", "#F59E0B", "#22C55E"].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(18 + i * 16, 17, 4.6, 0, Math.PI * 2);
    ctx.fill();
  });

  const title =
    mode === "cad"
      ? "Easy3DPrint AI — 3Dデータ自動生成"
      : mode === "slice"
        ? "Easy3DPrint AI — 印刷設定・スライス"
        : "Easy3DPrint AI — 失敗原因の自動診断";
  ctx.fillStyle = "#CBD5E1";
  ctx.font = '700 15px "Noto Sans JP", sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(title, 74, 17);

  const vpW = Math.round(w * 0.62);
  ctx.fillStyle = "#11161D";
  ctx.fillRect(10, 42, vpW - 16, h - 52);

  ctx.strokeStyle = mode === "diagnose" ? "rgba(239,68,68,0.14)" : "rgba(56,189,248,0.14)";
  ctx.lineWidth = 1;
  for (let x = 24; x < vpW - 8; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x, h - 10); ctx.stroke();
  }
  for (let y = 56; y < h - 10; y += 24) {
    ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(vpW - 6, y); ctx.stroke();
  }

  // オフスクリーンWebGLで描いた3Dビューポートを画面内へ直接合成（画面から浮かない）
  if (vpCanvas) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(10, 42, vpW - 16, h - 52);
    ctx.clip();
    ctx.drawImage(vpCanvas, 10, 42, vpW - 16, h - 52);
    ctx.restore();
  }

  ctx.fillStyle = mode === "diagnose" ? "rgba(239,68,68,0.22)" : mode === "slice" ? "rgba(249,115,22,0.22)" : "rgba(56,189,248,0.22)";
  ctx.fillRect(20, 52, 152, 26);
  ctx.fillStyle = mode === "diagnose" ? "#FCA5A5" : mode === "slice" ? "#FDBA74" : "#7DD3FC";
  ctx.font = '700 13px "Noto Sans JP", sans-serif';
  ctx.fillText(
    mode === "cad" ? `生成中 ${Math.round(p * 100)}%` : mode === "slice" ? `スライス ${Math.round(p * 100)}%` : "異常箇所を特定",
    28,
    65
  );

  const gx = 34, gy = h - 30;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#F87171"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 18, gy); ctx.stroke();
  ctx.strokeStyle = "#4ADE80"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 10, gy + 10); ctx.stroke();
  ctx.strokeStyle = "#60A5FA"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy - 18); ctx.stroke();

  const sx = vpW + 4;
  const sw = w - sx - 10;
  ctx.fillStyle = "#1C232D";
  ctx.fillRect(sx, 42, sw, h - 52);

  const rows =
    mode === "cad"
      ? [
          ["外寸", "145 × 95 mm", p > 0.18],
          ["高さ", "24 mm", p > 0.36],
          ["仕切り", "鍵 / 印鑑", p > 0.55],
          ["名入れ", sceneMeta.text, p > 0.76],
          ["データ", "STL 出力完了", p > 0.92],
        ]
      : mode === "slice"
        ? [
            ["積層ピッチ", "0.20 mm", p > 0.18],
            ["ノズル温度", "215 °C", p > 0.36],
            ["台の温度", "60 °C", p > 0.54],
            ["充填率", "20 %", p > 0.72],
            ["予想層数", `${sceneMeta.layers} 層`, p > 0.88],
          ]
        : [
            ["検知結果", "1層目の浮き", p > 0.15],
            ["台の温度", "45°C → 68°C", p > 0.4],
            ["初期速度", "50% へ低減", p > 0.65],
            ["定着補助", "ブリム追加", p > 0.85],
          ];

  ctx.font = '700 13.5px "Noto Sans JP", sans-serif';
  ctx.fillStyle = "#94A3B8";
  ctx.fillText(mode === "cad" ? "AI 設計パラメータ" : mode === "slice" ? "AI 自動スライス" : "AI 診断と対策", sx + 12, 60);

  rows.forEach(([label, val, ok], i) => {
    const ry = 80 + i * 48;
    ctx.fillStyle = ok ? "rgba(52, 211, 153, 0.12)" : "rgba(148, 163, 184, 0.08)";
    ctx.fillRect(sx + 10, ry, sw - 20, 39);
    ctx.fillStyle = "#94A3B8";
    ctx.font = '500 12px "Noto Sans JP", sans-serif';
    ctx.fillText(label, sx + 18, ry + 13);
    ctx.fillStyle = ok ? "#F8FAFC" : "#64748B";
    ctx.font = '700 14.5px "Noto Sans JP", sans-serif';
    ctx.fillText(val, sx + 18, ry + 29);
    if (ok) {
      ctx.fillStyle = mode === "diagnose" && i === 0 ? "#F87171" : "#34D399";
      ctx.font = '700 15px sans-serif';
      ctx.fillText(mode === "diagnose" && i === 0 ? "!" : "✓", sx + sw - 28, ry + 20);
    }
  });

  const barY = h - 24;
  ctx.fillStyle = "#2C3542";
  ctx.fillRect(sx + 10, barY, sw - 20, 8);
  ctx.fillStyle = mode === "diagnose" ? "#EF4444" : mode === "slice" ? "#F97316" : "#38BDF8";
  ctx.fillRect(sx + 10, barY, (sw - 20) * clamp(p, 0, 1), 8);
  ctx.restore();
}

/** 2点を結ぶフィラメント線用のモデル行列（unitCyl: z=0..1, r=1 を変形）。 */
function segmentMatrix(a, b, r) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return mat4Scale(0, 0, 0);
  const ux = dx / len, uy = dy / len, uz = dz / len;
  const ref = Math.abs(uz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const rx0 = ref[1] * uz - ref[2] * uy;
  const ry0 = ref[2] * ux - ref[0] * uz;
  const rz0 = ref[0] * uy - ref[1] * ux;
  const rl = Math.hypot(rx0, ry0, rz0) || 1;
  const rx = rx0 / rl, ry = ry0 / rl, rz = rz0 / rl;
  const vx = uy * rz - uz * ry;
  const vy = uz * rx - ux * rz;
  const vz = ux * ry - uy * rx;
  return new Float32Array([
    rx * r, ry * r, rz * r, 0,
    vx * r, vy * r, vz * r, 0,
    dx, dy, dz, 0,
    a[0], a[1], a[2], 1,
  ]);
}

/** 3次ベジェ曲線で滑らかなフィラメント経路を描画する。 */
function pushFilamentCurve(items, unitCyl, headX, headZ, progress, colorHex) {
  if (progress <= 0.02) return;
  const tint = tintRGBA(colorHex, 1);

  // 第1区間：スプール上端 → 支柱外側のガイドリング（支柱と交差しない外側経路）
  const leg1 = [
    [SPOOL_POS[0] - 6, SPOOL_POS[1], SPOOL_POS[2] + 29],
    [138, 6, 212],
    [128, 5, 254],
    GUIDE_RING_POS,
  ];
  // 第2区間：ガイドリング → プリントヘッド上部カプラー（Y=0）
  const leg2 = [
    GUIDE_RING_POS,
    [lerp(GUIDE_RING_POS[0], headX, 0.35), 2, Math.max(274, headZ + 96)],
    [lerp(GUIDE_RING_POS[0], headX, 0.85), 0, Math.max(250, headZ + 82)],
    [headX, 0, headZ + 52],
  ];

  const samples = [];
  const n1 = 5;
  const n2 = 7;
  for (let i = 0; i <= n1; i++) samples.push(cubicBezier(...leg1, i / n1));
  for (let i = 1; i <= n2; i++) samples.push(cubicBezier(...leg2, i / n2));

  const totalSegs = samples.length - 1;
  const drawAmt = clamp(progress, 0, 1) * totalSegs;
  for (let i = 0; i < totalSegs; i++) {
    const segP = clamp(drawAmt - i, 0, 1);
    if (segP <= 0.01) break;
    const a = samples[i];
    const b = [
      lerp(a[0], samples[i + 1][0], segP),
      lerp(a[1], samples[i + 1][1], segP),
      lerp(a[2], samples[i + 1][2], segP),
    ];
    items.push({ handle: unitCyl, matrix: segmentMatrix(a, b, 1.4), tint });
  }
}

const PROBE_POINTS = [
  [-54, -26],
  [54, -26],
  [54, 26],
  [-54, 26],
  [0, 0],
];

const rgbFromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const tintRGBA = (hexStr, a) => {
  const [r, g, b] = rgbFromHex(hexStr);
  return new Float32Array([r, g, b, a]);
};

/**
 * ヒーロー3Dシーンのレンダリングコントローラーを生成する。
 */
export function createHeroSceneRenderer(viewer) {
  const monitorHandle = viewer.uploadMesh(buildMonitorMesh());
  const printerBaseHandle = viewer.uploadMesh(buildPrinterBaseMesh());
  const bedHandle = viewer.uploadMesh(buildBedMesh());
  const gantryHandle = viewer.uploadMesh(buildGantryMesh());
  const headBodyHandle = viewer.uploadMesh(buildHeadBodyMesh());
  const nozzleHandle = viewer.uploadMesh(buildNozzleMesh());
  const fx = buildFxMeshes(viewer);

  const spools = {
    sage: viewer.uploadMesh(buildSpoolMesh("#4D8B74")),
    terracotta: viewer.uploadMesh(buildSpoolMesh("#E05A36")),
    cobalt: viewer.uploadMesh(buildSpoolMesh("#3A63D8")),
  };

  const SCREEN_W = 640;
  const SCREEN_H = 375;
  const SCREEN_SCALE = 1.5;
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = Math.round(SCREEN_W * SCREEN_SCALE);
  screenCanvas.height = Math.round(SCREEN_H * SCREEN_SCALE);
  const screenCtx = screenCanvas.getContext("2d");

  // モニター画面内の3Dビューポート専用オフスクリーンWebGL
  const vpCanvas = document.createElement("canvas");
  vpCanvas.width = 572;
  vpCanvas.height = 484;
  const vpViewer = createViewer(vpCanvas, { offscreen: true });
  const vpFx = vpViewer ? buildFxMeshes(vpViewer) : null;

  let productHandle = null;
  let vpProductHandle = null;
  let productMeta = null;

  function setProduct(model, colorId, colorHex, textValue, layers) {
    if (productHandle) viewer.disposeMesh(productHandle);
    productHandle = viewer.uploadMesh(model.mesh);
    if (vpViewer) {
      if (vpProductHandle) vpViewer.disposeMesh(vpProductHandle);
      vpProductHandle = vpViewer.uploadMesh(model.mesh);
      vpViewer.invalidateText();
    }
    const b = model.mesh.bounds;
    const f = model.mesh.full;
    productMeta = {
      axis: model.axis,
      cx: (b.min[0] + b.max[0]) / 2,
      cy: (b.min[1] + b.max[1]) / 2,
      minZ: b.min[2],
      maxZ: b.max[2],
      fullMaxZ: isFinite(f.max[2]) ? f.max[2] - b.min[2] : b.max[2] - b.min[2],
      w: b.max[0] - b.min[0],
      d: b.max[1] - b.min[1],
      h: b.max[2] - b.min[2],
      colorId,
      colorHex,
      text: textValue,
      layers,
    };
    viewer.invalidateText();
  }

  /** モニター系シーン（3Dデータ作成 / 印刷設定 / 原因分析）を描画。 */
  function renderMonitorMode({ mode, progress, textCanvas }) {
    const p = clamp(progress, 0, 1);

    // モニター画面内の3DビューポートをオフスクリーンWebGLで描画し、画面テクスチャへ直接焼き込む
    if (vpViewer && vpProductHandle && vpFx) {
      const maxDim = Math.max(productMeta.w, productMeta.d, productMeta.h, 1);
      const scale = Math.min(0.82, 108 / maxDim);
      const vpItems = [];

      vpViewer.view.yaw = mode === "cad" ? -0.48 + p * 0.62 : mode === "slice" ? -0.36 + p * 0.54 : -0.42 + p * 0.34;
      vpViewer.view.pitch = mode === "diagnose" ? 0.34 : 0.42;
      vpViewer.view.zoom = mode === "diagnose" ? 1.18 : 1.12;
      vpViewer.view.offset = [0, 0, mode === "diagnose" ? -6 : -4];

      const padScale = mode === "cad" ? easeOut(p * 3.2) : 1;
      vpItems.push({
        handle: vpFx.cadPad,
        matrix: composeMat(0, 0, -2, 0, 0, 0, padScale * 1.15, padScale * 1.15, 1),
        tint: mode === "diagnose" ? tintRGBA("#EF4444", 0.9) : mode === "slice" ? tintRGBA("#F97316", 0.85) : tintRGBA("#38BDF8", 0.85),
      });

      const tiltY = mode === "diagnose" ? -0.22 : 0;
      const liftZ = mode === "diagnose" ? 8 : 0;
      const toOrigin = mat4Translate(-productMeta.cx, -productMeta.cy, -productMeta.minZ);
      const scaled = mat4Mul(mat4Scale(scale, scale, scale), toOrigin);
      const placed = mat4Mul(composeMat(0, 0, liftZ, 0, tiltY, 0), scaled);

      if (mode === "cad") {
        const buildClip = clamp(0.06 + easeOut(p) * 0.96, 0.06, 1);
        const cadFx = clamp(1.05 - p * 0.92, 0.1, 1);
        vpItems.push({
          handle: vpProductHandle,
          matrix: placed,
          axis: productMeta.axis,
          clip: buildClip,
          cadEffect: cadFx,
          showGoods: false,
        });
        const ringZ = productMeta.h * scale * buildClip;
        vpItems.push({
          handle: vpFx.cadScanRing,
          matrix: composeMat(0, 0, ringZ, 0, 0, 0, 1.12, 1.12, 1),
          opacity: 1 - p * 0.4,
        });
      } else if (mode === "slice") {
        const slicerZ = lerp(productMeta.minZ, productMeta.maxZ, easeInOut(p));
        vpItems.push({
          handle: vpProductHandle,
          matrix: placed,
          axis: productMeta.axis,
          clip: 1,
          slicerZ,
          showGoods: false,
        });
        const ringZ = (slicerZ - productMeta.minZ) * scale;
        vpItems.push({
          handle: vpFx.cadScanRing,
          matrix: composeMat(0, 0, ringZ, 0, 0, 0, 1.14, 1.14, 1),
          tint: tintRGBA("#FF7A24", 1),
        });
      } else {
        vpItems.push({
          handle: vpProductHandle,
          matrix: placed,
          axis: productMeta.axis,
          clip: 0.22,
          showGoods: false,
        });
        const pulse = 0.55 + 0.45 * Math.sin(p * Math.PI * 6);
        vpItems.push({
          handle: vpFx.warnBox,
          matrix: composeMat(-24, -6, 2, 0, tiltY, 0, 1.05, 1.05, 1.0),
          opacity: pulse,
        });
      }

      vpViewer.renderScene({
        bounds: VP_BOUNDS,
        textSource: textCanvas,
        screenDirty: true,
        items: vpItems,
      });
    }

    drawMonitorScreen(screenCtx, SCREEN_W, SCREEN_H, mode, progress, productMeta, vpViewer ? vpCanvas : null, SCREEN_SCALE);

    viewer.renderScene({
      bounds: MONITOR_BOUNDS,
      textSource: textCanvas,
      screenSource: screenCanvas,
      screenDirty: true,
      items: [{ handle: monitorHandle }],
    });
  }

  /** 3Dプリンター本体シーン（自動準備 / 印刷 / 完了 / 異常検知 / 再調整 / 材料交換）を描画。 */
  function renderPrinterMode({ mode, progress, timeSec, textCanvas, prevColorId = "terracotta" }) {
    const p = clamp(progress, 0, 1);
    const items = [{ handle: printerBaseHandle }];

    // ヘッドは常に Y=0 の Xガントリー上を移動し、ベッドが bedY だけ前後スライドする
    let headX = 0;
    let bedY = 0;
    let headZ = BED_Z + 52;
    let bedHeat = 0;
    let nozzleHeat = 0;
    let ledHex = "#2F6B52";
    let spoolAngle = 0;
    let activeSpoolId = productMeta.colorId;
    let showProduct = false;
    let productClip = 1;
    let showGoods = false;
    let productTiltY = 0;
    let productLiftZ = 0;
    let filamentHex = productMeta.colorHex;
    let showFilament = true;
    let filamentProgress = 1;

    // ベッドと一緒に動くエフェクトを格納する配列
    const bedItems = [];

    if (mode === "prep") {
      ledHex = "#F59E0B";
      bedHeat = easeOut(p) * 0.72;
      nozzleHeat = easeOut(p) * 0.85;

      if (p < 0.72) {
        const seg = (p / 0.72) * PROBE_POINTS.length;
        const idx = Math.min(PROBE_POINTS.length - 1, Math.floor(seg));
        const local = seg - idx;
        const prevPt = idx === 0 ? [0, 0] : PROBE_POINTS[idx - 1];
        const nextPt = PROBE_POINTS[idx];
        const moveT = easeInOut(clamp(local / 0.52, 0, 1));
        headX = lerp(prevPt[0], nextPt[0], moveT);
        const targetY = lerp(prevPt[1], nextPt[1], moveT);
        bedY = -targetY;
        const dip = local > 0.52 ? Math.sin(((local - 0.52) / 0.48) * Math.PI) : 0;
        headZ = BED_Z + 18 - dip * 16.5;

        const doneCount = idx + (local > 0.72 ? 1 : 0);
        for (let i = 0; i < doneCount; i++) {
          bedItems.push({
            handle: fx.probeDot,
            x: PROBE_POINTS[i][0],
            y: PROBE_POINTS[i][1],
            z: BED_Z + 0.6,
          });
        }
      } else {
        for (const pt of PROBE_POINTS) {
          bedItems.push({ handle: fx.probeDot, x: pt[0], y: pt[1], z: BED_Z + 0.6, opacity: 0.75 });
        }
        const purgeP = (p - 0.72) / 0.28;
        headX = lerp(-66, 66, easeInOut(purgeP));
        bedY = 34; // 前端付近（ローカル y=-34）をノズル直下（ワールド Y=0）へ送る
        headZ = BED_Z + 1.4;
        const len = Math.max(2, headX - -66);
        bedItems.push({
          handle: fx.purgeLine,
          x: -66,
          y: -34,
          z: BED_Z + 0.4,
          sx: len,
          tint: tintRGBA(productMeta.colorHex, 1),
        });
        items.push({ handle: fx.hotTip, matrix: composeMat(headX, 0, headZ) });
      }
    } else if (mode === "print") {
      ledHex = "#2F6B52";
      bedHeat = 0.48;
      nozzleHeat = 0.9;
      showProduct = true;
      productClip = clamp(p, 0.02, 1);
      spoolAngle = -timeSec * 1.4;

      const curH = productMeta.h * productClip;
      const halfW = productMeta.w * 0.4;
      const halfD = Math.min(28, productMeta.d * 0.34);
      headX = Math.sin(timeSec * 5.2) * halfW;
      bedY = -Math.cos(timeSec * 3.1) * halfD;
      headZ = BED_Z + curH + 0.6;

      items.push({ handle: fx.hotTip, matrix: composeMat(headX, 0, headZ) });
      items.push({ handle: fx.camCone, opacity: 0.75 + 0.25 * Math.sin(timeSec * 3) });
    } else if (mode === "done") {
      // 完了：付属品を含めた最大高さより十分に上へガントリーを退避し、ベッドを手前へ差し出す
      const settle = easeOut(p);
      ledHex = "#22C55E";
      bedHeat = lerp(0.32, 0.06, settle);
      nozzleHeat = lerp(0.45, 0.04, settle);
      headX = lerp(24, 76, settle);
      bedY = lerp(-4, -22, settle);
      const parkedZ = clamp(BED_Z + productMeta.fullMaxZ + 18, 150, 198);
      headZ = lerp(Math.min(parkedZ, BED_Z + productMeta.h + 14), parkedZ, settle);
      showProduct = true;
      productClip = 1;
      showGoods = true;
    } else if (mode === "inspect") {
      ledHex = Math.sin(timeSec * 7) > 0 ? "#EF4444" : "#F59E0B";
      bedHeat = 0.12;
      nozzleHeat = 0.15;
      headX = 72;
      bedY = -6;
      headZ = 148;
      showProduct = true;
      productClip = 0.18;
      productTiltY = -0.19;
      productLiftZ = 10;

      bedItems.push({ handle: fx.spaghetti, x: -34, y: -18, z: BED_Z + 1 });
      items.push({
        handle: fx.camCone,
        tint: tintRGBA("#EF4444", 0.9),
        opacity: 0.8 + 0.2 * Math.sin(timeSec * 6),
      });
      bedItems.push({
        handle: fx.warnBox,
        x: -40,
        y: -14,
        z: BED_Z + 1,
        sx: 1.05,
        sy: 1.05,
        sz: 0.9,
        opacity: 0.5 + 0.5 * Math.sin(timeSec * 8),
      });
    } else if (mode === "recal") {
      ledHex = p > 0.8 ? "#22C55E" : "#F59E0B";
      bedHeat = lerp(0.35, 0.95, easeOut(p));
      nozzleHeat = lerp(0.4, 0.9, easeOut(p));
      bedItems.push({ handle: fx.brimFrame, x: 0, y: 0, z: 0, opacity: easeOut(p * 1.4) });

      const pts = [[-48, 0], [0, 0], [48, 0]];
      const seg = p * pts.length;
      const idx = Math.min(pts.length - 1, Math.floor(seg));
      const local = seg - idx;
      const prevPt = idx === 0 ? [55, 0] : pts[idx - 1];
      const nextPt = pts[idx];
      const mv = easeInOut(clamp(local / 0.5, 0, 1));
      headX = lerp(prevPt[0], nextPt[0], mv);
      bedY = 0;
      const dip = local > 0.5 ? Math.sin(((local - 0.5) / 0.5) * Math.PI) : 0;
      headZ = BED_Z + 18 - dip * 16.5;

      const doneCount = idx + (local > 0.7 ? 1 : 0);
      for (let i = 0; i < doneCount; i++) {
        bedItems.push({ handle: fx.probeDot, x: pts[i][0], y: pts[i][1], z: BED_Z + 0.8 });
      }
    } else if (mode === "heat") {
      activeSpoolId = prevColorId;
      filamentHex = "#E05A36";
      ledHex = "#F59E0B";
      nozzleHeat = easeOut(p);
      headX = 0;
      bedY = 0;
      headZ = BED_Z + 66;

      for (let i = 0; i < 3; i++) {
        const phase = (p * 2.4 + i / 3) % 1;
        const sc = 0.9 + phase * 1.15;
        items.push({
          handle: fx.heatRing,
          matrix: composeMat(headX, 0, headZ - 2 + phase * 28, 0, 0, 0, sc, sc, 1.4),
          opacity: (1 - phase * 0.85) * 0.9 * Math.max(0.35, nozzleHeat),
        });
      }
      items.push({ handle: fx.hotTip, matrix: composeMat(headX, 0, headZ), opacity: nozzleHeat });
    } else if (mode === "unload") {
      activeSpoolId = prevColorId;
      filamentHex = "#E05A36";
      ledHex = "#F59E0B";
      nozzleHeat = 0.85;
      headX = 0;
      bedY = 0;
      headZ = BED_Z + 66;
      spoolAngle = p * Math.PI * 3.5;
      filamentProgress = clamp(1 - p * 0.78, 0.22, 1);

      // ガイド曲線に沿ってヘッドからスプール方向へ流れる排出ビーズ
      for (let i = 0; i < 4; i++) {
        const ph = (p * 2.6 + i / 4) % 1;
        const pt = cubicBezier(
          [headX, 0, headZ + 52],
          [lerp(headX, GUIDE_RING_POS[0], 0.35), 1, Math.max(255, headZ + 82)],
          [GUIDE_RING_POS[0], 4, 260],
          [SPOOL_POS[0] - 6, SPOOL_POS[1], SPOOL_POS[2] + 29],
          ph
        );
        items.push({
          handle: fx.hotTip,
          matrix: composeMat(pt[0], pt[1], pt[2], 0, 0, 0, 1.1, 1.1, 1.1),
          tint: tintRGBA("#F59E0B", 1),
        });
      }
    } else if (mode === "swap_user") {
      ledHex = "#E05A36";
      nozzleHeat = 0.7;
      headX = 0;
      bedY = 0;
      headZ = BED_Z + 66;
      showFilament = false;

      const outP = clamp(p / 0.42, 0, 1);
      if (outP < 0.98) {
        items.push({
          handle: spools[prevColorId],
          matrix: composeMat(SPOOL_POS[0] + easeOut(outP) * 44, SPOOL_POS[1], SPOOL_POS[2]),
          opacity: 1 - outP,
        });
      }
      const inP = clamp((p - 0.28) / 0.45, 0, 1);
      if (inP > 0.01) {
        items.push({
          handle: spools[productMeta.colorId],
          matrix: composeMat(SPOOL_POS[0] + (1 - easeOut(inP)) * 46, SPOOL_POS[1], SPOOL_POS[2]),
          opacity: easeOut(inP),
        });
      }
      const pulse = 0.55 + 0.45 * Math.sin(p * Math.PI * 6);
      items.push({
        handle: fx.guideRing,
        matrix: composeMat(SPOOL_POS[0], SPOOL_POS[1], SPOOL_POS[2]),
        opacity: pulse,
      });
      const bob = Math.sin(p * Math.PI * 6) * 6;
      items.push({
        handle: fx.arrowDown,
        matrix: composeMat(headX, 0, headZ + 66 + bob),
        opacity: 0.95,
      });
      if (p > 0.65) {
        showFilament = true;
        filamentHex = productMeta.colorHex;
        filamentProgress = (p - 0.65) / 0.35;
      }
    } else if (mode === "purge") {
      activeSpoolId = productMeta.colorId;
      filamentHex = productMeta.colorHex;
      ledHex = p > 0.85 ? "#22C55E" : "#3A63D8";
      nozzleHeat = 0.92;
      headX = -52;
      bedY = 28; // ベッドの左手前（ローカル y=-28）をノズル直下（Y=0）へ
      headZ = BED_Z + 30;
      spoolAngle = -p * Math.PI * 2.5;

      const rings = 9;
      const shown = Math.max(1, Math.ceil(p * rings));
      const palette = ["#E05A36", "#D95D48", "#B55D76", "#8360A8", "#5862C6", "#3A63D8", "#3A63D8", "#3A63D8", "#3A63D8"];
      for (let i = 0; i < shown; i++) {
        const ang = i * 1.1;
        const r = Math.max(2.5, 6 - i * 0.35);
        bedItems.push({
          handle: fx.unitCyl,
          x: headX + Math.cos(ang) * 2.2,
          y: -28 + Math.sin(ang) * 2.2,
          z: BED_Z + 1 + i * 2.5,
          sx: r,
          sy: r,
          sz: 2.3,
          tint: tintRGBA(palette[i], 1),
        });
      }
      const streamColor = p < 0.35 ? "#E05A36" : p < 0.6 ? "#8360A8" : "#3A63D8";
      items.push({
        handle: fx.unitCyl,
        matrix: segmentMatrix([headX, 0, BED_Z + shown * 2.4], [headX, 0, headZ], 1.4),
        tint: tintRGBA(streamColor, 1),
      });
      items.push({ handle: fx.hotTip, matrix: composeMat(headX, 0, headZ) });
    }

    // 共通：ステータスLEDバー
    items.push({ handle: fx.ledBar, tint: tintRGBA(ledHex, 1) });

    // 共通：Y軸スライドするビルドプレート本体＆ベッド上の要素
    items.push({ handle: bedHandle, matrix: mat4Translate(0, bedY, 0) });
    if (bedHeat > 0.02) {
      items.push({ handle: fx.bedGlow, matrix: mat4Translate(0, bedY, 0), opacity: bedHeat });
    }
    for (const bi of bedItems) {
      items.push({
        handle: bi.handle,
        matrix: composeMat(bi.x || 0, (bi.y || 0) + bedY, bi.z || 0, 0, 0, 0, bi.sx ?? 1, bi.sy ?? 1, bi.sz ?? 1),
        opacity: bi.opacity ?? 1,
        tint: bi.tint,
      });
    }

    // 共通：Xガントリー・プリントヘッド・ノズル（常に Y=0 で機械的に噛み合う）
    items.push({ handle: gantryHandle, matrix: composeMat(0, 0, headZ + 24) });
    items.push({ handle: headBodyHandle, matrix: composeMat(headX, 0, headZ) });
    items.push({
      handle: nozzleHandle,
      matrix: composeMat(headX, 0, headZ),
      tint: nozzleHeat > 0.05 ? tintRGBA("#FF6E1E", nozzleHeat * 0.78) : undefined,
    });

    // 共通：スプール（swap_user以外）
    if (mode !== "swap_user") {
      items.push({
        handle: spools[activeSpoolId] || spools.sage,
        matrix: composeMat(SPOOL_POS[0], SPOOL_POS[1], SPOOL_POS[2], spoolAngle, 0, 0),
      });
    }

    // 共通：滑らかな3次ベジェフィラメント経路
    if (showFilament) {
      pushFilamentCurve(items, fx.unitCyl, headX, headZ, filamentProgress, filamentHex);
    }

    // 共通：造形中の製品モデル（ビルドプレートと一緒に bedY だけ移動）
    if (showProduct && productHandle) {
      const toCenter = mat4Translate(-productMeta.cx, -productMeta.cy, -productMeta.minZ);
      const placed = mat4Mul(composeMat(0, bedY, BED_Z + productLiftZ, 0, productTiltY, 0), toCenter);
      items.push({
        handle: productHandle,
        matrix: placed,
        axis: productMeta.axis,
        clip: productClip,
        showGoods,
      });
    }

    viewer.renderScene({
      bounds: PRINTER_BOUNDS,
      textSource: textCanvas,
      items,
    });
  }

  return {
    setProduct,
    renderStep({ mode, progress, timeSec, textCanvas, prevColorId }) {
      if (!productHandle) return;
      if (mode === "cad" || mode === "slice" || mode === "diagnose") {
        renderMonitorMode({ mode, progress, textCanvas });
      } else {
        renderPrinterMode({ mode, progress, timeSec, textCanvas, prevColorId });
      }
    },
  };
}
