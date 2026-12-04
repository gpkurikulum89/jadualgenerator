import React from 'react';
import { SidebarTabId, SchoolLevel, ThemeMode } from '../types/timetable';
import { CutePanelIcon, CuteSchoolMascotIcon } from './CuteIcons';
import { AlertTriangle, Moon, Sparkles, Sun, X } from 'lucide-react';

interface LeftSidebarProps {
  activeTab: SidebarTabId;
  onSelectTab: (tab: SidebarTabId) => void;
  schoolLevel: SchoolLevel;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  counts: {
    teachers: number;
    classes: number;
    subjects: number;
    mappings: number;
    slots: number;
    clashes: number;
  };
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onSelectTab,
  schoolLevel,
  themeMode,
  onChangeTheme,
  mobileOpen = false,
  onCloseMobile,
  counts,
}) => {
  const setupItems: {
    id: SidebarTabId;
    label: string;
    subtitle: string;
    countText?: string;
  }[] = [
    {
      id: 'guru',
      label: 'Daftar Guru',
      subtitle: 'Senarai & had masa',
      countText: String(counts.teachers),
    },
    {
      id: 'kelas',
      label: 'Daftar Kelas',
      subtitle: schoolLevel === 'rendah' ? 'Tahun 1–6' : 'Tingkatan 1–6',
      countText: String(counts.classes),
    },
    {
      id: 'subjek',
      label: 'Daftar Subjek',
      subtitle: schoolLevel === 'rendah' ? 'KP27 & KSSR' : 'Aliran KSSM',
      countText: String(counts.subjects),
    },
    {
      id: 'pemetaan',
      label: 'Pemetaan Jadual',
      subtitle: 'Tagging & Co-Teaching',
      countText: String(counts.mappings),
    },
    {
      id: 'tetapan',
      label: 'Tetapan Sekolah',
      subtitle: schoolLevel === 'rendah' ? 'Sekolah Rendah' : 'Sekolah Menengah',
    },
  ];

  const outputItems: {
    id: SidebarTabId;
    label: string;
    subtitle: string;
    countText?: string;
    hasClash?: boolean;
  }[] = [
    {
      id: 'jadual-induk',
      label: 'Jadual Induk',
      subtitle: 'Seret & lepas slot',
      countText: counts.slots > 0 ? String(counts.slots) : undefined,
      hasClash: counts.clashes > 0,
    },
    {
      id: 'jadual-kelas',
      label: 'Jadual Kelas',
      subtitle: 'Papar ikut kelas',
    },
    {
      id: 'jadual-guru',
      label: 'Jadual Individu Guru',
      subtitle: 'Papar ikut guru',
    },
    {
      id: 'e-relief',
      label: 'e-Relief Guru',
      subtitle: 'Kehadiran & ganti auto',
    },
  ];

  const themeOptions: {
    id: ThemeMode;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'light', label: 'Cerah', icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'dark', label: 'Gelap', icon: <Moon className="w-3.5 h-3.5" /> },
    {
      id: 'glass',
      label: 'Glass',
      icon: <Sparkles className="w-3.5 h-3.5" />,
    },
  ];

  const handleSelect = (tab: SidebarTabId) => {
    onSelectTab(tab);
    onCloseMobile?.();
  };

  const sidebarContent = (
    <>
      <div className="p-4 space-y-5">
        <div>
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Panel Pendaftaran & Pemetaan
          </p>
          <nav className="space-y-1.5" aria-label="Panel persediaan jadual">
            {setupItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`group w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'bg-blue-50/90 dark:bg-blue-950/60 text-blue-950 dark:text-blue-100 border border-blue-200 dark:border-blue-800'
                      : 'bg-white/70 dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }`}
                >
                  <CutePanelIcon kind={item.id} active={isActive} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isActive
                            ? 'text-blue-900 dark:text-blue-100'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {item.label}
                      </span>
                      {item.countText !== undefined && (
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            isActive
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.countText}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Paparan & Cetakan Jadual
          </p>
          <nav className="space-y-1.5" aria-label="Panel paparan jadual">
            {outputItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`group w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'bg-blue-50/90 dark:bg-blue-950/60 text-blue-950 dark:text-blue-100 border border-blue-200 dark:border-blue-800'
                      : 'bg-white/70 dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }`}
                >
                  <CutePanelIcon kind={item.id} active={isActive} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isActive
                            ? 'text-blue-900 dark:text-blue-100'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {item.label}
                      </span>
                      {item.hasClash ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 font-mono-tabular"
                          title="Terdapat pertembungan masa guru"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {counts.clashes}
                        </span>
                      ) : item.countText !== undefined ? (
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            isActive
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.countText}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Compact Theme Switcher */}
      <div className="p-4 pt-3 border-t border-slate-200 dark:border-slate-800">
        <p className="px-1 pb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Tema Paparan Latar
        </p>
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/90 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700">
          {themeOptions.map((opt) => {
            const active = themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTheme(opt.id)}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-semibold rounded-lg transition-all ${
                  active
                    ? opt.id === 'glass'
                      ? 'bg-gradient-to-r from-sky-500 via-fuchsia-500 to-amber-500 text-white shadow-xs'
                      : opt.id === 'dark'
                      ? 'bg-slate-900 text-white shadow-xs border border-slate-700'
                      : 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex glass-shell-sidebar w-[272px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col justify-between">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[292px] max-w-[86vw] h-[100dvh] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <CuteSchoolMascotIcon className="w-7 h-7" />
                <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                  JadualGenerator
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup menu navigasi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col justify-between">
              {sidebarContent}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
