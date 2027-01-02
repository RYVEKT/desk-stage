/**
 * 小さなWebGLビューア。形は寸法(mm)から組み立てたメッシュで、外部ライブラリは使わない。
 * x=幅、y=奥行き（手前が小さい）、z=高さ。
 * 単体モデルの表示に加え、複数パーツの座標変換・モニター画面テクスチャ・CAD/スライス表現に対応する。
 */

const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute vec4 aCol;
attribute vec3 aTex;
uniform mat4 uVp;
uniform mat4 uModel;
uniform mat3 uNormalMat;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNor;
varying vec4 vCol;
varying vec3 vTex;
void main() {
  vLocalPos = aPos;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNor = uNormalMat * aNor;
  vCol = aCol;
  vTex = aTex;
  gl_Position = uVp * wp;
}`;

// aTex.z: 0=印刷する部分 1=手持ちのグッズ 2=文字 3=機材パーツ 4=モニター画面 5=発光エフェクト
const FRAG = `
precision highp float;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNor;
varying vec4 vCol;
varying vec3 vTex;
uniform vec3 uEye;
uniform vec3 uAxis;
uniform float uClip;
uniform float uClipping;
uniform float uShowGoods;
uniform float uPitch;
uniform float uAlpha;
uniform float uCadEffect;
uniform float uSlicerZ;
uniform vec4 uTint;
uniform sampler2D uText;
uniform sampler2D uScreen;

