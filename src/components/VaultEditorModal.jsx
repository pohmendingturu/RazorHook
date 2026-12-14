import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, Save, Sparkles, X } from 'lucide-react';
import { gsap } from 'gsap';
import TextType from './TextType';
import SpecularButton from './SpecularButton';
import HoldButton from './HoldButton';
import { buildSandboxDoc } from '../data/initialAnimations';
import { parseReactBitsPrompt } from '../lib/componentPrompt';

const CATEGORY_PRESETS = [
  'Buttons',
  'Backgrounds',
  'Text',
  'Components',
  'Loaders',
  'Inputs'
];

function AnimatedTextInput({
  id,
  value,
  onChange,
  placeholders = ['Ketik di sini...'],
  required = false
}) {
  const [selectionRange, setSelectionRange] = useState({ start: 0, end: 0 });
  const [isFocused, setIsFocused] = useState(false);

  const inputRef = useRef(null);
  const viewportRef = useRef(null);
  const charSpansRef = useRef([]);
  const endMarkerRef = useRef(null);
  const liveCursorRef = useRef(null);
  const liveBlinkRef = useRef(null);
  const blinkTimelineRef = useRef(null);
  const blinkResumeRef = useRef(null);
  const cursorMountedRef = useRef(false);

  const typedChars = useMemo(() => Array.from(value || ''), [value]);

  useEffect(() => {
    const blink = liveBlinkRef.current;
    if (!blink) return;

    gsap.set(blink, { opacity: 1 });
    const tl = gsap.timeline({ repeat: -1 });
    tl.to(blink, { opacity: 0.15, duration: 0.35, ease: 'sine.inOut' }, 0.45).to(
      blink,
      { opacity: 1, duration: 0.35, ease: 'sine.inOut' },
      0.95
    );
    blinkTimelineRef.current = tl;

    return () => {
      tl.kill();
      blinkResumeRef.current?.kill();
      gsap.killTweensOf(blink);
      blinkTimelineRef.current = null;
    };
  }, [typedChars.length, isFocused]);

  const syncCaretFromInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    setSelectionRange({
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length
    });
  }, []);

  useLayoutEffect(() => {
    if (!isFocused || typedChars.length === 0) {
      cursorMountedRef.current = false;
      return;
    }

    const cursor = liveCursorRef.current;
    const viewport = viewportRef.current;
    if (!cursor || !viewport) return;

    const caretIdx = Math.min(selectionRange.end, typedChars.length);
    const targetNode =
      caretIdx < typedChars.length
        ? charSpansRef.current[caretIdx]
        : endMarkerRef.current;

    if (!targetNode) return;

    const targetX = targetNode.offsetLeft;
    const viewWidth = viewport.clientWidth;

    if (targetX > viewport.scrollLeft + viewWidth - 12) {
      viewport.scrollLeft = targetX - viewWidth + 16;
    } else if (targetX < viewport.scrollLeft) {
      viewport.scrollLeft = Math.max(0, targetX - 8);
    }

    if (!cursorMountedRef.current) {
      gsap.set(cursor, { x: targetX });
      cursorMountedRef.current = true;
    } else {
      gsap.to(cursor, {
        x: targetX,
        duration: 0.11,
        ease: 'power3.out',
        overwrite: true
      });
    }

    const tl = blinkTimelineRef.current;
    const blink = liveBlinkRef.current;
    if (tl && blink) {
      tl.pause();
      blinkResumeRef.current?.kill();
      gsap.to(blink, { opacity: 1, duration: 0.1, ease: 'power1.out' });
      blinkResumeRef.current = gsap.delayedCall(0.25, () => tl.restart());
    }
  }, [typedChars, selectionRange, isFocused]);

  const hasSelection = selectionRange.end > selectionRange.start;

  return (
    <div
      className={`relative w-full h-11 px-3.5 rounded-xl bg-[#FFFFFF] border transition-colors flex items-center ${
        isFocused
          ? 'border-[#FF8C00] ring-2 ring-[#FF8C00]/15'
          : 'border-[#D3D3D3] hover:border-[#A9A9A9]'
      }`}
    >
      <div
        ref={viewportRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3.5 inset-y-0 flex items-center overflow-hidden whitespace-nowrap text-sm font-medium"
      >
        {typedChars.length === 0 ? (
          <TextType
            text={placeholders}
            as="span"
            typingSpeed={42}
            deletingSpeed={22}
            pauseDuration={2000}
            deleteMode="backspace"
            typeEffect="fade"
            mistakes={0.12}
            cursorStyle="bar"
            cursorColor="#FF8C00"
            cursorGlide
            showCursor
            className="text-[#A9A9A9]"
          />
        ) : (
          <div className="relative inline-flex items-center text-[#1A1A1A]">
            {typedChars.map((char, idx) => {
              const isSelectedChar =
                hasSelection &&
                idx >= selectionRange.start &&
                idx < selectionRange.end;
              return (
                <span
                  key={idx}
                  ref={el => {
                    charSpansRef.current[idx] = el;
                  }}
                  className={`vault-typed-char ${
                    isSelectedChar ? 'bg-[#FF8C00]/20 rounded-[2px]' : ''
                  }`}
                >
                  {char}
                </span>
              );
            })}

            <span ref={endMarkerRef} className="inline-block w-0">
              {'\u200B'}
            </span>

            {isFocused && (
              <span
                ref={liveCursorRef}
                className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2"
              >
                <span
                  ref={liveBlinkRef}
                  className="block w-[2px] h-[1.15em] rounded-xs bg-[#FF8C00] ml-[1px]"
                />
              </span>
            )}
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        id={id}
        type="text"
        aria-required={required}
        value={value}
        onFocus={() => {
          setIsFocused(true);
          syncCaretFromInput();
        }}
        onBlur={() => setIsFocused(false)}
        onChange={e => {
          const nextValue = e.target.value;
          const nextPos = e.target.selectionEnd ?? nextValue.length;
          onChange(nextValue);
          setSelectionRange({ start: nextPos, end: nextPos });
        }}
        onSelect={syncCaretFromInput}
        onKeyDown={() => requestAnimationFrame(syncCaretFromInput)}
        onKeyUp={syncCaretFromInput}
        onMouseUp={syncCaretFromInput}
        onClick={syncCaretFromInput}
        className="relative z-10 w-full h-full bg-transparent text-sm font-medium text-transparent caret-transparent selection:bg-transparent outline-none"
      />
    </div>
  );
}

function AnimatedCodeTextarea({
  id,
  value,
  onChange,
  placeholders = ['// Ketik kode di sini...'],
  rows = 5,
  isProse = false
}) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <div
      className={`relative w-full rounded-2xl bg-[#FFFFFF] border transition-colors overflow-hidden ${
        isFocused
          ? 'border-[#FF8C00] ring-2 ring-[#FF8C00]/15'
          : 'border-[#D3D3D3] hover:border-[#A9A9A9]'
      }`}
    >
      {!value && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-3.5 left-4 right-4 text-xs sm:text-[13px] leading-relaxed ${
            isProse ? 'font-sans' : 'font-mono'
          }`}
        >
          <TextType
            text={placeholders}
            as="span"
            typingSpeed={34}
            deletingSpeed={18}
            pauseDuration={2200}
            deleteMode="backspace"
            typeEffect="fade"
            mistakes={0.08}
            cursorStyle="bar"
            cursorColor="#FF8C00"
            cursorGlide
            showCursor
            className="text-[#A9A9A9]"
          />
        </div>
      )}

      <textarea
        id={id}
        rows={rows}
        value={value}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={e => onChange(e.target.value)}
        spellCheck={isProse}
        className={`relative z-10 w-full px-4 py-3.5 bg-transparent text-xs sm:text-[13px] leading-relaxed text-[#1A1A1A] caret-[#FF8C00] outline-none resize-y ${
          isProse ? 'font-sans' : 'font-mono'
        }`}
      />
    </div>
  );
}

export default function VaultEditorModal({ initialItem, onClose, onSave }) {
  const isEditing = Boolean(initialItem?.id);

  const [title, setTitle] = useState(initialItem?.title || '');
  const [category, setCategory] = useState(initialItem?.category || 'Buttons');
  const [dependencies, setDependencies] = useState(initialItem?.dependencies || '');
  const [description, setDescription] = useState(initialItem?.description || '');
  const [usageCode, setUsageCode] = useState(initialItem?.usageCode || '');
  const [propsTable, setPropsTable] = useState(initialItem?.propsTable || '');
  const [previewHtml, setPreviewHtml] = useState(initialItem?.previewHtml || '');
  const [cssCode, setCssCode] = useState(initialItem?.cssCode || '');
  const [componentCode, setComponentCode] = useState(initialItem?.componentCode || '');
  const [isNew, setIsNew] = useState(
    initialItem ? Boolean(initialItem.isNew) : true
  );
  const [previewReplayKey, setPreviewReplayKey] = useState(0);

  // Panel Impor Otomatis dari Prompt React Bits
  const [showPromptImporter, setShowPromptImporter] = useState(false);
  const [rawPromptInput, setRawPromptInput] = useState('');
  const [importStatus, setImportStatus] = useState('');

  useEffect(() => {
    setTitle(initialItem?.title || '');
    setCategory(initialItem?.category || 'Buttons');
    setDependencies(initialItem?.dependencies || '');
    setDescription(initialItem?.description || '');
    setUsageCode(initialItem?.usageCode || '');
    setPropsTable(initialItem?.propsTable || '');
    setPreviewHtml(initialItem?.previewHtml || '');
    setCssCode(initialItem?.cssCode || '');
    setComponentCode(initialItem?.componentCode || '');
    setIsNew(initialItem ? Boolean(initialItem.isNew) : true);
    setPreviewReplayKey(0);
    setShowPromptImporter(false);
    setRawPromptInput('');
    setImportStatus('');
  }, [initialItem]);

  useEffect(() => {
    const handleKeyDown = e => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleParsePrompt = () => {
    const parsed = parseReactBitsPrompt(rawPromptInput);
    if (!parsed) {
      setImportStatus('Format prompt tidak dikenali. Tempel teks prompt React Bits lengkap.');
      return;
    }

    const filledLabels = [];

    if (parsed.title) {
      setTitle(parsed.title);
      filledLabels.push('Judul');
    }
    if (parsed.category) {
      setCategory(parsed.category);
      filledLabels.push('Kategori');
    }
    if (parsed.dependencies !== undefined) {
      setDependencies(parsed.dependencies);
      if (parsed.dependencies) filledLabels.push('Dependensi');
    }
    if (parsed.usageCode) {
      setUsageCode(parsed.usageCode);
      filledLabels.push('Configured Code');
    }
    if (parsed.propsTable) {
      setPropsTable(parsed.propsTable);
      filledLabels.push('Tabel Props');
    }
    if (parsed.description) {
      setDescription(parsed.description);
      filledLabels.push('Keterangan');
    }
    if (parsed.previewHtml) {
      setPreviewHtml(parsed.previewHtml);
      filledLabels.push('HTML Preview');
    }
    if (parsed.componentCode) {
      setComponentCode(parsed.componentCode);
      filledLabels.push('JSX');
    }
    if (parsed.cssCode) {
      setCssCode(parsed.cssCode);
      filledLabels.push('CSS');
    }

    setPreviewReplayKey(prev => prev + 1);
    setImportStatus(`Terisi otomatis: ${filledLabels.join(', ')}`);
    setRawPromptInput('');
  };

  const commitSave = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    onSave?.({
      id: initialItem?.id || `vault-${Date.now()}`,
      title: cleanTitle,
      category: category.trim() || 'Components',
      dependencies: dependencies.trim(),
      description: description.trim(),
      usageCode: usageCode.trim(),
      propsTable: propsTable.trim(),
      previewHtml: previewHtml.trim(),
      cssCode: cssCode.trim(),
      componentCode: componentCode.trim(),
      isNew
    });
  };

  const canSave = title.trim().length > 0;
  const sandboxDoc = useMemo(
    () => buildSandboxDoc({ title, previewHtml, cssCode }, '#F5F5F5'),
    [title, previewHtml, cssCode]
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#1A1A1A]/45 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit Aset Berangkas' : 'Tambah ke Berangkas'}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[880px] max-h-[92vh] rounded-3xl bg-[#FFFFFF] border border-[#D3D3D3] shadow-[0_28px_70px_-15px_rgba(26,26,26,0.28)] flex flex-col overflow-hidden"
      >
        {/* Header Modal */}
        <div className="px-6 sm:px-7 pt-5 pb-4 border-b border-[#E5E5E5] flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF8C00]">
              {isEditing ? 'EDIT ASET' : 'ASET BARU'}
            </p>
            <h2 className="mt-0.5 text-xl sm:text-2xl font-extrabold tracking-tight text-[#1A1A1A]">
              {isEditing ? 'Edit Komponen Berangkas' : 'Tambah ke Berangkas'}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <SpecularButton
              type="button"
              size="sm"
              radius={10}
              tint={showPromptImporter ? '#FF8C00' : '#FFFFF0'}
              tintOpacity={1}
              textColor="#1A1A1A"
              lineColor="#FF8C00"
              baseColor="#FF8C00"
              intensity={1.15}
              idleIntensity={0.45}
              shineSize={11}
              shineFade={34}
              thickness={1.25}
              glow={0.8}
              followMouse
              proximity={180}
              onClick={() => {
                setShowPromptImporter(prev => !prev);
                setImportStatus('');
              }}
              className="text-xs font-extrabold"
              style={{ height: '36px', padding: '0 13px' }}
            >
              <Sparkles size={13} className="text-[#1A1A1A]" />
              <span>Impor dari Prompt React Bits</span>
            </SpecularButton>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup popup"
              className="w-9 h-9 rounded-xl bg-[#F5F5F5] hover:bg-[#1A1A1A] text-[#1A1A1A] hover:text-[#FFFFFF] border border-[#D3D3D3] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form
          onSubmit={e => e.preventDefault()}
          className="flex-1 min-h-0 flex flex-col"
        >
          <div className="flex-1 overflow-y-auto px-6 sm:px-7 py-5 space-y-5">
            {/* Kotak Impor Otomatis Prompt React Bits */}
            {showPromptImporter && (
              <div className="p-4 rounded-2xl bg-[#FFFFF0] border border-[#FF8C00]/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#1A1A1A]">
                    Tempel seluruh teks &ldquo;Copy Prompt&rdquo; dari React Bits di bawah ini:
                  </p>
                  {importStatus && (
                    <span className="text-[11px] font-extrabold text-[#FF8C00]">
                      {importStatus}
                    </span>
                  )}
                </div>

                <textarea
                  rows={5}
                  value={rawPromptInput}
                  onChange={e => setRawPromptInput(e.target.value)}
                  placeholder="## Integrate the <Carousel /> component from React Bits..."
                  spellCheck={false}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#D3D3D3] focus:border-[#FF8C00] text-xs font-mono text-[#1A1A1A] outline-none resize-y"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPromptImporter(false)}
                    className="h-8 px-3 rounded-lg bg-[#FFFFFF] border border-[#D3D3D3] text-xs font-bold text-[#1A1A1A] cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={handleParsePrompt}
                    disabled={!rawPromptInput.trim()}
                    className="h-8 px-3.5 rounded-lg bg-[#FF8C00] hover:bg-[#e67e00] disabled:opacity-40 text-xs font-extrabold text-[#1A1A1A] cursor-pointer"
                  >
                    Ekstrak & Isi Otomatis
                  </button>
                </div>
              </div>
            )}

            {/* Baris 1: Judul Animasi & Kategori */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="space-y-2">
                <label
                  htmlFor="vault-title-input"
                  className="block text-xs font-extrabold text-[#1A1A1A]"
                >
                  Judul Animasi <span className="text-[#FF8C00]">*</span>
                </label>

                <AnimatedTextInput
                  id="vault-title-input"
                  required
                  value={title}
                  onChange={setTitle}
                  placeholders={[
                    'Contoh: Carousel',
                    'Contoh: Accordion Gallery',
                    'Contoh: Blur Text'
                  ]}
                />

                {!canSave && (
                  <p className="text-[11px] font-medium text-[#82858B]">
                    Isi judul animasi untuk mengaktifkan tombol Simpan.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="vault-category-input"
                  className="block text-xs font-extrabold text-[#1A1A1A]"
                >
                  Kategori
                </label>

                <AnimatedTextInput
                  id="vault-category-input"
                  value={category}
                  onChange={setCategory}
                  placeholders={[
                    'Buttons',
                    'Backgrounds',
                    'Text',
                    'Components'
                  ]}
                />

                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  {CATEGORY_PRESETS.map(cat => {
                    const isSelected =
                      category.trim().toLowerCase() === cat.toLowerCase();
                    return (
                      <SpecularButton
                        key={cat}
                        type="button"
                        size="sm"
                        radius={8}
                        tint={isSelected ? '#FFFFF0' : '#FFFFFF'}
                        tintOpacity={1}
                        textColor={isSelected ? '#1A1A1A' : '#82858B'}
                        lineColor="#FF8C00"
                        baseColor={isSelected ? '#FF8C00' : '#D3D3D3'}
                        intensity={isSelected ? 1.2 : 0.95}
                        idleIntensity={isSelected ? 0.55 : 0.25}
                        shineSize={10}
                        shineFade={32}
                        thickness={isSelected ? 1.4 : 1.1}
                        glow={isSelected ? 0.85 : 0.45}
                        followMouse
                        proximity={160}
                        onClick={() => setCategory(cat)}
                        className={`text-[11px] ${
                          isSelected ? 'font-extrabold' : 'font-semibold'
                        }`}
                        style={{
                          height: '26px',
                          padding: '0 10px',
                          boxShadow: 'none'
                        }}
                      >
                        {cat}
                      </SpecularButton>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Baris 2: Paket Dependensi */}
            <div className="space-y-2">
              <label
                htmlFor="vault-deps-input"
                className="block text-xs font-extrabold text-[#1A1A1A]"
              >
                Paket Dependensi (Opsional)
              </label>

              <AnimatedTextInput
                id="vault-deps-input"
                value={dependencies}
                onChange={setDependencies}
                placeholders={[
                  'Contoh: gsap',
                  'Contoh: @hugeicons/react @hugeicons/core-free-icons',
                  'Kosongkan jika Pure CSS / React'
                ]}
              />
            </div>

            {/* Baris 3: Pratinjau Langsung Sandbox di Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#1A1A1A]">
                  Pratinjau Sandbox Langsung
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewReplayKey(prev => prev + 1)}
                  className="h-7 px-2.5 rounded-lg bg-[#F5F5F5] hover:bg-[#FFFFF0] border border-[#D3D3D3] hover:border-[#FF8C00] text-[11px] font-bold text-[#1A1A1A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw size={12} className="text-[#FF8C00]" />
                  <span>Replay Preview</span>
                </button>
              </div>

              <div className="w-full h-56 rounded-2xl bg-[#F5F5F5] border border-[#D3D3D3] overflow-hidden">
                <iframe
                  key={`editor-sandbox-${previewReplayKey}-${previewHtml.length}-${cssCode.length}`}
                  title="Pratinjau Editor"
                  srcDoc={sandboxDoc}
                  sandbox="allow-scripts"
                  className="w-full h-full border-0"
                />
              </div>
            </div>

            {/* Baris 4: Markup Pratinjau HTML & Kode CSS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label
                  htmlFor="vault-html-input"
                  className="block text-xs font-extrabold text-[#1A1A1A]"
                >
                  Markup Pratinjau (HTML untuk Live Sandbox)
                </label>

                <AnimatedCodeTextarea
                  id="vault-html-input"
                  rows={5}
                  value={previewHtml}
                  onChange={setPreviewHtml}
                  placeholders={[
                    '<button class="btn-ku">Klik Saya</button>',
                    '<div class="rh-orbit"><span></span></div>'
                  ]}
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="vault-css-input"
                  className="block text-xs font-extrabold text-[#1A1A1A]"
                >
                  Kode CSS / Keyframes
                </label>

                <AnimatedCodeTextarea
                  id="vault-css-input"
                  rows={5}
                  value={cssCode}
                  onChange={setCssCode}
                  placeholders={[
                    '.btn-ku { transition: transform 0.2s; }',
                    '@keyframes pulseGlow { 0%, 100% { opacity: 1; } }'
                  ]}
                />
              </div>
            </div>

            {/* Baris 5: Configured Code (Usage Example) & Tabel Props */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label
                  htmlFor="vault-usage-input"
                  className="block text-xs font-extrabold text-[#1A1A1A]"
                >
                  Configured Code / Usage Example
                </label>

                <AnimatedCodeTextarea
                  id="vault-usage-input"
                  rows={4}
                  value={usageCode}
                  onChange={setUsageCode}
                  placeholders={[
                    "import Carousel from './Carousel';\n\n<Carousel items={items} />"
                  ]}
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="vault-props-input"
                  className="block text-xs font-extrabold text-[#1A1A1A]"
                >
                  Tabel Props Markdown
                </label>

                <AnimatedCodeTextarea
                  id="vault-props-input"
                  rows={4}
                  value={propsTable}
                  onChange={setPropsTable}
                  placeholders={[
                    '| Prop | Type | Default | Description |\n|------|------|---------|-------------|'
                  ]}
                />
              </div>
            </div>

            {/* Baris 6: Keterangan & Panduan Kustomisasi Lengkap */}
            <div className="space-y-2">
              <label
                htmlFor="vault-description-input"
                className="block text-xs font-extrabold text-[#1A1A1A]"
              >
                Keterangan & Panduan Kustomisasi (Ukuran, Warna, Kecepatan, Props)
              </label>

              <AnimatedCodeTextarea
                id="vault-description-input"
                rows={4}
                isProse
                value={description}
                onChange={setDescription}
                placeholders={[
                  'Tulis cara lengkap mengubah ukuran, warna, durasi/kecepatan, dan daftar props komponen...'
                ]}
              />
            </div>

            {/* Baris 7: Kode Komponen Utama (JSX / TSX) */}
            <div className="space-y-2">
              <label
                htmlFor="vault-jsx-input"
                className="block text-xs font-extrabold text-[#1A1A1A]"
              >
                Kode Komponen Utama (JSX / TSX)
              </label>

              <AnimatedCodeTextarea
                id="vault-jsx-input"
                rows={5}
                value={componentCode}
                onChange={setComponentCode}
                placeholders={[
                  'export function MyComponent() { ... }',
                  'export default function CustomAnimation() { return <div />; }'
                ]}
              />
            </div>
          </div>

          {/* Footer Modal: Badge Baru, Batal (SpecularButton) & Simpan (HoldButton) */}
          <div className="px-6 sm:px-7 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={isNew}
                onClick={() => setIsNew(prev => !prev)}
                className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                  isNew
                    ? 'bg-[#FF8C00] border-[#FF8C00] text-[#1A1A1A]'
                    : 'bg-[#FFFFFF] border-[#D3D3D3] text-transparent'
                }`}
              >
                <Check size={13} strokeWidth={3} />
              </button>
              <span className="text-xs font-bold text-[#1A1A1A]">
                Tandai sebagai &ldquo;Baru di Berangkas&rdquo;
              </span>
            </label>

            <div className="flex items-center gap-2.5">
              <SpecularButton
                type="button"
                size="sm"
                radius={11}
                tint="#FFFFFF"
                tintOpacity={0.98}
                textColor="#1A1A1A"
                lineColor="#FF8C00"
                baseColor="#D3D3D3"
                intensity={1.1}
                idleIntensity={0.35}
                shineSize={10}
                shineFade={34}
                thickness={1.2}
                glow={0.75}
                followMouse
                proximity={200}
                onClick={onClose}
                className="text-xs font-bold"
                style={{ height: '38px', padding: '0 16px' }}
              >
                Batal
              </SpecularButton>

              <HoldButton
                type="button"
                size="sm"
                radius={11}
                backgroundColor="#FF8C00"
                fillColor="#1A1A1A"
                textColor="#1A1A1A"
                fillTextColor="#FF8C00"
                icon={<Save size={14} strokeWidth={2.4} />}
                doneIcon={<Check size={14} strokeWidth={2.8} />}
                doneLabel="Tersimpan!"
                holdTime={1000}
                releaseTime={200}
                wave
                waveAmplitude={5}
                glow
                resetAfter={700}
                disabled={!canSave}
                onHold={commitSave}
                className="text-xs font-extrabold"
              >
                Simpan
              </HoldButton>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}