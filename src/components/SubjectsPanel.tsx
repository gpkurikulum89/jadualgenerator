import React, { useState } from 'react';
import { Subject, SubjectIconKey } from '../types/timetable';
import {
  CutePanelIcon,
  CuteSubjectIcon,
  SUBJECT_ICON_OPTIONS,
} from './CuteIcons';
import { Plus, Trash2, Layers } from 'lucide-react';

interface SubjectsPanelProps {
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
  subjects,
  onAddSubjectRows,
  onUpdateSubject,
  onDeleteSubject,
}) => {
  const [openIconPickerId, setOpenIconPickerId] = useState<string | null>(null);

  const handleAddRows = (count: number) => {
    const rows: Omit<Subject, 'id'>[] = [];
    for (let i = 0; i < count; i++) {
      const idx = subjects.length + i;
      rows.push({
        name: '',
        code: '',
        color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
        iconKey: SUBJECT_ICON_OPTIONS[idx % SUBJECT_ICON_OPTIONS.length].key,
      });
    }
    onAddSubjectRows(rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="subjek" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Daftar Subjek (Jadual Tanpa Had)
            </h2>
            <p className="text-sm text-slate-500">
              Isi nama subjek, kod, warna, dan pilih ikon comel terus di dalam jadual. Tambah seberapa banyak baris mengikut keperluan sekolah.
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Layers className="w-4 h-4" />
            +5 Baris
          </button>
        </div>
      </div>

      {/* Spreadsheet-like Subject Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-visible">
        {subjects.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-3">
              <CutePanelIcon kind="subjek" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              Jadual subjek masih kosong
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Klik butang di bawah untuk menambah baris subjek ke dalam jadual. Anda boleh menambah seberapa banyak subjek yang diperlukan.
            </p>
            <button
              type="button"
              onClick={() => handleAddRows(1)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" />
              Tambah Subjek Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-3 w-12 text-center">#</th>
                  <th className="px-3 py-3 min-w-[220px]">Nama Subjek</th>
                  <th className="px-3 py-3 w-36">Kod Ringkas</th>
                  <th className="px-3 py-3 w-40">Ikon Comel</th>
                  <th className="px-3 py-3 w-48">Warna Paparan</th>
                  <th className="px-3 py-3 w-20 text-right">Padam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {subjects.map((subj, idx) => {
                  const isIconMenuOpen = openIconPickerId === subj.id;
                  return (
                    <tr key={subj.id} className="hover:bg-slate-50/70">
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
                              idx === subjects.length - 1
                            ) {
                              e.preventDefault();
                              handleAddRows(1);
                            }
                          }}
                          placeholder="Contoh: Alam & Manusia / Matematik"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                          className="w-full px-3 py-1.5 text-sm font-mono-tabular uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </td>
                      <td className="px-3 py-2.5 relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenIconPickerId(isIconMenuOpen ? null : subj.id)
                          }
                          className="group inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg hover:border-blue-400 text-xs font-medium text-slate-700"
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
                          <div className="absolute left-3 top-12 z-30 w-56 p-2 bg-white border border-slate-200 rounded-xl shadow-lg grid grid-cols-4 gap-1.5">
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
                                    ? 'bg-blue-50 border-blue-400 text-blue-800'
                                    : 'border-transparent hover:bg-slate-50 text-slate-600'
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
                                  ? 'border-slate-900 scale-110'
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
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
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

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-mono-tabular">
                Jumlah Subjek: {subjects.length}
              </span>
              <button
                type="button"
                onClick={() => handleAddRows(1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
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
