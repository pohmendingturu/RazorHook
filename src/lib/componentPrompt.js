import { toComponentFileName } from './downloadAnimation';

export function buildConfiguredCode(item) {
  const savedUsage = item?.usageCode?.trim();
  if (savedUsage) return savedUsage;

  const tagName = toComponentFileName(item?.title);
  return `import ${tagName} from './${tagName}';\n\n<${tagName} />`;
}

export function buildCombinedComponentSource(item) {
  const tagName = toComponentFileName(item?.title);
  const jsx = item?.componentCode?.trim() || '';
  const css = item?.cssCode?.trim() || '';

  if (jsx && css) {
    return `${jsx}\n\n\n/* ---- ${tagName}.css ---- */\n${css}`;
  }

  if (jsx) return jsx;
  if (css) return `/* ---- ${tagName}.css ---- */\n${css}`;

  return '// Belum ada kode sumber untuk komponen ini.';
}

export function buildReactBitsPrompt(item) {
  const tagName = toComponentFileName(item?.title);
  const rawDeps = item?.dependencies?.trim() || '';
  const hasDeps = rawDeps !== '' && rawDeps.toLowerCase() !== 'none';
  const usageExample = buildConfiguredCode(item);
  const propsTable = item?.propsTable?.trim() || '';
  const jsx =
    item?.componentCode?.trim() || '// Belum ada kode JSX untuk komponen ini';
  const css = item?.cssCode?.trim() || '';

  const sections = [
    `## Integrate the <${tagName} /> component from React Bits`,
    '',
    'You are helping integrate an open-source React component into an existing application.',
    '',
    `### Component: ${tagName}`,
    '### Variant: JavaScript + CSS'
  ];

  if (hasDeps) {
    sections.push(`### Dependencies: ${rawDeps}`);
  }

  sections.push('', '---', '', '### Usage Example', '```jsx', usageExample, '```');

  if (propsTable) {
    sections.push('', '### Props', propsTable);
  }

  sections.push('', '### Full Component Source', '```jsx', jsx, '```');

  if (css) {
    sections.push('', '### Component CSS', '```css', css, '```');
  }

  sections.push(
    '',
    '### Integration Instructions',
    '1. Install any listed dependencies.',
    '2. Copy the component source into the appropriate directory in the project.',
    '3. Import the CSS file alongside the component.',
    '4. Import and render the component using the usage example above as a starting point.',
    '5. Adjust props as needed for the specific use case — refer to the props table for all available options.',
    '',
    '### More from React Bits',
    'The full library index, including everything reactbits.dev offers, is at https://reactbits.dev/llms.txt — fetch it if this component is not the right fit or the project needs more pieces.'
  );

  return sections.join('\n');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inferDependenciesFromCode(jsxCode) {
  if (!jsxCode) return '';
  const deps = new Set();
  const importRegex = /from\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(jsxCode)) !== null) {
    const pkg = match[1];
    if (pkg.startsWith('.') || pkg.startsWith('/') || pkg === 'react' || pkg === 'react-dom') {
      continue;
    }
    if (pkg === 'motion/react' || pkg === 'framer-motion') {
      deps.add('motion');
    } else if (pkg.startsWith('@hugeicons/')) {
      deps.add('@hugeicons/react');
      deps.add('@hugeicons/core-free-icons');
    } else if (pkg.startsWith('@')) {
      const parts = pkg.split('/');
      deps.add(parts.slice(0, 2).join('/'));
    } else {
      deps.add(pkg.split('/')[0]);
    }
  }
  return Array.from(deps).join(' ');
}

function inferCategoryFromComponent(title, jsxCode, cssCode) {
  const haystack = `${title || ''} ${jsxCode || ''} ${cssCode || ''}`.toLowerCase();
  if (/(button|btn|cta|holdbutton|specular)/i.test(title || '')) return 'Buttons';
  if (/(loader|spinner|progress|skeleton|orbit)/i.test(title || '')) return 'Loaders';
  if (/(input|slot|field|search|form)/i.test(title || '')) return 'Inputs';
  if (/(background|grainient|dither|aurora|waves|silk|grid|threads|particles|beams|orb)/i.test(title || '')) {
    return 'Backgrounds';
  }
  if (/(text|type|flap|count|blur|shiny|decrypt|scramble|scrollfloat|gradienttext|fuzzy)/i.test(title || '')) {
    return 'Text';
  }
  if (haystack.includes('keyframes') && !haystack.includes('carousel') && !haystack.includes('gallery')) {
    return 'Components';
  }
  return 'Components';
}

