import React from 'react';
import { SidebarTabId, SchoolLevel } from '../types/timetable';
import { CutePanelIcon } from './CuteIcons';
import { AlertTriangle } from 'lucide-react';

interface LeftSidebarProps {
  activeTab: SidebarTabId;
  onSelectTab: (tab: SidebarTabId) => void;
  schoolLevel: SchoolLevel;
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
  counts,
}) => {
  const setupItems: {
    id: SidebarTabId;
    label: string;
    subtitle: string;
    countText?: string;
  }[] = [
    {
      id: 'tetapan',
      label: 'Tetapan Sekolah',
      subtitle: schoolLevel === 'rendah' ? 'Sekolah Rendah' : 'Sekolah Menengah',
    },
    {
      id: 'guru',
      label: 'Daftar Guru',
      subtitle: 'Senarai & had masa',
      countText: String(counts.teachers),
    },
    {
      id: 'kelas',
      label: 'Daftar Kelas',
      subtitle: 'Tahun / Tingkatan',
      countText: String(counts.classes),
    },
    {
      id: 'subjek',
      label: 'Daftar Subjek',
      subtitle: 'Jadual tanpa had',
      countText: String(counts.subjects),
    },
    {
      id: 'pemetaan',
      label: 'Pemetaan Jadual',
      subtitle: 'Tagging & Co-Teaching',
      countText: String(counts.mappings),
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

  return (
    <aside className="no-print w-full lg:w-[272px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
      <div className="p-4 space-y-5">
        <div>
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500 tracking-wide">
            Panel Pendaftaran & Pemetaan
          </p>
          <nav className="space-y-1.5" aria-label="Panel persediaan jadual">
            {setupItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'bg-blue-50/90 text-blue-950 border border-blue-200'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border border-transparent hover:border-slate-200'
                  }`}
                >
                  <CutePanelIcon kind={item.id} active={isActive} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isActive ? 'text-blue-900' : 'text-slate-800'
                        }`}
                      >
                        {item.label}
                      </span>
                      {item.countText !== undefined && (
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        >
                          {item.countText}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500 tracking-wide">
            Paparan & Cetakan Jadual
          </p>
          <nav className="space-y-1.5" aria-label="Panel paparan jadual">
            {outputItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'bg-blue-50/90 text-blue-950 border border-blue-200'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border border-transparent hover:border-slate-200'
                  }`}
                >
                  <CutePanelIcon kind={item.id} active={isActive} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isActive ? 'text-blue-900' : 'text-slate-800'
                        }`}
                      >
                        {item.label}
                      </span>
                      {item.hasClash ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 font-mono-tabular"
                          title="Terdapat pertembungan masa guru"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {counts.clashes}
                        </span>
                      ) : item.countText !== undefined ? (
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        >
                          {item.countText}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </aside>
  );
};