void main() {
  float kind = vTex.z;

  // 4: モニター・本体液晶スクリーン
  if (kind > 3.5 && kind < 4.5) {
    vec4 tex = texture2D(uScreen, vTex.xy);
    vec3 n = normalize(vNor);
    vec3 eye = normalize(uEye - vWorldPos);
    float sheen = pow(1.0 - max(dot(n, eye), 0.0), 4.0) * 0.08;
    vec3 col = min(tex.rgb + vec3(sheen), vec3(1.0));
    float a = tex.a * uAlpha;
    gl_FragColor = vec4(col * a, a);
    return;
  }

  // 5: 発光エフェクト（LED・プローブ点・スキャン光・警告枠・熱演出）
  if (kind > 4.5) {
    vec3 col = mix(vCol.rgb, uTint.rgb, uTint.a);
    float a = vCol.a * uAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col * a, a);
    return;
  }

  bool isProp = kind > 2.5 && kind < 3.5;
  bool goods = kind > 0.5 && kind < 1.5;
  bool isText = kind > 1.5 && kind < 2.5;

  float along = dot(vLocalPos, uAxis);
  if (goods) {
    if (uShowGoods < 0.5) discard;
  } else if (!isProp) {
    if (uClipping > 0.5 && along > uClip) discard;
  }

  float alpha = vCol.a * uAlpha;
  if (isText) {
    if (texture2D(uText, vTex.xy).a < 0.5) discard;
  }

  vec3 n = normalize(vNor);
  vec3 eye = normalize(uEye - vWorldPos);
  vec3 col = vCol.rgb;

  if (dot(n, eye) < 0.0) {
    if (goods || isProp) {
      n = -n;
    } else {
      vec3 q = vLocalPos / 5.0;
      float grid = step(0.82, fract(q.x + q.z)) + step(0.82, fract(q.x - q.z + q.y));
      vec3 innerCol = mix(col * 0.72, col * 0.92, clamp(grid, 0.0, 1.0));
      if (uCadEffect > 0.01) {
        innerCol = mix(innerCol, vec3(0.24, 0.78, 0.92), uCadEffect * 0.65);
      }
      gl_FragColor = vec4(innerCol * alpha, alpha);
      return;
    }
  }

  vec3 keyDir = normalize(vec3(-0.45, -0.72, 0.86));
  vec3 fillDir = normalize(vec3(0.82, -0.28, 0.24));
  float key = max(dot(n, keyDir), 0.0);
  float fill = max(dot(n, fillDir), 0.0);
  float hemi = mix(0.66, 0.78, n.z * 0.5 + 0.5);
  vec3 lit = col * (hemi + 0.32 * key + 0.11 * fill);

  if (isProp) {
    vec3 halfVec = normalize(keyDir + eye);
    float spec = pow(max(dot(n, halfVec), 0.0), 28.0);
    float rim = pow(1.0 - max(dot(n, eye), 0.0), 3.2);
    lit += vec3(spec * 0.14 + rim * 0.06);
    if (uTint.a > 0.001) {
      lit = mix(lit, uTint.rgb, uTint.a);
    }
  } else if (!goods) {
    float side = 1.0 - abs(dot(n, uAxis));
    float f = fract(along / uPitch);
    float layerShade = uSlicerZ > -9000.0 && vLocalPos.z < uSlicerZ ? 0.18 : 0.10;
    lit *= 1.0 - layerShade * side * smoothstep(0.55, 1.0, f);

    // 印刷中の最上層ハイライト
    if (uClipping > 0.5 && uClip - along < uPitch) {
      vec3 edgeCol = uCadEffect > 0.01 ? vec3(0.45, 0.93, 1.0) : vec3(1.0, 0.93, 0.72);
      lit = mix(lit, edgeCol, 0.78);
    }

    // CAD生成中の設計グリッド＆ワイヤーフレーム演出
    if (uCadEffect > 0.01) {
      vec3 g = abs(fract(vLocalPos / 12.0 - 0.5) - 0.5) / 0.06;
      float line = 1.0 - clamp(min(min(g.x, g.y), g.z), 0.0, 1.0);
      vec3 cadBase = mix(lit, vec3(0.16, 0.62, 0.78), uCadEffect * 0.55);
      lit = mix(cadBase, vec3(0.55, 0.95, 1.0), line * uCadEffect * 0.85);
    }

    // スライサー走査面（オレンジの水平バンド）
    if (uSlicerZ > -9000.0) {
      float dz = abs(vLocalPos.z - uSlicerZ);
      if (dz < 2.6) {
        float band = 1.0 - dz / 2.6;
        lit = mix(lit, vec3(1.0, 0.56, 0.24), band * 0.88);
      } else if (vLocalPos.z < uSlicerZ) {
        vec3 q = vLocalPos / 8.0;
        float infill = step(0.88, fract(q.x + q.y)) + step(0.88, fract(q.x - q.y));
        lit = mix(lit, vec3(0.98, 0.72, 0.45), clamp(infill, 0.0, 1.0) * 0.16);
      }
    }

    if (uTint.a > 0.001) {
      lit = mix(lit, uTint.rgb, uTint.a);
    }
  } else {
    float rim = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
    lit += rim * 0.18;
  }

  gl_FragColor = vec4(min(lit, vec3(1.0)) * alpha, alpha);
}`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export const PRINTED = 0;
export const GOODS = 1;
export const TEXT = 2;
export const PROP = 3;
export const SCREEN = 4;
export const GLOW = 5;

/** 形を足していくための入れ物。 */
export function createMesh() {
  const solid = [];
  const clear = [];
  const box3 = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const all = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };

  const grow = (b, p) => {
    for (let i = 0; i < 3; i++) {
      b.min[i] = Math.min(b.min[i], p[i]);
      b.max[i] = Math.max(b.max[i], p[i]);
    }
  };
  const tri = (ps, ns, style, uvs) => {
    const { color = "#FFFFFF", alpha = 1, kind = PRINTED } = style;
    const c = hex(color);
    const out = alpha < 1 ? clear : solid;
    for (let i = 0; i < 3; i++) {
      const uv = uvs ? uvs[i] : [0, 0];
      out.push(...ps[i], ...ns[i], ...c, alpha, uv[0], uv[1], kind);
      // 文字の面は余白が大きいので、寸法には数えない
      if (kind !== TEXT) grow(all, ps[i]);
      if (kind === PRINTED) grow(box3, ps[i]);
    }
  };
  const quad = (a, b, c, d, n, style, uv) => {
    const ns = Array.isArray(n[0]) ? n : [n, n, n, n];
    tri([a, b, c], [ns[0], ns[1], ns[2]], style, uv && [uv[0], uv[1], uv[2]]);
    tri([a, c, d], [ns[0], ns[2], ns[3]], style, uv && [uv[0], uv[2], uv[3]]);
  };

  /** 2次元の点を、axis 方向に a〜b まで押し出す位置に置く。 */
  const place = (axis, u, v, w) => (axis === "x" ? [w, u, v] : axis === "y" ? [u, w, v] : [u, v, w]);

  function box(x0, y0, z0, x1, y1, z1, style) {
    const p = (x, y, z) => [x, y, z];
    quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), [0, -1, 0], style);
    quad(p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), [0, 1, 0], style);
    quad(p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1), [-1, 0, 0], style);
    quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), [1, 0, 0], style);
    quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), [0, 0, -1], style);
    quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), [0, 0, 1], style);
  }

  /** 凸な輪郭を押し出す。輪郭は [u, v, 法線u, 法線v] の並び。 */
  function prism(outline, axis, a, b, style) {
    const nA = place(axis, 0, 0, -1);
    const nB = place(axis, 0, 0, 1);
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const p = outline[i];
      const q = outline[(i + 1) % n];
      const np = place(axis, p[2], p[3], 0);
      const nq = place(axis, q[2], q[3], 0);
      quad(place(axis, p[0], p[1], a), place(axis, q[0], q[1], a), place(axis, q[0], q[1], b), place(axis, p[0], p[1], b), [np, nq, nq, np], style);
      if (i > 0 && i < n - 1) {
        tri([outline[0], p, q].map((o) => place(axis, o[0], o[1], a)), [nA, nA, nA], style);
        tri([outline[0], p, q].map((o) => place(axis, o[0], o[1], b)), [nB, nB, nB], style);
      }
    }
  }

  /** 同じ点数の外周と内周のあいだを押し出す（枠・アーチ）。open=true なら両端に面を張る。 */
  function band(outer, inner, axis, a, b, style, open = false) {
    const n = outer.length;
    const last = open ? n - 1 : n;
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n;
      const o = outer[i];
      const p = outer[j];
      const s = inner[i];
      const t = inner[j];
      const N = (k, sign) => place(axis, k[2] * sign, k[3] * sign, 0);
      quad(place(axis, o[0], o[1], a), place(axis, p[0], p[1], a), place(axis, p[0], p[1], b), place(axis, o[0], o[1], b), [N(o, 1), N(p, 1), N(p, 1), N(o, 1)], style);
      quad(place(axis, s[0], s[1], a), place(axis, t[0], t[1], a), place(axis, t[0], t[1], b), place(axis, s[0], s[1], b), [N(s, -1), N(t, -1), N(t, -1), N(s, -1)], style);
      for (const [w, sign] of [[a, -1], [b, 1]]) {
        quad(place(axis, o[0], o[1], w), place(axis, p[0], p[1], w), place(axis, t[0], t[1], w), place(axis, s[0], s[1], w), place(axis, 0, 0, sign), style);
      }
    }
    if (open) {
      for (const i of [0, n - 1]) {
        const o = outer[i];
        const s = inner[i];
        quad(place(axis, o[0], o[1], a), place(axis, s[0], s[1], a), place(axis, s[0], s[1], b), place(axis, o[0], o[1], b), place(axis, 0, i ? -1 : -1, 0), style);
      }
    }
  }

  function cylinder(axis, u, v, r, a, b, style, seg = 36) {
    prism(circle(u, v, r, seg), axis, a, b, style);
  }

  /** 円錐台（ノズル先端など）。z軸方向に z0(r0) -> z1(r1)。 */
  function coneZ(cx, cy, z0, r0, z1, r1, style, seg = 20) {
    const dz = z1 - z0;
    const dr = r0 - r1;
    const len = Math.hypot(dz, dr) || 1;
    const nr = dz / len;
    const nz = dr / len;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p0 = [cx + c0 * r0, cy + s0 * r0, z0];
      const p1 = [cx + c1 * r0, cy + s1 * r0, z0];
      const p2 = [cx + c1 * r1, cy + s1 * r1, z1];
      const p3 = [cx + c0 * r1, cy + s0 * r1, z1];
      const n0 = [c0 * nr, s0 * nr, nz];
      const n1 = [c1 * nr, s1 * nr, nz];
      quad(p0, p1, p2, p3, [n0, n1, n1, n0], style);
      if (r0 > 0.01) tri([[cx, cy, z0], p1, p0], [[0, 0, -1], [0, 0, -1], [0, 0, -1]], style);
      if (r1 > 0.01) tri([[cx, cy, z1], p3, p2], [[0, 0, 1], [0, 0, 1], [0, 0, 1]], style);
    }
  }

  function ellipsoid(cx, cy, cz, rx, ry, rz, style, seg = 28) {
    const at = (i, j) => {
      const th = (i / seg) * Math.PI * 2;
      const ph = (j / (seg / 2)) * Math.PI - Math.PI / 2;
      const n = [Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph)];
      const nn = [n[0] / rx, n[1] / ry, n[2] / rz];
      const len = Math.hypot(...nn);
      return [[cx + n[0] * rx, cy + n[1] * ry, cz + n[2] * rz], nn.map((v) => v / len)];
    };
    for (let j = 0; j < seg / 2; j++) {
      for (let i = 0; i < seg; i++) {
        const [a, na] = at(i, j);
        const [b, nb] = at(i + 1, j);
        const [c, nc] = at(i + 1, j + 1);
        const [d, nd] = at(i, j + 1);
        quad(a, b, c, d, [na, nb, nc, nd], style);
      }
    }
  }

  /** 2点を結ぶ細い棒（四角い断面）。xz平面の中だけで傾く。 */
  function rod(x0, z0, x1, z1, y, r, style) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-4) return;
    const n = [(z1 - z0) / len, -(x1 - x0) / len];
    const o = [
      [x0 + n[0] * r, z0 + n[1] * r, n[0], n[1]],
      [x1 + n[0] * r, z1 + n[1] * r, n[0], n[1]],
      [x1 - n[0] * r, z1 - n[1] * r, -n[0], -n[1]],
      [x0 - n[0] * r, z0 - n[1] * r, -n[0], -n[1]],
    ];
    prism(o, "y", y - r, y + r, style);
  }

  /** モニター等のスクリーン面（a=左下, b=右下, c=右上, d=左上）。 */
  function screenQuad(a, b, c, d, normal) {
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
    quad(a, b, c, d, normal, { color: "#FFFFFF", kind: SCREEN }, uv);
  }

  /** 文字の面を少しずつ重ねて、浮き彫りに見せる。face: 手前(-y) か 右(+x)。 */
  function text(face, c, w, h, depth, color) {
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const d = (depth * i) / steps;
      const style = { color, kind: TEXT };
      if (face === "front") {
        const y = c[1] - d;
        quad([c[0] - w / 2, y, c[2] - h / 2], [c[0] + w / 2, y, c[2] - h / 2], [c[0] + w / 2, y, c[2] + h / 2], [c[0] - w / 2, y, c[2] + h / 2], [0, -1, 0], style, uv);
      } else {
        const x = c[0] + d;
        quad([x, c[1] - w / 2, c[2] - h / 2], [x, c[1] + w / 2, c[2] - h / 2], [x, c[1] + w / 2, c[2] + h / 2], [x, c[1] - w / 2, c[2] + h / 2], [1, 0, 0], style, uv);
      }
    }
  }

  return { solid, clear, bounds: box3, full: all, box, prism, band, cylinder, coneZ, ellipsoid, rod, screenQuad, text, quad };
}

export function circle(u, v, r, seg = 36, from = 0, to = Math.PI * 2) {
  const closed = Math.abs(to - from - Math.PI * 2) < 1e-6;
  const n = closed ? seg : seg + 1;
  return Array.from({ length: n }, (_, i) => {
    const t = from + ((to - from) * i) / seg;
    return [u + Math.cos(t) * r, v + Math.sin(t) * r, Math.cos(t), Math.sin(t)];
  });
}

export function roundRect(u0, v0, u1, v1, r, seg = 7) {
  const pts = [];
  const corner = (cu, cv, from) => pts.push(...circle(cu, cv, r, seg, from, from + Math.PI / 2));
  corner(u1 - r, v1 - r, 0);
  corner(u0 + r, v1 - r, Math.PI / 2);
  corner(u0 + r, v0 + r, Math.PI);
  corner(u1 - r, v0 + r, Math.PI * 1.5);
  return pts;
}

// ---------- matrix ----------
export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
export function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
export function mat4Translate(x, y, z) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}
export function mat4Scale(sx, sy, sz) {
  return new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1]);
}
export function mat4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}
export function mat4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}
export function mat4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function normalMatrix3(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2];
  const a10 = m[4], a11 = m[5], a12 = m[6];
  const a20 = m[8], a21 = m[9], a22 = m[10];
  const b01 = a22 * a11 - a12 * a21;
  const b11 = -a22 * a10 + a12 * a20;
  const b21 = a21 * a10 - a11 * a20;
  let det = a00 * b01 + a01 * b11 + a02 * b21;
  if (Math.abs(det) < 1e-8) return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  det = 1 / det;
  // transpose of inverse (column-major)
  return new Float32Array([
    b01 * det,
    (-a22 * a01 + a02 * a21) * det,
    (a12 * a01 - a02 * a11) * det,
    b11 * det,
    (a22 * a00 - a02 * a20) * det,
    (-a12 * a00 + a02 * a10) * det,
    b21 * det,
    (-a21 * a00 + a01 * a20) * det,
    (a11 * a00 - a01 * a10) * det,
  ]);
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
function lookAt(eye, at) {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const norm = (a) => a.map((v) => v / Math.hypot(...a));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = norm(sub(eye, at));
  const x = norm(cross([0, 0, 1], z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

/** どの向きに回しても枠からはみ出さず、大きさも変わらない距離。箱を回したときの円筒で測る。 */
function fitDistance(b, pitch, fov, aspect) {
  const r = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1]) / 2;
  const hz = (b.max[2] - b.min[2]) / 2;
  const tan = Math.tan(fov / 2) * 0.96;
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  let dist = 1;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const z of [-hz, hz]) {
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const near = -y * cos + z * sin;
      const up = z * cos + y * sin;
      dist = Math.max(dist, near + Math.abs(up) / tan, near + Math.abs(x) / (tan * aspect));
    }
  }
  return dist;
}

const IDENTITY = mat4Identity();
const ZERO_TINT = new Float32Array([0, 0, 0, 0]);

/** 使えない環境では null を返す。 */
export function createViewer(canvas, options = {}) {
  const offscreen = Boolean(options.offscreen);
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: offscreen,
  });
  if (!gl) return null;

  const STRIDE = 13;
  let program;
  let loc;
  let textTexture;
  let screenTexture;
  let legacyBuffers = null;
  let legacyModel = null;
  let legacyTextSource = null;
  const handles = new Set();
  let lost = false;

  const view = { yaw: -0.5, pitch: 0.36, zoom: 1, offset: [0, 0, 0], clip: 1 };

  function makeTexture() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    return t;
  }

  function init() {
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    loc = {};
    ["aPos", "aNor", "aCol", "aTex"].forEach((k) => (loc[k] = gl.getAttribLocation(program, k)));
    [
      "uVp", "uModel", "uNormalMat", "uEye", "uAxis", "uClip", "uClipping",
      "uShowGoods", "uPitch", "uAlpha", "uCadEffect", "uSlicerZ", "uTint", "uText", "uScreen",
    ].forEach((k) => (loc[k] = gl.getUniformLocation(program, k)));
    textTexture = makeTexture();
    screenTexture = makeTexture();
    legacyBuffers = { solid: gl.createBuffer(), clear: gl.createBuffer() };
    return true;
  }

  function uploadHandleBuffers(h) {
    h.solidBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, h.solidBuf);
    gl.bufferData(gl.ARRAY_BUFFER, h.solidData, gl.STATIC_DRAW);
    h.clearBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, h.clearBuf);
    gl.bufferData(gl.ARRAY_BUFFER, h.clearData, gl.STATIC_DRAW);
  }

  function uploadMesh(mesh) {
    const h = {
      solidData: new Float32Array(mesh.solid),
      solidCount: mesh.solid.length / STRIDE,
      clearData: new Float32Array(mesh.clear),
      clearCount: mesh.clear.length / STRIDE,
      bounds: mesh.bounds,
      full: mesh.full,
      solidBuf: null,
      clearBuf: null,
    };
    if (!lost) uploadHandleBuffers(h);
    handles.add(h);
    return h;
  }

  function disposeMesh(h) {
    if (!h) return;
    handles.delete(h);
    if (!lost) {
      if (h.solidBuf) gl.deleteBuffer(h.solidBuf);
      if (h.clearBuf) gl.deleteBuffer(h.clearBuf);
    }
  }

  function uploadTexture(tex, source) {
    if (!source) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  function uploadLegacy() {
    if (!legacyModel) return;
    for (const key of ["solid", "clear"]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, legacyBuffers[key]);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(legacyModel.mesh[key]), gl.STATIC_DRAW);
    }
    uploadTexture(textTexture, legacyTextSource);
  }

  if (!init()) return null;

  function bindBufferAndDraw(buf, count) {
    if (!count || !buf) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const set = (name, size, offset) => {
      gl.enableVertexAttribArray(loc[name]);
      gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    };
    set("aPos", 3, 0);
    set("aNor", 3, 3);
    set("aCol", 4, 6);
    set("aTex", 3, 10);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  function prepareFrame(bounds) {
    const dpr = 2;
    const w = offscreen
      ? Math.max(1, canvas.width)
      : Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = offscreen
      ? Math.max(1, canvas.height)
      : Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    const mid = bounds.min.map((v, i) => (v + bounds.max[i]) / 2);
    const off = view.offset || [0, 0, 0];
    const target = [mid[0] + off[0], mid[1] + off[1], mid[2] + off[2]];
    const radius = Math.hypot(...bounds.min.map((v, i) => (bounds.max[i] - v) / 2));
    const fov = 0.48;
    const aspect = w / h;
    const zoom = Math.max(0.5, view.zoom || 1);
    const dist = fitDistance(bounds, view.pitch, fov, aspect) / zoom;
    const eye = [
      target[0] + Math.sin(view.yaw) * Math.cos(view.pitch) * dist,
      target[1] - Math.cos(view.yaw) * Math.cos(view.pitch) * dist,
      target[2] + Math.sin(view.pitch) * dist,
    ];
    const near = Math.max(4, dist - radius * 2.6);
    const far = dist + radius * 2.8;
    const vp = mat4Mul(perspective(fov, aspect, near, far), lookAt(eye, target));
    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.uVp, false, vp);
    gl.uniform3fv(loc.uEye, eye);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textTexture);
    gl.uniform1i(loc.uText, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, screenTexture);
    gl.uniform1i(loc.uScreen, 1);
  }

  function applyItemUniforms(item) {
    const h = item.handle;
    const modelMat = item.matrix || IDENTITY;
    gl.uniformMatrix4fv(loc.uModel, false, modelMat);
    gl.uniformMatrix3fv(loc.uNormalMat, false, normalMatrix3(modelMat));

    const k = item.axis === "y" ? 1 : 2;
    const lo = isFinite(h.bounds.min[k]) ? h.bounds.min[k] : 0;
    const hi = isFinite(h.bounds.max[k]) ? h.bounds.max[k] : 1;
    const hasClip = item.clip !== undefined && item.clip !== null && item.clip < 1;
    gl.uniform3fv(loc.uAxis, k === 1 ? [0, 1, 0] : [0, 0, 1]);
    gl.uniform1f(loc.uClip, hasClip ? lo + (hi - lo) * item.clip : 1e6);
    gl.uniform1f(loc.uClipping, hasClip ? 1 : 0);
    gl.uniform1f(loc.uShowGoods, item.showGoods ? 1 : 0);
    gl.uniform1f(loc.uPitch, Math.max(1.4, (hi - lo) / 64));
    gl.uniform1f(loc.uAlpha, item.opacity ?? 1);
    gl.uniform1f(loc.uCadEffect, item.cadEffect ?? 0);
    gl.uniform1f(loc.uSlicerZ, item.slicerZ ?? -9999);
    gl.uniform4fv(loc.uTint, item.tint || ZERO_TINT);
  }

  let lastTextCanvas = null;

  function renderScene({ bounds, textSource, screenSource, screenDirty = false, items }) {
    if (lost || !bounds) return;
    if (textSource && (textSource !== lastTextCanvas || screenDirty)) {
      uploadTexture(textTexture, textSource);
      lastTextCanvas = textSource;
    }
    if (screenSource && screenDirty) {
      uploadTexture(screenTexture, screenSource);
    }
    prepareFrame(bounds);

    // 1. 不透明パス
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    for (const item of items) {
      if (!item || !item.handle) continue;
      if ((item.opacity ?? 1) < 0.99) continue;
      if (!item.handle.solidCount) continue;
      applyItemUniforms(item);
      bindBufferAndDraw(item.handle.solidBuf, item.handle.solidCount);
    }

    // 2. 半透明パス
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const item of items) {
      if (!item || !item.handle) continue;
      const isTranslucent = (item.opacity ?? 1) < 0.99;
      if (isTranslucent && item.handle.solidCount) {
        applyItemUniforms(item);
        bindBufferAndDraw(item.handle.solidBuf, item.handle.solidCount);
      }
      if (item.handle.clearCount) {
        applyItemUniforms(item);
        bindBufferAndDraw(item.handle.clearBuf, item.handle.clearCount);
      }
    }
    gl.depthMask(true);
  }

  function render() {
    if (!legacyModel || lost) return;
    prepareFrame(legacyModel.mesh.full);
    const k = legacyModel.axis === "y" ? 1 : 2;
    const lo = legacyModel.mesh.bounds.min[k];
    const hi = legacyModel.mesh.bounds.max[k];
    const done = view.clip >= 1;
    gl.uniformMatrix4fv(loc.uModel, false, IDENTITY);
    gl.uniformMatrix3fv(loc.uNormalMat, false, normalMatrix3(IDENTITY));
    gl.uniform3fv(loc.uAxis, k === 1 ? [0, 1, 0] : [0, 0, 1]);
    gl.uniform1f(loc.uClip, done ? 1e6 : lo + (hi - lo) * view.clip);
    gl.uniform1f(loc.uClipping, done ? 0 : 1);
    gl.uniform1f(loc.uShowGoods, done ? 1 : 0);
    gl.uniform1f(loc.uPitch, Math.max(1.4, (hi - lo) / 64));
    gl.uniform1f(loc.uAlpha, 1);
    gl.uniform1f(loc.uCadEffect, 0);
    gl.uniform1f(loc.uSlicerZ, -9999);
    gl.uniform4fv(loc.uTint, ZERO_TINT);

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    bindBufferAndDraw(legacyBuffers.solid, legacyModel.mesh.solid.length / STRIDE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (done) bindBufferAndDraw(legacyBuffers.clear, legacyModel.mesh.clear.length / STRIDE);
    gl.depthMask(true);
  }

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = !init();
    if (!lost) {
      for (const h of handles) uploadHandleBuffers(h);
      uploadLegacy();
      lastTextCanvas = null;
      render();
    }
  });

  return {
    view,
    render,
    renderScene,
    uploadMesh,
    disposeMesh,
    invalidateText() {
      lastTextCanvas = null;
    },
    setModel(next, source) {
      legacyModel = next;
      legacyTextSource = source;
      uploadLegacy();
    },
  };
}
