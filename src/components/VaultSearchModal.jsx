import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  Image,
  Layers,
  LayoutGrid,
  MousePointerClick,
  Search,
  Sparkles,
  Type,
  X
} from 'lucide-react';
import { gsap } from 'gsap';
import TextType from './TextType';

const CATEGORY_ICON_MAP = {
  text: Type,
  components: Layers,
  buttons: MousePointerClick,
  loaders: Sparkles,
  backgrounds: Image
};

const PLACEHOLDER_PHRASES = [
  'Search components, categories, or keywords...',
  'Cari SplitFlapText, Dither, SpecularButton...',
  'Ketik kategori: Text, Buttons, Loaders...'
];

export default function VaultSearchModal({ isOpen, items = [], onClose, onSelectItem }) {
  const [query, setQuery] = useState('');
  const [newOnly, setNewOnly] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectionRange, setSelectionRange] = useState({ start: 0, end: 0 });
  const [isInputFocused, setIsInputFocused] = useState(true);

  const inputRef = useRef(null);
  const listRef = useRef(null);
  const viewportRef = useRef(null);
  const charSpansRef = useRef([]);
  const endMarkerRef = useRef(null);
  const liveCursorRef = useRef(null);
  const liveBlinkRef = useRef(null);
  const blinkTimelineRef = useRef(null);
  const blinkResumeRef = useRef(null);

  const typedChars = useMemo(() => Array.from(query), [query]);

  // Reset & fokus otomatis saat popup terbuka
  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setNewOnly(false);
    setActiveIndex(0);
    setSelectionRange({ start: 0, end: 0 });
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      setIsInputFocused(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  // Animasi kedip lembut untuk kursor ketik aktif
  useEffect(() => {
    const blink = liveBlinkRef.current;
    if (!isOpen || !blink) return;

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
  }, [isOpen, typedChars.length]);

  const syncCaretFromInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    setSelectionRange({
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length
    });
  }, []);

  // Geser kursor GSAP meluncur halus mengikuti huruf yang diketik / posisi caret
  useLayoutEffect(() => {
    if (!isOpen || typedChars.length === 0) return;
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

    gsap.to(cursor, {
      x: targetX,
      duration: 0.11,
      ease: 'power3.out',
      overwrite: true
    });

    const tl = blinkTimelineRef.current;
    const blink = liveBlinkRef.current;
    if (tl && blink) {
      tl.pause();
      blinkResumeRef.current?.kill();
      gsap.to(blink, { opacity: 1, duration: 0.1, ease: 'power1.out' });
      blinkResumeRef.current = gsap.delayedCall(0.25, () => tl.restart());
    }
  }, [isOpen, typedChars, selectionRange]);

  // Filter daftar komponen berdasarkan kata kunci & toggle "Baru saja"
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(item => {
      if (newOnly && !item.isNew) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.dependencies || '').toLowerCase().includes(q)
      );
    });
  }, [items, query, newOnly]);

  // Tampilkan daftar hasil saat pengguna mengetik atau mengaktifkan filter "Baru saja"
  const showResultsPanel = query.trim().length > 0 || newOnly;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, newOnly]);

  // Pastikan item yang dipilih keyboard selalu terlihat di area scroll
  useEffect(() => {
    if (!showResultsPanel || !listRef.current) return;
    const activeEl = listRef.current.querySelector(`[data-result-index="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, showResultsPanel]);

  const handleKeyDown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
      return;
    }

    if (!showResultsPanel || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[activeIndex];
      if (chosen) {
        onSelectItem?.(chosen);
        onClose?.();
      }
    }
  };

  if (!isOpen) return null;

  const hasSelection = selectionRange.end > selectionRange.start;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1A1A1A]/35 backdrop-blur-[2px] flex items-start justify-center pt-[13vh] px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian Komponen Berangkas"
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-[620px] rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3] shadow-[0_24px_60px_-15px_rgba(26,26,26,0.24)] overflow-hidden"
      >
        {/* Baris Input Pencarian Atas dengan Animasi TextType */}
        <div className="h-14 px-4 flex items-center gap-3">
          <Search size={18} className="text-[#82858B] shrink-0" />

          <div className="relative flex-1 min-w-0 h-8 flex items-center">
            {/* Layer Visual TextType (Placeholder Animasi saat Kosong / Huruf Animasi saat Mengetik) */}
            <div
              ref={viewportRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-nowrap text-sm sm:text-[15px] font-medium"
            >
              {typedChars.length === 0 ? (
                <TextType
                  text={PLACEHOLDER_PHRASES}
                  as="span"
                  typingSpeed={42}
                  deletingSpeed={24}
                  pauseDuration={2000}
                  deleteMode="backspace"
                  typeEffect="fade"
                  mistakes={0.14}
                  cursorStyle="bar"
                  cursorColor="#FF8C00"
                  cursorGlide
                  showCursor
                  className="text-[#82858B]"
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

                  {/* Kursor Oranye Meluncur Mengikuti Ketikan */}
                  {isInputFocused && (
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

            {/* Input Asli Transparan di Atas untuk Menerima Ketikan & Shortcut */}
            <input
              ref={inputRef}
              type="text"
              value={query}
              aria-label="Search components, categories, or keywords"
              onFocus={() => {
                setIsInputFocused(true);
                syncCaretFromInput();
              }}
              onBlur={() => setIsInputFocused(false)}
              onChange={e => {
                const nextValue = e.target.value;
                const nextPos = e.target.selectionEnd ?? nextValue.length;
                setQuery(nextValue);
                setSelectionRange({ start: nextPos, end: nextPos });
              }}
              onSelect={syncCaretFromInput}
              onKeyUp={syncCaretFromInput}
              onClick={syncCaretFromInput}
              className="relative z-10 w-full h-full bg-transparent text-sm sm:text-[15px] font-medium text-transparent caret-transparent selection:bg-transparent outline-none"
            />
          </div>

          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectionRange({ start: 0, end: 0 });
                inputRef.current?.focus();
              }}
              aria-label="Hapus kata kunci"
              className="w-6 h-6 rounded-md bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#82858B] hover:text-[#1A1A1A] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded-md bg-[#F5F5F5] hover:bg-[#EAEAEA] border border-[#D3D3D3]/70 text-[11px] font-semibold text-[#82858B] leading-none transition-colors cursor-pointer"
          >
            esc
          </button>
        </div>

        {/* Panel Daftar Hasil Pencarian (Muncul saat mengetik / filter aktif) */}
        {showResultsPanel && (
          <div className="border-t border-[#E5E5E5]">
            <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#82858B]">
                RazorHook Vault
              </span>
              <span className="text-[11px] font-medium text-[#A9A9A9]">
                {results.length} hasil
              </span>
            </div>

            <div
              ref={listRef}
              className="max-h-[320px] overflow-y-auto px-2 pb-2 space-y-0.5"
            >
              {results.length > 0 ? (
                results.map((item, idx) => {
                  const IconComp =
                    CATEGORY_ICON_MAP[item.category?.toLowerCase()] || LayoutGrid;
                  const isActive = idx === activeIndex;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-result-index={idx}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onSelectItem?.(item);
                        onClose?.();
                      }}
                      className={`w-full px-2.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#F5F5F5]'
                          : 'bg-transparent hover:bg-[#F5F5F5]/70'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? 'bg-[#FFFFFF] border-[#FF8C00] text-[#FF8C00]'
                              : 'bg-[#F5F5F5] border-[#E5E5E5] text-[#82858B]'
                          }`}
                        >
                          <IconComp size={16} />
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1A1A1A] truncate">
                            {item.title}
                          </p>
                          <p className="text-xs font-medium text-[#82858B] truncate">
                            in {item.category}
                          </p>
                        </div>
                      </div>

                      {item.isNew && (
                        <span className="px-2 py-0.5 rounded-md bg-[#FFFFF0] border border-[#FF8C00]/60 text-[10px] font-extrabold text-[#1A1A1A] shrink-0">
                          BARU
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="py-10 text-center">
                  <p className="text-xs font-bold text-[#1A1A1A]">
                    Komponen &ldquo;{query}&rdquo; tidak ditemukan
                  </p>
                  <p className="mt-1 text-[11px] text-[#82858B]">
                    Coba kata kunci lain atau matikan filter Baru saja.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Petunjuk Keyboard & Toggle Filter */}
        <div className="px-4 py-2.5 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-between gap-3 text-xs text-[#82858B]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="w-5 h-5 rounded-md bg-[#F0F0F0] border border-[#D3D3D3]/80 inline-flex items-center justify-center text-[10px] text-[#5C5F66]">
                <ArrowUp size={11} />
              </kbd>
              <kbd className="w-5 h-5 rounded-md bg-[#F0F0F0] border border-[#D3D3D3]/80 inline-flex items-center justify-center text-[10px] text-[#5C5F66]">
                <ArrowDown size={11} />
              </kbd>
              <span className="font-medium">Navigate</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <kbd className="w-5 h-5 rounded-md bg-[#F0F0F0] border border-[#D3D3D3]/80 inline-flex items-center justify-center text-[10px] text-[#5C5F66]">
                <CornerDownLeft size={11} />
              </kbd>
              <span className="font-medium">Open</span>
            </span>
          </div>

          {/* Toggle Filter Baru Saja */}
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <span className="font-medium text-[#5C5F66]">Baru saja</span>
            <button
              type="button"
              role="switch"
              aria-checked={newOnly}
              onClick={() => setNewOnly(prev => !prev)}
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                newOnly ? 'bg-[#FF8C00]' : 'bg-[#E2E2E2]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#FFFFFF] shadow-xs transition-transform ${
                  newOnly ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </label>
        </div>
      </div>
    </div>
  );
}