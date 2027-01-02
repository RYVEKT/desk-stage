/**
 * ヒーロー3Dプレビュー用の具体的なシーン群（3Dモニター・3Dプリンター本体・各ステップ演出）。
 * 外部ライブラリは使わず、model3d.js のプリミティブと座標変換だけで構成する。
 */
import {
  createMesh,
  circle,
  roundRect,
  PROP,
  GLOW,
  mat4Identity,
  mat4Mul,
  mat4Translate,
  mat4Scale,
  mat4RotateX,
  mat4RotateY,
  mat4RotateZ,
} from "./model3d.js?v=20270102-21";

const BED_Z = 34; // ビルドプレート上面の高さ (mm)
const SPOOL_POS = [132, 8, 134];

const MONITOR_BOUNDS = { min: [-148, -76, -6], max: [148, 72, 188] };
const PRINTER_BOUNDS = { min: [-122, -96, 0], max: [164, 96, 222] };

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

/** 3Dデスクトップモニター（デスクマット・スタンド・画面フレーム・キーボード）を作る。 */
function buildMonitorMesh() {
  const m = createMesh();
  const desk = { color: "#E6DDD0", kind: PROP };
  const metal = { color: "#B8B2A8", kind: PROP };
  const stand = { color: "#3A3734", kind: PROP };
  const bezel = { color: "#23211F", kind: PROP };
  const back = { color: "#D7D0C5", kind: PROP };
  const keyBody = { color: "#F4EFE6", kind: PROP };
  const keyCap = { color: "#D8D1C6", kind: PROP };

  // デスクマット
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

/** 3Dプリンター本体の固定部分（ベース・ビルドプレート・フレーム・AIカメラ・スプール腕）。 */
function buildPrinterBaseMesh() {
  const m = createMesh();
  const body = { color: "#F5F0E7", kind: PROP };
  const dark = { color: "#282624", kind: PROP };
  const trim = { color: "#3A3734", kind: PROP };
  const steel = { color: "#C6C1B9", kind: PROP };
  const plate = { color: "#33312E", kind: PROP };
  const plateGrid = { color: "#4A4742", kind: PROP };
  const accent = { color: "#E05A36", kind: PROP };

  // ゴム足＋下部シャシー
  m.prism(roundRect(-114, -84, 114, 84, 12), "z", 0, 6, dark);
  m.prism(roundRect(-116, -86, 116, 86, 12), "z", 6, 26, body);

  // 前面の操作パネル枠（ミニ装飾）
  m.box(-96, -87.2, 10, -44, -85.5, 22, dark);
  m.box(-92, -87.6, 13, -52, -87.0, 19, { color: "#1C242E", kind: PROP });

  // ビルドプレート土台 + PEI磁気プレート
  m.box(-94, -64, 26, 94, 64, 30, steel);
  m.prism(roundRect(-96, -66, 96, 66, 5), "z", 30, BED_Z, plate);
  // 前面のプレート持ち手タブ
  m.prism(roundRect(-24, -74, 24, -65, 3), "z", 30.5, BED_Z, plate);
  // プレート上のグリッド線
  for (let gx = -80; gx <= 80; gx += 20) {
    m.box(gx - 0.5, -62, BED_Z, gx + 0.5, 62, BED_Z + 0.35, plateGrid);
  }
  for (let gy = -60; gy <= 60; gy += 20) {
    m.box(-90, gy - 0.5, BED_Z, 90, gy + 0.5, BED_Z + 0.35, plateGrid);
  }

  // 左右Z軸支柱＆トップビーム
  m.prism(roundRect(-112, -14, -98, 16, 4), "z", 24, 212, dark);
  m.prism(roundRect(98, -14, 112, 16, 4), "z", 24, 212, dark);
  m.prism(roundRect(-112, -14, 112, 16, 4), "z", 198, 214, dark);
  // トップビーム前面のアクセントライン
  m.box(-92, -14.8, 204, 92, -13.6, 208, accent);

  // Z軸リードスクリュー＆ガイドロッド
  m.cylinder("z", -93, 2, 2.4, 26, 200, steel, 14);
  m.cylinder("z", 93, 2, 2.4, 26, 200, steel, 14);

  // 左上コーナーのAI見守りカメラ
  m.box(-98, -22, 184, -80, -10, 198, trim);
  m.cylinder("y", -89, 191, 4.5, -24, -21, steel, 16);
  m.cylinder("y", -89, 191, 2.8, -24.6, -23.5, { color: "#151920", kind: PROP }, 14);

  // 右側面スプールホルダー腕
  m.box(110, 3, 129, 134, 13, 139, trim);
  m.cylinder("x", 8, 134, 6.5, 112, 152, steel, 16);

  return m;
}

/** Z軸に沿って上下するXガントリー。基準 z=0 がレール下端。 */
function buildGantryMesh() {
  const m = createMesh();
  const dark = { color: "#2D2B29", kind: PROP };
  const rail = { color: "#B8B3AA", kind: PROP };
  m.box(-102, -8, -4, -90, 12, 14, dark);
  m.box(90, -8, -4, 102, 12, 14, dark);
  m.box(-94, -4, 1, 94, 8, 10, rail);
  return m;
}

/** プリントヘッド本体（ノズル先端がローカル原点 0,0,0）。 */
function buildHeadBodyMesh() {
  const m = createMesh();
  const body = { color: "#2A2826", kind: PROP };
  const shroud = { color: "#F5F0E7", kind: PROP };
  const metal = { color: "#B8B4AC", kind: PROP };
  const accent = { color: "#E05A36", kind: PROP };

  // ヒートブロック & ヒートシンク
  m.box(-7, -6, 7, 7, 6, 13, metal);
  m.cylinder("z", 0, 0, 4.5, 13, 18, metal, 14);

  // エクストルーダー筐体 & 前面カバー
  m.prism(roundRect(-14, -12, 14, 12, 4), "z", 16, 44, body);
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

  // 左右フランジ
  m.band(circle(0, 0, 36, 28), circle(0, 0, 11, 28), "x", -15, -12, flange);
  m.band(circle(0, 0, 36, 28), circle(0, 0, 11, 28), "x", 12, 15, flange);
  // 回転が分かりやすいスポーク模様（外側フランジ +X側）
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const u = Math.cos(a) * 23;
    const v = Math.sin(a) * 23;
    m.cylinder("x", u, v, 3.4, 14.5, 16, spoke, 10);
  }
  // 巻かれたフィラメント本体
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

  return {
    // プリンター前面ステータスLED
    ledBar: mk((m) => m.box(-34, -87.2, 14, 72, -85.6, 18.5, { color: "#FFFFFF", kind: GLOW })),
    // ビルドプレート加熱グロー
    bedGlow: mk((m) => m.box(-90, -60, BED_Z + 0.5, 90, 60, BED_Z + 1.0, { color: "#FF6A24", alpha: 0.48, kind: GLOW })),
    // 緑キャリブレーションプローブ点（原点中心）
    probeDot: mk((m) => {
      m.cylinder("z", 0, 0, 5.2, 0, 0.9, { color: "#34D399", alpha: 0.9, kind: GLOW }, 18);
      m.band(circle(0, 0, 9.5, 22), circle(0, 0, 7.6, 22), "z", 0, 0.8, { color: "#34D399", alpha: 0.55, kind: GLOW });
    }),
    // ノズル先端の溶融グロー（原点中心）
    hotTip: mk((m) => m.ellipsoid(0, 0, 0, 3.4, 3.4, 3.4, { color: "#FFAE42", alpha: 0.88, kind: GLOW }, 14)),
    // 加熱ウェーブリング（ノズル周囲の熱演出）
    heatRing: mk((m) => m.band(circle(0, 0, 12, 22), circle(0, 0, 10, 22), "z", -0.8, 0.8, { color: "#FF7B2E", alpha: 0.72, kind: GLOW })),
    // AIカメラの見守りスキャンコーン（左上カメラから下向き）
    camCone: mk((m) => {
      const tip = [-89, -22, 190];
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
    // 異常検知の警告ボックス（剥がれた角を囲む）
    warnBox: mk((m) => {
      const st = { color: "#EF4444", alpha: 0.9, kind: GLOW };
      const r = 1.1;
      const x0 = -24, x1 = 24, y0 = -22, y1 = 22, z0 = 0, z1 = 26;
      // 下枠・上枠・柱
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
    // 失敗時の緩んだフィラメント糸くず（テラコッタ色）
    spaghetti: mk((m) => {
      const st = { color: "#E05A36", kind: PROP };
      m.rod(-14, 4, -2, 13, -14, 0.9, st);
      m.rod(-2, 13, 10, 7, -12, 0.9, st);
      m.rod(-18, 9, -6, 17, -8, 0.85, st);
      m.rod(-8, 3, 6, 15, -16, 0.85, st);
    }),
    // 定着改善用のブリム枠（ビルドプレート上）
    brimFrame: mk((m) => {
      const st = { color: "#E05A36", alpha: 0.72, kind: GLOW };
      m.band(roundRect(-72, -52, 72, 52, 12), roundRect(-64, -44, 64, 44, 9), "z", BED_Z + 0.5, BED_Z + 1.2, st);
    }),
    // プライム／パージライン（プレート前端）
    purgeLine: mk((m) => m.box(0, -1.6, 0, 1, 1.6, 1.4, { color: "#FFFFFF", kind: GLOW })),
    // ガイド矢印（下向き・原点先端）
    arrowDown: mk((m) => {
      const st = { color: "#E05A36", alpha: 0.95, kind: GLOW };
      m.coneZ(0, 0, 0, 0.5, 14, 9, st, 14);
      m.cylinder("z", 0, 0, 3.6, 14, 30, st, 14);
    }),
    // ガイドリング（スプール交換位置を示す）
    guideRing: mk((m) => m.band(circle(0, 0, 44, 28), circle(0, 0, 39, 28), "x", -2, 2, { color: "#E05A36", alpha: 0.85, kind: GLOW })),
    // 汎用円柱（フィラメント線・パージコイル用、z=0..1, r=1）
    unitCyl: mk((m) => m.cylinder("z", 0, 0, 1, 0, 1, { color: "#FFFFFF", kind: GLOW }, 14)),
    // CAD用ホログリッド台座（モニター前）
    cadPad: mk((m) => {
      const st = { color: "#38BDF8", alpha: 0.42, kind: GLOW };
      m.band(roundRect(-56, -40, 56, 40, 6), roundRect(-54, -38, 54, 38, 5), "z", -0.5, 0.5, st);
      for (let x = -40; x <= 40; x += 20) m.box(x - 0.35, -38, -0.2, x + 0.35, 38, 0.2, st);
      for (let y = -20; y <= 20; y += 20) m.box(-54, y - 0.35, -0.2, 54, y + 0.35, 0.2, st);
    }),
    // CADスキャンリング
    cadScanRing: mk((m) => m.band(roundRect(-54, -38, 54, 38, 5), roundRect(-51, -35, 51, 35, 4), "z", -0.8, 0.8, { color: "#38BDF8", alpha: 0.85, kind: GLOW })),
  };
}

/** 3Dモニター画面に描くライブ2D UI（CAD設計 / AIスライス / 原因分析）。 */
function drawMonitorScreen(ctx, w, h, mode, p, sceneMeta) {
  ctx.clearRect(0, 0, w, h);

  // 全体背景（落ち着いたダークスレート）
  ctx.fillStyle = "#161B22";
  ctx.fillRect(0, 0, w, h);

  // 上部ウィンドウバー
  ctx.fillStyle = "#212832";
  ctx.fillRect(0, 0, w, 30);
  const dots = ["#EF4444", "#F59E0B", "#22C55E"];
  dots.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(16 + i * 14, 15, 4.2, 0, Math.PI * 2);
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
  ctx.fillText(title, 66, 15);

  // 左側ビューポート領域（3Dモデルが浮かぶ背景）
  const vpW = Math.round(w * 0.62);
  ctx.fillStyle = "#11161D";
  ctx.fillRect(10, 38, vpW - 16, h - 48);

  // ビューポート内のグリッド
  ctx.strokeStyle = mode === "diagnose" ? "rgba(239,68,68,0.14)" : "rgba(56,189,248,0.14)";
  ctx.lineWidth = 1;
  for (let x = 24; x < vpW - 8; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 38);
    ctx.lineTo(x, h - 10);
    ctx.stroke();
  }
  for (let y = 52; y < h - 10; y += 22) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(vpW - 6, y);
    ctx.stroke();
  }

  // 左上ステータスバッジ
  ctx.fillStyle = mode === "diagnose" ? "rgba(239,68,68,0.22)" : mode === "slice" ? "rgba(249,115,22,0.22)" : "rgba(56,189,248,0.22)";
  ctx.fillRect(20, 48, 152, 26);
  ctx.fillStyle = mode === "diagnose" ? "#FCA5A5" : mode === "slice" ? "#FDBA74" : "#7DD3FC";
  ctx.font = '700 13px "Noto Sans JP", sans-serif';
  ctx.fillText(
    mode === "cad" ? `生成中 ${Math.round(p * 100)}%` : mode === "slice" ? `スライス ${Math.round(p * 100)}%` : "異常箇所を特定",
    28,
    61
  );

  // 左下 XYZ軸ギズモ
  const gx = 32, gy = h - 28;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#F87171"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 16, gy); ctx.stroke();
  ctx.strokeStyle = "#4ADE80"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 9, gy + 9); ctx.stroke();
  ctx.strokeStyle = "#60A5FA"; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy - 16); ctx.stroke();

  // 右側パラメータパネル
  const sx = vpW + 4;
  const sw = w - sx - 10;
  ctx.fillStyle = "#1C232D";
  ctx.fillRect(sx, 38, sw, h - 48);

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
  ctx.fillText(mode === "cad" ? "AI 設計パラメータ" : mode === "slice" ? "AI 自動スライス" : "AI 診断と対策", sx + 12, 56);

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

  // 下部プログレスバー
  const barY = h - 24;
  ctx.fillStyle = "#2C3542";
  ctx.fillRect(sx + 10, barY, sw - 20, 8);
  ctx.fillStyle = mode === "diagnose" ? "#EF4444" : mode === "slice" ? "#F97316" : "#38BDF8";
  ctx.fillRect(sx + 10, barY, (sw - 20) * clamp(p, 0, 1), 8);
}

