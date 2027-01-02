import * as THREE from "three";
import { TITLE_GLYPHS } from "./title-glyphs.js?v=20270102-33";

const SCALE = 0.001; // 1000 UPM -> 1 world unit (= 1em)
const MAX_ROT_X = 1.25;
const EXTRUDE_DEPTH = 0.24;
const FOV_DEG = 24;
const PAD_X = 16; // stays within mobile --gutter (20px) so viewport never overflows horizontally
const PAD_Y = 28; // integer px overflow margin on top/bottom so rotated corners don't clip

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

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Range API でノード群の実際の画面上テキスト矩形を取得する */
function measureNodesRect(nodes) {
  const range = document.createRange();
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;

  for (const node of nodes) {
    if (!node.textContent || !node.textContent.trim()) continue;
    range.selectNodeContents(node);
    const rects = range.getClientRects();
    for (const r of rects) {
      if (r.width === 0 && r.height === 0) continue;
      if (r.left < left) left = r.left;
      if (r.right > right) right = r.right;
      if (r.top < top) top = r.top;
      if (r.bottom > bottom) bottom = r.bottom;
    }
  }

  if (!Number.isFinite(left)) return null;
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

/** 見出しDOMの子要素から、現在の折り返しに基づく行・色セグメントと実測矩形を読み取る */
function extractLinesFromHeading(heading, fontSize) {
  const spans = Array.from(heading.children).filter((el) => el.tagName === "SPAN");
  const rows = [];

  if (spans.length === 0) {
    const rect = measureNodesRect([heading]);
    return [{ segs: [{ text: heading.textContent.trim(), accent: false }], rect }];
  }

  for (const span of spans) {
    const spanRect = measureNodesRect([span]) || span.getBoundingClientRect();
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
    if (lastRow && Math.abs(spanRect.top - lastRow.rect.top) < fontSize * 0.45) {
      lastRow.segs.push(...segs);
      lastRow.rect = {
        left: Math.min(lastRow.rect.left, spanRect.left),
        right: Math.max(lastRow.rect.right, spanRect.right),
        top: Math.min(lastRow.rect.top, spanRect.top),
        bottom: Math.max(lastRow.rect.bottom, spanRect.bottom),
      };
      lastRow.rect.width = lastRow.rect.right - lastRow.rect.left;
      lastRow.rect.height = lastRow.rect.bottom - lastRow.rect.top;
    } else {
      rows.push({
        segs,
        rect: {
          left: spanRect.left,
          right: spanRect.right,
          top: spanRect.top,
          bottom: spanRect.bottom,
          width: spanRect.right - spanRect.left,
          height: spanRect.bottom - spanRect.top,
        },
      });
    }
  }

  return rows;
}

function buildTitleMesh(rows, { fontSize, trackingEm, lineHeightRatio, textAlign, isLightText }) {
  const baseTracking = trackingEm * 1000;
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

  const lineMetrics = rows.map((row) => {
    let advSum = 0;
    let charCount = 0;
    for (const seg of row.segs) {
      for (const ch of seg.text) {
        const g = TITLE_GLYPHS[ch];
        if (!g) continue;
        advSum += g.a;
        charCount += 1;
      }
    }
    const naturalW = advSum + Math.max(0, charCount - 1) * baseTracking;
    let lineTracking = baseTracking;
    let finalW = naturalW;

    if (row.rect && row.rect.width > 0 && charCount > 1) {
      const targetUnits = (row.rect.width / fontSize) * 1000;
      const diffPerGap = (targetUnits - naturalW) / (charCount - 1);
      const clampedDiff = clamp(diffPerGap, -160, 160);
      lineTracking = baseTracking + clampedDiff;
      finalW = naturalW + clampedDiff * (charCount - 1);
    }
    return { finalW, lineTracking };
  });

  const maxLineWidth = Math.max(...lineMetrics.map((m) => m.finalW), 1);

  const accentShapes = [];
  const inkShapes = [];

  rows.forEach((row, lineIdx) => {
    const { finalW, lineTracking } = lineMetrics[lineIdx];
    let cursorX = textAlign === "center" ? (maxLineWidth - finalW) * 0.5 : 0;
    const offsetY = -lineIdx * lineStep;
    let firstInLine = true;

    for (const seg of row.segs) {
      const target = seg.accent ? accentShapes : inkShapes;
      for (const ch of seg.text) {
        const g = TITLE_GLYPHS[ch];
        if (!g) continue;
        if (!firstInLine) cursorX += lineTracking;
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
  let basePosX = 0;
  let basePosY = 0;
  let rotX = 0;
  let rotY = 0;
  let depthScale = 1;
  let velX = 0;
  let velY = 0;
  let isDragging = false;
  let is3DActive = false;
  let resetting = false;
  let resetStartTime = 0;
  let resetDuration = 340;
  let resetStartX = 0;
  let resetStartY = 0;
  let lastFrameTime = 0;
  let visible = true;
  let rafId = 0;
  let dirty = true;

  function setMix(mix) {
    heading.style.setProperty("--title-3d-mix", String(mix));
  }

  function set3DActive(active) {
    if (is3DActive === active) return;
    is3DActive = active;
    if (active) {
      depthScale = 1;
      setMix(1);
    } else {
      depthScale = 1;
      heading.style.removeProperty("--title-3d-mix");
    }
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

    const rows = extractLinesFromHeading(heading, fontSize);
    const rowSig = rows.map((r) => ({
      s: r.segs,
      w: r.rect ? Math.round(r.rect.width) : 0,
    }));
    const layoutKey = JSON.stringify({
      rowSig,
      fontSize: Math.round(fontSize * 10),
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
      built = buildTitleMesh(rows, { fontSize, trackingEm, lineHeightRatio, textAlign, isLightText });
      pivot.add(built.content);
      lastLayoutKey = layoutKey;
    }

    const hRect = heading.getBoundingClientRect();
    const hostW = Math.max(1, hRect.width);
    const hostH = Math.max(1, hRect.height);

    let domLeft = Infinity;
    let domRight = -Infinity;
    let domTop = Infinity;
    let domBottom = -Infinity;
    for (const r of rows) {
      if (!r.rect) continue;
      if (r.rect.left < domLeft) domLeft = r.rect.left;
      if (r.rect.right > domRight) domRight = r.rect.right;
      if (r.rect.top < domTop) domTop = r.rect.top;
      if (r.rect.bottom > domBottom) domBottom = r.rect.bottom;
    }

    const w = Math.round(hostW + PAD_X * 2);
    const h = Math.round(hostH + PAD_Y * 2);
    canvas.style.left = `${-PAD_X}px`;
    canvas.style.top = `${-PAD_Y}px`;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);

    const worldW = w / fontSize;
    const worldH = h / fontSize;
    const vFov = THREE.MathUtils.degToRad(FOV_DEG);
    const camZ = (worldH * 0.5) / Math.tan(vFov * 0.5) + EXTRUDE_DEPTH * 0.5;

    camera.aspect = w / Math.max(h, 1);
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    if (Number.isFinite(domLeft) && Number.isFinite(domRight)) {
      const canvasLeft = hRect.left - PAD_X;
      const canvasTop = hRect.top - PAD_Y;
      const domCenterX = (domLeft + domRight) * 0.5;
      const domCenterY = (domTop + domBottom) * 0.5;
      basePosX = (domCenterX - (canvasLeft + w * 0.5)) / fontSize;
      basePosY = ((canvasTop + h * 0.5) - domCenterY) / fontSize;
    } else if (textAlign === "center") {
      basePosX = 0;
      basePosY = 0;
    } else {
      const leftEdge = -worldW * 0.5 + PAD_X / fontSize;
      basePosX = leftEdge + built.size.x * 0.5;
      basePosY = 0;
    }

    if (is3DActive) render();
  }

  function render() {
    // Keep front face locked at z = +EXTRUDE_DEPTH/2 even while depthScale flattens near reset end
    const zOffset = EXTRUDE_DEPTH * 0.5 * (1 - depthScale);
    pivot.position.set(basePosX, basePosY, zOffset);
    pivot.scale.set(1, 1, depthScale);
    pivot.rotation.set(rotX, rotY, 0, "YXZ");
    renderer.render(scene, camera);
    dirty = false;
  }

  function tick(now) {
    rafId = 0;
    if (!visible) return;

    const dt = lastFrameTime ? clamp(now - lastFrameTime, 1, 50) : 16.667;
    lastFrameTime = now;

    let keepGoing = false;

    if (resetting && !(isDragging && moved)) {
      const t = clamp((now - resetStartTime) / resetDuration, 0, 1);
      const eased = easeInOutCubic(t);
      rotX = resetStartX * (1 - eased);
      rotY = resetStartY * (1 - eased);

      // Smoothly flatten side depth in the final 40% so perspective side peeking vanishes before swap
      if (t > 0.6) {
        const dtDepth = (t - 0.6) / 0.4;
        depthScale = Math.max(0.001, 1 - easeInOutCubic(dtDepth));
      } else {
        depthScale = 1;
      }

      // Seamless crossfade back to native HTML text over the final 22%
      if (t > 0.78) {
        const dtFade = (t - 0.78) / 0.22;
        setMix(1 - easeInOutCubic(dtFade));
      } else {
        setMix(1);
      }

      dirty = true;
      if (t >= 1) {
        rotX = 0;
        rotY = 0;
        depthScale = 1;
        resetting = false;
        set3DActive(false);
        return;
      }
      keepGoing = true;
    } else if (!isDragging) {
      const step = dt / 16.667;
      if (Math.abs(velX) > 0.0002 || Math.abs(velY) > 0.0002) {
        rotX = clamp(rotX + velX * step, -MAX_ROT_X, MAX_ROT_X);
        rotY += velY * step;
        const decay = Math.pow(0.91, step);
        velX *= decay;
        velY *= decay;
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
    lastFrameTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  function triggerReset() {
    if (!is3DActive || resetting) return;
    velX = 0;
    velY = 0;
    resetStartX = rotX;
    resetStartY = wrapAngleDelta(rotY);
    rotY = resetStartY;
    const dist = Math.hypot(resetStartX, resetStartY);
    resetDuration = clamp(260 + dist * 130, 280, 460);
    resetStartTime = performance.now();
    depthScale = 1;
    setMix(1);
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
  let lastTapUpTime = 0;
  let isSecondTap = false;
  let dragThreshold = 2;

  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    if (!is3DActive) syncLayout();

    const now = performance.now();
    isSecondTap = lastTapUpTime > 0 && now - lastTapUpTime < 380;
    // Use a slightly larger drag threshold on rapid 2nd tap/click to prevent micro-jitter before double-click reset
    dragThreshold = isSecondTap ? 8 : 2;

    isDragging = true;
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

    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < dragThreshold) return;
    moved = true;
    lastTapUpTime = 0;
    isSecondTap = false;

    if (resetting) {
      resetting = false;
      depthScale = 1;
      setMix(1);
    }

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

    if (!moved) {
      if (isSecondTap) {
        triggerReset();
        lastTapUpTime = 0;
        isSecondTap = false;
      } else {
        lastTapUpTime = performance.now();
        if (resetting) scheduleFrame();
      }
      return;
    }

    if (is3DActive) scheduleFrame();
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("dblclick", triggerReset);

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
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncLayout);
  }
}

export function init3DTitles() {
  const headings = document.querySelectorAll(".hero-title, .section-title");
  headings.forEach(attach3DTitle);
}
