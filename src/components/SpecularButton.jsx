'use client';

import { useEffect, useRef, useState } from 'react';
import './SpecularButton.css';

const PAD = 24;
const TAU = Math.PI * 2;
const MAX_DPR = 2;
const DESTROY_DELAY_MS = 1500;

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
    ? inner.y + atan(q.y, q.x) * r
    : (q.x > q.y ? min(a.y, inner.y) : inner.y + arc + inner.x - min(a.x, inner.x));
  if (p.x < 0.0) s = p.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s;
  else if (p.y < 0.0) s = 4.0 * quarter - s;
  return s / max(4.0 * quarter, 0.0001);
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
  vec2 pool = (p - uEntry) / max(uHalf.y * vec2(1.6, 1.1), vec2(0.0001));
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

const cornerRadius = (view, s) => Math.min(s.radius, view.width / 2, view.height / 2);

const restSpot = (view, s) => {
  const r = cornerRadius(view, s);
  const inset = r * (1 - Math.SQRT1_2);
  return loopPosition(inset - view.width / 2, view.height / 2 - inset, view.width / 2, view.height / 2, r);
};

const aimInstance = (inst, s, pointer) => {
  if (!s.followMouse || s.disabled || !pointer.known) return null;
  const { button, view } = inst;
  const rect = button.getBoundingClientRect();
  const scale = rect.width / view.width || 1;
  const halfX = view.width / 2;
  const halfY = view.height / 2;
  const x = (pointer.x - rect.left - rect.width / 2) / scale;
  const y = (rect.top + rect.height / 2 - pointer.y) / scale;
  const distance = Math.hypot(Math.max(Math.abs(x) - halfX, 0), Math.max(Math.abs(y) - halfY, 0));
  const t = clamp(1 - distance / s.proximity, 0, 1);
  const near = t * t * (3 - 2 * t);
  const nearest = loopPosition(x, y, halfX, halfY, cornerRadius(view, s));
  if (distance > 0) return { spot: nearest, near };
  const depth = clamp(Math.min(halfX - Math.abs(x), halfY - Math.abs(y)) / (halfY * 0.8), 0, 1);
  const sway = restSpot(view, s) - (x / halfX) * 0.06 - (y / halfY) * 0.02;
  const offset = sway - nearest - Math.round(sway - nearest);
  return { spot: wrap(nearest + offset * depth * depth * (3 - 2 * depth)), near };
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

const linkProgram = gl => {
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

let sharedEngine = null;

const initGlResources = engine => {
  const { gl } = engine;
  if (!gl || gl.isContextLost()) return false;

  const program = linkProgram(gl);
  if (!program) return false;

  const buffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!buffer || !vao) {
    if (buffer) gl.deleteBuffer(buffer);
    if (vao) gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    return false;
  }

  const uniforms = {};
  for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name);

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  gl.disable(gl.BLEND);
  gl.enable(gl.SCISSOR_TEST);

  engine.program = program;
  engine.buffer = buffer;
  engine.vao = vao;
  engine.uniforms = uniforms;
  return true;
};

const toRgb = (engine, value) => {
  if (engine.colors.has(value)) return engine.colors.get(value);
  let rgb = [1, 1, 1];
  const { probe } = engine;
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000000';
    probe.fillStyle = value;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    rgb = [r / 255, g / 255, b / 255];
  }
  engine.colors.set(value, rgb);
  return rgb;
};

const stopEngineLoop = engine => {
  if (engine.raf) {
    cancelAnimationFrame(engine.raf);
    engine.raf = 0;
  }
  engine.last = 0;
};

const notifyEngineLost = engine => {
  engine.lost = true;
  stopEngineLoop(engine);
  engine.program = null;
  engine.buffer = null;
  engine.vao = null;
  engine.uniforms = null;
  engine.instances.forEach(inst => {
    if (inst.ctx2d) inst.ctx2d.clearRect(0, 0, inst.canvas.width, inst.canvas.height);
    inst.onLostChange(true);
  });
};

