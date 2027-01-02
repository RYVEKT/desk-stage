import * as THREE from "three";
import { HERO_TITLE_GLYPHS } from "./hero-title-glyphs.js?v=20270102-31";

const LINES = [
  [
    { text: "AIに話すだけ", accent: true },
    { text: "で使える", accent: false },
  ],
  [
    { text: "3Dプリンター", accent: false },
  ],
];

const SCALE = 0.001; // 1000 UPM -> 1 world unit
const TRACKING = -30; // matches CSS letter-spacing: -0.03em
const LINE_STEP = 1280; // matches CSS line-height: 1.28

const INITIAL_ROT_X = 0.05;
const INITIAL_ROT_Y = -0.10;
const MAX_ROT_X = 1.25;

/** コンパクトなパス文字列 (M/L/C/Q/Z) を THREE.ShapePath に変換する */
function parseGlyphPath(pathStr, offsetX, offsetY) {
  const sp = new THREE.ShapePath();
  const tokens = pathStr.match(/[MLCQZ]|-?\d+(?:\.\d+)?/g);
  if (!tokens) return sp;
  let i = 0;
  let cmd = "";
  while (i < tokens.length) {
    const t = tokens[i];
    if (t === "M" || t === "L" || t === "C" || t === "Q" || t === "Z") {
      cmd = t;
      i += 1;
      if (cmd === "Z") {
        sp.currentPath?.closePath();
      }
      continue;
    }
    if (cmd === "M") {
      const x = (Number(tokens[i]) + offsetX) * SCALE;
      const y = (Number(tokens[i + 1]) + offsetY) * SCALE;
      sp.moveTo(x, y);
      i += 2;
      cmd = "L";
    } else if (cmd === "L") {
      const x = (Number(tokens[i]) + offsetX) * SCALE;
      const y = (Number(tokens[i + 1]) + offsetY) * SCALE;
      sp.lineTo(x, y);
      i += 2;
    } else if (cmd === "C") {
      const x1 = (Number(tokens[i]) + offsetX) * SCALE;
      const y1 = (Number(tokens[i + 1]) + offsetY) * SCALE;
      const x2 = (Number(tokens[i + 2]) + offsetX) * SCALE;
      const y2 = (Number(tokens[i + 3]) + offsetY) * SCALE;
      const x3 = (Number(tokens[i + 4]) + offsetX) * SCALE;
      const y3 = (Number(tokens[i + 5]) + offsetY) * SCALE;
      sp.bezierCurveTo(x1, y1, x2, y2, x3, y3);
      i += 6;
    } else if (cmd === "Q") {
      const x1 = (Number(tokens[i]) + offsetX) * SCALE;
      const y1 = (Number(tokens[i + 1]) + offsetY) * SCALE;
      const x2 = (Number(tokens[i + 2]) + offsetX) * SCALE;
      const y2 = (Number(tokens[i + 3]) + offsetY) * SCALE;
      sp.quadraticCurveTo(x1, y1, x2, y2);
      i += 4;
    } else {
      i += 1;
    }
  }
  return sp;
}

