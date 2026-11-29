import React, { useState } from 'react';
import {
  CurriculumType,
  SchoolClass,
  SchoolLevel,
  Subject,
  SubjectMapping,
} from '../types/timetable';
import { CutePanelIcon } from './CuteIcons';
import { getMappingTotalClassPeriods } from '../utils/scheduler';
import { Plus, Trash2, Edit2, Check, X } from 'lucide-react';

interface ClassesPanelProps {
  schoolLevel: SchoolLevel;
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  onAddClasses: (newClasses: Omit<SchoolClass, 'id'>[]) => void;
  onUpdateClass: (cls: SchoolClass) => void;
  onDeleteClass: (id: string) => void;
}

export const ClassesPanel: React.FC<ClassesPanelProps> = ({
  schoolLevel,
  classes,
  subjects,
  mappings,
  onAddClasses,
  onUpdateClass,
  onDeleteClass,
}) => {
  const [namesInput, setNamesInput] = useState('');
  const [levelNumber, setLevelNumber] = useState(1);
  const [defaultCurriculum, setDefaultCurriculum] = useState<CurriculumType>(
    schoolLevel === 'rendah' ? 'KSSR' : 'KSSM'
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<SchoolClass | null>(null);

  const levelPrefix = schoolLevel === 'rendah' ? 'Tahun' : 'Tingkatan';
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const getClassPeriods = (classId: string): number => {
    return mappings
      .filter((m) => m.classId === classId)
      .reduce(
        (acc, m) =>
          acc + getMappingTotalClassPeriods(m, subjectMap.get(m.subjectId)),
        0
      );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = namesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    onAddClasses(
      parts.map((clsName) => ({
        name: clsName,
        levelNumber,
        defaultCurriculum,
      }))
    );
    setNamesInput('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="kelas" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900">Daftar Kelas</h2>
            <p className="text-sm text-slate-500">
              Daftarkan kelas mengikut {levelPrefix.toLowerCase()} serta aliran kurikulum lalai (KP27, KSSR, atau KSSM).
            </p>
          </div>
        </div>
        <div className="text-xs font-mono-tabular text-slate-600">
          Jumlah Kelas Berdaftar: <strong className="text-slate-900">{classes.length}</strong>
        </div>
      </div>

      {/* Add Class Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Kelas (boleh pisahkan dengan koma untuk daftar banyak)
          </label>
          <input
            type="text"
            required
            value={namesInput}
            onChange={(e) => setNamesInput(e.target.value)}
            placeholder="Contoh: 1 Bestari, 1 Cerdik, 1 Amanah"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {levelPrefix}
          </label>
          <select
            value={levelNumber}
            onChange={(e) => setLevelNumber(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {levelPrefix} {n}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Aliran Kurikulum
          </label>
          <select
            value={defaultCurriculum}
            onChange={(e) =>
              setDefaultCurriculum(e.target.value as CurriculumType)
            }
            className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="KP27">KP27</option>
            <option value="KSSR">KSSR</option>
            <option value="KSSM">KSSM</option>
          </select>
        </div>

        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Kelas
          </button>
        </div>
      </form>

      {/* Registered Classes Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {classes.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-3">
              <CutePanelIcon kind="kelas" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tiada kelas didaftarkan lagi
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Tambah kelas pertama anda di atas. Kelas yang didaftarkan di sini akan muncul dalam pilihan Pemetaan Jadual dan penapis salinan kelas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nama Kelas</th>
                  <th className="px-4 py-3">Tahap</th>
                  <th className="px-4 py-3">Aliran Kurikulum</th>
                  <th className="px-4 py-3 text-right">Masa Dipetakan</th>
                  <th className="px-4 py-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {classes.map((cls) => {
                  const isEditing = editingId === cls.id && editDraft;
                  const mappedPeriods = getClassPeriods(cls.id);

                  return (
                    <tr key={cls.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, name: e.target.value })
                            }
                            className="w-full max-w-xs px-2.5 py-1 text-sm border border-blue-400 rounded focus:outline-none"
                          />
                        ) : (
                          cls.name
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {isEditing ? (
                          <select
                            value={editDraft.levelNumber}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                levelNumber: Number(e.target.value),
                              })
                            }
                            className="px-2 py-1 text-xs border border-blue-400 rounded"
                          >
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <option key={n} value={n}>
                                {levelPrefix} {n}
                              </option>
                            ))}
                          </select>
                        ) : (
                          `${levelPrefix} ${cls.levelNumber}`
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <select
                            value={editDraft.defaultCurriculum}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                defaultCurriculum: e.target.value as CurriculumType,
                              })
                            }
                            className="px-2 py-1 text-xs font-semibold border border-blue-400 rounded"
                          >
                            <option value="KP27">KP27</option>
                            <option value="KSSR">KSSR</option>
                            <option value="KSSM">KSSM</option>
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              cls.defaultCurriculum === 'KP27'
                                ? 'text-indigo-700'
                                : cls.defaultCurriculum === 'KSSR'
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {cls.defaultCurriculum}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">
                        {mappedPeriods} waktu
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editDraft.name.trim()) {
                                    onUpdateClass(editDraft);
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
                                  setEditingId(cls.id);
                                  setEditDraft({ ...cls });
                                }}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                                title="Sunting kelas"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteClass(cls.id)}
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                                title="Padam kelas"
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