const drawInstance = (engine, inst, s) => {
  const { gl, canvas: offCanvas, uniforms } = engine;
  if (!gl || engine.lost || gl.isContextLost()) {
    notifyEngineLost(engine);
    return;
  }
  if (!engine.program || !engine.vao || !uniforms || !inst.ctx2d) return;

  const { width, height } = inst.view;
  const pw = inst.canvas.width;
  const ph = inst.canvas.height;
  if (pw <= 0 || ph <= 0) return;

  if (pw > offCanvas.width || ph > offCanvas.height) {
    offCanvas.width = Math.max(offCanvas.width, pw);
    offCanvas.height = Math.max(offCanvas.height, ph);
  }

  const scaleX = pw / (width + PAD * 2);
  const scaleY = ph / (height + PAD * 2);
  const r = cornerRadius(inst.view, s);
  const [rimX, rimY] = rimPoint(inst.state.spot, width / 2, height / 2, r);
  const rimLen = Math.hypot(rimX, rimY);
  const pull = 1 - Math.min(0.35 * (height / 2), rimLen) / Math.max(rimLen, 0.0001);

  gl.viewport(0, 0, pw, ph);
  gl.scissor(0, 0, pw, ph);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(engine.program);
  gl.uniform2f(uniforms.uCenter, (PAD + width / 2) * scaleX, (PAD + height / 2) * scaleY);
  gl.uniform2f(uniforms.uHalf, (width / 2) * scaleX, (height / 2) * scaleY);
  gl.uniform1f(uniforms.uRadius, r * scaleX);
  gl.uniform1f(uniforms.uPx, inst.view.ratio);
  gl.uniform1f(uniforms.uSpot, inst.state.spot);
  gl.uniform2f(uniforms.uEntry, rimX * pull * scaleX, rimY * pull * scaleY);
  gl.uniform3fv(uniforms.uLineColor, toRgb(engine, s.lineColor));
  gl.uniform3fv(uniforms.uBaseColor, toRgb(engine, s.baseColor));
  gl.uniform1f(uniforms.uIntensity, s.intensity * (inst.state.level + inst.state.press * 0.8));
  gl.uniform2f(uniforms.uWindow, s.shineSize / 360 + inst.state.press * 0.06, s.shineFade / 360 + 0.0001);
  gl.uniform1f(uniforms.uThickness, s.thickness);
  gl.uniform1f(uniforms.uGlow, s.glow);
  gl.bindVertexArray(engine.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);

  inst.ctx2d.clearRect(0, 0, pw, ph);
  inst.ctx2d.drawImage(offCanvas, 0, offCanvas.height - ph, pw, ph, 0, 0, pw, ph);
};

const runFrame = (engine, now) => {
  engine.raf = 0;
  if (document.hidden || engine.lost || engine.gl.isContextLost()) {
    if (!engine.lost && engine.gl.isContextLost()) notifyEngineLost(engine);
    return;
  }

  const dt = engine.last ? Math.min(0.05, (now - engine.last) / 1000) : 1 / 60;
  engine.last = now;
  let anyBusy = false;

  engine.instances.forEach(inst => {
    if (!inst.visible) return;
    const s = inst.settingsRef.current;
    const { state } = inst;
    const target = aimInstance(inst, s, engine.pointer);
    const spinning = s.autoAnimate && !engine.reduce;
    const steering = !!target && target.near > 0;
    const targetLevel = s.autoAnimate
      ? 1
      : s.idleIntensity + (1 - s.idleIntensity) * (target ? target.near : 0);

    if (!state.ready) {
      state.spot = restSpot(inst.view, s);
      state.level = targetLevel;
      state.ready = true;
      inst.dirty = true;
    }

    let diff = 0;
    const prevSpot = state.spot;
    const prevLevel = state.level;
    const prevPress = state.press;

    if (spinning && !steering) {
      state.spot = wrap(state.spot + (s.speed / TAU) * dt);
    } else {
      const goalSpot = steering ? target.spot : restSpot(inst.view, s);
      diff = goalSpot - state.spot;
      diff -= Math.round(diff);
      state.spot = wrap(state.spot + diff * (1 - Math.exp(-dt * 8)));
    }

    state.level += (targetLevel - state.level) * (1 - Math.exp(-dt * 7));
    state.press *= Math.exp(-dt * 5);

    const settling =
      Math.abs(diff) > 0.0002 ||
      Math.abs(targetLevel - state.level) > 0.001 ||
      state.press > 0.002;

    if (!settling) {
      if (!spinning || steering) {
        state.spot = steering ? target.spot : restSpot(inst.view, s);
      }
      state.level = targetLevel;
      state.press = 0;
    }

    const stateMoved =
      state.spot !== prevSpot ||
      state.level !== prevLevel ||
      state.press !== prevPress;

    if (inst.dirty || stateMoved || (spinning && !steering)) {
      drawInstance(engine, inst, s);
      inst.dirty = false;
    }

    if (settling || (spinning && !steering)) {
      anyBusy = true;
    }
  });

  if (anyBusy && !engine.lost) {
    engine.raf = requestAnimationFrame(ts => runFrame(engine, ts));
  } else {
    engine.last = 0;
  }
};

