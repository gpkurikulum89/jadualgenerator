import React, { useEffect, useState } from 'react';
import {
  CurriculumType,
  SchoolClass,
  SchoolLevel,
  Subject,
  SubjectMapping,
  Teacher,
} from '../types/timetable';
import { CutePanelIcon } from './CuteIcons';
import {
  getConsumedStandaloneMappingIds,
  getMappingTotalClassPeriods,
} from '../utils/scheduler';
import { Plus, Trash2, Edit2, Check, X } from 'lucide-react';

interface ClassesPanelProps {
  schoolLevel: SchoolLevel;
  classes: SchoolClass[];
  teachers: Teacher[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  onAddClasses: (newClasses: Omit<SchoolClass, 'id'>[]) => void;
  onUpdateClass: (cls: SchoolClass) => void;
  onDeleteClass: (id: string) => void;
}

export const ClassesPanel: React.FC<ClassesPanelProps> = ({
  schoolLevel,
  classes,
  teachers,
  subjects,
  mappings,
  onAddClasses,
  onUpdateClass,
  onDeleteClass,
}) => {
  const defaultPrefix: 'Tahun' | 'Tingkatan' =
    schoolLevel === 'rendah' ? 'Tahun' : 'Tingkatan';

  const [namesInput, setNamesInput] = useState('');
  const [levelType, setLevelType] = useState<'Tahun' | 'Tingkatan'>(
    defaultPrefix
  );
  const [levelNumber, setLevelNumber] = useState(1);
  const [defaultCurriculum, setDefaultCurriculum] = useState<CurriculumType>(
    schoolLevel === 'rendah' ? 'KSSR' : 'KSSM'
  );
  const [classTeacherSelection, setClassTeacherSelection] = useState<string>(''); // '' | teacherId | '__CUSTOM__'
  const [customTeacherName, setCustomTeacherName] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<SchoolClass | null>(null);
  const [editTeacherSelection, setEditTeacherSelection] = useState<string>('');

  useEffect(() => {
    if (schoolLevel === 'menengah') {
      setLevelType('Tingkatan');
      setDefaultCurriculum('KSSM');
    } else {
      setLevelType('Tahun');
      setDefaultCurriculum((prev) => (prev === 'KSSM' ? 'KSSR' : prev));
    }
  }, [schoolLevel]);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const allowedCurriculums: CurriculumType[] =
    schoolLevel === 'rendah' ? ['KP27', 'KSSR'] : ['KSSM'];

  const consumedIds = getConsumedStandaloneMappingIds(mappings);

  const getClassPeriods = (classId: string): number => {
    return mappings
      .filter((m) => m.classId === classId && !consumedIds.has(m.id))
      .reduce(
        (acc, m) =>
          acc + getMappingTotalClassPeriods(m, subjectMap.get(m.subjectId)),
        0
      );
  };

  const resolveClassTeacherName = (cls: SchoolClass): string => {
    if (cls.classTeacherName?.trim()) {
      return cls.classTeacherName.trim();
    }
    if (cls.classTeacherId) {
      const t = teacherMap.get(cls.classTeacherId);
      if (t) return t.name;
    }
    return '';
  };

  const handleLevelComboChange = (
    val: string,
    onSet: (type: 'Tahun' | 'Tingkatan', num: number) => void
  ) => {
    const [tStr, nStr] = val.split(':');
    const nextType: 'Tahun' | 'Tingkatan' =
      tStr === 'Tingkatan' ? 'Tingkatan' : 'Tahun';
    const nextNum = Math.max(1, Math.min(6, Number(nStr) || 1));
    onSet(nextType, nextNum);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = namesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const classTeacherId =
      classTeacherSelection && classTeacherSelection !== '__CUSTOM__'
        ? classTeacherSelection
        : undefined;
    const classTeacherName =
      classTeacherSelection === '__CUSTOM__'
        ? customTeacherName.trim() || undefined
        : classTeacherId
        ? teacherMap.get(classTeacherId)?.name
        : undefined;

    onAddClasses(
      parts.map((clsName) => ({
        name: clsName,
        levelNumber,
        levelType,
        defaultCurriculum,
        classTeacherId,
        classTeacherName,
      }))
    );
    setNamesInput('');
    setClassTeacherSelection('');
    setCustomTeacherName('');
  };

  const startEdit = (cls: SchoolClass) => {
    setEditingId(cls.id);
    setEditDraft({
      ...cls,
      levelType: cls.levelType || defaultPrefix,
    });
    if (cls.classTeacherId && teacherMap.has(cls.classTeacherId)) {
      setEditTeacherSelection(cls.classTeacherId);
    } else if (cls.classTeacherName?.trim()) {
      setEditTeacherSelection('__CUSTOM__');
    } else {
      setEditTeacherSelection('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="kelas" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Daftar Kelas
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Daftarkan kelas mengikut Tahun 1–6 atau Tingkatan 1–6, aliran{' '}
              {schoolLevel === 'rendah' ? 'KP27 / KSSR' : 'KSSM'} serta rekod Guru Kelas untuk cetakan PDF.
            </p>
          </div>
        </div>
        <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
          Jumlah Kelas Berdaftar:{' '}
          <strong className="text-slate-900 dark:text-white">{classes.length}</strong>
        </div>
      </div>

      {/* Add Class Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Nama Kelas (pisah koma untuk banyak)
          </label>
          <input
            type="text"
            required
            value={namesInput}
            onChange={(e) => setNamesInput(e.target.value)}
            placeholder={
              schoolLevel === 'rendah'
                ? 'Contoh: 1 Bestari, 1 Cerdik'
                : 'Contoh: 1 Arif, 1 Bestari'
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Tahun / Tingkatan
          </label>
          <select
            value={`${levelType}:${levelNumber}`}
            onChange={(e) =>
              handleLevelComboChange(e.target.value, (t, n) => {
                setLevelType(t);
                setLevelNumber(n);
              })
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <optgroup label="Tahun (1 – 6)">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={`Tahun:${n}`} value={`Tahun:${n}`}>
                  Tahun {n}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tingkatan (1 – 6)">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={`Tingkatan:${n}`} value={`Tingkatan:${n}`}>
                  Tingkatan {n}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Aliran Kurikulum
          </label>
          <select
            value={defaultCurriculum}
            onChange={(e) =>
              setDefaultCurriculum(e.target.value as CurriculumType)
            }
            className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {allowedCurriculums.map((curr) => (
              <option key={curr} value={curr}>
                {curr}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Nama Guru Kelas (Pilihan)
          </label>
          <select
            value={classTeacherSelection}
            onChange={(e) => setClassTeacherSelection(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">-- Tiada / Pilih Guru --</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.code})
              </option>
            ))}
            <option value="__CUSTOM__">Tulis nama guru secara manual...</option>
          </select>
          {classTeacherSelection === '__CUSTOM__' && (
            <input
              type="text"
              value={customTeacherName}
              onChange={(e) => setCustomTeacherName(e.target.value)}
              placeholder="Contoh: CIKGU ALIMAH BINTI MOHAMAD"
              className="mt-1.5 w-full px-3 py-1.5 text-xs border border-blue-300 dark:border-blue-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {classes.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
              <CutePanelIcon kind="kelas" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tiada kelas didaftarkan lagi
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Tambah kelas pertama anda di atas. Kelas yang didaftarkan di sini akan muncul dalam pilihan Pemetaan Jadual dan penapis salinan kelas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Nama Kelas</th>
                  <th className="px-4 py-3">Tahap</th>
                  <th className="px-4 py-3">Aliran Kurikulum</th>
                  <th className="px-4 py-3">Guru Kelas</th>
                  <th className="px-4 py-3 text-right">Masa Dipetakan</th>
                  <th className="px-4 py-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {classes.map((cls) => {
                  const isEditing = editingId === cls.id && editDraft;
                  const mappedPeriods = getClassPeriods(cls.id);
                  const displayLevelType = cls.levelType || defaultPrefix;
                  const guruKelasDisplay = resolveClassTeacherName(cls);

                  const editCurriculumOptions = isEditing
                    ? Array.from(
                        new Set([...allowedCurriculums, editDraft.defaultCurriculum])
                      )
                    : allowedCurriculums;

                  return (
                    <tr
                      key={cls.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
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
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {isEditing ? (
                          <select
                            value={`${editDraft.levelType || defaultPrefix}:${editDraft.levelNumber}`}
                            onChange={(e) =>
                              handleLevelComboChange(e.target.value, (t, n) =>
                                setEditDraft({
                                  ...editDraft,
                                  levelType: t,
                                  levelNumber: n,
                                })
                              )
                            }
                            className="px-2 py-1 text-xs border border-blue-400 rounded"
                          >
                            <optgroup label="Tahun (1 – 6)">
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option key={`Tahun:${n}`} value={`Tahun:${n}`}>
                                  Tahun {n}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Tingkatan (1 – 6)">
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option
                                  key={`Tingkatan:${n}`}
                                  value={`Tingkatan:${n}`}
                                >
                                  Tingkatan {n}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        ) : (
                          `${displayLevelType} ${cls.levelNumber}`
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
                            {editCurriculumOptions.map((curr) => (
                              <option key={curr} value={curr}>
                                {curr}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              cls.defaultCurriculum === 'KP27'
                                ? 'text-indigo-700 dark:text-indigo-400'
                                : cls.defaultCurriculum === 'KSSR'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }`}
                          >
                            {cls.defaultCurriculum}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <div className="space-y-1 max-w-xs">
                            <select
                              value={editTeacherSelection}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditTeacherSelection(val);
                                if (val === '') {
                                  setEditDraft({
                                    ...editDraft,
                                    classTeacherId: undefined,
                                    classTeacherName: undefined,
                                  });
                                } else if (val === '__CUSTOM__') {
                                  setEditDraft({
                                    ...editDraft,
                                    classTeacherId: undefined,
                                  });
                                } else {
                                  const t = teacherMap.get(val);
                                  setEditDraft({
                                    ...editDraft,
                                    classTeacherId: val,
                                    classTeacherName: t?.name,
                                  });
                                }
                              }}
                              className="w-full px-2 py-1 text-xs border border-blue-400 rounded"
                            >
                              <option value="">-- Tiada --</option>
                              {teachers.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({t.code})
                                </option>
                              ))}
                              <option value="__CUSTOM__">
                                Tulis nama manual...
                              </option>
                            </select>
                            {editTeacherSelection === '__CUSTOM__' && (
                              <input
                                type="text"
                                value={editDraft.classTeacherName ?? ''}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    classTeacherId: undefined,
                                    classTeacherName: e.target.value,
                                  })
                                }
                                placeholder="Nama Guru Kelas"
                                className="w-full px-2 py-1 text-xs border border-blue-300 rounded focus:outline-none"
                              />
                            )}
                          </div>
                        ) : guruKelasDisplay ? (
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {guruKelasDisplay}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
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
                                    onUpdateClass({
                                      ...editDraft,
                                      classTeacherName:
                                        editDraft.classTeacherName?.trim() ||
                                        undefined,
                                    });
                                  }
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="p-1.5 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded hover:bg-emerald-100"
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
                                className="p-1.5 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded hover:bg-slate-200"
                                title="Batal"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(cls)}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded"
                                title="Sunting kelas"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteClass(cls.id)}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded"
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
