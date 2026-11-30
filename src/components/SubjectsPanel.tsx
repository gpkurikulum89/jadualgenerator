import React, { useEffect, useState } from 'react';
import { SchoolLevel, Subject, SubjectIconKey } from '../types/timetable';
import {
  CutePanelIcon,
  CuteSubjectIcon,
  SUBJECT_ICON_OPTIONS,
} from './CuteIcons';
import { Plus, Trash2, Layers } from 'lucide-react';

interface SubjectsPanelProps {
  schoolLevel: SchoolLevel;
  subjects: Subject[];
  onAddSubjectRows: (rows: Omit<Subject, 'id'>[]) => void;
  onUpdateSubject: (subject: Subject) => void;
  onDeleteSubject: (id: string) => void;
}

const SUBJECT_COLORS = [
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#DC2626',
  '#4F46E5',
  '#65A30D',
  '#EA580C',
];

function suggestSubjectCode(name: string): string {
  const words = name.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 3);
  return words
    .filter((w) => w !== '&' && w !== 'DAN')
    .slice(0, 3)
    .map((w) => w[0])
    .join('');
}

export const SubjectsPanel: React.FC<SubjectsPanelProps> = ({
  schoolLevel,
  subjects,
  onAddSubjectRows,
  onUpdateSubject,
  onDeleteSubject,
}) => {
  const [openIconPickerId, setOpenIconPickerId] = useState<string | null>(null);
  const [trackView, setTrackView] = useState<'ALL' | 'KP27' | 'KSSR_KSSM'>(
    schoolLevel === 'menengah' ? 'KSSR_KSSM' : 'ALL'
  );

  useEffect(() => {
    if (schoolLevel === 'menengah') {
      setTrackView('KSSR_KSSM');
    } else if (trackView !== 'ALL' && trackView !== 'KP27' && trackView !== 'KSSR_KSSM') {
      setTrackView('ALL');
    }
  }, [schoolLevel]);

  const secondaryLabel = schoolLevel === 'rendah' ? 'KSSR' : 'KSSM';

  const kp27Count = subjects.filter((s) => s.curriculumTag === 'KP27').length;
  const kssrKssmCount = subjects.filter(
    (s) => s.curriculumTag === 'KSSR_KSSM' || !s.curriculumTag
  ).length;

  const displayedSubjects = subjects.filter((s) => {
    if (trackView === 'ALL') return true;
    if (trackView === 'KP27') return s.curriculumTag === 'KP27';
    // In KSSR / KSSM view, show subjects tagged KSSR_KSSM (and untagged legacy if Sekolah Menengah)
    if (schoolLevel === 'menengah') {
      return s.curriculumTag !== 'KP27';
    }
    return s.curriculumTag === 'KSSR_KSSM' || !s.curriculumTag;
  });

  const handleAddRows = (count: number) => {
    const defaultTag: 'KP27' | 'KSSR_KSSM' =
      schoolLevel === 'menengah'
        ? 'KSSR_KSSM'
        : trackView === 'KP27'
        ? 'KP27'
        : 'KSSR_KSSM';
    const rows: Omit<Subject, 'id'>[] = [];
    for (let i = 0; i < count; i++) {
      const idx = subjects.length + i;
      rows.push({
        name: '',
        code: '',
        color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
        iconKey: SUBJECT_ICON_OPTIONS[idx % SUBJECT_ICON_OPTIONS.length].key,
        curriculumTag: defaultTag,
      });
    }
    onAddSubjectRows(rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="subjek" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Daftar Subjek (Jadual Tanpa Had)
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Isi nama subjek, kod, tagging aliran (
              {schoolLevel === 'rendah' ? 'KP27 / KSSR' : 'KSSM'}), warna dan
              ikon comel terus di dalam jadual.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleAddRows(1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Baris Subjek
          </button>
          <button
            type="button"
            onClick={() => handleAddRows(5)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Layers className="w-4 h-4" />
            +5 Baris
          </button>
        </div>
      </div>

      {/* Curriculum Separation Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {schoolLevel === 'rendah' ? (
            <>
              <button
                type="button"
                onClick={() => setTrackView('ALL')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  trackView === 'ALL'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Semua Subjek ({subjects.length})
              </button>
              <button
                type="button"
                onClick={() => setTrackView('KP27')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  trackView === 'KP27'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Subjek KP27 ({kp27Count})
              </button>
              <button
                type="button"
                onClick={() => setTrackView('KSSR_KSSM')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  trackView === 'KSSR_KSSM'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Subjek KSSR ({kssrKssmCount})
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setTrackView('KSSR_KSSM')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  trackView === 'KSSR_KSSM'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Subjek KSSM ({kssrKssmCount})
              </button>
              <button
                type="button"
                onClick={() => setTrackView('ALL')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  trackView === 'ALL'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Semua ({subjects.length})
              </button>
            </>
          )}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          {schoolLevel === 'rendah'
            ? 'Mod Sekolah Rendah: Paparan diasingkan kepada KP27 & KSSR sahaja'
            : 'Mod Sekolah Menengah: Bertukar automatik kepada aliran KSSM'}
        </span>
      </div>

      {/* Spreadsheet-like Subject Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-visible">
        {displayedSubjects.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
              <CutePanelIcon kind="subjek" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {subjects.length === 0
                ? 'Jadual subjek masih kosong'
                : `Tiada subjek dalam kategori ${
                    trackView === 'KP27' ? 'KP27' : secondaryLabel
                  }`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Klik butang di bawah untuk menambah baris subjek baru untuk{' '}
              {trackView === 'KP27' ? 'KP27' : secondaryLabel}.
            </p>
            <button
              type="button"
              onClick={() => handleAddRows(1)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" />
              Tambah Subjek{' '}
              {trackView === 'KP27'
                ? 'KP27'
                : trackView === 'KSSR_KSSM'
                ? secondaryLabel
                : 'Pertama'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-3 w-12 text-center">#</th>
                  <th className="px-3 py-3 min-w-[210px]">Nama Subjek</th>
                  <th className="px-3 py-3 w-32">Kod Ringkas</th>
                  <th className="px-3 py-3 w-40">Tagging Aliran</th>
                  <th className="px-3 py-3 w-36">Ikon Comel</th>
                  <th className="px-3 py-3 w-44">Warna Paparan</th>
                  <th className="px-3 py-3 w-16 text-right">Padam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {displayedSubjects.map((subj, idx) => {
                  const isIconMenuOpen = openIconPickerId === subj.id;
                  const activeTag = subj.curriculumTag ?? 'KSSR_KSSM';
                  return (
                    <tr
                      key={subj.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5 text-center font-mono-tabular text-xs text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={subj.name}
                          onChange={(e) => {
                            const nextName = e.target.value;
                            const shouldAutoCode =
                              !subj.code ||
                              subj.code === suggestSubjectCode(subj.name);
                            onUpdateSubject({
                              ...subj,
                              name: nextName,
                              code: shouldAutoCode
                                ? suggestSubjectCode(nextName)
                                : subj.code,
                            });
                          }}
                          onKeyDown={(e) => {
                            if (
                              e.key === 'Enter' &&
                              idx === displayedSubjects.length - 1
                            ) {
                              e.preventDefault();
                              handleAddRows(1);
                            }
                          }}
                          placeholder="Contoh: Alam & Manusia / Matematik"
                          className="w-full px-3 py-1.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          maxLength={8}
                          value={subj.code}
                          onChange={(e) =>
                            onUpdateSubject({
                              ...subj,
                              code: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="AM / MT"
                          className="w-full px-3 py-1.5 text-sm font-mono-tabular uppercase bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        {schoolLevel === 'rendah' ? (
                          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSubject({
                                  ...subj,
                                  curriculumTag: 'KP27',
                                })
                              }
                              className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
                                activeTag === 'KP27'
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              KP27
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSubject({
                                  ...subj,
                                  curriculumTag: 'KSSR_KSSM',
                                })
                              }
                              className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
                                activeTag === 'KSSR_KSSM'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              KSSR
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSubject({
                                ...subj,
                                curriculumTag: 'KSSR_KSSM',
                              })
                            }
                            className="px-3 py-1 text-xs font-bold rounded-md bg-blue-600 text-white"
                          >
                            KSSM
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5 relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenIconPickerId(isIconMenuOpen ? null : subj.id)
                          }
                          className="group inline-flex items-center gap-2 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:border-blue-400 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <CuteSubjectIcon
                            iconKey={subj.iconKey}
                            color={subj.color}
                            size={18}
                          />
                          <span>
                            {SUBJECT_ICON_OPTIONS.find(
                              (o) => o.key === subj.iconKey
                            )?.label ?? 'Ikon'}
                          </span>
                        </button>

                        {isIconMenuOpen && (
                          <div className="absolute left-3 top-12 z-30 w-56 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg grid grid-cols-4 gap-1.5">
                            {SUBJECT_ICON_OPTIONS.map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => {
                                  onUpdateSubject({
                                    ...subj,
                                    iconKey: opt.key as SubjectIconKey,
                                  });
                                  setOpenIconPickerId(null);
                                }}
                                title={opt.label}
                                className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-[10px] transition-colors ${
                                  subj.iconKey === opt.key
                                    ? 'bg-blue-50 dark:bg-blue-900/40 border-blue-400 text-blue-800 dark:text-blue-200'
                                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <CuteSubjectIcon
                                  iconKey={opt.key}
                                  color={subj.color}
                                  size={20}
                                />
                                <span className="mt-0.5 truncate w-full text-center">
                                  {opt.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {SUBJECT_COLORS.slice(0, 6).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() =>
                                onUpdateSubject({ ...subj, color: c })
                              }
                              aria-label={`Pilih warna ${c}`}
                              className={`w-5 h-5 rounded-full border-2 transition-transform ${
                                subj.color === c
                                  ? 'border-slate-900 dark:border-white scale-110'
                                  : 'border-transparent'
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteSubject(subj.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg"
                          title="Padam subjek"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                Menunjukkan {displayedSubjects.length} daripada {subjects.length}{' '}
                subjek
              </span>
              <button
                type="button"
                onClick={() => handleAddRows(1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Subjek Lagi
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
