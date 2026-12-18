export const INITIAL_ANIMATIONS = [
  {
    id: 'rh-pulse-cta',
    title: 'Dark Orange Pulse',
    category: 'Buttons',
    group: 'interactive',
    isNew: true,
    dependencies: 'lucide-react',
    previewHtml: `<button class="rh-pulse-btn">Buka Berangkas</button>`,
    cssCode: `.rh-pulse-btn {
  padding: 12px 24px;
  border: none;
  border-radius: 12px;
  background: #FF8C00;
  color: #1A1A1A;
  font-family: "Plus Jakarta Sans", sans-serif;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
  box-shadow: 0 0 0 0 rgba(255, 140, 0, 0.55);
  animation: rhPulse 1.8s infinite cubic-bezier(0.22, 1, 0.36, 1);
  transition: transform 0.2s ease;
}
.rh-pulse-btn:hover {
  transform: translateY(-2px);
}
@keyframes rhPulse {
  0% { box-shadow: 0 0 0 0 rgba(255, 140, 0, 0.55); }
  70% { box-shadow: 0 0 0 14px rgba(255, 140, 0, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 140, 0, 0); }
}`,
    componentCode: `export function PulseButton({ children = 'Buka Berangkas', onClick }) {
  return (
    <button type="button" onClick={onClick} className="rh-pulse-btn">
      {children}
    </button>
  );
}`,
    createdAt: '2026-12-08'
  },
  {
    id: 'rh-line-spiral',
    title: 'Orbit Spiral Rings',
    category: 'Backgrounds',
    group: 'backgrounds',
    isNew: true,
    dependencies: '',
    previewHtml: `<div class="rh-spiral">
  <span></span><span></span><span></span>
</div>`,
    cssCode: `.rh-spiral {
  position: relative;
  width: 120px;
  height: 120px;
  display: grid;
  place-items: center;
}
.rh-spiral span {
  position: absolute;
  border-radius: 999px;
  border: 2px solid transparent;
  border-top-color: #FF8C00;
  border-right-color: #1A1A1A;
  animation: rhOrbit 2.4s linear infinite;
}
.rh-spiral span:nth-child(1) { width: 110px; height: 110px; }
.rh-spiral span:nth-child(2) { width: 76px; height: 76px; animation-direction: reverse; animation-duration: 1.8s; }
.rh-spiral span:nth-child(3) { width: 42px; height: 42px; animation-duration: 1.2s; }
@keyframes rhOrbit {
  to { transform: rotate(360deg); }
}`,
    componentCode: `export function OrbitSpiralRings() {
  return (
    <div className="rh-spiral" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}`,
    createdAt: '2026-12-08'
  },
  {
    id: 'rh-shimmer-heading',
    title: 'Solar Shimmer Text',
    category: 'Text',
    group: 'text',
    isNew: true,
    dependencies: '',
    previewHtml: `<h3 class="rh-shimmer-text">RazorHook</h3>`,
    cssCode: `.rh-shimmer-text {
  margin: 0;
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.03em;
  background: linear-gradient(110deg, #1A1A1A 35%, #FF8C00 50%, #1A1A1A 65%);
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: rhShimmer 2.4s linear infinite;
}
@keyframes rhShimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}`,
    componentCode: `export function SolarShimmerText({ text = 'RazorHook' }) {
  return <h3 className="rh-shimmer-text">{text}</h3>;
}`,
    createdAt: '2026-12-07'
  },
  {
    id: 'rh-magnetic-card',
    title: 'Bevel Lift Card',
    category: 'Components',
    group: 'ui',
    isNew: false,
    dependencies: '',
    previewHtml: `<div class="rh-lift-card">
  <span class="rh-dot"></span>
  <strong>Hover Kartu Ini</strong>
</div>`,
    cssCode: `.rh-lift-card {
  padding: 16px 22px;
  border-radius: 16px;
  background: #FFFFFF;
  border: 1px solid #D3D3D3;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: #1A1A1A;
  cursor: pointer;
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s, box-shadow 0.25s;
}
.rh-lift-card:hover {
  transform: translateY(-4px);
  border-color: #FF8C00;
  box-shadow: 0 14px 28px -10px rgba(255, 140, 0, 0.35);
}
.rh-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: #FF8C00;
}`,
    componentCode: `export function BevelLiftCard({ label = 'Hover Kartu Ini' }) {
  return (
    <div className="rh-lift-card">
      <span className="rh-dot" />
      <strong>{label}</strong>
    </div>
  );
}`,
    createdAt: '2026-12-06'
  }
];

