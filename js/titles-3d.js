import * as THREE from "three";
import { TITLE_GLYPHS } from "./title-glyphs.js?v=20270102-33";

const SCALE = 0.001; // 1000 UPM -> 1 world unit (= 1em)
const MAX_ROT_X = 1.25;
const EXTRUDE_DEPTH = 0.24;
const FOV_DEG = 24;
const PAD_X = 24; // integer px overflow margin on left/right so rotated corners don't clip
const PAD_Y = 32; // integer px overflow margin on top/bottom so rotated corners don't clip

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
      if (cmd === "Z") sp.currentPath?.closePath();
      continue;
    }
    if (cmd === "M") {
      sp.moveTo((Number(tokens[i]) + offsetX) * SCALE, (Number(tokens[i + 1]) + offsetY) * SCALE);
      i += 2;
      cmd = "L";
    } else if (cmd === "L") {
      sp.lineTo((Number(tokens[i]) + offsetX) * SCALE, (Number(tokens[i + 1]) + offsetY) * SCALE);
      i += 2;
    } else if (cmd === "C") {
      sp.bezierCurveTo(
        (Number(tokens[i]) + offsetX) * SCALE, (Number(tokens[i + 1]) + offsetY) * SCALE,
        (Number(tokens[i + 2]) + offsetX) * SCALE, (Number(tokens[i + 3]) + offsetY) * SCALE,
        (Number(tokens[i + 4]) + offsetX) * SCALE, (Number(tokens[i + 5]) + offsetY) * SCALE
      );
      i += 6;
    } else if (cmd === "Q") {
      sp.quadraticCurveTo(
        (Number(tokens[i]) + offsetX) * SCALE, (Number(tokens[i + 1]) + offsetY) * SCALE,
        (Number(tokens[i + 2]) + offsetX) * SCALE, (Number(tokens[i + 3]) + offsetY) * SCALE
      );
      i += 4;
    } else {
      i += 1;
    }
  }
  return sp;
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

/** 見出しDOMの子要素から、現在の折り返しに基づく行・色セグメント構成を読み取る */
function extractLinesFromHeading(heading, fontSize) {
  const spans = Array.from(heading.children).filter((el) => el.tagName === "SPAN");
  const rows = [];

  if (spans.length === 0) {
    rows.push([{ text: heading.textContent.trim(), accent: false }]);
    return rows;
  }

  for (const span of spans) {
    const rect = span.getBoundingClientRect();
    const segs = [];
    for (const node of span.childNodes) {
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "EM") {
        const text = node.textContent;
        if (text) segs.push({ text, accent: true });
      } else if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent;
        if (text) segs.push({ text, accent: false });
      }
    }
    if (segs.length === 0) continue;

    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(rect.top - lastRow.top) < fontSize * 0.45) {
      lastRow.segs.push(...segs);
    } else {
      rows.push({ top: rect.top, segs });
    }
  }

  return rows.map((r) => r.segs);
}

