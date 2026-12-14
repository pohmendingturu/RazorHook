import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Package,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import SpecularButton from './SpecularButton';
import HoldButton from './HoldButton';
import { buildSandboxDoc } from '../data/initialAnimations';
import {
  downloadComponentZip,
  downloadSingleTabFile,
  getTabDownloadMeta
} from '../lib/downloadAnimation';
import {
  buildCombinedComponentSource,
  buildConfiguredCode,
  buildReactBitsPrompt
} from '../lib/componentPrompt';

const PREVIEW_THEMES = [
  { id: 'soft', color: '#F5F5F5', label: 'Abu Lembut' },
  { id: 'light', color: '#FFFFFF', label: 'Putih Bersih' },
  { id: 'dark', color: '#1A1A1A', label: 'Gelap' }
];

const CODE_TABS = [
  { id: 'jsx', label: 'JSX / Komponen' },
  { id: 'css', label: 'CSS' },
  { id: 'html', label: 'HTML Preview' },
  { id: 'guide', label: 'Keterangan' }
];

export default function VaultDetailModal({ item, onClose, onEdit, onDelete }) {
  const [activeTab, setActiveTab] = useState('jsx');
  const [previewBg, setPreviewBg] = useState('#F5F5F5');
  const [replayKey, setReplayKey] = useState(0);
  const [copiedMode, setCopiedMode] = useState(null);
  const [isCopyMenuOpen, setIsCopyMenuOpen] = useState(false);
  const [downloadedType, setDownloadedType] = useState(null);
  const [isZipping, setIsZipping] = useState(false);

  const copyMenuRef = useRef(null);

  useEffect(() => {
    setActiveTab('jsx');
    setPreviewBg('#F5F5F5');
    setReplayKey(0);
    setCopiedMode(null);
    setIsCopyMenuOpen(false);
    setDownloadedType(null);
    setIsZipping(false);
  }, [item?.id]);

  useEffect(() => {
    const handleKeyDown = e => {
      if (e.key === 'Escape') {
        if (isCopyMenuOpen) {
          setIsCopyMenuOpen(false);
          return;
        }
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isCopyMenuOpen]);

  useEffect(() => {
    if (!isCopyMenuOpen) return undefined;
    const handlePointerDown = e => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target)) {
        setIsCopyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isCopyMenuOpen]);

  if (!item) return null;

  const isGuideTab = activeTab === 'guide';
  const currentTabObj =
    CODE_TABS.find(t => t.id === activeTab) || CODE_TABS[0];
  const singleDownloadMeta = getTabDownloadMeta(item, activeTab);

  const activeContent =
    activeTab === 'jsx'
      ? item.componentCode || '// Belum ada kode JSX untuk komponen ini'
      : activeTab === 'css'
        ? item.cssCode || '/* Tidak ada kode CSS terpisah untuk komponen ini */'
        : activeTab === 'html'
          ? item.previewHtml || '<!-- Belum ada kode HTML preview -->'
          : item.description?.trim() ||
            'Belum ada keterangan cara kustomisasi untuk komponen ini. Klik tombol Edit untuk menambahkan panduan ukuran, warna, dan konfigurasi.';

  const copyOptions = [
    {
      id: 'prompt',
      label: 'Copy Prompt',
      desc: 'Prompt lengkap React Bits (AI-ready)',
      icon: Sparkles,
      getText: () => buildReactBitsPrompt(item)
    },
    {
      id: 'configured',
      label: 'Copy Configured Code',
      desc: 'Contoh penggunaan & props komponen',
      icon: Code2,
      getText: () => buildConfiguredCode(item)
    },
    {
      id: 'source',
      label: 'Copy Component Source',
      desc: 'Gabungan kode JSX + CSS lengkap',
      icon: FileCode2,
      getText: () => buildCombinedComponentSource(item)
    },
    {
      id: 'tab',
      label: isGuideTab ? 'Salin Teks Keterangan' : `Salin Tab ${currentTabObj.label}`,
      desc: 'Salin isi tab yang sedang dibuka saja',
      icon: FileText,
      getText: () => activeContent
    }
  ];

  const handleSelectCopyOption = async option => {
    try {
      await navigator.clipboard.writeText(option.getText());
      setCopiedMode(option.id);
      setIsCopyMenuOpen(false);
      setTimeout(() => {
        setCopiedMode(prev => (prev === option.id ? null : prev));
      }, 1800);
    } catch {
      // Abaikan jika gagal menyalin
    }
  };

  const handleDownloadSingle = () => {
    downloadSingleTabFile(item, activeTab, previewBg);
    setDownloadedType('single');
    setTimeout(
      () => setDownloadedType(prev => (prev === 'single' ? null : prev)),
      1600
    );
  };

  const handleDownloadZip = async () => {
    if (isZipping) return;
    setIsZipping(true);
    try {
      await downloadComponentZip(item, previewBg);
      setDownloadedType('zip');
      setTimeout(
        () => setDownloadedType(prev => (prev === 'zip' ? null : prev)),
        1800
      );
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#1A1A1A]/45 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[1040px] max-h-[90vh] rounded-3xl bg-[#FFFFFF] border border-[#D3D3D3] shadow-[0_28px_70px_-15px_rgba(26,26,26,0.28)] flex flex-col overflow-hidden"
      >
        {/* =========================================================
            HEADER MODAL: KATEGORI, JUDUL, HOLD EDIT & HOLD HAPUS
           ========================================================= */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-3 py-1 rounded-full bg-[#FFFFF0] border border-[#FF8C00] text-[11px] font-extrabold uppercase tracking-wider text-[#FF8C00] shrink-0">
              {item.category}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#1A1A1A] truncate">
              {item.title}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <HoldButton
              size="sm"
              radius={10}
              backgroundColor="#F5F5F5"
              fillColor="#FF8C00"
              textColor="#1A1A1A"
              fillTextColor="#1A1A1A"
              icon={<Pencil size={13} />}
              doneIcon={<Check size={13} />}
              doneLabel="Membuka..."
              holdTime={1100}
              releaseTime={200}
              wave
              waveAmplitude={5}
              glow
              resetAfter={600}
              onHold={() => onEdit?.(item)}
              className="text-xs font-bold border border-[#D3D3D3]"
            >
              Edit
            </HoldButton>

            <HoldButton
              size="sm"
              radius={10}
              backgroundColor="#FEF2F2"
              fillColor="#DC2626"
              textColor="#DC2626"
              fillTextColor="#FFFFFF"
              icon={<Trash2 size={13} />}
              doneIcon={<Check size={13} />}
              doneLabel="Terhapus"
              holdTime={1400}
              releaseTime={200}
              wave
              waveAmplitude={5}
              glow
              resetAfter={600}
              onHold={() => onDelete?.(item.id)}
              className="text-xs font-bold border border-[#FECACA]"
            >
              Hapus
            </HoldButton>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup popup"
              className="w-9 h-9 rounded-xl bg-[#F5F5F5] hover:bg-[#1A1A1A] text-[#1A1A1A] hover:text-[#FFFFFF] border border-[#D3D3D3] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* =========================================================
            KONTEN UTAMA 2 KOLOM: SANDBOX PREVIEW & CODE / KETERANGAN
           ========================================================= */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5] overflow-y-auto lg:overflow-hidden">
          {/* KOLOM KIRI: LIVE SANDBOX PREVIEW */}
          <div className="p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#A9A9A9]">
                Live Sandbox Preview
              </span>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  {PREVIEW_THEMES.map(theme => {
                    const isSelected = previewBg === theme.color;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        title={theme.label}
                        aria-label={theme.label}
                        onClick={() => setPreviewBg(theme.color)}
                        style={{ backgroundColor: theme.color }}
                        className={`w-6 h-6 rounded-full border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#FF8C00] ring-2 ring-[#FF8C00]/35 scale-105'
                            : 'border-[#D3D3D3] hover:scale-105'
                        }`}
                      />
                    );
                  })}
                </div>

                <SpecularButton
                  size="sm"
                  radius={10}
                  tint="#F5F5F5"
                  tintOpacity={0.96}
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
                  proximity={180}
                  onClick={() => setReplayKey(prev => prev + 1)}
                  className="text-xs font-bold"
                  style={{ height: '32px', padding: '0 12px' }}
                >
                  <RotateCcw size={13} />
                  <span>Replay</span>
                </SpecularButton>
              </div>
            </div>

            <div
              style={{ backgroundColor: previewBg }}
              className="flex-1 min-h-[280px] sm:min-h-[320px] rounded-2xl border border-[#D3D3D3]/80 overflow-hidden transition-colors"
            >
              <iframe
                key={`${item.id}-${replayKey}-${previewBg}`}
                title={`Sandbox ${item.title}`}
                srcDoc={buildSandboxDoc(item, previewBg)}
                sandbox="allow-scripts"
                className="w-full h-full border-0"
              />
            </div>

            <div className="px-4 py-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] flex items-center gap-2.5 text-xs font-bold text-[#1A1A1A]">
              <Box size={15} className="text-[#FF8C00] shrink-0" />
              <span className="truncate">
                {item.dependencies?.trim()
                  ? item.dependencies
                  : 'Tanpa dependensi eksternal (Pure CSS/React)'}
              </span>
            </div>
          </div>

          {/* KOLOM KANAN: TAB KODE / KETERANGAN, UNDUH & MENU SALIN */}
          <div className="p-5 sm:p-6 flex flex-col gap-3.5 min-h-0">
            {/* Baris Tab JSX / CSS / HTML / Keterangan */}
            <div className="flex items-center justify-between gap-2">
              <div className="p-1 rounded-xl bg-[#F5F5F5] border border-[#E5E5E5] inline-flex flex-wrap items-center gap-1">
                {CODE_TABS.map(tab => {
                  const isActive = activeTab === tab.id;
                  return (
                    <SpecularButton
                      key={tab.id}
                      size="sm"
                      radius={9}
                      tint={isActive ? '#FFFFFF' : '#F5F5F5'}
                      tintOpacity={isActive ? 1 : 0.4}
                      textColor={isActive ? '#1A1A1A' : '#82858B'}
                      lineColor="#FF8C00"
                      baseColor={isActive ? '#D3D3D3' : 'transparent'}
                      intensity={isActive ? 1.15 : 0.9}
                      idleIntensity={isActive ? 0.45 : 0.1}
                      shineSize={10}
                      shineFade={32}
                      thickness={1.2}
                      glow={isActive ? 0.8 : 0.4}
                      followMouse
                      proximity={160}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setCopiedMode(null);
                        setDownloadedType(null);
                      }}
                      className={`text-xs ${isActive ? 'font-extrabold' : 'font-semibold'}`}
                      style={{
                        height: '32px',
                        padding: '0 11px',
                        boxShadow: isActive ? undefined : 'none'
                      }}
                    >
                      {tab.label}
                    </SpecularButton>
                  );
                })}
              </div>
            </div>

            {/* Baris Tombol Aksi: Unduh Satuan, Unduh ZIP & Dropdown Salin */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SpecularButton
                  size="sm"
                  radius={10}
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
                  proximity={180}
                  onClick={handleDownloadSingle}
                  title={`Unduh ${singleDownloadMeta.filename}`}
                  className="text-xs font-bold"
                  style={{ height: '34px', padding: '0 12px' }}
                >
                  {downloadedType === 'single' ? (
                    <Check size={14} strokeWidth={2.5} className="text-[#FF8C00]" />
                  ) : (
                    <Download size={14} />
                  )}
                  <span>
                    {downloadedType === 'single'
                      ? 'Terunduh!'
                      : `Unduh ${singleDownloadMeta.ext}`}
                  </span>
                </SpecularButton>

                <SpecularButton
                  size="sm"
                  radius={10}
                  tint="#FFFFF0"
                  tintOpacity={1}
                  textColor="#1A1A1A"
                  lineColor="#FF8C00"
                  baseColor="#FF8C00"
                  intensity={1.15}
                  idleIntensity={0.45}
                  shineSize={11}
                  shineFade={34}
                  thickness={1.3}
                  glow={0.85}
                  followMouse
                  proximity={180}
                  onClick={handleDownloadZip}
                  title="Unduh paket lengkap (.jsx, .css, preview.html, README.md)"
                  className="text-xs font-extrabold"
                  style={{ height: '34px', padding: '0 12px' }}
                >
                  {downloadedType === 'zip' ? (
                    <Check size={14} strokeWidth={2.5} className="text-[#FF8C00]" />
                  ) : (
                    <Package size={14} className="text-[#FF8C00]" />
                  )}
                  <span>
                    {isZipping
                      ? 'Mengemas...'
                      : downloadedType === 'zip'
                        ? 'ZIP Terunduh!'
                        : 'Paket .zip'}
                  </span>
                </SpecularButton>
              </div>

              {/* Dropdown Menu Salin (Copy Prompt, Configured Code, Component Source, Tab Aktif) */}
              <div ref={copyMenuRef} className="relative z-30">
                <SpecularButton
                  size="sm"
                  radius={10}
                  tint="#FF8C00"
                  tintOpacity={1}
                  textColor="#1A1A1A"
                  lineColor="#FFF7ED"
                  baseColor="#D97706"
                  intensity={1.15}
                  idleIntensity={0.4}
                  shineSize={12}
                  shineFade={34}
                  thickness={1.4}
                  glow={0.95}
                  followMouse
                  proximity={200}
                  aria-haspopup="menu"
                  aria-expanded={isCopyMenuOpen}
                  onClick={() => setIsCopyMenuOpen(prev => !prev)}
                  className="text-xs font-extrabold"
                  style={{ height: '34px', padding: '0 13px' }}
                >
                  {copiedMode ? (
                    <Check size={14} strokeWidth={2.5} />
                  ) : (
                    <Copy size={14} />
                  )}
                  <span>{copiedMode ? 'Tersalin!' : 'Salin'}</span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-150 ${
                      isCopyMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </SpecularButton>

                {isCopyMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 sm:w-72 rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3] shadow-[0_18px_40px_-10px_rgba(26,26,26,0.22)] p-1.5 space-y-1"
                  >
                    {copyOptions.map(opt => {
                      const IconComp = opt.icon;
                      const isJustCopied = copiedMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectCopyOption(opt)}
                          className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FFFFF0] border border-transparent hover:border-[#FF8C00]/50 transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <div className="mt-0.5 w-7 h-7 rounded-lg bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-center shrink-0">
                            {isJustCopied ? (
                              <Check
                                size={14}
                                strokeWidth={2.5}
                                className="text-[#FF8C00]"
                              />
                            ) : (
                              <IconComp size={14} className="text-[#FF8C00]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-[#1A1A1A] truncate">
                              {opt.label}
                            </p>
                            <p className="text-[11px] text-[#82858B] leading-snug">
                              {opt.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Area Tampilan Kode atau Panduan Keterangan */}
            <div className="flex-1 min-h-[260px] sm:min-h-[320px] rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] p-4 overflow-auto">
              {isGuideTab ? (
                <div className="text-[13px] sm:text-sm leading-relaxed text-[#1A1A1A] whitespace-pre-wrap break-words">
                  {activeContent}
                </div>
              ) : (
                <pre className="text-xs sm:text-[13px] leading-relaxed font-mono text-[#1A1A1A] whitespace-pre">
                  <code>{activeContent}</code>
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}