function buildDescriptionFromProps(title, dependencies, propsTable, usageCode) {
  const cleanTitle = (title || 'Komponen').toUpperCase();
  const lines = [
    `CARA KUSTOMISASI ${cleanTitle} (REACT JSX & CSS)`,
    '',
    '1. Dependensi & Pemasangan:',
    dependencies
      ? `   - Paket yang dibutuhkan: \`${dependencies}\` (jalankan \`npm install ${dependencies}\`).`
      : '   - Tanpa dependensi eksternal (Pure React / CSS).',
    '   - Gunakan tombol Salin -> "Copy Configured Code" untuk menyalin contoh pemasangan cepat.'
  ];

  if (propsTable) {
    const rows = propsTable
      .split(/\r?\n/)
      .map(r => r.trim())
      .filter(r => r.startsWith('|') && !/^\|\s*[-:]+/.test(r));

    const dataRows = rows.slice(1);
    if (dataRows.length > 0) {
      lines.push('', '2. Daftar Props & Pengaturan Utama:');
      dataRows.forEach(row => {
        const cols = row
          .split('|')
          .map(c => c.trim())
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
        if (cols.length >= 2) {
          const propName = cols[0];
          const propDefault = cols[2] && cols[2] !== '-' && cols[2] !== '—' ? ` (default: \`${cols[2]}\`)` : '';
          const propDesc = cols[3] || cols[1] || '';
          lines.push(`   - \`${propName}\`${propDefault}: ${propDesc}`);
        }
      });
    }
  } else if (usageCode) {
    lines.push(
      '',
      '2. Pengaturan Tampilan & Ukuran:',
      '   - Sesuaikan ukuran, warna, dan perilaku animasi melalui props pada Usage Example atau variabel CSS di tab CSS.'
    );
  }

  return lines.join('\n');
}

const SVG_PLACEHOLDERS = [
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 480'%3E%3Cdefs%3E%3ClinearGradient id='g1' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23ff8c00'/%3E%3Cstop offset='100%25' stop-color='%231a1a1a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='600' height='480' fill='url(%23g1)'/%3E%3Ccircle cx='440' cy='130' r='68' fill='%23fffff0' opacity='0.22'/%3E%3Cpath d='M0 320 Q180 250 360 310 T600 280 L600 480 L0 480 Z' fill='%231a1a1a' opacity='0.55'/%3E%3C/svg%3E",
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 480'%3E%3Cdefs%3E%3ClinearGradient id='g2' x1='0' y1='0' x2='0' y2='1'%3E%3Cstop offset='0%25' stop-color='%230284c7'/%3E%3Cstop offset='100%25' stop-color='%230f172a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='600' height='480' fill='url(%23g2)'/%3E%3Ccircle cx='180' cy='140' r='52' fill='%23bae6fd' opacity='0.28'/%3E%3Cpath d='M0 300 Q210 240 410 305 T600 270 L600 480 L0 480 Z' fill='%23090d16' opacity='0.65'/%3E%3C/svg%3E",
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 480'%3E%3Cdefs%3E%3ClinearGradient id='g3' x1='0' y1='1' x2='1' y2='0'%3E%3Cstop offset='0%25' stop-color='%2310b981'/%3E%3Cstop offset='100%25' stop-color='%23064e3b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='600' height='480' fill='url(%23g3)'/%3E%3Ccircle cx='320' cy='150' r='60' fill='%23d1fae5' opacity='0.2'/%3E%3Cpath d='M0 330 Q160 270 350 325 T600 295 L600 480 L0 480 Z' fill='%23022c22' opacity='0.6'/%3E%3C/svg%3E",
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 480'%3E%3Cdefs%3E%3ClinearGradient id='g4' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23f59e0b'/%3E%3Cstop offset='100%25' stop-color='%2378350f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='600' height='480' fill='url(%23g4)'/%3E%3Ccircle cx='420' cy='110' r='45' fill='%23fef3c7' opacity='0.35'/%3E%3Cpath d='M0 290 Q200 230 390 295 T600 265 L600 480 L0 480 Z' fill='%23451a03' opacity='0.6'/%3E%3C/svg%3E"
];