function buildTitleMesh(lines, { trackingEm, lineHeightRatio, textAlign, isLightText }) {
  const tracking = trackingEm * 1000;
  const lineStep = lineHeightRatio * 1000;

  const frontInk = isLightText ? 0xfaf7f2 : 0x1f1c19;
  const sideInk = isLightText ? 0xb5aca0 : 0x453e37;

  const accentMaterials = [
    new THREE.MeshBasicMaterial({ color: 0xb8431f }),
    new THREE.MeshStandardMaterial({ color: 0xc95a35, roughness: 0.5, metalness: 0.04 }),
  ];
  const inkMaterials = [
    new THREE.MeshBasicMaterial({ color: frontInk }),
    new THREE.MeshStandardMaterial({ color: sideInk, roughness: 0.52, metalness: 0.06 }),
  ];

  const extrudeOptions = {
    depth: EXTRUDE_DEPTH,
    bevelEnabled: false,
    curveSegments: 24,
  };

  const lineWidths = lines.map((segs) => {
    let w = 0;
    let count = 0;
    for (const seg of segs) {
      for (const ch of seg.text) {
        const g = TITLE_GLYPHS[ch];
        if (!g) continue;
        w += g.a;
        if (count > 0) w += tracking;
        count += 1;
      }
    }
    return w;
  });
  const maxLineWidth = Math.max(...lineWidths, 1);

  const accentShapes = [];
  const inkShapes = [];

  lines.forEach((segs, lineIdx) => {
    let cursorX = textAlign === "center" ? (maxLineWidth - lineWidths[lineIdx]) * 0.5 : 0;
    const offsetY = -lineIdx * lineStep;
    let firstInLine = true;

    for (const seg of segs) {
      const target = seg.accent ? accentShapes : inkShapes;
      for (const ch of seg.text) {
        const g = TITLE_GLYPHS[ch];
        if (!g) continue;
        if (!firstInLine) cursorX += tracking;
        firstInLine = false;
        const sp = parseGlyphPath(g.p, cursorX + g.x, offsetY);
        const shapes = sp.toShapes(true);
        for (const s of shapes) target.push(s);
        cursorX += g.a;
      }
    }
  });

  const content = new THREE.Group();
  const geometries = [];

  if (accentShapes.length > 0) {
    const geo = new THREE.ExtrudeGeometry(accentShapes, extrudeOptions);
    geometries.push(geo);
    content.add(new THREE.Mesh(geo, accentMaterials));
  }
  if (inkShapes.length > 0) {
    const geo = new THREE.ExtrudeGeometry(inkShapes, extrudeOptions);
    geometries.push(geo);
    content.add(new THREE.Mesh(geo, inkMaterials));
  }

  const box = new THREE.Box3().setFromObject(content);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  content.position.sub(center);

  return {
    content,
    size,
    dispose() {
      geometries.forEach((g) => g.dispose());
      accentMaterials.forEach((m) => m.dispose());
      inkMaterials.forEach((m) => m.dispose());
    },
  };
}

