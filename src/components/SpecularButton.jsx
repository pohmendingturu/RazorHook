'use client';

import { useEffect, useRef, useState } from 'react';
import './SpecularButton.css';

const PAD = 24;
const TAU = Math.PI * 2;
const DISPOSE_DELAY_MS = 250;

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uRadius;
uniform float uPx;
uniform float uSpot;
uniform vec2 uEntry;
uniform vec3 uLineColor;
uniform vec3 uBaseColor;
uniform float uIntensity;
uniform vec2 uWindow;
uniform float uThickness;
uniform float uGlow;
out vec4 outColor;

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float loopPosition(vec2 p, vec2 b, float r) {
  vec2 inner = b - r;
  float arc = 1.5707963 * r;
  float quarter = inner.x + inner.y + arc;
  vec2 a = abs(p);
  vec2 q = a - inner;
  float s = q.x > 0.0 && q.y > 0.0
    ? inner.y + atan(q.y, qx_safe(q.x)) * r
    : (q.x > q.y ? min(a.y, inner.y) : inner.y + arc + inner.x - min(a.x, inner.x));
  if (p.x < 0.0) s = p.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s;
  else if (p.y < 0.0) s = 4.0 * quarter - s;
  return s / max(4.0 * quarter, 0.0001);
}

float qx_safe(float v) {
  return v;
}

float lobe(float position, float center) {
  float gap = abs(fract(position - center + 0.5) - 0.5);
  return 1.0 - smoothstep(uWindow.x, uWindow.x + uWindow.y, gap);
}

