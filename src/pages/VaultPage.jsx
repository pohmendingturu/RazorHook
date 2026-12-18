import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Image,
  Layers,
  LayoutGrid,
  LogOut,
  MousePointerClick,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Type,
  Upload
} from 'lucide-react';
import ShinyText from '../components/ShinyText';
import Dither from '../components/Dither';
import SpecularButton from '../components/SpecularButton';
import AnimatedContent from '../components/AnimatedContent';
import BorderGlow from '../components/BorderGlow';
import SwipeToast from '../components/SwipeToast';
import VaultDetailModal from '../components/VaultDetailModal';
import VaultEditorModal from '../components/VaultEditorModal';
import VaultSearchModal from '../components/VaultSearchModal';
import SplitFlapText from '../components/SplitFlapText';
import { buildSandboxDoc, INITIAL_ANIMATIONS } from '../data/initialAnimations';
import {
  createAnimation,
  deleteAnimation,
  fetchAnimations,
  importAnimationsBulk,
  seedInitialAnimations,
  updateAnimation
} from '../lib/api';

const SIDEBAR_TABS = [
  { id: 'All', label: 'Semua', icon: LayoutGrid },
  { id: 'Text', label: 'Text', icon: Type },
  { id: 'Components', label: 'UI', icon: Layers },
  { id: 'Buttons', label: 'Buttons', icon: MousePointerClick },
  { id: 'Loaders', label: 'Loaders', icon: Sparkles },
  { id: 'Backgrounds', label: 'Backgrounds', icon: Image }
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'az', label: 'A to Z' }
];

function LazySandboxFrame({ title, srcDoc }) {
  const holderRef = useRef(null);
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const el = holderRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: '150px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={holderRef} className="w-full h-full">
      {visible ? (
        <iframe
          title={title}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          loading="lazy"
          className="w-full h-full border-0 pointer-events-none"
        />
      ) : (
        <div className="w-full h-full bg-[#F5F5F5]" />
      )}
    </div>
  );
}