function attach3DTitle(heading) {
  const canvas = document.createElement("canvas");
  canvas.className = "title-3d-canvas";
  canvas.setAttribute("aria-hidden", "true");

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
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  // Natural perspective camera prevents orthographic reverse-perspective distortion when rotated.
  const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 200);

  const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd8cfc2, 1.55);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 1.35);
  key.position.set(5, 6, 8);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xffe6d4, 0.8);
  rim.position.set(-6, -3, -4);
  scene.add(rim);

  const pivot = new THREE.Group();
  scene.add(pivot);

  heading.classList.add("is-3d-title");
  heading.appendChild(canvas);

  let built = null;
  let lastLayoutKey = "";
  let rotX = 0;
  let rotY = 0;
  let velX = 0;
  let velY = 0;
  let isDragging = false;
  let is3DActive = false;
  let resetting = false;
  let visible = true;
  let rafId = 0;
  let dirty = true;

  function set3DActive(active) {
    if (is3DActive === active) return;
    is3DActive = active;
    heading.classList.toggle("is-3d-active", active);
  }

  function syncLayout() {
    const cs = getComputedStyle(heading);
    const fontSize = parseFloat(cs.fontSize) || 36;
    const lineHeightPx = parseFloat(cs.lineHeight) || fontSize * 1.35;
    const lineHeightRatio = lineHeightPx / fontSize;
    const letterSpacingPx = cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing) || 0;
    const trackingEm = letterSpacingPx / fontSize;
    const textAlign = cs.textAlign === "center" ? "center" : "left";
    const isLightText = Boolean(heading.closest(".cta"));

    const lines = extractLinesFromHeading(heading, fontSize);
    const layoutKey = JSON.stringify({
      lines,
      textAlign,
      isLightText,
      lineHeightRatio: Math.round(lineHeightRatio * 100),
      trackingEm: Math.round(trackingEm * 1000),
    });

    if (layoutKey !== lastLayoutKey) {
      if (built) {
        pivot.remove(built.content);
        built.dispose();
      }
      built = buildTitleMesh(lines, { trackingEm, lineHeightRatio, textAlign, isLightText });
      pivot.add(built.content);
      lastLayoutKey = layoutKey;
    }

    const hRect = heading.getBoundingClientRect();
    const hostW = Math.max(1, hRect.width);
    const hostH = Math.max(1, hRect.height);

    // Lock CSS pixel dimensions to exact integers matching the WebGL buffer to prevent blur/stretch
    const w = Math.round(hostW + PAD_X * 2);
    const h = Math.round(hostH + PAD_Y * 2);
    canvas.style.left = `${-PAD_X}px`;
    canvas.style.top = `${-PAD_Y}px`;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);

    // Place the front face (z = +EXTRUDE_DEPTH/2) at exact 1em = fontSize CSS px plane
    const worldW = w / fontSize;
    const worldH = h / fontSize;
    const vFov = THREE.MathUtils.degToRad(FOV_DEG);
    const camZ = (worldH * 0.5) / Math.tan(vFov * 0.5) + EXTRUDE_DEPTH * 0.5;

    camera.aspect = w / Math.max(h, 1);
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    const availWorldW = hostW / fontSize;
    const fitScale = built.size.x > availWorldW ? availWorldW / built.size.x : 1;
    pivot.scale.setScalar(fitScale);

    const renderedW = built.size.x * fitScale;
    if (textAlign === "center") {
      pivot.position.set(0, 0, 0);
    } else {
      const leftEdge = -worldW * 0.5 + PAD_X / fontSize;
      pivot.position.set(leftEdge + renderedW * 0.5, 0, 0);
    }

    if (is3DActive) render();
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

    if (resetting && !isDragging) {
      const dx = -rotX;
      const dy = -rotY;
      rotX += dx * 0.18;
      rotY += dy * 0.18;
      dirty = true;
      if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002) {
        rotX = 0;
        rotY = 0;
        resetting = false;
        render();
        set3DActive(false);
        return;
      }
      keepGoing = true;
    } else if (!isDragging) {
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

    if (dirty && is3DActive) render();
    if (keepGoing) scheduleFrame();
  }

  function scheduleFrame() {
    if (!visible || rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  function triggerReset() {
    if (!is3DActive) return;
    velX = 0;
    velY = 0;
    rotY = wrapAngleDelta(rotY);
    resetting = true;
    scheduleFrame();
  }

  // --- Unified 1-finger touch swipe & mouse drag rotation ---
  let lastX = 0;
  let lastY = 0;
  let startX = 0;
  let startY = 0;
  let moved = false;
  let activePointerId = null;
  let lastTapTime = 0;

  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    isDragging = true;
    resetting = false;
    moved = false;
    velX = 0;
    velY = 0;
    activePointerId = e.pointerId;
    lastX = startX = e.clientX;
    lastY = startY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!isDragging || e.pointerId !== activePointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 2) return;
    moved = true;

    if (!is3DActive) {
      set3DActive(true);
    }

    const sensitivity = e.pointerType === "touch" ? 0.013 : 0.011;
    const dRotY = dx * sensitivity;
    const dRotX = dy * sensitivity;
    rotY += dRotY;
    rotX = clamp(rotX + dRotX, -MAX_ROT_X, MAX_ROT_X);
    velY = dRotY;
    velX = dRotX;
    dirty = true;
    render();
  });

  function endDrag(e) {
    if (!isDragging || e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    canvas.classList.remove("is-dragging");

    if (!moved && e.pointerType === "touch") {
      const now = performance.now();
      if (now - lastTapTime < 300) {
        triggerReset();
        lastTapTime = 0;
      } else {
        lastTapTime = now;
      }
      return;
    }

    if (is3DActive) scheduleFrame();
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // Prevent iOS Safari scroll/selection takeover on 1-finger swipe over headings
  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 1) e.preventDefault();
    },
    { passive: false }
  );
  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 1) e.preventDefault();
    },
    { passive: false }
  );

  canvas.addEventListener("dblclick", triggerReset);

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(syncLayout);
    ro.observe(heading);
  } else {
    window.addEventListener("resize", syncLayout);
  }

  if (typeof IntersectionObserver === "function") {
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        if (visible && is3DActive) {
          dirty = true;
          scheduleFrame();
        }
      },
      { threshold: 0.01 }
    );
    io.observe(heading);
  }

  syncLayout();
  requestAnimationFrame(syncLayout);
}

export function init3DTitles() {
  const headings = document.querySelectorAll(".hero-title, .section-title");
  headings.forEach(attach3DTitle);
}