void main() {
  vec2 p = gl_FragCoord.xy - uCenter;
  float d = roundedBox(p, uHalf, uRadius);
  float position = loopPosition(p, uHalf, uRadius);
  float key = lobe(position, uSpot);
  float back = lobe(position, uSpot + 0.5);
  float streak = key + back * 0.45;
  float width = max(uThickness * uPx * mix(1.0, max(key, back), 0.6), 0.35);
  float band = smoothstep(-width - 0.6, -width + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
  float hair = smoothstep(-uPx - 0.6, -uPx + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
  float inside = 1.0 - smoothstep(-0.6, 0.6, d);
  vec2 pool = (p - uEntry) / (uHalf.y * vec2(1.6, 1.1));
  float glow = streak * 0.2 * exp(-abs(d + width * 0.5) / (5.0 * uPx)) + inside * 0.08 * exp(-dot(pool, pool));
  float light = clamp((band * streak + glow * uGlow) * uIntensity, 0.0, 1.0);
  vec4 base = vec4(uBaseColor, 1.0) * hair * 0.6;
  outColor = vec4(uLineColor, 1.0) * light + base * (1.0 - light);
}`;

const UNIFORMS = [
  'uCenter',
  'uHalf',
  'uRadius',
  'uPx',
  'uSpot',
  'uEntry',
  'uLineColor',
  'uBaseColor',
  'uIntensity',
  'uWindow',
  'uThickness',
  'uGlow'
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = value => value - Math.floor(value);
const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

const loopPosition = (x, y, halfX, halfY, r) => {
  const innerX = halfX - r;
  const innerY = halfY - r;
  const arc = (Math.PI / 2) * r;
  const quarter = innerX + innerY + arc;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const qx = ax - innerX;
  const qy = ay - innerY;
  let s;
  if (qx > 0 && qy > 0) s = innerY + Math.atan2(qy, qx) * r;
  else if (qx > qy) s = Math.min(ay, innerY);
  else s = innerY + arc + innerX - Math.min(ax, innerX);
  if (x < 0) s = y >= 0 ? 2 * quarter - s : 2 * quarter + s;
  else if (y < 0) s = 4 * quarter - s;
  return wrap(s / Math.max(4 * quarter, 0.0001));
};

const rimPoint = (position, halfX, halfY, r) => {
  const innerX = halfX - r;
  const innerY = halfY - r;
  const arc = (Math.PI / 2) * r;
  const quarter = innerX + innerY + arc;
  let s = wrap(position) * 4 * quarter;
  let signX = 1;
  let signY = 1;
  if (s > 3 * quarter) {
    s = 4 * quarter - s;
    signY = -1;
  } else if (s > 2 * quarter) {
    s -= 2 * quarter;
    signX = -1;
    signY = -1;
  } else if (s > quarter) {
    s = 2 * quarter - s;
    signX = -1;
  }
  let x = innerX - (s - innerY - arc);
  let y = halfY;
  if (s <= innerY) {
    x = halfX;
    y = s;
  } else if (s <= innerY + arc) {
    const angle = (s - innerY) / Math.max(r, 0.0001);
    x = innerX + Math.cos(angle) * r;
    y = innerY + Math.sin(angle) * r;
  }
  return [x * signX, y * signY];
};

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
};

const link = gl => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
};

// =========================================================
// SHARED OFFSCREEN WEBGL2 ENGINE (1 KONTEKS UNTUK SEMUA TOMBOL)
// =========================================================
const instances = new Set();
const colorCache = new Map();
const pointer = { x: 0, y: 0, known: false };

let engine = null;
let probeCtx = null;
let listenersAttached = false;
let disposeTimer = 0;
let raf = 0;
let lastTime = 0;

const toRgb = value => {
  if (colorCache.has(value)) return colorCache.get(value);
  let rgb = [1, 1, 1];
  if (!probeCtx && typeof document !== 'undefined') {
    probeCtx = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true
    });
  }
  if (probeCtx) {
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillStyle = '#000000';
    probeCtx.fillStyle = value;
    probeCtx.fillRect(0, 0, 1, 1);
    const [r, g, b] = probeCtx.getImageData(0, 0, 1, 1).data;
    rgb = [r / 255, g / 255, b / 255];
  }
  if (colorCache.size > 200) colorCache.clear();
  colorCache.set(value, rgb);
  return rgb;
};

const cornerRadius = (view, s) => Math.min(s.radius, view.width / 2, view.height / 2);

const restSpot = (view, s) => {
  const r = cornerRadius(view, s);
  const inset = r * (1 - Math.SQRT1_2);
  return loopPosition(
    inset - view.width / 2,
    view.height / 2 - inset,
    view.width / 2,
    view.height / 2,
    r
  );
};

const aim = (inst, s) => {
  if (!s.followMouse || s.disabled || !pointer.known) return null;
  const rect = inst.button.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const scale = rect.width / inst.view.width || 1;
  const halfX = inst.view.width / 2;
  const halfY = inst.view.height / 2;
  const x = (pointer.x - rect.left - rect.width / 2) / scale;
  const y = (rect.top + rect.height / 2 - pointer.y) / scale;
  const distance = Math.hypot(
    Math.max(Math.abs(x) - halfX, 0),
    Math.max(Math.abs(y) - halfY, 0)
  );
  const t = clamp(1 - distance / s.proximity, 0, 1);
  const near = t * t * (3 - 2 * t);
  const nearest = loopPosition(x, y, halfX, halfY, cornerRadius(inst.view, s));
  if (distance > 0) return { spot: nearest, near };
  const depth = clamp(
    Math.min(halfX - Math.abs(x), halfY - Math.abs(y)) / Math.max(halfY * 0.8, 0.0001),
    0,
    1
  );
  const sway = restSpot(inst.view, s) - (x / halfX) * 0.06 - (y / halfY) * 0.02;
  const offset = sway - nearest - Math.round(sway - nearest);
  return { spot: wrap(nearest + offset * depth * depth * (3 - 2 * depth)), near };
};

const initResources = eng => {
  const { gl } = eng;
  const program = link(gl);
  if (!program) return false;

  const uniforms = {};
  for (const name of UNIFORMS) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  const buffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!buffer || !vao) {
    if (buffer) gl.deleteBuffer(buffer);
    if (vao) gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    return false;
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  eng.program = program;
  eng.uniforms = uniforms;
  eng.buffer = buffer;
  eng.vao = vao;
  return true;
};

const drawInstance = (eng, inst, s) => {
  const { gl, canvas: offscreen, program, uniforms, vao } = eng;
  if (!eng.ready || eng.lost || gl.isContextLost()) return;
  const { view, state, canvas: target, ctx2d } = inst;
  if (!ctx2d || view.width <= 0 || view.height <= 0) return;

  const drawW = Math.max(1, Math.round((view.width + PAD * 2) * view.ratio));
  const drawH = Math.max(1, Math.round((view.height + PAD * 2) * view.ratio));

  if (target.width !== drawW || target.height !== drawH) {
    target.width = drawW;
    target.height = drawH;
  }
  if (offscreen.width < drawW) offscreen.width = drawW;
  if (offscreen.height < drawH) offscreen.height = drawH;

  const bufW = gl.drawingBufferWidth;
  const bufH = gl.drawingBufferHeight;
  if (bufW <= 0 || bufH <= 0) return;

  const renderW = Math.min(drawW, bufW);
  const renderH = Math.min(drawH, bufH);
  const scaleX = renderW / (view.width + PAD * 2);
  const scaleY = renderH / (view.height + PAD * 2);

  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, renderW, renderH);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);

  gl.viewport(0, 0, renderW, renderH);
  gl.useProgram(program);
  gl.uniform2f(
    uniforms.uCenter,
    (PAD + view.width / 2) * scaleX,
    (PAD + view.height / 2) * scaleY
  );
  gl.uniform2f(uniforms.uHalf, (view.width / 2) * scaleX, (view.height / 2) * scaleY);
  const r = Math.min(s.radius, view.width / 2, view.height / 2);
  gl.uniform1f(uniforms.uRadius, r * scaleX);
  gl.uniform1f(uniforms.uPx, scaleX);

  const [rimX, rimY] = rimPoint(state.spot, view.width / 2, view.height / 2, r);
  const rimLen = Math.hypot(rimX, rimY);
  const pull = 1 - Math.min(0.35 * (view.height / 2), rimLen) / Math.max(rimLen, 0.0001);
  gl.uniform1f(uniforms.uSpot, state.spot);
  gl.uniform2f(uniforms.uEntry, rimX * pull * scaleX, rimY * pull * scaleY);
  gl.uniform3fv(uniforms.uLineColor, toRgb(s.lineColor));
  gl.uniform3fv(uniforms.uBaseColor, toRgb(s.baseColor));
  gl.uniform1f(uniforms.uIntensity, s.intensity * (state.level + state.press * 0.8));
  gl.uniform2f(
    uniforms.uWindow,
    s.shineSize / 360 + state.press * 0.06,
    s.shineFade / 360 + 0.0001
  );
  gl.uniform1f(uniforms.uThickness, s.thickness);
  gl.uniform1f(uniforms.uGlow, s.glow);
  gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);

  const sy = Math.max(0, bufH - renderH);
  ctx2d.clearRect(0, 0, drawW, drawH);
  ctx2d.drawImage(offscreen, 0, sy, renderW, renderH, 0, 0, drawW, drawH);
};

const tick = now => {
  raf = 0;
  if (!engine || engine.lost || !engine.ready || document.hidden) {
    lastTime = 0;
    return;
  }
  const reduce = prefersReducedMotion();
  const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
  lastTime = now;
  let keepGoing = false;

  instances.forEach(inst => {
    if (!inst.visible || inst.view.width <= 0 || inst.view.height <= 0) return;
    const s = inst.getSettings();
    const target = aim(inst, s);
    const spinning = s.autoAnimate && !reduce;
    const steering = !!target && target.near > 0;
    const { state } = inst;

    const prevSpot = state.spot;
    const prevLevel = state.level;
    const prevPress = state.press;
    let firstFrame = false;

    if (!state.ready) {
      state.spot = restSpot(inst.view, s);
      state.level = s.autoAnimate ? 1 : s.idleIntensity;
      state.ready = true;
      firstFrame = true;
    }

    let diff = 0;
    if (spinning && !steering) {
      state.spot = wrap(state.spot + (s.speed / TAU) * dt);
    } else {
      diff = (steering ? target.spot : restSpot(inst.view, s)) - state.spot;
      diff -= Math.round(diff);
      state.spot = wrap(state.spot + diff * (1 - Math.exp(-dt * 8)));
    }

    const level = s.autoAnimate
      ? 1
      : s.idleIntensity + (1 - s.idleIntensity) * (target ? target.near : 0);
    state.level += (level - state.level) * (1 - Math.exp(-dt * 7));
    state.press *= Math.exp(-dt * 5);

    const spotDelta = Math.abs(state.spot - prevSpot);
    const wrappedDelta = Math.min(spotDelta, 1 - spotDelta);
    const changed =
      firstFrame ||
      inst.dirty ||
      wrappedDelta > 0.00002 ||
      Math.abs(state.level - prevLevel) > 0.0005 ||
      Math.abs(state.press - prevPress) > 0.0005;

    if (changed) {
      drawInstance(engine, inst, s);
      inst.dirty = false;
    }

    const settling =
      Math.abs(diff) > 0.0002 ||
      Math.abs(level - state.level) > 0.001 ||
      state.press > 0.002;
    if (settling || (spinning && !steering)) {
      keepGoing = true;
    }
  });

  if (keepGoing) {
    raf = requestAnimationFrame(tick);
  } else {
    lastTime = 0;
  }
};

const scheduleTick = () => {
  if (!raf && engine && !engine.lost && engine.ready && instances.size > 0 && !document.hidden) {
    raf = requestAnimationFrame(tick);
  }
};

const onGlobalPointerMove = event => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.known = true;
  scheduleTick();
};

const onGlobalPointerEnd = event => {
  if (event.pointerType === 'mouse') return;
  pointer.known = false;
  scheduleTick();
};

const onGlobalPointerLeave = () => {
  pointer.known = false;
  scheduleTick();
};

const onVisibilityChange = () => {
  lastTime = 0;
  if (!document.hidden) scheduleTick();
};

const attachGlobalListeners = () => {
  if (listenersAttached || typeof window === 'undefined') return;
  window.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
  window.addEventListener('pointerup', onGlobalPointerEnd, { passive: true });
  window.addEventListener('pointercancel', onGlobalPointerEnd, { passive: true });
  document.documentElement.addEventListener('pointerleave', onGlobalPointerLeave);
  document.addEventListener('visibilitychange', onVisibilityChange);
  listenersAttached = true;
};

const detachGlobalListeners = () => {
  if (!listenersAttached || typeof window === 'undefined') return;
  window.removeEventListener('pointermove', onGlobalPointerMove);
  window.removeEventListener('pointerup', onGlobalPointerEnd);
  window.removeEventListener('pointercancel', onGlobalPointerEnd);
  document.documentElement.removeEventListener('pointerleave', onGlobalPointerLeave);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  listenersAttached = false;
};

const disposeEngine = () => {
  if (!engine) return;
  cancelAnimationFrame(raf);
  raf = 0;
  lastTime = 0;
  const { canvas, gl, program, buffer, vao, onLost, onRestored } = engine;
  canvas.removeEventListener('webglcontextlost', onLost);
  canvas.removeEventListener('webglcontextrestored', onRestored);
  if (!gl.isContextLost()) {
    if (buffer) gl.deleteBuffer(buffer);
    if (vao) gl.deleteVertexArray(vao);
    if (program) gl.deleteProgram(program);
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  engine = null;
};

const getEngine = () => {
  if (disposeTimer) {
    clearTimeout(disposeTimer);
    disposeTimer = 0;
  }
  if (engine) {
    attachGlobalListeners();
    return engine;
  }
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power'
  });
  if (!gl) return null;

  const eng = {
    canvas,
    gl,
    program: null,
    uniforms: {},
    buffer: null,
    vao: null,
    lost: false,
    ready: false,
    onLost: null,
    onRestored: null
  };

  eng.onLost = event => {
    event.preventDefault();
    if (engine !== eng) return;
    eng.lost = true;
    eng.ready = false;
    cancelAnimationFrame(raf);
    raf = 0;
    lastTime = 0;
    instances.forEach(inst => inst.setContextLost(true));
  };

  eng.onRestored = () => {
    if (engine !== eng) return;
    if (initResources(eng)) {
      eng.lost = false;
      eng.ready = true;
      instances.forEach(inst => {
        inst.dirty = true;
        inst.setContextLost(false);
      });
      scheduleTick();
    }
  };

  canvas.addEventListener('webglcontextlost', eng.onLost);
  canvas.addEventListener('webglcontextrestored', eng.onRestored);

  if (gl.isContextLost()) {
    eng.lost = true;
  } else if (initResources(eng)) {
    eng.ready = true;
  } else {
    canvas.removeEventListener('webglcontextlost', eng.onLost);
    canvas.removeEventListener('webglcontextrestored', eng.onRestored);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }

  engine = eng;
  attachGlobalListeners();
  return engine;
};

const SpecularButton = ({
  children = 'Get Started',
  size = 'lg',
  radius = 18,
  tint = '#ffffff',
  tintOpacity = 0.04,
  blur = 0,
  textColor = '#f5f5f5',
  lineColor = '#ffffff',
  baseColor = '#525252',
  intensity = 1,
  idleIntensity = 0.35,
  shineSize = 10,
  shineFade = 34,
  thickness = 1.2,
  glow = 1,
  speed = 0.35,
  followMouse = true,
  proximity = 250,
  autoAnimate = false,
  disabled = false,
  onClick,
  className = '',
  type = 'button',
  style,
  ...rest
}) => {
  const buttonRef = useRef(null);
  const canvasRef = useRef(null);
  const instanceRef = useRef(null);
  const [contextLost, setContextLost] = useState(false);

  const settings = {
    radius: Math.max(0, radius),
    lineColor: String(lineColor),
    baseColor: String(baseColor),
    intensity: Math.max(0, intensity),
    idleIntensity: clamp(idleIntensity, 0, 1),
    shineSize: Math.max(0, shineSize),
    shineFade: Math.max(0, shineFade),
    thickness: Math.max(0, thickness),
    glow: Math.max(0, glow),
    speed,
    followMouse,
    proximity: Math.max(1, proximity),
    autoAnimate,
    disabled
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const settingsKey = `${settings.radius}|${settings.lineColor}|${settings.baseColor}|${settings.intensity}|${settings.idleIntensity}|${settings.shineSize}|${settings.shineFade}|${settings.thickness}|${settings.glow}|${settings.speed}|${settings.followMouse}|${settings.proximity}|${settings.autoAnimate}|${settings.disabled}`;

  useEffect(() => {
    const button = buttonRef.current;
    const canvas = canvasRef.current;
    if (!button || !canvas) return undefined;

    const ctx2d = canvas.getContext('2d');
    const eng = getEngine();
    if (!ctx2d || !eng) {
      setContextLost(true);
      return undefined;
    }

    setContextLost(eng.lost || !eng.ready);

    const inst = {
      button,
      canvas,
      ctx2d,
      getSettings: () => settingsRef.current,
      setContextLost,
      view: { width: 1, height: 1, ratio: 1 },
      state: { spot: 0, level: 0, press: 0, ready: false },
      visible: true,
      dirty: true,
      settingsKey
    };

    instanceRef.current = inst;
    instances.add(inst);

    const measure = entry => {
      const box = entry?.borderBoxSize?.[0];
      inst.view.width = Math.max(1, box ? box.inlineSize : button.offsetWidth);
      inst.view.height = Math.max(1, box ? box.blockSize : button.offsetHeight);
      inst.view.ratio = Math.min(window.devicePixelRatio || 1, 2);
      inst.dirty = true;
      if (inst.state.ready && engine && !engine.lost && engine.ready) {
        drawInstance(engine, inst, settingsRef.current);
        inst.dirty = false;
      }
      scheduleTick();
    };

    const onPointerDown = event => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.known = true;
      if (!settingsRef.current.disabled) inst.state.press = 1;
      scheduleTick();
    };

    const resizeObserver = new ResizeObserver(entries => measure(entries[entries.length - 1]));
    resizeObserver.observe(button);

    const intersection = new IntersectionObserver(entries => {
      inst.visible = entries.some(entry => entry.isIntersecting);
      if (inst.visible) {
        lastTime = 0;
        scheduleTick();
      }
    });
    intersection.observe(button);

    button.addEventListener('pointerdown', onPointerDown);
    measure();

    return () => {
      instanceRef.current = null;
      instances.delete(inst);
      resizeObserver.disconnect();
      intersection.disconnect();
      button.removeEventListener('pointerdown', onPointerDown);
      if (instances.size === 0) {
        cancelAnimationFrame(raf);
        raf = 0;
        lastTime = 0;
        detachGlobalListeners();
        disposeTimer = window.setTimeout(() => {
          disposeTimer = 0;
          if (instances.size === 0) disposeEngine();
        }, DISPOSE_DELAY_MS);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const inst = instanceRef.current;
    if (!inst) return;
    if (inst.settingsKey !== settingsKey) {
      inst.settingsKey = settingsKey;
      inst.dirty = true;
      scheduleTick();
    }
  }, [settingsKey]);

  const fallbackStyle = contextLost
    ? {
        boxShadow: `inset 0 0 0 1px ${baseColor}, 0 0 14px -4px ${lineColor}`
      }
    : undefined;

  return (
    <button
      ref={buttonRef}
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`specular-button specular-button--${size}${className ? ` ${className}` : ''}`}
      style={{
        '--sb-radius': `${radius}px`,
        '--sb-tint': tint,
        '--sb-tint-opacity': tintOpacity,
        '--sb-blur': `${blur}px`,
        '--sb-text-color': textColor,
        ...fallbackStyle,
        ...style
      }}
      {...rest}
    >
      <canvas
        ref={canvasRef}
        className="specular-button__light"
        aria-hidden="true"
        style={contextLost ? { opacity: 0 } : undefined}
      />
      <span className="specular-button__label">{children}</span>
    </button>
  );
};

export default SpecularButton;