export default function VaultPage({ user, onLogout }) {
  const [items, setItems] = useState([]);
  const [isLoadingVault, setIsLoadingVault] = useState(true);

  const [sidebarFilter, setSidebarFilter] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [openDropdown, setOpenDropdown] = useState(null);

  const [selectedItem, setSelectedItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [copiedBackupName, setCopiedBackupName] = useState(false);
  const [hoveredCardId, setHoveredCardId] = useState(null);
  const [toasts, setToasts] = useState([]);

  const [hoveredPreview, setHoveredPreview] = useState(null);
  const [hoveredTab, setHoveredTab] = useState(null);

  const fileInputRef = useRef(null);
  const hoverCloseTimerRef = useRef(null);
  const categoryDropdownRef = useRef(null);
  const sortDropdownRef = useRef(null);

  const pushToast = ({ title, description = '', icon, actionLabel = '', onAction }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts(prev => [
      ...prev,
      { id, title, description, icon, actionLabel, onAction }
    ]);
  };

  // Muat aset dari Supabase PostgreSQL via Rust API saat berangkas dibuka
  useEffect(() => {
    let active = true;

    async function loadFromSupabase() {
      setIsLoadingVault(true);
      try {
        let data = await fetchAnimations();
        if (Array.isArray(data) && data.length === 0 && INITIAL_ANIMATIONS.length > 0) {
          data = await seedInitialAnimations(INITIAL_ANIMATIONS);
        }
        if (active && Array.isArray(data)) {
          setItems(data);
        }
      } catch (err) {
        if (active) {
          pushToast({
            title: 'Gagal memuat dari Supabase',
            description: err?.message || 'Periksa koneksi server Rust.',
            icon: <AlertCircle size={18} className="text-[#FF8C00]" />
          });
        }
      } finally {
        if (active) setIsLoadingVault(false);
      }
    }

    loadFromSupabase();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handlePointerDownOutside = e => {
      const inCategory = categoryDropdownRef.current?.contains(e.target);
      const inSort = sortDropdownRef.current?.contains(e.target);
      if (!inCategory && !inSort) {
        setOpenDropdown(null);
      }
    };

    const handleEscapeDropdown = e => {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleEscapeDropdown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleEscapeDropdown);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpenDropdown(null);
        setIsSearchModalOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTabIconEnter = (e, tab) => {
    setHoveredPreview(null);
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTab({
      label: tab.label,
      top: rect.top + rect.height / 2,
      left: rect.right + 8
    });
  };

  const handleSidebarItemEnter = (e, item) => {
    setHoveredTab(null);
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const cardHeight = 232;
    const clampedTop = Math.max(
      84,
      Math.min(rect.top - 12, window.innerHeight - cardHeight - 16)
    );
    setHoveredPreview({
      item,
      top: clampedTop,
      left: rect.right + 14
    });
  };

  const scheduleClosePreview = () => {
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setHoveredPreview(null);
    }, 120);
  };

  const keepPreviewOpen = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const categories = useMemo(() => {
    const unique = Array.from(new Set(items.map(i => i.category).filter(Boolean)));
    return ['All', ...unique];
  }, [items]);

  const sidebarList = useMemo(() => {
    const q = sidebarFilter.trim().toLowerCase();
    return items.filter(
      item =>
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [items, sidebarFilter]);

  const filteredMainItems = useMemo(() => {
    const list = items.filter(
      item =>
        selectedCategory === 'All' ||
        item.category.toLowerCase() === selectedCategory.toLowerCase()
    );

    if (sortBy === 'az') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'oldest') {
      return [...list].reverse();
    }
    return list;
  }, [items, selectedCategory, sortBy]);

  const handleSaveItem = async saved => {
    const isEdit = items.some(i => i.id === saved.id);

    try {
      const persisted = isEdit
        ? await updateAnimation(saved.id, saved)
        : await createAnimation(saved);

      setItems(prev => {
        const exists = prev.some(i => i.id === persisted.id);
        return exists
          ? prev.map(i => (i.id === persisted.id ? persisted : i))
          : [persisted, ...prev];
      });
      if (selectedItem?.id === persisted.id) setSelectedItem(persisted);
      setIsCreating(false);
      setEditingItem(null);

      if (isEdit) {
        pushToast({
          title: 'Perubahan disimpan',
          description: `"${persisted.title}" diperbarui di Supabase.`,
          icon: <Check size={18} className="text-[#FF8C00]" />
        });
      } else {
        pushToast({
          title: 'Komponen ditambahkan',
          description: `"${persisted.title}" tersimpan di Supabase.`,
          icon: <Plus size={18} className="text-[#FF8C00]" />
        });
      }
    } catch (err) {
      pushToast({
        title: 'Gagal menyimpan ke database',
        description: err?.message || 'Terjadi kesalahan saat menyimpan aset.',
        icon: <AlertCircle size={18} className="text-[#FF8C00]" />
      });
    }
  };

  const handleDeleteItem = async id => {
    const deletedIndex = items.findIndex(i => i.id === id);
    const deletedItem = deletedIndex >= 0 ? items[deletedIndex] : null;

    try {
      await deleteAnimation(id);
      setItems(prev => prev.filter(i => i.id !== id));
      if (selectedItem?.id === id) setSelectedItem(null);

      if (deletedItem) {
        pushToast({
          title: 'Komponen dihapus',
          description: `"${deletedItem.title}" dihapus dari Supabase.`,
          icon: <Trash2 size={18} className="text-[#FF8C00]" />,
          actionLabel: 'Urungkan',
          onAction: async () => {
            try {
              const restored = await createAnimation(deletedItem);
              setItems(prev => {
                if (prev.some(i => i.id === restored.id)) return prev;
                const next = [...prev];
                const insertAt = Math.min(deletedIndex, next.length);
                next.splice(insertAt, 0, restored);
                return next;
              });
              pushToast({
                title: 'Komponen dipulihkan',
                description: `"${restored.title}" kembali tersimpan di Supabase.`,
                icon: <Check size={18} className="text-[#FF8C00]" />
              });
            } catch (err) {
              pushToast({
                title: 'Gagal memulihkan komponen',
                description: err?.message || 'Tidak dapat mengembalikan data.',
                icon: <AlertCircle size={18} className="text-[#FF8C00]" />
              });
            }
          }
        });
      }
    } catch (err) {
      pushToast({
        title: 'Gagal menghapus komponen',
        description: err?.message || 'Tidak dapat menghapus dari Supabase.',
        icon: <AlertCircle size={18} className="text-[#FF8C00]" />
      });
    }
  };

  const handleQuickCopy = async (e, item) => {
    e.stopPropagation();
    const text = item.componentCode || item.cssCode || item.previewHtml;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      // Abaikan jika gagal
    }
  };

  const handleExportJson = () => {
    const fileName = `razorhook-vault-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(items, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedBackupName(true);
    setTimeout(() => setCopiedBackupName(false), 1600);
    pushToast({
      title: 'Backup JSON diunduh',
      description: `${items.length} komponen diekspor ke ${fileName}.`,
      icon: <Download size={18} className="text-[#FF8C00]" />
    });
  };

  const handleImportJson = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const imported = JSON.parse(String(ev.target?.result || '[]'));
        if (Array.isArray(imported)) {
          const synced = await importAnimationsBulk(imported);
          setItems(synced);
          setSelectedCategory('All');
          pushToast({
            title: 'Import JSON berhasil',
            description: `${imported.length} komponen disinkronkan ke Supabase.`,
            icon: <Check size={18} className="text-[#FF8C00]" />
          });
        } else {
          pushToast({
            title: 'Format JSON tidak sesuai',
            description: 'File JSON harus berupa array daftar komponen.',
            icon: <AlertCircle size={18} className="text-[#FF8C00]" />
          });
        }
      } catch (err) {
        pushToast({
          title: 'Gagal import JSON',
          description: err?.message || 'Format file JSON tidak valid.',
          icon: <AlertCircle size={18} className="text-[#FF8C00]" />
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const newCount = items.filter(i => i.isNew).length;
  const activeSortLabel =
    SORT_OPTIONS.find(opt => opt.value === sortBy)?.label || 'Newest';
  const activeCategoryLabel =
    selectedCategory === 'All' ? 'All Components' : selectedCategory;

  return (
    <div className="min-h-screen w-full bg-[#FFFFFF] text-[#1A1A1A] flex flex-col">
      {/* TOP BAR */}
      <header className="sticky top-0 z-40 w-full h-18 px-4 sm:px-8 border-b border-[#D3D3D3] bg-[#FFFFFF]/90 backdrop-blur-md grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="flex items-center gap-2.5 justify-self-start min-w-0">
          <ShinyText
            text="RazorHook"
            color="#1A1A1A"
            shineColor="#FF8C00"
            speed={2.4}
            delay={1.2}
            shineWidth={45}
            softness={0.85}
            direction="right"
            trigger="loop"
            className="inline-flex items-center text-lg sm:text-xl font-extrabold tracking-tight leading-none"
          />
          <span className="hidden sm:inline-flex items-center justify-center translate-y-[1.5px] px-2 py-1 rounded-md bg-[#FFFFF0] border border-[#D3D3D3] text-[10px] font-extrabold uppercase tracking-wider leading-none text-[#1A1A1A]">
            Vault
          </span>
        </div>

        <div className="hidden md:flex items-center justify-center justify-self-center pointer-events-none select-none overflow-hidden">
          <SplitFlapText
            words={['MODE ADMIN', 'VAULT COMPONENTS']}
            flipDuration={0.11}
            stagger={0.045}
            cycleDelay={2600}
            charset="alpha"
            flipsPerChar={6}
            order="left"
            align="center"
            tileStyle="board"
            tileColor="#1A1A1A"
            textColor="#FF8C00"
            glare={0.25}
            depth={0.6}
            tileRadius={5}
            gap={3}
            fontSize={30}
            loop={true}
            padTo={16}
            intro={true}
          />
        </div>

        <div className="relative z-30 flex items-center gap-2.5 justify-self-end">
          <SpecularButton
            size="sm"
            radius={12}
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
            proximity={220}
            onClick={() => setIsCreating(true)}
            className="text-xs font-extrabold"
            style={{ height: '36px', padding: '0 13px' }}
          >
            <Plus size={15} strokeWidth={2.5} />
            <span className="hidden sm:inline">Tambah</span>
          </SpecularButton>

          <SpecularButton
            size="sm"
            radius={12}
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
            proximity={220}
            onClick={onLogout}
            title={`Keluar (${user?.email || 'Admin'})`}
            className="text-xs font-bold"
            style={{ height: '36px', padding: '0 13px' }}
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">Keluar</span>
          </SpecularButton>
        </div>
      </header>

      {/* LAYOUT UTAMA 3 KOLOM */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_300px] gap-6 items-start">
        {/* KOLOM 1 (KIRI): SIDEBAR */}
        <aside className="hidden lg:flex flex-col sticky top-21 max-h-[calc(100vh-6.5rem)] rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3] p-3.5">
          <SpecularButton
            size="sm"
            radius={12}
            tint="#F5F5F5"
            tintOpacity={0.96}
            textColor="#1A1A1A"
            lineColor="#FF8C00"
            baseColor="#D3D3D3"
            intensity={1.1}
            idleIntensity={0.35}
            shineSize={12}
            shineFade={34}
            thickness={1.2}
            glow={0.75}
            followMouse
            proximity={220}
            onClick={() => {
              setSelectedCategory('All');
              setSidebarFilter('');
              setHoveredPreview(null);
              setHoveredTab(null);
            }}
            className="w-full justify-start text-xs font-bold"
            style={{ width: '100%', height: '40px', padding: '0 12px', justifyContent: 'flex-start' }}
          >
            <LayoutGrid size={15} className="text-[#FF8C00] shrink-0" />
            <span>Viewing all components</span>
          </SpecularButton>

          <div
            onMouseLeave={() => setHoveredTab(null)}
            className="mt-2.5 p-1 rounded-xl bg-[#FFFFFF] border border-[#D3D3D3] grid grid-cols-6 gap-0.5"
          >
            {SIDEBAR_TABS.map(tab => {
              const IconComp = tab.icon;
              const isActive =
                selectedCategory.toLowerCase() === tab.id.toLowerCase();
              const isTabHovered = hoveredTab?.label === tab.label;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-label={tab.label}
                  onMouseEnter={e => handleTabIconEnter(e, tab)}
                  onMouseLeave={() => setHoveredTab(null)}
                  onClick={() => {
                    setSelectedCategory(tab.id);
                    setHoveredPreview(null);
                    setHoveredTab(null);
                  }}
                  className={`h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F5F5F5] text-[#FF8C00] font-bold shadow-2xs'
                      : isTabHovered
                        ? 'bg-[#FFFFF0] text-[#FF8C00]'
                        : 'text-[#82858B] hover:text-[#1A1A1A] hover:bg-[#F5F5F5]/60'
                  }`}
                >
                  <IconComp size={15} />
                </button>
              );
            })}
          </div>

          <div className="relative mt-2.5">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A9A9A9]"
            />
            <input
              type="text"
              value={sidebarFilter}
              onChange={e => {
                setSidebarFilter(e.target.value);
                setHoveredPreview(null);
              }}
              placeholder={`Filter ${items.length} components...`}
              className="w-full h-9 pl-8.5 pr-3 rounded-xl bg-[#FFFFFF] border border-[#D3D3D3] text-xs font-medium text-[#1A1A1A] placeholder:text-[#A9A9A9] outline-none focus:border-[#FF8C00] transition-colors"
            />
          </div>

          <nav
            onScroll={() => setHoveredPreview(null)}
            className="mt-3 flex-1 overflow-y-auto pr-1 space-y-0.5"
          >
            {sidebarList.map(item => {
              const isHovered = hoveredPreview?.item?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={e => handleSidebarItemEnter(e, item)}
                  onMouseLeave={scheduleClosePreview}
                  onClick={() => {
                    setHoveredPreview(null);
                    setSelectedItem(item);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer group ${
                    isHovered
                      ? 'bg-[#FFFFF0] text-[#FF8C00]'
                      : 'text-[#1A1A1A]/85 hover:text-[#FF8C00] hover:bg-[#F5F5F5]'
                  }`}
                >
                  <span className="truncate group-hover:translate-x-0.5 transition-transform">
                    {item.title}
                  </span>
                </button>
              );
            })}

            {!isLoadingVault && sidebarList.length === 0 && (
              <p className="py-6 text-center text-xs font-medium text-[#A9A9A9]">
                Tidak ada komponen cocok
              </p>
            )}
          </nav>
        </aside>

        {/* KOLOM 2 (TENGAH): GRID KARTU */}
        <main className="min-w-0">
          <div className="mb-5">
            <h1 className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[#1A1A1A] leading-tight">
              Components
            </h1>
            <p className="mt-1 text-xs sm:text-[13px] font-medium text-[#82858B]">
              {isLoadingVault
                ? 'Menyinkronkan berangkas dengan Supabase PostgreSQL...'
                : newCount > 0
                  ? `${newCount} komponen baru • ${items.length} total aset di Supabase`
                  : `${items.length} komponen tersimpan di Supabase`}
            </p>
          </div>

          <div className="mb-6 flex flex-wrap items-center gap-2.5">
            <SpecularButton
              size="sm"
              radius={12}
              tint="#F5F5F5"
              tintOpacity={0.96}
              textColor="#82858B"
              lineColor="#FF8C00"
              baseColor="#D3D3D3"
              intensity={1.1}
              idleIntensity={0.35}
              shineSize={12}
              shineFade={34}
              thickness={1.2}
              glow={0.75}
              followMouse
              proximity={240}
              onClick={() => {
                setOpenDropdown(null);
                setIsSearchModalOpen(true);
              }}
              className="min-w-[205px] sm:min-w-[238px] text-xs sm:text-[13px] font-medium"
              style={{ height: '40px', padding: '0 14px', justifyContent: 'space-between' }}
            >
              <span className="inline-flex items-center gap-2.5">
                <Search size={14} className="text-[#82858B]" />
                <span>Search...</span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-[#FFFFFF] border border-[#D3D3D3] text-[10px] font-semibold text-[#82858B]">
                Ctrl K
              </kbd>
            </SpecularButton>

            <div ref={categoryDropdownRef} className="relative">
              <SpecularButton
                size="sm"
                radius={12}
                tint={openDropdown === 'category' ? '#FFFFFF' : '#F5F5F5'}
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
                proximity={220}
                aria-haspopup="listbox"
                aria-expanded={openDropdown === 'category'}
                onClick={() =>
                  setOpenDropdown(prev => (prev === 'category' ? null : 'category'))
                }
                className="min-w-[160px] text-xs sm:text-[13px] font-semibold"
                style={{ height: '40px', padding: '0 14px', justifyContent: 'space-between' }}
              >
                <span className="truncate">{activeCategoryLabel}</span>
                <ChevronDown
                  size={14}
                  className={`text-[#82858B] shrink-0 transition-transform duration-150 ${
                    openDropdown === 'category' ? 'rotate-180' : ''
                  }`}
                />
              </SpecularButton>

              {openDropdown === 'category' && (
                <div
                  role="listbox"
                  className="absolute left-0 top-full mt-2 z-30 min-w-[192px] rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3]/90 p-1.5 shadow-[0_14px_34px_-8px_rgba(26,26,26,0.16)] space-y-0.5"
                >
                  {categories.map(cat => {
                    const isSelected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSelectedCategory(cat);
                          setOpenDropdown(null);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs sm:text-[13px] flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#F5F5F5] font-bold text-[#1A1A1A]'
                            : 'font-medium text-[#1A1A1A]/85 hover:bg-[#F5F5F5]/70 hover:text-[#1A1A1A]'
                        }`}
                      >
                        <span className="truncate">
                          {cat === 'All' ? 'All Components' : cat}
                        </span>
                        {isSelected && (
                          <Check
                            size={14}
                            strokeWidth={2.2}
                            className="text-[#1A1A1A] shrink-0"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div ref={sortDropdownRef} className="relative">
              <SpecularButton
                size="sm"
                radius={12}
                tint={openDropdown === 'sort' ? '#FFFFFF' : '#F5F5F5'}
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
                proximity={220}
                aria-haspopup="listbox"
                aria-expanded={openDropdown === 'sort'}
                onClick={() =>
                  setOpenDropdown(prev => (prev === 'sort' ? null : 'sort'))
                }
                className="min-w-[128px] text-xs sm:text-[13px] font-semibold"
                style={{ height: '40px', padding: '0 14px', justifyContent: 'space-between' }}
              >
                <span>{activeSortLabel}</span>
                <ChevronDown
                  size={14}
                  className={`text-[#82858B] shrink-0 transition-transform duration-150 ${
                    openDropdown === 'sort' ? 'rotate-180' : ''
                  }`}
                />
              </SpecularButton>

              {openDropdown === 'sort' && (
                <div
                  role="listbox"
                  className="absolute left-0 top-full mt-2 z-30 min-w-[164px] rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3]/90 p-1.5 shadow-[0_14px_34px_-8px_rgba(26,26,26,0.16)] space-y-0.5"
                >
                  {SORT_OPTIONS.map(opt => {
                    const isSelected = sortBy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSortBy(opt.value);
                          setOpenDropdown(null);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs sm:text-[13px] flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#F5F5F5] font-bold text-[#1A1A1A]'
                            : 'font-medium text-[#1A1A1A]/85 hover:bg-[#F5F5F5]/70 hover:text-[#1A1A1A]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <Check
                            size={14}
                            strokeWidth={2.2}
                            className="text-[#1A1A1A] shrink-0"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {isLoadingVault ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[0, 1, 2, 3].map(n => (
                <div
                  key={n}
                  className="h-72 rounded-2xl bg-[#F5F5F5] border border-[#D3D3D3]/70 animate-pulse"
                />
              ))}
            </div>
          ) : filteredMainItems.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredMainItems.map((item, idx) => (
                <AnimatedContent
                  key={`${selectedCategory}-${sortBy}-${item.id}`}
                  distance={44}
                  direction="vertical"
                  duration={0.65}
                  ease="power3.out"
                  scale={0.97}
                  threshold={0.02}
                  delay={Math.min(idx * 0.06, 0.24)}
                  trigger={idx < 2 ? 'mount' : 'scroll'}
                  once={true}
                >
                  <BorderGlow
                    edgeSensitivity={32}
                    glowColor="33 100 50"
                    backgroundColor="#FFFFFF"
                    borderRadius={16}
                    glowRadius={28}
                    glowIntensity={1.1}
                    coneSpread={28}
                    fillOpacity={0.35}
                    colors={['#FF8C00', '#FFB347', '#F59E0B']}
                    onMouseEnter={() => setHoveredCardId(item.id)}
                    onMouseLeave={() => setHoveredCardId(null)}
                    onClick={() => setSelectedItem(item)}
                    className="h-full group p-3 cursor-pointer flex flex-col"
                  >
                    <div className="relative h-52 sm:h-56 w-full rounded-xl bg-[#F5F5F5] border border-[#D3D3D3]/60 overflow-hidden">
                      <LazySandboxFrame
                        title={item.title}
                        srcDoc={buildSandboxDoc(item, '#F5F5F5', { frozen: true })}
                      />

                      {hoveredCardId === item.id && (
                        <div className="absolute top-3 right-3">
                          <SpecularButton
                            size="sm"
                            radius={8}
                            tint="#FFFFFF"
                            tintOpacity={0.96}
                            textColor="#1A1A1A"
                            lineColor="#FF8C00"
                            baseColor="#D3D3D3"
                            intensity={1.15}
                            idleIntensity={0.4}
                            shineSize={10}
                            shineFade={32}
                            thickness={1.2}
                            glow={0.8}
                            followMouse
                            proximity={160}
                            onClick={e => handleQuickCopy(e, item)}
                            title="Salin Kode Cepat"
                            className="text-[11px] font-bold"
                            style={{ height: '28px', padding: '0 10px' }}
                          >
                            {copiedId === item.id ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedId === item.id ? 'Tersalin' : 'Salin'}</span>
                          </SpecularButton>
                        </div>
                      )}
                    </div>

                    <div className="pt-3.5 px-1 pb-1">
                      <h2 className="text-[15px] font-extrabold text-[#1A1A1A] group-hover:text-[#FF8C00] transition-colors truncate">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-[#A9A9A9]">
                        {item.category}
                      </p>
                    </div>
                  </BorderGlow>
                </AnimatedContent>
              ))}
            </div>
          ) : (
            <AnimatedContent
              distance={40}
              direction="vertical"
              duration={0.6}
              ease="power3.out"
              trigger="mount"
            >
              <BorderGlow
                edgeSensitivity={30}
                glowColor="33 100 50"
                backgroundColor="#F5F5F5"
                borderRadius={16}
                glowRadius={24}
                glowIntensity={1.0}
                colors={['#FF8C00', '#FFB347', '#F59E0B']}
                className="p-12 text-center"
              >
                <p className="text-sm font-extrabold text-[#1A1A1A]">
                  Tidak ada komponen pada kategori ini
                </p>
                <p className="mt-1 text-xs font-medium text-[#82858B]">
                  Pilih kategori lain atau tambahkan aset animasi baru ke berangkas.
                </p>
                <div className="mt-4 flex justify-center">
                  <SpecularButton
                    size="sm"
                    radius={12}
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
                    proximity={240}
                    onClick={() => {
                      setSelectedCategory('All');
                      setIsCreating(true);
                    }}
                    className="text-xs font-extrabold"
                    style={{ height: '38px', padding: '0 16px' }}
                  >
                    <Plus size={14} />
                    <span>Tambah Animasi Baru</span>
                  </SpecularButton>
                </div>
              </BorderGlow>
            </AnimatedContent>
          )}
        </main>

        {/* KOLOM 3 (KANAN): PANEL ADMIN VAULT */}
        <aside className="hidden xl:flex flex-col gap-4 sticky top-21">
          <div className="rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3] p-3.5 space-y-4">
            <div className="relative h-36 w-full rounded-xl overflow-hidden border border-[#D3D3D3] bg-[#1A1A1A]">
              <Dither
                waveColor="#FF8C00"
                backgroundColor="#1A1A1A"
                ditherMode="bayer"
                colorNum={4}
                pixelSize={2}
                waveSpeed={0.05}
                waveFrequency={3}
                waveAmplitude={0.3}
                mouseEffect="erase"
                mouseRadius={0.3}
              />
            </div>

            <div className="px-1">
              <h3 className="text-lg font-extrabold tracking-tight text-[#1A1A1A] leading-snug">
                Simpan seluruh aset animasimu di satu berangkas.
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#82858B]">
                Pratinjau langsung komponen, uji latar terang maupun gelap, dan salin kode JSX/CSS dalam satu klik.
              </p>

              <p className="mt-3 text-[11px] font-semibold text-[#A9A9A9]">
                {items.length} Components • {Math.max(0, categories.length - 1)} Categories • Live Sandbox
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F5F5] border border-[#D3D3D3]/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#1A1A1A]">Backup Data JSON</span>
                <span className="font-semibold text-[#FF8C00]">Supabase</span>
              </div>

              <div className="flex items-center gap-2">
                <SpecularButton
                  size="sm"
                  radius={9}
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
                  onClick={handleExportJson}
                  className="flex-1 text-xs font-extrabold"
                  style={{ height: '36px', padding: '0 12px', justifyContent: 'space-between' }}
                >
                  <span>Export .json</span>
                  {copiedBackupName ? (
                    <Check size={14} className="text-[#FF8C00]" />
                  ) : (
                    <Download size={14} className="text-[#82858B]" />
                  )}
                </SpecularButton>

                <SpecularButton
                  size="sm"
                  radius={9}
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
                  onClick={() => fileInputRef.current?.click()}
                  title="Restore / Import JSON ke Supabase"
                  className="text-xs font-bold"
                  style={{ height: '36px', padding: '0 12px' }}
                >
                  <Upload size={14} className="text-[#FF8C00]" />
                  <span>Import</span>
                </SpecularButton>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </div>
            </div>

            <SpecularButton
              size="md"
              radius={12}
              tint="#FF8C00"
              tintOpacity={1}
              textColor="#1A1A1A"
              lineColor="#FFF7ED"
              baseColor="#D97706"
              intensity={1.2}
              idleIntensity={0.42}
              shineSize={14}
              shineFade={36}
              thickness={1.5}
              glow={1}
              followMouse
              proximity={260}
              onClick={() => setIsCreating(true)}
              className="w-full text-xs font-extrabold"
              style={{ width: '100%', height: '44px', padding: '0 16px' }}
            >
              <Plus size={16} strokeWidth={2.6} />
              <span>Tambah Komponen Baru</span>
            </SpecularButton>
          </div>

          <div className="rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3] px-4 py-3.5 flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#1A1A1A]">
              Status Berangkas
            </span>
            <span className="text-[11px] font-semibold text-[#82858B]">
              {items.length} aset di cloud
            </span>
          </div>
        </aside>
      </div>

      {/* FLOATING LABEL BADGE */}
      {hoveredTab && !selectedItem && !isSearchModalOpen && (
        <div
          style={{
            top: `${hoveredTab.top}px`,
            left: `${hoveredTab.left}px`
          }}
          className="fixed z-50 -translate-y-1/2 pointer-events-none hidden lg:inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#D3D3D3] text-xs font-bold text-[#1A1A1A] whitespace-nowrap shadow-[0_8px_20px_-4px_rgba(26,26,26,0.16)]"
        >
          {hoveredTab.label}
        </div>
      )}

      {/* FLOATING PREVIEW CARD */}
      {hoveredPreview && !selectedItem && !isSearchModalOpen && (
        <div
          onMouseEnter={keepPreviewOpen}
          onMouseLeave={scheduleClosePreview}
          onClick={() => {
            setSelectedItem(hoveredPreview.item);
            setHoveredPreview(null);
          }}
          style={{
            top: `${hoveredPreview.top}px`,
            left: `${hoveredPreview.left}px`
          }}
          className="fixed z-50 hidden lg:block w-[296px] rounded-2xl bg-[#FFFFFF] border border-[#D3D3D3] hover:border-[#FF8C00] p-2.5 shadow-[0_22px_50px_-12px_rgba(26,26,26,0.22)] cursor-pointer transition-colors duration-150"
        >
          <div className="relative h-44 w-full rounded-xl bg-[#F5F5F5] border border-[#D3D3D3]/60 overflow-hidden">
            <iframe
              key={hoveredPreview.item.id}
              title={`Preview ${hoveredPreview.item.title}`}
              srcDoc={buildSandboxDoc(hoveredPreview.item, '#F5F5F5')}
              sandbox="allow-scripts"
              className="w-full h-full border-0 pointer-events-none"
            />
          </div>

          <div className="pt-2.5 px-1.5 pb-0.5 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#1A1A1A] truncate">
              {hoveredPreview.item.title}
            </span>
            <span className="text-[11px] font-semibold text-[#82858B] shrink-0">
              {hoveredPreview.item.category}
            </span>
          </div>
        </div>
      )}

      <VaultSearchModal
        isOpen={isSearchModalOpen}
        items={items}
        onClose={() => setIsSearchModalOpen(false)}
        onSelectItem={item => setSelectedItem(item)}
      />

      {selectedItem && (
        <VaultDetailModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onEdit={item => {
            setSelectedItem(null);
            setEditingItem(item);
          }}
          onDelete={handleDeleteItem}
        />
      )}

      {(isCreating || editingItem) && (
        <VaultEditorModal
          initialItem={editingItem}
          onClose={() => {
            setIsCreating(false);
            setEditingItem(null);
          }}
          onSave={handleSaveItem}
        />
      )}

      {toasts.length > 0 && (
        <div className="fixed right-4 bottom-4 sm:right-8 sm:bottom-8 z-[9999] flex flex-col items-end pointer-events-none">
          {toasts.map(toast => (
            <SwipeToast
              key={toast.id}
              inline
              title={toast.title}
              description={toast.description}
              icon={toast.icon}
              actionLabel={toast.actionLabel}
              onAction={toast.onAction}
              background="#1A1A1A"
              color="#FFFFFF"
              fuseColor="#FF8C00"
              width={364}
              radius={14}
              slideMs={380}
              settleBounce={0.22}
              swipeDistance={36}
              duration={4000}
              fuse="bottom"
              pauseOnHover
              closeButton
              className="pointer-events-auto"
              onClose={() =>
                setToasts(prev => prev.filter(item => item.id !== toast.id))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}