function buildTitleGroup() {
  const accentMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xb8431f, roughness: 0.52, metalness: 0.04 }),
    new THREE.MeshStandardMaterial({ color: 0xd96b45, roughness: 0.44, metalness: 0.06 }),
  ];
  const inkMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x1f1c19, roughness: 0.56, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x474039, roughness: 0.46, metalness: 0.08 }),
  ];

  const extrudeOptions = {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 10,
  };

  const accentShapes = [];
  const inkShapes = [];

  LINES.forEach((segments, lineIdx) => {
    let cursorX = 0;
    const offsetY = -lineIdx * LINE_STEP;
    for (const seg of segments) {
      const target = seg.accent ? accentShapes : inkShapes;
      for (const ch of seg.text) {
        const g = HERO_TITLE_GLYPHS[ch];
        if (!g) continue;
        const sp = parseGlyphPath(g.p, cursorX + g.x, offsetY);
        // CFF/OpenType outlines have CCW outer contours and CW holes -> isCCW = true
        const shapes = sp.toShapes(true);
        for (const s of shapes) target.push(s);
        cursorX += g.a + TRACKING;
      }
    }
  });

  const content = new THREE.Group();

  if (accentShapes.length > 0) {
    const geo = new THREE.ExtrudeGeometry(accentShapes, extrudeOptions);
    content.add(new THREE.Mesh(geo, accentMaterials));
  }
  if (inkShapes.length > 0) {
    const geo = new THREE.ExtrudeGeometry(inkShapes, extrudeOptions);
    content.add(new THREE.Mesh(geo, inkMaterials));
  }

  // Center the 2-line left-aligned block around the origin so rotation pivots cleanly
  const box = new THREE.Box3().setFromObject(content);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  content.position.sub(center);

  const pivot = new THREE.Group();
  pivot.add(content);
  return { pivot, size };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function wrapAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function initHeroTitle3D() {
  const wrap = document.getElementById("hero-title-wrap");
  const stage = document.getElementById("hero-title-stage");
  const canvas = document.getElementById("hero-title-canvas");
  if (!wrap || !stage || !canvas) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch {
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

  // Soft paper-matched studio lighting so front stays crisp and sides catch warm highlights
  const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd8cfc2, 1.45);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(4, 6, 9);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xffe6d4, 0.75);
  rim.position.set(-6, -3, -5);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xfff5ea, 0.45);
  fill.position.set(-4, 2, 6);
  scene.add(fill);

  const { pivot, size } = buildTitleGroup();
  scene.add(pivot);

  // Reveal 3D stage and visually hide fallback heading (still accessible to screen readers)
  stage.hidden = false;
  wrap.classList.add("is-3d-ready");

  let rotX = INITIAL_ROT_X;
  let rotY = INITIAL_ROT_Y;
  let velX = 0;
  let velY = 0;
  let isDragging = false;
  let isPinching = false;
  let resetting = false;
  let visible = true;
  let rafId = 0;
  let dirty = true;

  function fitCamera(w, h) {
    const aspect = Math.max(w / Math.max(h, 1), 0.5);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const tanHalfV = Math.tan(vFov / 2);
    const tanHalfH = tanHalfV * aspect;

    // Fit both width and height with enough margin so corners stay unclipped when rotated
    const distW = (size.x * 0.60) / tanHalfH;
    const distH = (size.y * 0.74) / tanHalfV;
    const dist = Math.max(distW, distH) + size.x * 0.12;
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    fitCamera(w, h);
    render();
  }

  function render() {
    pivot.rotation.set(rotX, rotY, 0, "YXZ");
    renderer.render(scene, camera);
    dirty = false;
  }

  function tick() {
    rafId = 0;
    if (!visible) return;

    let keepGoing = false;

    if (resetting && !isDragging && !isPinching) {
      const dx = INITIAL_ROT_X - rotX;
      const dy = INITIAL_ROT_Y - rotY;
      rotX += dx * 0.16;
      rotY += dy * 0.16;
      dirty = true;
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        rotX = INITIAL_ROT_X;
        rotY = INITIAL_ROT_Y;
        resetting = false;
      } else {
        keepGoing = true;
      }
    } else if (!isDragging && !isPinching) {
      if (Math.abs(velX) > 0.0002 || Math.abs(velY) > 0.0002) {
        rotX = clamp(rotX + velX, -MAX_ROT_X, MAX_ROT_X);
        rotY += velY;
        velX *= 0.91;
        velY *= 0.91;
        dirty = true;
        keepGoing = true;
      } else {
        velX = 0;
        velY = 0;
      }
    }

    if (dirty) render();
    if (keepGoing) scheduleFrame();
  }

  function scheduleFrame() {
    if (!visible || rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  // --- Mouse drag rotation ---
  let lastMouseX = 0;
  let lastMouseY = 0;
  let activePointerId = null;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    isDragging = true;
    resetting = false;
    velX = 0;
    velY = 0;
    activePointerId = e.pointerId;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!isDragging || e.pointerId !== activePointerId) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    const dRotY = dx * 0.011;
    const dRotX = dy * 0.011;
    rotY += dRotY;
    rotX = clamp(rotX + dRotX, -MAX_ROT_X, MAX_ROT_X);
    velY = dRotY;
    velX = dRotX;
    dirty = true;
    scheduleFrame();
  });

  function endMouseDrag(e) {
    if (!isDragging || e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    canvas.classList.remove("is-dragging");
    scheduleFrame();
  }

  canvas.addEventListener("pointerup", endMouseDrag);
  canvas.addEventListener("pointercancel", endMouseDrag);

  canvas.addEventListener("dblclick", () => {
    velX = 0;
    velY = 0;
    // Normalize rotY near initial angle so reset takes the shortest spin
    rotY = INITIAL_ROT_Y + wrapAngleDelta(rotY - INITIAL_ROT_Y);
    resetting = true;
    scheduleFrame();
  });

  // --- Mobile 2-finger pinch rotation (keeps 1-finger page scroll untouched) ---
  let prevPinchDist = 0;
  let prevPinchAngle = 0;
  let prevPinchMidX = 0;
  let prevPinchMidY = 0;
  let lastTapTime = 0;

  function getPinchMetrics(touches) {
    const t0 = touches[0];
    const t1 = touches[1];
    const dx = t1.clientX - t0.clientX;
    const dy = t1.clientY - t0.clientY;
    return {
      dist: Math.hypot(dx, dy),
      angle: Math.atan2(dy, dx),
      midX: (t0.clientX + t1.clientX) * 0.5,
      midY: (t0.clientY + t1.clientY) * 0.5,
    };
  }

  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        isPinching = true;
        resetting = false;
        velX = 0;
        velY = 0;
        const m = getPinchMetrics(e.touches);
        prevPinchDist = m.dist;
        prevPinchAngle = m.angle;
        prevPinchMidX = m.midX;
        prevPinchMidY = m.midY;
      } else if (e.touches.length === 1) {
        const now = performance.now();
        if (now - lastTapTime < 300) {
          velX = 0;
          velY = 0;
          rotY = INITIAL_ROT_Y + wrapAngleDelta(rotY - INITIAL_ROT_Y);
          resetting = true;
          scheduleFrame();
          lastTapTime = 0;
        } else {
          lastTapTime = now;
        }
      }
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (!isPinching || e.touches.length !== 2) return;
      e.preventDefault();
      const m = getPinchMetrics(e.touches);
      const dDist = m.dist - prevPinchDist;
      const dAngle = wrapAngleDelta(m.angle - prevPinchAngle);
      const dMidX = m.midX - prevPinchMidX;
      const dMidY = m.midY - prevPinchMidY;

      prevPinchDist = m.dist;
      prevPinchAngle = m.angle;
      prevPinchMidX = m.midX;
      prevPinchMidY = m.midY;

      // Pinch distance, twist angle, and horizontal midpoint shift drive Y rotation; vertical shift tilts X
      const dRotY = dDist * 0.016 + dAngle * 0.9 + dMidX * 0.008;
      const dRotX = dMidY * 0.01;
      rotY += dRotY;
      rotX = clamp(rotX + dRotX, -MAX_ROT_X, MAX_ROT_X);
      velY = dRotY;
      velX = dRotX;
      dirty = true;
      scheduleFrame();
    },
    { passive: false }
  );

  function endPinch(e) {
    if (!isPinching) return;
    if (e.touches.length < 2) {
      isPinching = false;
      scheduleFrame();
    }
  }

  canvas.addEventListener("touchend", endPinch);
  canvas.addEventListener("touchcancel", endPinch);

  // Observe size & visibility
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
  } else {
    window.addEventListener("resize", resize);
  }

  if (typeof IntersectionObserver === "function") {
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        if (visible) {
          dirty = true;
          scheduleFrame();
        }
      },
      { threshold: 0.01 }
    );
    io.observe(stage);
  }

  resize();
  requestAnimationFrame(resize);
}
