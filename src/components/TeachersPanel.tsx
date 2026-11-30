import React, { useMemo, useState } from 'react';
import { SubjectMapping, Teacher } from '../types/timetable';
import { CutePanelIcon } from './CuteIcons';
import { getConsumedStandaloneMappingIds } from '../utils/scheduler';
import { Plus, Search, Trash2, Edit2, Check, X } from 'lucide-react';

interface TeachersPanelProps {
  teachers: Teacher[];
  mappings: SubjectMapping[];
  onAddTeacher: (teacher: Omit<Teacher, 'id'>) => void;
  onUpdateTeacher: (teacher: Teacher) => void;
  onDeleteTeacher: (id: string) => void;
}

const AVATAR_COLORS = [
  '#2563EB',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#059669',
  '#DC2626',
  '#4F46E5',
];

function generateTeacherCode(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/\b(BIN|BINTI|BT|A\/L|A\/P|CIKGU|USTAZ|USTAZAH|PN|EN)\b/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'GR';
  if (words.length === 1) return words[0].slice(0, 3);
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('');
}

export const TeachersPanel: React.FC<TeachersPanelProps> = ({
  teachers,
  mappings,
  onAddTeacher,
  onUpdateTeacher,
  onDeleteTeacher,
}) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [maxPeriods, setMaxPeriods] = useState(28);
  const [color, setColor] = useState(AVATAR_COLORS[0]);
  const [search, setSearch] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Teacher | null>(null);

  const consumedIds = useMemo(
    () => getConsumedStandaloneMappingIds(mappings),
    [mappings]
  );

  const getAssignedPeriods = (teacherId: string): number => {
    let total = 0;
    for (const m of mappings) {
      if (consumedIds.has(m.id)) continue;
      for (const ta of m.teacherAssignments) {
        if (ta.teacherId === teacherId) total += ta.periodsPerWeek;
      }
      if (m.isMergedSubject && m.mergedTeacherAssignments) {
        for (const ta of m.mergedTeacherAssignments) {
          if (ta.teacherId === teacherId) total += ta.periodsPerWeek;
        }
      }
    }
    return total;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const finalCode = code.trim().toUpperCase() || generateTeacherCode(name);
    onAddTeacher({
      name: name.trim(),
      code: finalCode,
      maxPeriodsPerWeek: Math.max(1, maxPeriods),
      avatarColor: color,
    });
    setName('');
    setCode('');
    setColor(AVATAR_COLORS[(teachers.length + 1) % AVATAR_COLORS.length]);
  };

  const filtered = teachers.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="guru" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Daftar Guru</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Daftarkan guru beserta kod ringkas dan had masa mengajar seminggu.
            </p>
          </div>
        </div>
        <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
          Jumlah Guru Berdaftar: <strong className="text-slate-900 dark:text-white">{teachers.length}</strong>
        </div>
      </div>

      {/* Add Teacher Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Nama Penuh Guru
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Naimah bt Ali"
            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Kod Guru
          </label>
          <input
            type="text"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Auto / NBA"
            className="w-full px-3 py-2 text-sm font-mono-tabular uppercase border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Had Masa / Minggu
          </label>
          <input
            type="number"
            min={1}
            max={60}
            value={maxPeriods}
            onChange={(e) => setMaxPeriods(Math.max(1, Number(e.target.value) || 28))}
            className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <div className="flex items-center gap-1">
            {AVATAR_COLORS.slice(0, 5).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Pilih warna ${c}`}
                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                  color === c ? 'border-slate-900 scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Guru
          </button>
        </div>
      </form>

      {/* Search + Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau kod guru..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {teachers.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
              <CutePanelIcon kind="guru" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tiada guru didaftarkan lagi
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Masukkan nama guru pada borang di atas untuk mula membina senarai guru sekolah anda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Guru</th>
                  <th className="px-4 py-3">Kod</th>
                  <th className="px-4 py-3 text-right">Masa Dipetakan</th>
                  <th className="px-4 py-3 text-right">Had Mingguan</th>
                  <th className="px-4 py-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((t) => {
                  const isEditing = editingId === t.id && editDraft;
                  const assigned = getAssignedPeriods(t.id);
                  const overLimit = assigned > t.maxPeriodsPerWeek;

                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, name: e.target.value })
                            }
                            className="w-full px-2.5 py-1 text-sm border border-blue-400 rounded focus:outline-none"
                          />
                        ) : (
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-7 h-7 rounded-lg text-white text-xs font-bold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: t.avatarColor }}
                            >
                              {t.code.slice(0, 2)}
                            </span>
                            <span className="font-medium text-slate-900 dark:text-slate-100">{t.name}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={6}
                            value={editDraft.code}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                code: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-20 px-2 py-1 text-xs uppercase border border-blue-400 rounded focus:outline-none"
                          />
                        ) : (
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{t.code}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        <span
                          className={
                            overLimit
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 font-medium'
                          }
                        >
                          {assigned} waktu
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={editDraft.maxPeriodsPerWeek}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                maxPeriodsPerWeek: Math.max(
                                  1,
                                  Number(e.target.value) || 28
                                ),
                              })
                            }
                            className="w-20 px-2 py-1 text-right text-xs border border-blue-400 rounded focus:outline-none"
                          />
                        ) : (
                          <span className="text-slate-600 dark:text-slate-400">{t.maxPeriodsPerWeek} waktu</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editDraft.name.trim()) {
                                    onUpdateTeacher(editDraft);
                                  }
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="p-1.5 text-emerald-700 bg-emerald-50 rounded hover:bg-emerald-100"
                                title="Simpan"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-slate-200"
                                title="Batal"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(t.id);
                                  setEditDraft({ ...t });
                                }}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                                title="Sunting guru"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTeacher(t.id)}
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                                title="Padam guru"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