const wakeEngine = engine => {
  if (!engine || engine.raf || document.hidden || engine.lost || engine.gl.isContextLost()) return;
  if (engine.instances.size === 0) return;
  engine.raf = requestAnimationFrame(ts => runFrame(engine, ts));
};

const attachGlobalListeners = engine => {
  if (engine.listenersAttached) return;
  engine.listenersAttached = true;
  window.addEventListener('pointermove', engine.onPointerMove, { passive: true });
  window.addEventListener('pointerup', engine.onPointerEnd, { passive: true });
  window.addEventListener('pointercancel', engine.onPointerEnd, { passive: true });
  document.documentElement.addEventListener('pointerleave', engine.onPointerLeave);
  document.addEventListener('visibilitychange', engine.onVisibility);
};

const detachGlobalListeners = engine => {
  if (!engine.listenersAttached) return;
  engine.listenersAttached = false;
  window.removeEventListener('pointermove', engine.onPointerMove);
  window.removeEventListener('pointerup', engine.onPointerEnd);
  window.removeEventListener('pointercancel', engine.onPointerEnd);
  document.documentElement.removeEventListener('pointerleave', engine.onPointerLeave);
  document.removeEventListener('visibilitychange', engine.onVisibility);
};

const destroyEngine = () => {
  const engine = sharedEngine;
  if (!engine) return;
  if (engine.destroyTimer) {
    clearTimeout(engine.destroyTimer);
    engine.destroyTimer = 0;
  }
  stopEngineLoop(engine);
  detachGlobalListeners(engine);
  engine.canvas.removeEventListener('webglcontextlost', engine.onContextLost);
  engine.canvas.removeEventListener('webglcontextrestored', engine.onContextRestored);
  if (!engine.gl.isContextLost()) {
    if (engine.buffer) engine.gl.deleteBuffer(engine.buffer);
    if (engine.vao) engine.gl.deleteVertexArray(engine.vao);
    if (engine.program) engine.gl.deleteProgram(engine.program);
    engine.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  engine.colors.clear();
  sharedEngine = null;
};

const getEngine = () => {
  if (sharedEngine) return sharedEngine;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;

  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power'
  });

  if (!gl || gl.isContextLost()) return null;

  const engine = {
    canvas,
    gl,
    probe: document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
    reduce: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    colors: new Map(),
    instances: new Set(),
    pointer: { x: 0, y: 0, known: false },
    program: null,
    buffer: null,
    vao: null,
    uniforms: null,
    raf: 0,
    last: 0,
    lost: false,
    listenersAttached: false,
    destroyTimer: 0,
    onPointerMove: null,
    onPointerEnd: null,
    onPointerLeave: null,
    onVisibility: null,
    onContextLost: null,
    onContextRestored: null
  };

  if (!initGlResources(engine)) {
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }

  engine.onPointerMove = event => {
    engine.pointer.x = event.clientX;
    engine.pointer.y = event.clientY;
    engine.pointer.known = true;
    for (const inst of engine.instances) {
      const s = inst.settingsRef.current;
      if (inst.visible && s.followMouse && !s.disabled) {
        wakeEngine(engine);
        return;
      }
    }
  };

  engine.onPointerEnd = event => {
    if (event.pointerType === 'mouse') return;
    engine.pointer.known = false;
    wakeEngine(engine);
  };

  engine.onPointerLeave = () => {
    engine.pointer.known = false;
    wakeEngine(engine);
  };

  engine.onVisibility = () => {
    engine.last = 0;
    if (!document.hidden) wakeEngine(engine);
  };

  engine.onContextLost = event => {
    event.preventDefault();
    notifyEngineLost(engine);
  };

  engine.onContextRestored = () => {
    if (!initGlResources(engine)) {
      notifyEngineLost(engine);
      return;
    }
    engine.lost = false;
    engine.instances.forEach(inst => {
      inst.dirty = true;
      inst.onLostChange(false);
    });
    wakeEngine(engine);
  };

  canvas.addEventListener('webglcontextlost', engine.onContextLost);
  canvas.addEventListener('webglcontextrestored', engine.onContextRestored);

  sharedEngine = engine;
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
  const prevSettingsRef = useRef(null);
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

  useEffect(() => {
    const button = buttonRef.current;
    const canvas = canvasRef.current;
    if (!button || !canvas) return undefined;

    const ctx2d = canvas.getContext('2d', { alpha: true });
    const engine = getEngine();
    if (!ctx2d || !engine) {
      setContextLost(true);
      return undefined;
    }

    const inst = {
      button,
      canvas,
      ctx2d,
      settingsRef,
      view: { width: 1, height: 1, ratio: 1 },
      state: { spot: 0, level: 0, press: 0, ready: false },
      visible: true,
      dirty: true,
      onLostChange: lost => setContextLost(lost)
    };
    instanceRef.current = inst;

    if (engine.destroyTimer) {
      clearTimeout(engine.destroyTimer);
      engine.destroyTimer = 0;
    }
    const wasEmpty = engine.instances.size === 0;
    engine.instances.add(inst);
    if (wasEmpty) attachGlobalListeners(engine);
    setContextLost(engine.lost);

    const measure = entry => {
      const box = entry?.borderBoxSize?.[0];
      inst.view.width = Math.max(1, box ? box.inlineSize : button.offsetWidth);
      inst.view.height = Math.max(1, box ? box.blockSize : button.offsetHeight);
      inst.view.ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const pw = Math.max(1, Math.round((inst.view.width + PAD * 2) * inst.view.ratio));
      const ph = Math.max(1, Math.round((inst.view.height + PAD * 2) * inst.view.ratio));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      inst.dirty = true;
      wakeEngine(engine);
    };

    const onPointerDown = event => {
      engine.pointer.x = event.clientX;
      engine.pointer.y = event.clientY;
      engine.pointer.known = true;
      if (!settingsRef.current.disabled) {
        inst.state.press = 1;
        inst.dirty = true;
      }
      wakeEngine(engine);
    };

    const resizeObserver = new ResizeObserver(entries => measure(entries[entries.length - 1]));
    resizeObserver.observe(button);

    const intersection = new IntersectionObserver(entries => {
      inst.visible = entries.some(entry => entry.isIntersecting);
      if (inst.visible) {
        inst.dirty = true;
        engine.last = 0;
        wakeEngine(engine);
      }
    });
    intersection.observe(button);

    button.addEventListener('pointerdown', onPointerDown);
    measure();

    return () => {
      resizeObserver.disconnect();
      intersection.disconnect();
      button.removeEventListener('pointerdown', onPointerDown);
      instanceRef.current = null;
      engine.instances.delete(inst);
      if (engine.instances.size === 0) {
        stopEngineLoop(engine);
        detachGlobalListeners(engine);
        if (engine.destroyTimer) clearTimeout(engine.destroyTimer);
        engine.destroyTimer = window.setTimeout(() => {
          if (engine.instances.size === 0) destroyEngine();
        }, DESTROY_DELAY_MS);
      }
    };
  }, []);

  useEffect(() => {
    const prev = prevSettingsRef.current;
    const changed =
      !prev ||
      prev.radius !== settings.radius ||
      prev.lineColor !== settings.lineColor ||
      prev.baseColor !== settings.baseColor ||
      prev.intensity !== settings.intensity ||
      prev.idleIntensity !== settings.idleIntensity ||
      prev.shineSize !== settings.shineSize ||
      prev.shineFade !== settings.shineFade ||
      prev.thickness !== settings.thickness ||
      prev.glow !== settings.glow ||
      prev.speed !== settings.speed ||
      prev.followMouse !== settings.followMouse ||
      prev.proximity !== settings.proximity ||
      prev.autoAnimate !== settings.autoAnimate ||
      prev.disabled !== settings.disabled;
    prevSettingsRef.current = settings;

    if (changed && instanceRef.current && sharedEngine) {
      instanceRef.current.dirty = true;
      wakeEngine(sharedEngine);
    }
  });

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