/** 2点を結ぶフィラメント線用のモデル行列（unitCyl: z=0..1, r=1 を変形）。 */
function segmentMatrix(a, b, r) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return mat4Scale(0, 0, 0);
  const ux = dx / len, uy = dy / len, uz = dz / len;
  // Z軸を (ux, uy, uz) へ合わせる直交基底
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

const PROBE_POINTS = [
  [-58, -36],
  [58, -36],
  [58, 36],
  [-58, 36],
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
  const gantryHandle = viewer.uploadMesh(buildGantryMesh());
  const headBodyHandle = viewer.uploadMesh(buildHeadBodyMesh());
  const nozzleHandle = viewer.uploadMesh(buildNozzleMesh());
  const fx = buildFxMeshes(viewer);

  const spools = {
    sage: viewer.uploadMesh(buildSpoolMesh("#4D8B74")),
    terracotta: viewer.uploadMesh(buildSpoolMesh("#E05A36")),
    cobalt: viewer.uploadMesh(buildSpoolMesh("#3A63D8")),
  };

  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 640;
  screenCanvas.height = 375;
  const screenCtx = screenCanvas.getContext("2d");

  let productHandle = null;
  let productMeta = null;

  function setProduct(model, colorId, colorHex, textValue, layers) {
    if (productHandle) viewer.disposeMesh(productHandle);
    productHandle = viewer.uploadMesh(model.mesh);
    const b = model.mesh.bounds;
    productMeta = {
      axis: model.axis,
      cx: (b.min[0] + b.max[0]) / 2,
      cy: (b.min[1] + b.max[1]) / 2,
      minZ: b.min[2],
      maxZ: b.max[2],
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
    drawMonitorScreen(screenCtx, 640, 375, mode, progress, productMeta);

    const p = clamp(progress, 0, 1);
    const maxDim = Math.max(productMeta.w, productMeta.d, productMeta.h, 1);
    const scale = Math.min(0.62, 86 / maxDim);

    // 左側ビューポートの中央手前に3Dモデルを浮かせて配置
    const anchorX = -32;
    const anchorY = -4;
    const anchorZ = 76;

    const items = [{ handle: monitorHandle }];

    // CAD台座グリッド
    const padScale = mode === "cad" ? easeOut(p * 3.2) : 1;
    items.push({
      handle: fx.cadPad,
      matrix: composeMat(anchorX, anchorY, anchorZ - 4, 0.16, 0, 0, padScale * 0.85, padScale * 0.85, 1),
      tint: mode === "diagnose" ? tintRGBA("#EF4444", 0.9) : mode === "slice" ? tintRGBA("#F97316", 0.85) : tintRGBA("#38BDF8", 0.85),
    });

    // 3Dモデルの配置・アニメーション
    const rotZ = mode === "cad" ? -0.35 + p * 0.85 : mode === "slice" ? 0.35 + p * 0.4 : -0.32 + Math.sin(p * Math.PI * 2) * 0.14;
    const tiltX = mode === "diagnose" ? 0.18 : 0.22;
    const tiltY = mode === "diagnose" ? -0.22 : 0;

    // モデル中心を原点に合わせてスケール＆回転
    const toOrigin = mat4Translate(-productMeta.cx, -productMeta.cy, -productMeta.minZ);
    const scaled = mat4Mul(mat4Scale(scale, scale, scale), toOrigin);
    const placed = mat4Mul(composeMat(anchorX, anchorY, anchorZ, tiltX, tiltY, rotZ), scaled);

    if (mode === "cad") {
      const buildClip = clamp(0.06 + easeOut(p) * 0.96, 0.06, 1);
      const cadFx = clamp(1.05 - p * 0.92, 0.1, 1);
      items.push({
        handle: productHandle,
        matrix: placed,
        axis: productMeta.axis,
        clip: buildClip,
        cadEffect: cadFx,
        showGoods: false,
      });
      // 上昇するCADスキャンリング
      const ringZ = anchorZ + productMeta.h * scale * buildClip;
      items.push({
        handle: fx.cadScanRing,
        matrix: composeMat(anchorX, anchorY, ringZ, tiltX, 0, rotZ, 0.84, 0.84, 1),
        opacity: 1 - p * 0.4,
      });
    } else if (mode === "slice") {
      const slicerZ = lerp(productMeta.minZ, productMeta.maxZ, easeInOut(p));
      items.push({
        handle: productHandle,
        matrix: placed,
        axis: productMeta.axis,
        clip: 1,
        slicerZ,
        showGoods: false,
      });
      // 走査面に合わせたオレンジ枠
      const ringZ = anchorZ + (slicerZ - productMeta.minZ) * scale;
      items.push({
        handle: fx.cadScanRing,
        matrix: composeMat(anchorX, anchorY, ringZ, tiltX, 0, rotZ, 0.86, 0.86, 1),
        tint: tintRGBA("#FF7A24", 1),
      });
    } else {
      // diagnose: 1層目が浮いたスタンド＋赤い警告枠
      items.push({
        handle: productHandle,
        matrix: placed,
        axis: productMeta.axis,
        clip: 0.2,
        showGoods: false,
      });
      const pulse = 0.55 + 0.45 * Math.sin(p * Math.PI * 6);
      items.push({
        handle: fx.warnBox,
        matrix: composeMat(anchorX - 18, anchorY - 8, anchorZ - 4, tiltX, tiltY, rotZ, 0.8, 0.8, 0.8),
        opacity: pulse,
      });
    }

    viewer.renderScene({
      bounds: MONITOR_BOUNDS,
      textSource: textCanvas,
      screenSource: screenCanvas,
      screenDirty: true,
      items,
    });
  }

  /** 3Dプリンター本体シーン（自動準備 / 印刷 / 完了 / 異常検知 / 再調整 / 材料交換）を描画。 */
  function renderPrinterMode({ mode, progress, timeSec, textCanvas, prevColorId = "terracotta" }) {
    const p = clamp(progress, 0, 1);
    const items = [{ handle: printerBaseHandle }];

    // 既定の状態
    let headX = 0;
    let headY = 0;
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
    let filamentProgress = 1; // 1=ヘッドまで到達、0=スプールへ収納済み

    if (mode === "prep") {
      // 自動水平出し（5点プローブ）→ 予熱 → プライムライン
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
        headY = lerp(prevPt[1], nextPt[1], moveT);
        // タッチプローブの上下動作
        const dip = local > 0.52 ? Math.sin(((local - 0.52) / 0.48) * Math.PI) : 0;
        headZ = BED_Z + 18 - dip * 16.5;

        // 測定済みの点に緑のキャリブレーションドットを表示
        const doneCount = idx + (local > 0.72 ? 1 : 0);
        for (let i = 0; i < doneCount; i++) {
          items.push({
            handle: fx.probeDot,
            matrix: composeMat(PROBE_POINTS[i][0], PROBE_POINTS[i][1], BED_Z + 0.6),
          });
        }
      } else {
        // 5点すべて完了ドット維持 + 前端のプライムライン吐出
        for (const pt of PROBE_POINTS) {
          items.push({ handle: fx.probeDot, matrix: composeMat(pt[0], pt[1], BED_Z + 0.6), opacity: 0.75 });
        }
        const purgeP = (p - 0.72) / 0.28;
        headX = lerp(-68, 68, easeInOut(purgeP));
        headY = -56;
        headZ = BED_Z + 1.4;
        const len = Math.max(2, headX - -68);
        items.push({
          handle: fx.purgeLine,
          matrix: composeMat(-68, -56, BED_Z + 0.4, 0, 0, 0, len, 1, 1),
          tint: tintRGBA(productMeta.colorHex, 1),
        });
        items.push({ handle: fx.hotTip, matrix: composeMat(headX, headY, headZ) });
      }
    } else if (mode === "print") {
      // 積層印刷 + ヘッド追従 + スプール回転 + AIカメラ見守り
      ledHex = "#2F6B52";
      bedHeat = 0.48;
      nozzleHeat = 0.9;
      showProduct = true;
      productClip = clamp(p, 0.02, 1);
      spoolAngle = -timeSec * 1.4;

      const curH = productMeta.h * productClip;
      const halfW = productMeta.w * 0.42;
      const halfD = productMeta.d * 0.36;
      headX = Math.sin(timeSec * 5.2) * halfW;
      headY = Math.cos(timeSec * 3.1) * halfD;
      headZ = BED_Z + curH + 0.6;

      items.push({ handle: fx.hotTip, matrix: composeMat(headX, headY, headZ) });
      items.push({ handle: fx.camCone, opacity: 0.75 + 0.25 * Math.sin(timeSec * 3) });
    } else if (mode === "done") {
      // 完了：ガントリー退避・緑LED・完成品＋使用小物
      ledHex = "#22C55E";
      bedHeat = 0.08;
      nozzleHeat = 0.05;
      headX = 72;
      headY = 18;
      headZ = 136;
      showProduct = true;
      productClip = 1;
      showGoods = true;
    } else if (mode === "inspect") {
      // 失敗状態の確認：1層目が浮いた造形物 + 糸くず + AIカメラの赤スキャン＆警告枠
      ledHex = Math.sin(timeSec * 7) > 0 ? "#EF4444" : "#F59E0B";
      bedHeat = 0.12;
      nozzleHeat = 0.15;
      headX = 72;
      headY = 18;
      headZ = 122;
      showProduct = true;
      productClip = 0.18;
      productTiltY = -0.19; // 左側がめくれ上がっている
      productLiftZ = 10;

      // 緩んだ糸くず
      items.push({
        handle: fx.spaghetti,
        matrix: composeMat(-34, -18, BED_Z + 1),
      });
      // AIカメラの異常スキャンコーン（赤系）
      items.push({
        handle: fx.camCone,
        tint: tintRGBA("#EF4444", 0.9),
        opacity: 0.8 + 0.2 * Math.sin(timeSec * 6),
      });
      // めくれ角の警告枠
      items.push({
        handle: fx.warnBox,
        matrix: composeMat(-40, -14, BED_Z + 1, 0, 0, 0, 1.05, 1.05, 0.9),
        opacity: 0.5 + 0.5 * Math.sin(timeSec * 8),
      });
    } else if (mode === "recal") {
      // 設定修正＆再調整：台をより高温に予熱 + ブリム追加 + Zオフセット補正
      ledHex = p > 0.8 ? "#22C55E" : "#F59E0B";
      bedHeat = lerp(0.35, 0.95, easeOut(p));
      nozzleHeat = lerp(0.4, 0.9, easeOut(p));
      // 定着改善ブリム枠が浮かび上がる
      items.push({ handle: fx.brimFrame, opacity: easeOut(p * 1.4) });

      // 中央＋左右2点でZオフセット微調整
      const pts = [[-48, 0], [0, 0], [48, 0]];
      const seg = p * pts.length;
      const idx = Math.min(pts.length - 1, Math.floor(seg));
      const local = seg - idx;
      const prevPt = idx === 0 ? [55, 10] : pts[idx - 1];
      const nextPt = pts[idx];
      const mv = easeInOut(clamp(local / 0.5, 0, 1));
      headX = lerp(prevPt[0], nextPt[0], mv);
      headY = lerp(prevPt[1], nextPt[1], mv);
      const dip = local > 0.5 ? Math.sin(((local - 0.5) / 0.5) * Math.PI) : 0;
      headZ = BED_Z + 18 - dip * 16.5;

      const doneCount = idx + (local > 0.7 ? 1 : 0);
      for (let i = 0; i < doneCount; i++) {
        items.push({ handle: fx.probeDot, matrix: composeMat(pts[i][0], pts[i][1], BED_Z + 0.8) });
      }
    } else if (mode === "heat") {
      // ノズル予熱（古い材料を挿した状態でサービス位置へ移動し加熱）
      activeSpoolId = prevColorId;
      filamentHex = "#E05A36";
      ledHex = "#F59E0B";
      nozzleHeat = easeOut(p);
      headX = 0;
      headY = -16;
      headZ = BED_Z + 62;

      // 上昇する熱リング演出
      for (let i = 0; i < 3; i++) {
        const phase = (p * 2.4 + i / 3) % 1;
        const sc = 0.9 + phase * 1.15;
        items.push({
          handle: fx.heatRing,
          matrix: composeMat(headX, headY, headZ - 2 + phase * 28, 0, 0, 0, sc, sc, 1.4),
          opacity: (1 - phase * 0.85) * 0.9 * Math.max(0.35, nozzleHeat),
        });
      }
      items.push({ handle: fx.hotTip, matrix: composeMat(headX, headY, headZ), opacity: nozzleHeat });
    } else if (mode === "unload") {
      // 古い材料を自動で逆送・排出
      activeSpoolId = prevColorId;
      filamentHex = "#E05A36";
      ledHex = "#F59E0B";
      nozzleHeat = 0.85;
      headX = 0;
      headY = -16;
      headZ = BED_Z + 62;
      spoolAngle = p * Math.PI * 3.5; // 逆回転で巻き取る
      filamentProgress = clamp(1 - p * 0.78, 0.22, 1);

      // 排出方向を示す動くビーズ（ヘッドからスプールへ）
      for (let i = 0; i < 4; i++) {
        const ph = (p * 2.6 + i / 4) % 1;
        const bx = lerp(headX, SPOOL_POS[0] - 10, ph);
        const bz = lerp(headZ + 54, SPOOL_POS[2] + 26, ph) + Math.sin(ph * Math.PI) * 32;
        items.push({
          handle: fx.hotTip,
          matrix: composeMat(bx, lerp(headY, SPOOL_POS[1], ph), bz, 0, 0, 0, 1.15, 1.15, 1.15),
          tint: tintRGBA("#F59E0B", 1),
        });
      }
    } else if (mode === "swap_user") {
      // あなたの番です：古いスプールが外れ、青いスプールをセットするガイド演出
      ledHex = "#E05A36";
      nozzleHeat = 0.7;
      headX = 0;
      headY = -16;
      headZ = BED_Z + 62;
      showFilament = false;

      // 古いスプールが右へ外れて消える
      const outP = clamp(p / 0.42, 0, 1);
      if (outP < 0.98) {
        items.push({
          handle: spools[prevColorId],
          matrix: composeMat(SPOOL_POS[0] + easeOut(outP) * 44, SPOOL_POS[1], SPOOL_POS[2]),
          opacity: 1 - outP,
        });
      }
      // 新しい青いスプールが右からスライド装着
      const inP = clamp((p - 0.28) / 0.45, 0, 1);
      if (inP > 0.01) {
        items.push({
          handle: spools[productMeta.colorId],
          matrix: composeMat(SPOOL_POS[0] + (1 - easeOut(inP)) * 46, SPOOL_POS[1], SPOOL_POS[2]),
          opacity: easeOut(inP),
        });
      }
      // スプール位置の点滅ガイドリング & 差込矢印
      const pulse = 0.55 + 0.45 * Math.sin(p * Math.PI * 6);
      items.push({
        handle: fx.guideRing,
        matrix: composeMat(SPOOL_POS[0], SPOOL_POS[1], SPOOL_POS[2]),
        opacity: pulse,
      });
      const bob = Math.sin(p * Math.PI * 6) * 6;
      items.push({
        handle: fx.arrowDown,
        matrix: composeMat(headX, headY, headZ + 66 + bob),
        opacity: 0.95,
      });
      // 後半で新しい青フィラメントが差し込まれていく
      if (p > 0.65) {
        showFilament = true;
        filamentHex = productMeta.colorHex;
        filamentProgress = (p - 0.65) / 0.35;
      }
    } else if (mode === "purge") {
      // 色が切り替わるまでパージ吐出（テラコッタ → 混色 → コバルト青）
      activeSpoolId = productMeta.colorId;
      filamentHex = productMeta.colorHex;
      ledHex = p > 0.85 ? "#22C55E" : "#3A63D8";
      nozzleHeat = 0.92;
      headX = -52;
      headY = -36;
      headZ = BED_Z + 30;
      spoolAngle = -p * Math.PI * 2.5;

      // ノズル直下に溜まるパージコイル（色が徐々に青へ切り替わる）
      const rings = 9;
      const shown = Math.max(1, Math.ceil(p * rings));
      const palette = ["#E05A36", "#D95D48", "#B55D76", "#8360A8", "#5862C6", "#3A63D8", "#3A63D8", "#3A63D8", "#3A63D8"];
      for (let i = 0; i < shown; i++) {
        const ang = i * 1.1;
        const r = 6 - i * 0.35;
        const cx = headX + Math.cos(ang) * 2.2;
        const cy = headY + Math.sin(ang) * 2.2;
        const cz = BED_Z + 1 + i * 2.5;
        items.push({
          handle: fx.unitCyl,
          matrix: composeMat(cx, cy, cz, 0, 0, 0, Math.max(2.5, r), Math.max(2.5, r), 2.3),
          tint: tintRGBA(palette[i], 1),
        });
      }
      // 垂れ下がる溶融ストランド
      const streamColor = p < 0.35 ? "#E05A36" : p < 0.6 ? "#8360A8" : "#3A63D8";
      items.push({
        handle: fx.unitCyl,
        matrix: segmentMatrix([headX, headY, BED_Z + shown * 2.4], [headX, headY, headZ], 1.4),
        tint: tintRGBA(streamColor, 1),
      });
      items.push({ handle: fx.hotTip, matrix: composeMat(headX, headY, headZ) });
    }

    // 共通：ステータスLEDバー
    items.push({ handle: fx.ledBar, tint: tintRGBA(ledHex, 1) });

    // 共通：ヒートベッド発光
    if (bedHeat > 0.02) {
      items.push({ handle: fx.bedGlow, opacity: bedHeat });
    }

    // 共通：Xガントリー・プリントヘッド・ノズル
    items.push({ handle: gantryHandle, matrix: composeMat(0, 0, headZ + 24) });
    items.push({ handle: headBodyHandle, matrix: composeMat(headX, headY, headZ) });
    items.push({
      handle: nozzleHandle,
      matrix: composeMat(headX, headY, headZ),
      tint: nozzleHeat > 0.05 ? tintRGBA("#FF6E1E", nozzleHeat * 0.78) : undefined,
    });

    // 共通：スプール（swap_user以外）
    if (mode !== "swap_user") {
      items.push({
        handle: spools[activeSpoolId] || spools.sage,
        matrix: composeMat(SPOOL_POS[0], SPOOL_POS[1], SPOOL_POS[2], spoolAngle, 0, 0),
      });
    }

    // 共通：スプールからヘッドへのフィラメントガイド線
    if (showFilament && filamentProgress > 0.02) {
      const p0 = [SPOOL_POS[0] - 8, SPOOL_POS[1], SPOOL_POS[2] + 26];
      const p1 = [108, 6, 192];
      const p2 = [lerp(108, headX, 0.55), lerp(6, headY, 0.55), Math.min(208, Math.max(headZ + 68, 196))];
      const p3 = [headX, headY, headZ + 52];
      const pts = [p0, p1, p2, p3];
      const totalSegs = pts.length - 1;
      const drawAmt = filamentProgress * totalSegs;
      for (let i = 0; i < totalSegs; i++) {
        const segP = clamp(drawAmt - i, 0, 1);
        if (segP <= 0.01) break;
        const a = pts[i];
        const b = [
          lerp(a[0], pts[i + 1][0], segP),
          lerp(a[1], pts[i + 1][1], segP),
          lerp(a[2], pts[i + 1][2], segP),
        ];
        items.push({
          handle: fx.unitCyl,
          matrix: segmentMatrix(a, b, 1.45),
          tint: tintRGBA(filamentHex, 1),
        });
      }
    }

    // 共通：造形中の製品モデル
    if (showProduct && productHandle) {
      const toCenter = mat4Translate(-productMeta.cx, -productMeta.cy, -productMeta.minZ);
      const placed = mat4Mul(composeMat(0, 0, BED_Z + productLiftZ, 0, productTiltY, 0), toCenter);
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