export function buildSandboxDoc(item, canvasBg = '#F5F5F5', options = {}) {
  const { frozen = false, freezeDelay = 900 } = options;
  const safeDelay = Number.isFinite(freezeDelay) ? Math.max(0, freezeDelay) : 900;

  const html =
    item?.previewHtml?.trim() ||
    `<div style="font-size:12px;font-weight:700;color:#A9A9A9;">Pratinjau HTML kosong</div>`;
  const css = item?.cssCode || '';

  const freezeScript = frozen
    ? `<script>
      (() => {
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        const glContexts = new Set();
        const canvasContexts = new WeakMap();

        HTMLCanvasElement.prototype.getContext = function (type, attrs) {
          if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
            const patched = Object.assign({}, attrs, { preserveDrawingBuffer: true });
            const ctx = origGetContext.call(this, type, patched);
            if (ctx) {
              glContexts.add(ctx);
              canvasContexts.set(this, ctx);
            }
            return ctx;
          }
          return origGetContext.call(this, type, attrs);
        };

        let isFrozen = false;
        const pendingRaf = new Set();
        const intervals = new Set();
        const timeouts = new Set();

        const origRaf = window.requestAnimationFrame.bind(window);
        const origCancelRaf = window.cancelAnimationFrame.bind(window);
        const origSetInterval = window.setInterval.bind(window);
        const origClearInterval = window.clearInterval.bind(window);
        const origSetTimeout = window.setTimeout.bind(window);
        const origClearTimeout = window.clearTimeout.bind(window);

        window.requestAnimationFrame = cb => {
          if (isFrozen) return 0;
          const id = origRaf(ts => {
            pendingRaf.delete(id);
            if (!isFrozen) cb(ts);
          });
          pendingRaf.add(id);
          return id;
        };

        window.cancelAnimationFrame = id => {
          pendingRaf.delete(id);
          return origCancelRaf(id);
        };

        window.setInterval = (...args) => {
          if (isFrozen) return 0;
          const id = origSetInterval(...args);
          intervals.add(id);
          return id;
        };

        window.clearInterval = id => {
          intervals.delete(id);
          return origClearInterval(id);
        };

        window.setTimeout = (...args) => {
          if (isFrozen) return 0;
          const id = origSetTimeout(...args);
          timeouts.add(id);
          return id;
        };

        window.clearTimeout = id => {
          timeouts.delete(id);
          return origClearTimeout(id);
        };

        const freezeAll = () => {
          if (isFrozen) return;
          isFrozen = true;

          pendingRaf.forEach(id => origCancelRaf(id));
          pendingRaf.clear();
          intervals.forEach(id => origClearInterval(id));
          intervals.clear();
          timeouts.forEach(id => origClearTimeout(id));
          timeouts.clear();

          if (typeof document.getAnimations === 'function') {
            document.getAnimations({ subtree: true }).forEach(anim => {
              try {
                anim.pause();
              } catch {}
            });
          }

          const pauseStyle = document.createElement('style');
          pauseStyle.textContent =
            '*, *::before, *::after { animation-play-state: paused !important; transition: none !important; }';
          document.head.appendChild(pauseStyle);

          document.querySelectorAll('canvas').forEach(canvas => {
            const rect = canvas.getBoundingClientRect();
            if (canvas.width === 0 || canvas.height === 0 || rect.width === 0 || rect.height === 0) {
              return;
            }
            const trackedCtx = canvasContexts.get(canvas);
            if (trackedCtx && typeof trackedCtx.isContextLost === 'function' && trackedCtx.isContextLost()) {
              return;
            }
            try {
              const dataUrl = canvas.toDataURL('image/png');
              if (!dataUrl || dataUrl === 'data:,') return;

              const cs = window.getComputedStyle(canvas);
              const img = document.createElement('img');
              img.src = dataUrl;
              img.alt = '';
              img.className = canvas.className;
              img.style.cssText = canvas.style.cssText;
              img.style.position = cs.position;
              img.style.top = cs.top;
              img.style.right = cs.right;
              img.style.bottom = cs.bottom;
              img.style.left = cs.left;
              img.style.width = cs.width;
              img.style.height = cs.height;
              img.style.margin = cs.margin;
              img.style.transform = cs.transform;
              img.style.transformOrigin = cs.transformOrigin;
              img.style.opacity = cs.opacity;
              img.style.zIndex = cs.zIndex;
              img.style.borderRadius = cs.borderRadius;
              img.style.filter = cs.filter;
              img.style.mixBlendMode = cs.mixBlendMode;
              img.style.display = cs.display === 'none' ? 'none' : 'block';
              img.style.pointerEvents = 'none';
              canvas.replaceWith(img);
            } catch {
              // Abaikan jika canvas memakai gambar lintas domain tanpa CORS
            }
          });

          glContexts.forEach(ctx => {
            try {
              if (typeof ctx.isContextLost === 'function' && ctx.isContextLost()) return;
              const ext = ctx.getExtension('WEBGL_lose_context');
              if (ext) ext.loseContext();
            } catch {}
          });
          glContexts.clear();
        };

        const scheduleFreeze = () => {
          let frames = 0;
          const step = () => {
            if (isFrozen) return;
            frames += 1;
            if (frames >= 6) {
              origSetTimeout(freezeAll, ${safeDelay});
              return;
            }
            origRaf(step);
          };
          origRaf(step);
        };

        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', scheduleFreeze, { once: true });
        } else {
          scheduleFreeze();
        }

        // Pengaman jika loop rAF tidak berjalan atau font eksternal lambat
        origSetTimeout(freezeAll, ${safeDelay + 1200});
      })();
    <\/script>`
    : '';

  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    ${freezeScript}
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        width: 100%;
        height: 100%;
        background: ${canvasBg};
        font-family: "Plus Jakarta Sans", system-ui, sans-serif;
        display: grid;
        place-items: center;
        overflow: hidden;
      }
      ${css}
    </style>
  </head>
  <body>${html}</body>
</html>`;
}