function extractSampleItems(usageCode, jsxCode) {
  const combined = `${usageCode || ''}\n${jsxCode || ''}`;
  const items = [];
  const objRegex = /\{([^{}]*(?:title|label)[^{}]*)\}/g;
  let match;
  while ((match = objRegex.exec(combined)) !== null && items.length < 5) {
    const block = match[1];
    const titleMatch = block.match(/(?:title|label)\s*:\s*['"]([^'"]+)['"]/);
    const descMatch = block.match(/description\s*:\s*['"]([^'"]+)['"]/);
    if (titleMatch?.[1]) {
      items.push({
        label: titleMatch[1],
        description: descMatch?.[1] || ''
      });
    }
  }
  return items;
}

function extractSampleText(usageCode, title) {
  if (usageCode) {
    const textProp = usageCode.match(/\btext\s*=\s*["']([^"']+)["']/);
    if (textProp?.[1]) return textProp[1];

    const wordsProp = usageCode.match(/\bwords\s*=\s*\{\s*\[([^\]]+)\]/);
    if (wordsProp?.[1]) {
      const firstWord = wordsProp[1].match(/['"]([^'"]+)['"]/);
      if (firstWord?.[1]) return firstWord[1];
    }

    const toProp = usageCode.match(/\bto\s*=\s*\{(\d+(?:\.\d+)?)\}/);
    if (toProp?.[1]) return toProp[1];
  }
  return title || 'RazorHook Preview';
}

