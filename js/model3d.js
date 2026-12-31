/**
 * 小さなWebGLビューア。形は寸法(mm)から組み立てたメッシュで、外部ライブラリは使わない。
 * x=幅、y=奥行き（手前が小さい）、z=高さ。
 * clip を下げると、積層方向に途中まで印刷した状態になる。
 */

const VERT = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec4 aCol; attribute vec3 aTex;
uniform mat4 uMvp;
varying vec3 vPos; varying vec3 vNor; varying vec4 vCol; varying vec3 vTex;
void main(){ vPos=aPos; vNor=aNor; vCol=aCol; vTex=aTex; gl_Position=uMvp*vec4(aPos,1.0); }`;

// aTex.z: 0=印刷する部分 1=手持ちのグッズ 2=文字（印刷する部分）
const FRAG = `
precision highp float;
varying vec3 vPos; varying vec3 vNor; varying vec4 vCol; varying vec3 vTex;
uniform vec3 uEye; uniform vec3 uAxis; uniform float uClip; uniform float uClipping; uniform float uPitch; uniform sampler2D uText;
void main(){
  float along=dot(vPos,uAxis);
  float kind=vTex.z;
  bool goods=kind>0.5&&kind<1.5;
  if(goods?uClipping>0.5:along>uClip) discard;
  float alpha=vCol.a;
  if(kind>1.5){ if(texture2D(uText,vTex.xy).a<0.5) discard; }
  vec3 n=normalize(vNor);
  vec3 eye=normalize(uEye-vPos);
  vec3 col=vCol.rgb;
  if(dot(n,eye)<0.0){
    if(goods){ n=-n; }
    else {
      vec3 q=vPos/5.0;
      float grid=step(0.82,fract(q.x+q.z))+step(0.82,fract(q.x-q.z+q.y));
      gl_FragColor=vec4(mix(col*0.72,col*0.92,clamp(grid,0.0,1.0)),1.0); return;
    }
  }
  float key=max(dot(n,normalize(vec3(-0.45,-0.7,0.85))),0.0);
  float fill=max(dot(n,normalize(vec3(0.8,-0.3,0.2))),0.0);
  vec3 lit=col*(0.76+0.30*key+0.10*fill);
  if(!goods){
    float side=1.0-abs(dot(n,uAxis));
    float f=fract(along/uPitch);
    lit*=1.0-0.10*side*smoothstep(0.55,1.0,f);
    if(uClipping>0.5&&uClip-along<uPitch) lit=mix(lit,vec3(1.0,0.93,0.72),0.75);
  } else {
    float rim=pow(1.0-max(dot(n,eye),0.0),3.0);
    lit+=rim*0.18;
  }
  gl_FragColor=vec4(min(lit,vec3(1.0))*alpha,alpha);
}`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export const PRINTED = 0;
export const GOODS = 1;
export const TEXT = 2;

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
    const { color, alpha = 1, kind = PRINTED } = style;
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
    const n = [(z1 - z0) / len, -(x1 - x0) / len];
    const o = [
      [x0 + n[0] * r, z0 + n[1] * r, n[0], n[1]],
      [x1 + n[0] * r, z1 + n[1] * r, n[0], n[1]],
      [x1 - n[0] * r, z1 - n[1] * r, -n[0], -n[1]],
      [x0 - n[0] * r, z0 - n[1] * r, -n[0], -n[1]],
    ];
    prism(o, "y", y - r, y + r, style);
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

  return { solid, clear, bounds: box3, full: all, box, prism, band, cylinder, ellipsoid, rod, text };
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
function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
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
  const tan = Math.tan(fov / 2) * 0.97;
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  let dist = 1;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const z of [-hz, hz]) {
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const near = -y * cos + z * sin; // カメラ側への近さ
      const up = z * cos + y * sin;
      dist = Math.max(dist, near + Math.abs(up) / tan, near + Math.abs(x) / (tan * aspect));
    }
  }
  return dist;
}

/** 使えない環境では null を返す。 */
export function createViewer(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const STRIDE = 13;
  let program;
  let loc;
  let texture;
  const buffers = {};
  let model = null;
  let textSource = null;
  let lost = false;

  const view = { yaw: -0.5, pitch: 0.36, clip: 1 };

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
    ["uMvp", "uEye", "uAxis", "uClip", "uClipping", "uPitch", "uText"].forEach((k) => (loc[k] = gl.getUniformLocation(program, k)));
    buffers.solid = gl.createBuffer();
    buffers.clear = gl.createBuffer();
    texture = gl.createTexture();
    return true;
  }

  function upload() {
    if (!model) return;
    for (const key of ["solid", "clear"]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[key]);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(model.mesh[key]), gl.STATIC_DRAW);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textSource);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  if (!init()) return null;

  function draw(key) {
    const count = model.mesh[key].length / STRIDE;
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[key]);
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

  function render() {
    if (!model || lost) return;
    const dpr = 2; // 粗い画面でも2倍で描いて縮め、縁をなめらかにする
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    const b = model.mesh.full;
    const mid = b.min.map((v, i) => (v + b.max[i]) / 2);
    const radius = Math.hypot(...b.min.map((v, i) => (b.max[i] - v) / 2));
    const fov = 0.5;
    const aspect = w / h;
    const dist = fitDistance(b, view.pitch, fov, aspect);
    const eye = [
      mid[0] + Math.sin(view.yaw) * Math.cos(view.pitch) * dist,
      mid[1] - Math.cos(view.yaw) * Math.cos(view.pitch) * dist,
      mid[2] + Math.sin(view.pitch) * dist,
    ];
    const mvp = multiply(perspective(fov, aspect, Math.max(1, dist - radius * 1.4), dist + radius * 1.4), lookAt(eye, mid));

    const k = model.axis === "y" ? 1 : 2;
    const lo = model.mesh.bounds.min[k];
    const hi = model.mesh.bounds.max[k];
    const done = view.clip >= 1;
    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.uMvp, false, mvp);
    gl.uniform3fv(loc.uEye, eye);
    gl.uniform3fv(loc.uAxis, k === 1 ? [0, 1, 0] : [0, 0, 1]);
    gl.uniform1f(loc.uClip, done ? 1e6 : lo + (hi - lo) * view.clip);
    gl.uniform1f(loc.uClipping, done ? 0 : 1);
    gl.uniform1f(loc.uPitch, Math.max(1.4, (hi - lo) / 64));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(loc.uText, 0);

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    draw("solid");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (done) draw("clear");
    gl.depthMask(true);
  }

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = !init();
    upload();
    render();
  });

  return {
    view,
    render,
    setModel(next, source) {
      model = next;
      textSource = source;
      upload();
    },
  };
}