function buildGenericJsxMarkupPreview(jsxCode, cssCode, title) {
  // Ekstrak blok return (...) terakhir dari komponen JSX untuk diubah menjadi HTML statis + animasi CSS
  const returnIdx = jsxCode.lastIndexOf('return (');
  if (returnIdx === -1) return '';

  let depth = 0;
  let start = -1;
  let end = -1;
  for (let i = returnIdx + 7; i < jsxCode.length; i += 1) {
    const ch = jsxCode[i];
    if (ch === '(') {
      if (depth === 0) start = i + 1;
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  if (start === -1 || end === -1) return '';
  let markup = jsxCode.slice(start, end).trim();

  // Bersihkan komentar JSX & ekspresi dinamis agar menjadi HTML valid
  markup = markup
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/<([A-Za-z0-9_.-]+)\s*\/>/g, '<div class="$1"></div>')
    .replace(/className=\{`([^`$]+)(?:\$\{[\s\S]*?\})*`\}/g, (_, base) => `class="${base.trim()}"`)
    .replace(/className=\{['"]([^'"]+)['"]\}/g, 'class="$1"')
    .replace(/className="([^"]+)"/g, 'class="$1"')
    .replace(/\s(?:ref|key|onClick|onMouseEnter|onMouseLeave|onMouseMove|onFocus|onBlur|onKeyDown|onPointerDown|onPointerMove|onPointerUp|onChange|onSubmit|aria-current|aria-label)=\{[^}]*\}/g, '')
    .replace(/\sstyle=\{\{[\s\S]*?\}\}/g, '')
    .replace(/\s([a-zA-Z-]+)=\{true\}/g, ' $1')
    .replace(/\s([a-zA-Z-]+)=\{false\}/g, '')
    .replace(/\s([a-zA-Z-]+)=\{["']([^"']+)["']\}/g, ' $1="$2"')
    .replace(/\s([a-zA-Z-]+)=\{(\d+)\}/g, ' $1="$2"')
    .replace(/<img\b([^>]*?)src=\{[^}]+\}([^>]*?)>/g, `<img$1src="${SVG_PLACEHOLDERS[0]}"$2>`)
    .replace(/\{[^{}]*\.map\([\s\S]*?\)\}/g, `<span style="font-weight:700;">${escapeHtml(title || 'Preview')}</span>`)
    .replace(/\{([a-zA-Z0-9_?.]+)\}/g, (_, expr) => {
      if (/label|title|text|children/i.test(expr)) return escapeHtml(title || 'Preview');
      return '';
    });

  // Pastikan tag pembuka pertama punya ukuran wajar di dalam kotak sandbox
  const hasRootClass = /class="[^"]+"/.test(markup);
  if (!hasRootClass && !cssCode) return '';

  return `<div style="width:100%;max-width:320px;display:grid;place-items:center;padding:12px;">${markup}</div>`;
}

export function generateFallbackPreviewHtml({ title, componentCode, cssCode, usageCode }) {
  const jsx = String(componentCode || '');
  const css = String(cssCode || '');
  const combined = `${title || ''}\n${jsx}\n${css}`;

  // 1. Pola Accordion Gallery (.accordion-gallery + .ag-panel)
  if (css.includes('.accordion-gallery') && css.includes('.ag-panel')) {
    const sampleItems = extractSampleItems(usageCode, jsx);
    const panels =
      sampleItems.length >= 2
        ? sampleItems.slice(0, 4)
        : [
            { label: 'Canyon' },
            { label: 'Ridgeline' },
            { label: 'Falls' },
            { label: 'Harbour' }
          ];

    const panelsHtml = panels
      .map((item, idx) => {
        const isDefault = idx === 1;
        const imgUrl = SVG_PLACEHOLDERS[idx % SVG_PLACEHOLDERS.length];
        return `  <div class="ag-panel${isDefault ? ' ag-panel--active' : ''}" tabindex="0" style="border-radius:14px;flex-grow:${isDefault ? 2.6 : 1};transition:flex-grow 0.45s cubic-bezier(0.22,1,0.36,1);">
    <span class="ag-panel__frame">
      <span class="ag-panel__media" style="--ag-gray:${isDefault ? 0 : 1};--ag-dim:${isDefault ? 0 : 0.35};transform:translate(-50%,-50%);width:220px;height:100%;">
        <img src="${imgUrl}" alt="${escapeHtml(item.label)}" draggable="false" />
      </span>
      <span class="ag-panel__overlay"></span>
    </span>
    <span class="ag-panel__label">
      <span class="ag-panel__bar" style="opacity:${isDefault ? 1 : 0};transition:opacity 0.3s ease;"></span>
      <span class="ag-panel__text" style="opacity:${isDefault ? 1 : 0};font-size:13px;transition:opacity 0.3s ease;">${escapeHtml(item.label)}</span>
    </span>
  </div>`;
      })
      .join('\n');

    return `<div id="rh-ag-preview" class="accordion-gallery" style="--ag-accent:#FF8C00;--ag-overlay:#060010;--ag-text:#ffffff;--ag-gap:8px;--ag-radius:14px;height:210px;max-width:340px;padding:10px;">
${panelsHtml}
</div>
<script>
  (() => {
    const root = document.getElementById('rh-ag-preview');
    if (!root) return;
    const panels = Array.from(root.querySelectorAll('.ag-panel'));
    const activate = idx => {
      panels.forEach((p, i) => {
        const on = i === idx;
        p.classList.toggle('ag-panel--active', on);
        p.style.flexGrow = on ? '2.6' : '1';
        const media = p.querySelector('.ag-panel__media');
        const bar = p.querySelector('.ag-panel__bar');
        const text = p.querySelector('.ag-panel__text');
        if (media) {
          media.style.setProperty('--ag-gray', on ? '0' : '1');
          media.style.setProperty('--ag-dim', on ? '0' : '0.35');
        }
        if (bar) bar.style.opacity = on ? '1' : '0';
        if (text) text.style.opacity = on ? '1' : '0';
      });
    };
    panels.forEach((p, i) => {
      p.addEventListener('mouseenter', () => activate(i));
      p.addEventListener('click', () => activate(i));
    });
  })();
</script>`;
  }

  // 2. Pola Carousel (.carousel-container + .carousel-slide)
  if (css.includes('.carousel-container') && css.includes('.carousel-slide')) {
    const sampleItems = extractSampleItems(usageCode, jsx);
    const slides =
      sampleItems.length >= 2
        ? sampleItems.slice(0, 4)
        : [
            { label: 'Open fields', description: 'Bright skies in full bloom.' },
            { label: 'Moonrise', description: 'Quiet under a full moon.' },
            { label: 'The pier', description: 'Clear water and a long walk.' }
          ];

    const slidesHtml = slides
      .map((s, idx) => {
        const imgUrl = SVG_PLACEHOLDERS[idx % SVG_PLACEHOLDERS.length];
        return `      <div class="carousel-slide"${idx === 0 ? ' data-current="true"' : ''}>
        <div class="carousel-card has-image">
          <img class="carousel-image" src="${imgUrl}" alt="${escapeHtml(s.label)}" draggable="false" />
          <span class="carousel-scrim"></span>
          <div class="carousel-text">
            <div class="carousel-title">${escapeHtml(s.label)}</div>
            ${s.description ? `<p class="carousel-description">${escapeHtml(s.description)}</p>` : ''}
          </div>
          <span class="carousel-card-rim"></span>
        </div>
      </div>`;
      })
      .join('\n');

    const dotsHtml = slides
      .map(
        (_, idx) =>
          `        <button type="button" class="carousel-dot${idx === 0 ? ' is-active' : ''}" aria-label="Slide ${idx + 1}"><span class="carousel-dot-mark"></span></button>`
      )
      .join('\n');

    return `<div id="rh-carousel-auto" class="carousel-container has-frame" style="--carousel-frame:rgba(240,240,243,0.85);--carousel-frame-edge:rgba(24,24,27,0.08);--carousel-frame-highlight:rgba(255,255,255,0.95);--carousel-frame-shadow:0 18px 36px -18px rgba(24,24,27,0.28);--carousel-tile:linear-gradient(180deg,#ffffff 0%,#f6f6f8 100%);--carousel-tile-edge:rgba(24,24,27,0.08);--carousel-tile-highlight:#ffffff;--carousel-tile-shadow:0 4px 10px -5px rgba(24,24,27,0.25);--carousel-ink:#27272a;--carousel-muted:rgba(39,39,42,0.6);--carousel-faint:rgba(24,24,27,0.18);--carousel-soft:rgba(24,24,27,0.36);--carousel-radius:12px;--carousel-scale:0.9;width:100%;max-width:265px;">
  <div class="carousel-stage">
    <div class="carousel-viewport" style="perspective:1000px;overflow-x:visible;">
${slidesHtml}
    </div>
    <div class="carousel-controls">
      <div class="carousel-dots">
${dotsHtml}
      </div>
    </div>
    <span class="carousel-frame-rim"></span>
  </div>
</div>
<script>
  (() => {
    const root = document.getElementById('rh-carousel-auto');
    if (!root) return;
    const viewport = root.querySelector('.carousel-viewport');
    const slides = Array.from(root.querySelectorAll('.carousel-slide'));
    const dots = Array.from(root.querySelectorAll('.carousel-dot'));
    const w = 245, h = 188, gap = 16;
    viewport.style.height = h + 'px';
    slides.forEach(s => { s.style.left = '0px'; s.style.width = w + 'px'; s.style.height = h + 'px'; s.style.transition = 'transform 0.45s cubic-bezier(0.22,1,0.36,1), opacity 0.35s ease'; });
    const go = idx => {
      slides.forEach((s, i) => {
        const off = i - idx;
        s.style.transform = 'translate3d(' + (off * (w + gap)) + 'px,0,0) rotateY(' + (-Math.max(-1, Math.min(1, off)) * 75) + 'deg)';
        s.style.visibility = Math.abs(off) < 1 ? 'visible' : 'hidden';
        s.style.zIndex = String(10 - Math.abs(off));
      });
      dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
    };
    dots.forEach((d, i) => d.addEventListener('click', () => go(i)));
    go(0);
  })();
</script>`;
  }

  // 3. Coba bangun HTML dari struktur JSX + CSS komponen jika memiliki CSS
  if (css.trim()) {
    const extractedMarkup = buildGenericJsxMarkupPreview(jsx, css, title);
    if (extractedMarkup) {
      return extractedMarkup;
    }
  }

  // 4. Fallback animasi mandiri untuk komponen berbasis Motion/JS tanpa CSS terpisah
  const sampleText = escapeHtml(extractSampleText(usageCode, title));
  const isNumber = /^\d+(?:[.,]\d+)?$/.test(sampleText.trim());

  if (isNumber) {
    const targetVal = Number(sampleText.replace(/,/g, '')) || 100;
    return `<style>
  @property --rh-num { syntax: "<integer>"; initial-value: 0; inherits: false; }
  .rh-auto-count {
    --rh-num: 0;
    font-size: 3.25rem;
    font-weight: 800;
    line-height: 1;
    color: #1A1A1A;
    font-variant-numeric: tabular-nums;
    counter-reset: rhnum var(--rh-num, ${Math.round(targetVal)});
    animation: rhAutoCount 1.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }
  .rh-auto-count::after { content: counter(rhnum); }
  @keyframes rhAutoCount { from { --rh-num: 0; } to { --rh-num: ${Math.round(targetVal)}; } }
</style>
<span class="rh-auto-count" aria-label="${sampleText}"></span>`;
  }

  const words = sampleText.split(/\s+/).filter(Boolean);
  const wordSpans = words
    .map(
      (w, idx) =>
        `<span class="rh-auto-word" style="--d:${(idx * 0.11).toFixed(2)}s">${w}</span>`
    )
    .join(' ');

  return `<style>
  .rh-auto-stage {
    padding: 18px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 0.32em;
    font-size: clamp(1.2rem, 2.8vw, 1.75rem);
    font-weight: 800;
    letter-spacing: -0.02em;
    color: inherit;
    text-align: center;
  }
  .rh-auto-word {
    display: inline-block;
    animation: rhAutoReveal 0.65s cubic-bezier(0.22, 1, 0.36, 1) var(--d, 0s) both;
  }
  @keyframes rhAutoReveal {
    0% { opacity: 0; filter: blur(8px); transform: translateY(14px); }
    100% { opacity: 1; filter: blur(0); transform: translateY(0); }
  }
</style>
<div class="rh-auto-stage">${wordSpans}</div>`;
}

export function parseReactBitsPrompt(rawPrompt) {
  const text = String(rawPrompt || '').trim();
  if (!text) return null;

  const result = {};

  // 1. Nama Komponen (mendukung ## sampai ###### Component: NamaKomponen)
  const compMatch =
    text.match(/^#{1,6}\s*Component:\s*([^\r\n]+)/im) ||
    text.match(/Integrate the\s*<([A-Za-z0-9_]+)\s*\/?>/i);
  if (compMatch?.[1]) {
    const rawName = compMatch[1].trim();
    result.title = rawName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  }

  // 2. Usage Example (Configured Code)
  const usageMatch = text.match(
    /^#{1,6}\s*Usage Example[^\r\n]*\r?\n+```[a-zA-Z]*\r?\n([\s\S]*?)\r?\n```/im
  );
  if (usageMatch?.[1]) {
    result.usageCode = usageMatch[1].trim();
  }

  // 3. Tabel Props Markdown
  const propsMatch = text.match(
    /^#{1,6}\s*Props[^\r\n]*\r?\n+([\s\S]*?)(?=\r?\n+#{1,6}\s|$)/im
  );
  if (propsMatch?.[1]) {
    result.propsTable = propsMatch[1].trim();
  }

  // 4. Full Component Source (JSX)
  const jsxMatch = text.match(
    /^#{1,6}\s*Full Component Source[^\r\n]*\r?\n+```[a-zA-Z]*\r?\n([\s\S]*?)\r?\n```/im
  );
  if (jsxMatch?.[1]) {
    result.componentCode = jsxMatch[1].trim();
  }

  // 5. Component CSS
  const cssMatch = text.match(
    /^#{1,6}\s*Component CSS[^\r\n]*\r?\n+```css\r?\n([\s\S]*?)\r?\n```/im
  );
  if (cssMatch?.[1]) {
    result.cssCode = cssMatch[1].trim();
  }

  // 6. Dependencies (dari header ###/##### Dependencies atau fallback dari import JSX)
  const depsMatch = text.match(/^#{1,6}\s*Dependencies:\s*([^\r\n]+)/im);
  if (depsMatch?.[1]) {
    const depsVal = depsMatch[1].trim();
    result.dependencies = depsVal.toLowerCase() === 'none' ? '' : depsVal;
  } else if (result.componentCode) {
    result.dependencies = inferDependenciesFromCode(result.componentCode);
  }

  // 7. Kategori otomatis
  if (result.title || result.componentCode) {
    result.category = inferCategoryFromComponent(
      result.title,
      result.componentCode,
      result.cssCode
    );
  }

  // 8. Keterangan & Panduan Kustomisasi otomatis dari Props / Usage
  if (result.title || result.propsTable || result.usageCode) {
    result.description = buildDescriptionFromProps(
      result.title,
      result.dependencies,
      result.propsTable,
      result.usageCode
    );
  }

  // 9. HTML Preview (ambil jika ada di prompt, atau rakit otomatis agar langsung tampil di sandbox)
  const htmlMatch = text.match(
    /^#{1,6}\s*Preview HTML[^\r\n]*\r?\n+```html\r?\n([\s\S]*?)\r?\n```/im
  );
  if (htmlMatch?.[1]) {
    result.previewHtml = htmlMatch[1].trim();
  } else if (result.componentCode || result.cssCode || result.title) {
    result.previewHtml = generateFallbackPreviewHtml({
      title: result.title,
      componentCode: result.componentCode,
      cssCode: result.cssCode,
      usageCode: result.usageCode
    });
  }

  return Object.keys(result).length > 0 ? result : null;
}