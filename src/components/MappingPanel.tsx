import React, { useEffect, useState } from 'react';
import {
  CurriculumType,
  SchoolClass,
  SchoolLevel,
  Subject,
  SubjectMapping,
  Teacher,
} from '../types/timetable';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import {
  getEffectiveMultiTeacherMode,
  getMappingTotalClassPeriods,
  getMergedParentByClassAndSubject,
  isSpecialRotatingSubject,
} from '../utils/scheduler';
import {
  Plus,
  Copy,
  Trash2,
  Users,
  Search,
  X,
  Check,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

interface MappingPanelProps {
  schoolLevel: SchoolLevel;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  onAddMapping: (mapping: Omit<SubjectMapping, 'id'>) => void;
  onUpdateMapping: (mapping: SubjectMapping) => void;
  onDeleteMapping: (id: string) => void;
  onCopyMappingsToClasses: (
    sourceClassId: string,
    targetClassIds: string[],
    replaceExisting: boolean
  ) => void;
}

function subjectMatchesCurriculum(
  subj: Subject,
  curriculum: CurriculumType
): boolean {
  if (!subj.curriculumTag) return true;
  if (curriculum === 'KP27') return subj.curriculumTag === 'KP27';
  return subj.curriculumTag === 'KSSR_KSSM';
}

export const MappingPanel: React.FC<MappingPanelProps> = ({
  schoolLevel,
  teachers,
  classes,
  subjects,
  mappings,
  onAddMapping,
  onUpdateMapping,
  onDeleteMapping,
  onCopyMappingsToClasses,
}) => {
  const [filterClassId, setFilterClassId] = useState<string>('ALL');
  const [filterCurriculum, setFilterCurriculum] = useState<string>(
    schoolLevel === 'menengah' ? 'KSSM' : 'ALL'
  );

  // Copy modal state
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copySourceClassId, setCopySourceClassId] = useState<string>('');
  const [copyTargetIds, setCopyTargetIds] = useState<string[]>([]);
  const [copySearch, setCopySearch] = useState('');
  const [copyCurriculumFilter, setCopyCurriculumFilter] = useState<string>('ALL');
  const [replaceExisting, setReplaceExisting] = useState(false);

  useEffect(() => {
    if (schoolLevel === 'menengah') {
      setFilterCurriculum('KSSM');
      setCopyCurriculumFilter((prev) => (prev === 'KP27' || prev === 'KSSR' ? 'KSSM' : prev));
    } else {
      setFilterCurriculum((prev) => (prev === 'KSSM' ? 'ALL' : prev));
      setCopyCurriculumFilter((prev) => (prev === 'KSSM' ? 'ALL' : prev));
    }
  }, [schoolLevel]);

  const validSubjects = subjects.filter((s) => s.name.trim() !== '');
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, c]));

  const canCreateMapping =
    validSubjects.length > 0 && classes.length > 0 && teachers.length > 0;

  const getMatchingSubjectsForCurriculum = (curr: CurriculumType): Subject[] => {
    const matched = validSubjects.filter((s) => subjectMatchesCurriculum(s, curr));
    return matched.length > 0 ? matched : validSubjects;
  };

  const handleAddRow = () => {
    if (!canCreateMapping) return;
    const defaultClass =
      filterClassId !== 'ALL'
        ? classMap.get(filterClassId) ?? classes[0]
        : classes[0];
    const targetCurriculum: CurriculumType =
      schoolLevel === 'menengah'
        ? 'KSSM'
        : defaultClass.defaultCurriculum === 'KSSM'
        ? 'KSSR'
        : defaultClass.defaultCurriculum;
    const matchingSubjects = getMatchingSubjectsForCurriculum(targetCurriculum);
    const defaultSubject = matchingSubjects[0] ?? validSubjects[0];
    const defaultTeacher = teachers[0];

    onAddMapping({
      subjectId: defaultSubject.id,
      classId: defaultClass.id,
      curriculum: targetCurriculum,
      teacherAssignments: [
        {
          teacherId: defaultTeacher.id,
          periodsPerWeek: 3,
        },
      ],
      preferDoublePeriod: targetCurriculum === 'KP27',
      preferredBlockSize: targetCurriculum === 'KP27' ? 2 : 1,
    });
  };

  const openCopyDialog = () => {
    const initialSource =
      filterClassId !== 'ALL'
        ? filterClassId
        : classes.find((c) => mappings.some((m) => m.classId === c.id))?.id ??
          classes[0]?.id ??
          '';
    setCopySourceClassId(initialSource);
    setCopyTargetIds([]);
    setCopySearch('');
    setCopyCurriculumFilter(schoolLevel === 'menengah' ? 'KSSM' : 'ALL');
    setShowCopyModal(true);
  };

  const mergedParentMap = getMergedParentByClassAndSubject(mappings);

  const filteredMappings = mappings.filter((m) => {
    if (filterClassId !== 'ALL' && m.classId !== filterClassId) return false;
    if (filterCurriculum !== 'ALL' && m.curriculum !== filterCurriculum)
      return false;
    return true;
  });

  const handleAddCoTeacher = (mapping: SubjectMapping) => {
    const usedIds = new Set(mapping.teacherAssignments.map((t) => t.teacherId));
    const nextTeacher = teachers.find((t) => !usedIds.has(t.id)) ?? teachers[0];
    if (!nextTeacher) return;
    const basePeriods = mapping.teacherAssignments[0]?.periodsPerWeek ?? 1;
    const nextAssignments = [
      ...mapping.teacherAssignments,
      { teacherId: nextTeacher.id, periodsPerWeek: basePeriods },
    ];
    const subj = subjectMap.get(mapping.subjectId);
    const nextMode =
      mapping.multiTeacherMode ??
      (isSpecialRotatingSubject(subj) || nextAssignments.length >= 3
        ? 'agihan'
        : 'co_teaching');

    onUpdateMapping({
      ...mapping,
      teacherAssignments: nextAssignments,
      multiTeacherMode: nextMode,
    });
  };

  const handleRemoveTeacherSlot = (mapping: SubjectMapping, index: number) => {
    if (mapping.teacherAssignments.length <= 1) return;
    const next = mapping.teacherAssignments.filter((_, i) => i !== index);
    onUpdateMapping({ ...mapping, teacherAssignments: next });
  };

  const handleTeacherChange = (
    mapping: SubjectMapping,
    index: number,
    teacherId: string
  ) => {
    const next = mapping.teacherAssignments.map((ta, i) =>
      i === index ? { ...ta, teacherId } : ta
    );
    onUpdateMapping({ ...mapping, teacherAssignments: next });
  };

  const handlePeriodsChange = (
    mapping: SubjectMapping,
    index: number,
    periods: number
  ) => {
    const safePeriods = Number.isFinite(periods)
      ? Math.max(0.5, Math.min(40, Math.round(periods * 2) / 2))
      : 0.5;
    const next = mapping.teacherAssignments.map((ta, i) =>
      i === index ? { ...ta, periodsPerWeek: safePeriods } : ta
    );
    onUpdateMapping({ ...mapping, teacherAssignments: next });
  };

  const handleAddMergedTeacher = (mapping: SubjectMapping) => {
    const current = mapping.mergedTeacherAssignments ?? [];
    const usedIds = new Set([
      ...mapping.teacherAssignments.map((t) => t.teacherId),
      ...current.map((t) => t.teacherId),
    ]);
    const nextTeacher = teachers.find((t) => !usedIds.has(t.id)) ?? teachers[0];
    if (!nextTeacher) return;
    const basePeriods =
      current[0]?.periodsPerWeek ??
      mapping.teacherAssignments[0]?.periodsPerWeek ??
      3;
    onUpdateMapping({
      ...mapping,
      mergedTeacherAssignments: [
        ...current,
        { teacherId: nextTeacher.id, periodsPerWeek: basePeriods },
      ],
    });
  };

  const handleRemoveMergedTeacher = (mapping: SubjectMapping, index: number) => {
    const current = mapping.mergedTeacherAssignments ?? [];
    if (current.length <= 1) return;
    onUpdateMapping({
      ...mapping,
      mergedTeacherAssignments: current.filter((_, i) => i !== index),
    });
  };

  const handleMergedTeacherChange = (
    mapping: SubjectMapping,
    index: number,
    teacherId: string
  ) => {
    const current = mapping.mergedTeacherAssignments ?? [];
    onUpdateMapping({
      ...mapping,
      mergedTeacherAssignments: current.map((ta, i) =>
        i === index ? { ...ta, teacherId } : ta
      ),
    });
  };

  const handleMergedPeriodsChange = (
    mapping: SubjectMapping,
    index: number,
    periods: number
  ) => {
    const safePeriods = Number.isFinite(periods)
      ? Math.max(0.5, Math.min(40, Math.round(periods * 2) / 2))
      : 0.5;
    const current = mapping.mergedTeacherAssignments ?? [];
    onUpdateMapping({
      ...mapping,
      mergedTeacherAssignments: current.map((ta, i) =>
        i === index ? { ...ta, periodsPerWeek: safePeriods } : ta
      ),
    });
  };

  const availableCopyTargets = classes.filter((c) => {
    if (c.id === copySourceClassId) return false;
    if (
      copyCurriculumFilter !== 'ALL' &&
      c.defaultCurriculum !== copyCurriculumFilter
    ) {
      return false;
    }
    if (
      copySearch.trim() &&
      !c.name.toLowerCase().includes(copySearch.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const sourceMappingCount = mappings.filter(
    (m) => m.classId === copySourceClassId
  ).length;

  const filterButtons: readonly ('ALL' | CurriculumType)[] =
    schoolLevel === 'rendah' ? ['ALL', 'KP27', 'KSSR'] : ['ALL', 'KSSM'];
  const rowCurriculumButtons: CurriculumType[] =
    schoolLevel === 'rendah' ? ['KP27', 'KSSR'] : ['KSSM'];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="pemetaan" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              PEMETAAN JADUAL
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Padankan subjek menepati tagging aliran (
              {schoolLevel === 'rendah' ? 'KP27 / KSSR' : 'KSSM'}), guru dan kelas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!canCreateMapping}
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah subjek
          </button>

          <button
            type="button"
            disabled={classes.length < 2 || mappings.length === 0}
            onClick={openCopyDialog}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            Salin pemetaan ke kelas lain
          </button>
        </div>
      </div>

      {/* Prerequisite Warning */}
      {!canCreateMapping && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900 dark:text-amber-200">
            <p className="font-semibold">
              Lengkapkan pendaftaran asas sebelum memulakan pemetaan:
            </p>
            <ul className="mt-1 text-xs text-amber-800 dark:text-amber-300 space-y-0.5 list-disc list-inside">
              {teachers.length === 0 && (
                <li>Daftar sekurang-kurangnya 1 orang guru di panel Daftar Guru.</li>
              )}
              {classes.length === 0 && (
                <li>Daftar sekurang-kurangnya 1 buah kelas di panel Daftar Kelas.</li>
              )}
              {validSubjects.length === 0 && (
                <li>
                  Isi sekurang-kurangnya 1 subjek (dengan nama) di panel Daftar Subjek.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      {classes.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tapis Kelas:
              </label>
              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="ALL">Semua Kelas ({classes.length})</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.defaultCurriculum})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {filterButtons.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setFilterCurriculum(curr)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    filterCurriculum === curr
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {curr === 'ALL' ? 'Semua Aliran' : curr}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            Menunjukkan {filteredMappings.length} daripada {mappings.length} pemetaan
          </div>
        </div>
      )}

      {/* Main 3-Column Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        {filteredMappings.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
              <CutePanelIcon kind="pemetaan" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tiada pemetaan jadual lagi
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Klik butang <strong>Tambah subjek</strong> di atas untuk memadankan subjek yang menepati tagging aliran ({schoolLevel === 'rendah' ? 'KP27 / KSSR' : 'KSSM'}), guru, jumlah masa mengajar dan kelas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-blue-700 text-white text-xs font-bold tracking-wide">
                  <th className="px-4 py-3.5 border-r border-blue-600 min-w-[240px]">
                    TAGGING SUBJEK
                  </th>
                  <th className="px-4 py-3.5 border-r border-blue-600 min-w-[330px]">
                    TAGGING GURU
                  </th>
                  <th className="px-4 py-3.5 min-w-[270px]">TAGGING KELAS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredMappings.map((m) => {
                  const subj = subjectMap.get(m.subjectId);
                  const isMerged = Boolean(m.isMergedSubject);
                  const mergedSubj = m.mergedSubjectId
                    ? subjectMap.get(m.mergedSubjectId)
                    : undefined;
                  const blockSize: 1 | 2 | 3 =
                    m.preferredBlockSize ?? (m.preferDoublePeriod ? 2 : 1);
                  const hasMultipleTeachers = m.teacherAssignments.length >= 2;
                  const effectiveMode = getEffectiveMultiTeacherMode(m, subj);
                  const isCoTeaching =
                    !isMerged &&
                    hasMultipleTeachers &&
                    effectiveMode === 'co_teaching';
                  const isAgihan =
                    !isMerged &&
                    hasMultipleTeachers &&
                    effectiveMode === 'agihan';
                  const totalPeriods = getMappingTotalClassPeriods(m, subj);

                  const taggedSubjects = validSubjects.filter((s) =>
                    subjectMatchesCurriculum(s, m.curriculum)
                  );
                  const currentIsInList = taggedSubjects.some(
                    (s) => s.id === m.subjectId
                  );
                  const subjectOptions = currentIsInList
                    ? taggedSubjects
                    : subj
                    ? [subj, ...taggedSubjects]
                    : taggedSubjects;

                  const mergeCandidateSubjects = validSubjects.filter(
                    (s) => s.id !== m.subjectId
                  );
                  const mergeOptions =
                    mergeCandidateSubjects.length > 0
                      ? mergeCandidateSubjects
                      : validSubjects;
                  const mergedAssignments = m.mergedTeacherAssignments ?? [];
                  const consumedByParent = !isMerged
                    ? mergedParentMap.get(`${m.classId}__${m.subjectId}`)
                    : undefined;
                  const consumedParentSubj = consumedByParent
                    ? subjectMap.get(consumedByParent.subjectId)
                    : undefined;

                  return (
                    <tr
                      key={m.id}
                      className={`align-top transition-colors ${
                        isCoTeaching || isMerged
                          ? 'co-teaching-slash-row'
                          : isAgihan
                          ? 'bg-teal-50/35 dark:bg-teal-950/25 hover:bg-teal-50/60 dark:hover:bg-teal-950/40'
                          : 'bg-slate-50/40 dark:bg-slate-900/50 hover:bg-blue-50/25 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {/* COLUMN 1: TAGGING SUBJEK */}
                      <td className="px-4 py-3.5 border-r border-slate-200 dark:border-slate-800">
                        <div className="space-y-2.5">
                          <div>
                            {isMerged && (
                              <span className="block text-[10px] font-bold text-sky-800 dark:text-sky-300 mb-1">
                                Subjek 1 (Atas Kiri)
                              </span>
                            )}
                            <div className="flex items-center gap-2">
                              {subj && (
                                <CuteSubjectIcon
                                  iconKey={subj.iconKey}
                                  color={subj.color}
                                  size={22}
                                />
                              )}
                              <select
                                value={m.subjectId}
                                onChange={(e) => {
                                  const nextSubj = subjectMap.get(
                                    e.target.value
                                  );
                                  const fallbackMerge =
                                    m.mergedSubjectId === e.target.value
                                      ? validSubjects.find(
                                          (s) => s.id !== e.target.value
                                        )?.id ?? ''
                                      : m.mergedSubjectId;
                                  onUpdateMapping({
                                    ...m,
                                    subjectId: e.target.value,
                                    mergedSubjectId: fallbackMerge,
                                    multiTeacherMode:
                                      m.teacherAssignments.length >= 2 &&
                                      isSpecialRotatingSubject(nextSubj)
                                        ? 'agihan'
                                        : m.multiTeacherMode,
                                  });
                                }}
                                className="flex-1 min-w-0 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                              >
                                {subjectOptions.map((s) => {
                                  const matches = subjectMatchesCurriculum(
                                    s,
                                    m.curriculum
                                  );
                                  const tagBadge =
                                    s.curriculumTag === 'KP27'
                                      ? 'KP27'
                                      : s.curriculumTag === 'KSSR_KSSM'
                                      ? schoolLevel === 'rendah'
                                        ? 'KSSR'
                                        : 'KSSM'
                                      : '';
                                  return (
                                    <option key={s.id} value={s.id}>
                                      {!matches ? '[Lain Aliran] ' : ''}
                                      {s.name} {s.code ? `(${s.code})` : ''}
                                      {tagBadge ? ` · ${tagBadge}` : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-500 dark:text-slate-400">
                              Menapis subjek aliran{' '}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {m.curriculum}
                              </strong>
                            </span>
                            {subj &&
                              !subjectMatchesCurriculum(subj, m.curriculum) && (
                                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                  Tidak sepadan tagging
                                </span>
                              )}
                          </div>

                          {/* Merge Subjek Checkbox & Picker */}
                          {consumedByParent ? (
                            <div className="p-2 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[11px] leading-snug text-indigo-900 dark:text-indigo-200">
                              Digabungkan (Merge) bersama{' '}
                              <strong>
                                {consumedParentSubj?.name ||
                                  consumedParentSubj?.code ||
                                  'subjek lain'}
                              </strong>
                              . Guru & masa mengikut slot merge (tidak dijana
                              sebagai slot individu berasingan).
                            </div>
                          ) : (
                            <div className="space-y-2 pt-0.5">
                              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isMerged}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  if (checked) {
                                    const otherSubj =
                                      mergeOptions.find(
                                        (s) => s.id !== m.subjectId
                                      ) ?? mergeOptions[0];
                                    const targetMergedId =
                                      m.mergedSubjectId &&
                                      m.mergedSubjectId !== m.subjectId
                                        ? m.mergedSubjectId
                                        : otherSubj?.id ?? '';
                                    const existingOther = mappings.find(
                                      (x) =>
                                        x.id !== m.id &&
                                        x.classId === m.classId &&
                                        x.subjectId === targetMergedId &&
                                        x.teacherAssignments.some(
                                          (ta) =>
                                            ta.teacherId && ta.periodsPerWeek > 0
                                        )
                                    );
                                    const basePeriods =
                                      m.teacherAssignments[0]?.periodsPerWeek ??
                                      3;
                                    const nextMergedTeacher =
                                      teachers.find(
                                        (t) =>
                                          !m.teacherAssignments.some(
                                            (ta) => ta.teacherId === t.id
                                          )
                                      ) ?? teachers[0];
                                    onUpdateMapping({
                                      ...m,
                                      isMergedSubject: true,
                                      mergedSubjectId: targetMergedId,
                                      mergedTeacherAssignments:
                                        mergedAssignments.length > 0
                                          ? mergedAssignments
                                          : existingOther
                                          ? existingOther.teacherAssignments.map(
                                              (ta) => ({ ...ta })
                                            )
                                          : nextMergedTeacher
                                          ? [
                                              {
                                                teacherId: nextMergedTeacher.id,
                                                periodsPerWeek: basePeriods,
                                              },
                                            ]
                                          : [],
                                    });
                                  } else {
                                    onUpdateMapping({
                                      ...m,
                                      isMergedSubject: false,
                                    });
                                  }
                                }}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                              />
                              <span>Merge dengan subjek lain</span>
                            </label>

                            {isMerged && (
                              <div className="p-2.5 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-indigo-200 dark:border-indigo-800 space-y-1.5">
                                <span className="block text-[10px] font-bold text-indigo-800 dark:text-indigo-300">
                                  Subjek 2 (Merge · Bawah Kanan)
                                </span>
                                <div className="flex items-center gap-2">
                                  {mergedSubj && (
                                    <CuteSubjectIcon
                                      iconKey={mergedSubj.iconKey}
                                      color={mergedSubj.color}
                                      size={20}
                                    />
                                  )}
                                  <select
                                    value={m.mergedSubjectId ?? ''}
                                    onChange={(e) => {
                                      const nextSubjId = e.target.value;
                                      const existingOther = mappings.find(
                                        (x) =>
                                          x.id !== m.id &&
                                          x.classId === m.classId &&
                                          x.subjectId === nextSubjId &&
                                          x.teacherAssignments.some(
                                            (ta) =>
                                              ta.teacherId &&
                                              ta.periodsPerWeek > 0
                                          )
                                      );
                                      onUpdateMapping({
                                        ...m,
                                        mergedSubjectId: nextSubjId,
                                        ...(existingOther
                                          ? {
                                              mergedTeacherAssignments:
                                                existingOther.teacherAssignments.map(
                                                  (ta) => ({ ...ta })
                                                ),
                                            }
                                          : {}),
                                      });
                                    }}
                                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-indigo-300 dark:border-indigo-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                                  >
                                    {mergeOptions.map((s) => {
                                      const tagBadge =
                                        s.curriculumTag === 'KP27'
                                          ? 'KP27'
                                          : s.curriculumTag === 'KSSR_KSSM'
                                          ? schoolLevel === 'rendah'
                                            ? 'KSSR'
                                            : 'KSSM'
                                          : '';
                                      return (
                                        <option key={s.id} value={s.id}>
                                          {s.name} {s.code ? `(${s.code})` : ''}
                                          {tagBadge ? ` · ${tagBadge}` : ''}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>
                              </div>
                            )}
                          </div>
                          )}

                          {/* Utamakan Blok Masa (1 / 2 / 3) */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={blockSize >= 2}
                                onChange={(e) => {
                                  const nextSize: 1 | 2 | 3 = e.target.checked
                                    ? blockSize >= 2
                                      ? blockSize
                                      : 2
                                    : 1;
                                  onUpdateMapping({
                                    ...m,
                                    preferredBlockSize: nextSize,
                                    preferDoublePeriod: nextSize >= 2,
                                  });
                                }}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                              />
                              <span>Utamakan blok</span>
                            </label>
                            <div
                              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              role="group"
                              aria-label="Pilih saiz blok masa berturutan"
                            >
                              {([1, 2, 3] as const).map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() =>
                                    onUpdateMapping({
                                      ...m,
                                      preferredBlockSize: sz,
                                      preferDoublePeriod: sz >= 2,
                                    })
                                  }
                                  className={`px-2 py-0.5 text-[11px] font-bold font-mono-tabular rounded-md transition-colors ${
                                    blockSize === sz
                                      ? 'bg-blue-600 text-white shadow-xs'
                                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {sz}
                                </button>
                              ))}
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              masa berturutan
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* COLUMN 2: TAGGING GURU */}
                      <td
                        className={`px-4 py-3.5 border-r border-slate-200 dark:border-slate-800 ${
                          isCoTeaching || isMerged
                            ? 'co-teaching-slash-cell'
                            : ''
                        }`}
                      >
                        {isMerged ? (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                              <span className="text-indigo-800 dark:text-indigo-200">
                                Merge 2 Subjek (Diagonal)
                              </span>
                              <span className="font-mono-tabular inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                                <Users className="w-3.5 h-3.5" />
                                {totalPeriods} waktu kelas
                              </span>
                            </div>

                            {/* Guru Subjek 1 */}
                            <div className="p-2.5 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-sky-200 dark:border-sky-800 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-sky-800 dark:text-sky-300 truncate">
                                  Guru Subjek 1:{' '}
                                  {subj?.code || subj?.name || 'Subjek 1'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddCoTeacher(m)}
                                  className="text-[10.5px] font-semibold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap"
                                >
                                  + Guru
                                </button>
                              </div>
                              {m.teacherAssignments.map((ta, tIdx) => (
                                <div
                                  key={tIdx}
                                  className="flex items-center gap-2"
                                >
                                  <select
                                    value={ta.teacherId}
                                    onChange={(e) =>
                                      handleTeacherChange(
                                        m,
                                        tIdx,
                                        e.target.value
                                      )
                                    }
                                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                                  >
                                    {teachers.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.name} ({t.code})
                                      </option>
                                    ))}
                                  </select>
                                  <div className="w-20 shrink-0 relative">
                                    <input
                                      type="number"
                                      min={0.5}
                                      max={40}
                                      step={0.5}
                                      value={ta.periodsPerWeek}
                                      onChange={(e) =>
                                        handlePeriodsChange(
                                          m,
                                          tIdx,
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-full px-2 py-1.5 pr-7 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                                    />
                                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9.5px] text-slate-400 pointer-events-none">
                                      wkt
                                    </span>
                                  </div>
                                  {m.teacherAssignments.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveTeacherSlot(m, tIdx)
                                      }
                                      className="p-1 text-slate-400 hover:text-red-600 rounded"
                                      title="Buang guru"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* Guru Subjek 2 (Merge) */}
                            <div className="p-2.5 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-indigo-200 dark:border-indigo-800 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 truncate">
                                  Guru Subjek 2:{' '}
                                  {mergedSubj?.code ||
                                    mergedSubj?.name ||
                                    'Subjek 2'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddMergedTeacher(m)}
                                  className="text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap"
                                >
                                  + Guru
                                </button>
                              </div>
                              {mergedAssignments.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => handleAddMergedTeacher(m)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700 rounded-lg"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Pilih Guru Subjek 2
                                </button>
                              ) : (
                                mergedAssignments.map((ta, tIdx) => (
                                  <div
                                    key={tIdx}
                                    className="flex items-center gap-2"
                                  >
                                    <select
                                      value={ta.teacherId}
                                      onChange={(e) =>
                                        handleMergedTeacherChange(
                                          m,
                                          tIdx,
                                          e.target.value
                                        )
                                      }
                                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                                    >
                                      {teachers.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.name} ({t.code})
                                        </option>
                                      ))}
                                    </select>
                                    <div className="w-20 shrink-0 relative">
                                      <input
                                        type="number"
                                        min={0.5}
                                        max={40}
                                        step={0.5}
                                        value={ta.periodsPerWeek}
                                        onChange={(e) =>
                                          handleMergedPeriodsChange(
                                            m,
                                            tIdx,
                                            Number(e.target.value)
                                          )
                                        }
                                        className="w-full px-2 py-1.5 pr-7 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                                      />
                                      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9.5px] text-slate-400 pointer-events-none">
                                        wkt
                                      </span>
                                    </div>
                                    {mergedAssignments.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveMergedTeacher(m, tIdx)
                                        }
                                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                                        title="Buang guru"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>

                            {(() => {
                              const pMax =
                                m.teacherAssignments.length > 0
                                  ? Math.max(
                                      ...m.teacherAssignments.map(
                                        (a) => a.periodsPerWeek
                                      )
                                    )
                                  : 0;
                              const mMax =
                                mergedAssignments.length > 0
                                  ? Math.max(
                                      ...mergedAssignments.map(
                                        (a) => a.periodsPerWeek
                                      )
                                    )
                                  : 0;
                              const overlap = Math.min(pMax, mMax);
                              const diff = Math.abs(pMax - mMax);
                              return (
                                <p className="text-[10px] leading-snug text-indigo-800 dark:text-indigo-200">
                                  {diff > 0 && overlap > 0
                                    ? `${overlap} waktu berjalan serentak (diagonal); baki ${diff} waktu berjalan sebagai ${
                                        pMax > mMax
                                          ? subj?.code || 'Subjek 1'
                                          : mergedSubj?.code || 'Subjek 2'
                                      } sahaja.`
                                    : 'Kedua-dua subjek berjalan serentak dalam slot sama secara diagonal. Masa pengajaran setiap guru direkod dalam Jadual Individu Guru.'}
                                </p>
                              );
                            })()}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {hasMultipleTeachers && (
                              <div className="space-y-1.5 pb-1">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                                  <div className="inline-flex items-center gap-1 p-0.5 bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 rounded-lg">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateMapping({
                                          ...m,
                                          multiTeacherMode: 'co_teaching',
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
                                        isCoTeaching
                                          ? 'bg-indigo-600 text-white shadow-xs'
                                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                                      }`}
                                    >
                                      Serentak (Co-Teach)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateMapping({
                                          ...m,
                                          multiTeacherMode: 'agihan',
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
                                        isAgihan
                                          ? 'bg-teal-600 text-white shadow-xs'
                                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                                      }`}
                                    >
                                      Agihan / Bergilir
                                    </button>
                                  </div>

                                  <span
                                    className={`font-mono-tabular inline-flex items-center gap-1 ${
                                      isAgihan
                                        ? 'text-teal-800 dark:text-teal-300'
                                        : 'text-indigo-700 dark:text-indigo-300'
                                    }`}
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    {m.teacherAssignments.length} guru ·{' '}
                                    {totalPeriods} waktu
                                  </span>
                                </div>
                                <p
                                  className={`text-[10px] leading-snug ${
                                    isAgihan
                                      ? 'text-teal-800 dark:text-teal-300'
                                      : 'text-indigo-700 dark:text-indigo-300'
                                  }`}
                                >
                                  {isAgihan
                                    ? 'Agihan Pintar: Setiap guru disusun secara berasingan mengikut hari/slot yang sesuai tanpa pertembungan.'
                                    : 'Co-Teaching: Guru mengajar serentak dalam slot & kelas yang sama.'}
                                </p>
                              </div>
                            )}

                            <div className="space-y-2.5">
                              {m.teacherAssignments.map((ta, tIdx) => (
                                <div
                                  key={tIdx}
                                  className={`flex items-center gap-2 ${
                                    isCoTeaching && tIdx === 0
                                      ? 'pb-1.5'
                                      : isCoTeaching && tIdx > 0
                                      ? 'pt-1.5'
                                      : ''
                                  }`}
                                >
                                  <div className="flex-1 min-w-0">
                                    {hasMultipleTeachers && (
                                      <span
                                        className={`block text-[10px] font-semibold mb-0.5 ${
                                          isAgihan
                                            ? 'text-teal-700 dark:text-teal-300'
                                            : 'text-indigo-700 dark:text-indigo-300'
                                        }`}
                                      >
                                        {isCoTeaching
                                          ? tIdx === 0
                                            ? 'Guru 1 (Bahagian Atas)'
                                            : `Guru ${tIdx + 1} (Bahagian Bawah)`
                                          : `Guru ${tIdx + 1}`}
                                      </span>
                                    )}
                                    <select
                                      value={ta.teacherId}
                                      onChange={(e) =>
                                        handleTeacherChange(
                                          m,
                                          tIdx,
                                          e.target.value
                                        )
                                      }
                                      className="w-full px-2.5 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-white/95 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                                    >
                                      {teachers.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.name} ({t.code})
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="w-24 shrink-0">
                                    {hasMultipleTeachers && (
                                      <span className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
                                        Masa
                                      </span>
                                    )}
                                    <div className="relative">
                                      <input
                                        type="number"
                                        min={0.5}
                                        max={40}
                                        step={0.5}
                                        value={ta.periodsPerWeek}
                                        onChange={(e) =>
                                          handlePeriodsChange(
                                            m,
                                            tIdx,
                                            Number(e.target.value)
                                          )
                                        }
                                        title="Jumlah masa mengajar seminggu (boleh set dari 0.5 untuk slot 15 minit)"
                                        className="w-full px-2.5 py-1.5 pr-9 text-sm font-mono-tabular bg-white/95 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                                      />
                                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none">
                                        wkt
                                      </span>
                                    </div>
                                  </div>

                                  {m.teacherAssignments.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveTeacherSlot(m, tIdx)
                                      }
                                      className={`p-1.5 text-slate-400 hover:text-red-600 hover:bg-white dark:hover:bg-slate-800 rounded-lg ${
                                        hasMultipleTeachers ? 'mt-4' : ''
                                      }`}
                                      title="Buang guru ini"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            <div className="pt-1 flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => handleAddCoTeacher(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-white/90 dark:bg-slate-800 border border-blue-200 dark:border-blue-700 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors"
                                title="Tambah tagging guru (Co-Teaching atau Agihan Bergilir)"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Tambah Guru (Co-Teach / Agihan)
                              </button>
                            </div>
                          </div>
                        )}
                      </td>

                      {/* COLUMN 3: TAGGING KELAS */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-2">
                          <div className="flex-1 space-y-2.5">
                            <select
                              value={m.classId}
                              onChange={(e) => {
                                const nextCls = classMap.get(e.target.value);
                                const nextCurr: CurriculumType =
                                  schoolLevel === 'menengah'
                                    ? 'KSSM'
                                    : nextCls?.defaultCurriculum === 'KSSM'
                                    ? 'KSSR'
                                    : nextCls?.defaultCurriculum ?? m.curriculum;
                                const nextCandidates =
                                  getMatchingSubjectsForCurriculum(nextCurr);
                                const keepCurrSubj =
                                  subj &&
                                  subjectMatchesCurriculum(subj, nextCurr);
                                onUpdateMapping({
                                  ...m,
                                  classId: e.target.value,
                                  curriculum: nextCurr,
                                  subjectId: keepCurrSubj
                                    ? m.subjectId
                                    : nextCandidates[0]?.id ?? m.subjectId,
                                });
                              }}
                              className="w-full px-3 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            >
                              {classes.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>

                            {/* Curriculum selector */}
                            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                              {rowCurriculumButtons.map((curr) => (
                                <button
                                  key={curr}
                                  type="button"
                                  onClick={() => {
                                    const nextCandidates =
                                      getMatchingSubjectsForCurriculum(curr);
                                    const keepCurrSubj =
                                      subj &&
                                      subjectMatchesCurriculum(subj, curr);
                                    const nextBlockSize: 1 | 2 | 3 =
                                      curr === 'KP27' && blockSize < 2
                                        ? 2
                                        : blockSize;
                                    onUpdateMapping({
                                      ...m,
                                      curriculum: curr,
                                      subjectId: keepCurrSubj
                                        ? m.subjectId
                                        : nextCandidates[0]?.id ?? m.subjectId,
                                      preferDoublePeriod: nextBlockSize >= 2,
                                      preferredBlockSize: nextBlockSize,
                                    });
                                  }}
                                  className={`flex-1 py-1 text-xs font-bold rounded-md transition-colors ${
                                    m.curriculum === curr
                                      ? curr === 'KP27'
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : curr === 'KSSR'
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'bg-blue-600 text-white shadow-xs'
                                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {curr}
                                </button>
                              ))}
                            </div>

                            {m.curriculum === 'KP27' && (
                              <p className="flex items-start gap-1.5 text-[11px] text-indigo-700 dark:text-indigo-300 leading-snug">
                                <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>
                                  Tagging KP27: Penjana jadual akan mengasingkan aliran KP27 daripada KSSR & mengutamakan blok pembelajaran bersepadu.
                                </span>
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteMapping(m.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg shrink-0"
                            title="Padam baris pemetaan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Modal: Salin Pemetaan ke Kelas Lain */}
      {showCopyModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="copy-mapping-title"
        >
          <div className="glass-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Copy className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3
                  id="copy-mapping-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Salin Pemetaan ke Kelas Lain
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Kelas Sumber (Salin daripada)
                </label>
                <select
                  value={copySourceClassId}
                  onChange={(e) => {
                    setCopySourceClassId(e.target.value);
                    setCopyTargetIds((prev) =>
                      prev.filter((id) => id !== e.target.value)
                    );
                  }}
                  className="w-full px-3 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {classes.map((c) => {
                    const count = mappings.filter(
                      (m) => m.classId === c.id
                    ).length;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.defaultCurriculum}) — {count} subjek dipetakan
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Filter Kelas Berdaftar yang Hendak Disalin ({copyTargetIds.length} dipilih)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = availableCopyTargets.map((c) => c.id);
                      setCopyTargetIds(
                        copyTargetIds.length === allIds.length ? [] : allIds
                      );
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {copyTargetIds.length === availableCopyTargets.length &&
                    availableCopyTargets.length > 0
                      ? 'Nyahpilih Semua'
                      : 'Pilih Semua'}
                  </button>
                </div>

                {/* Search + curriculum filter */}
                <div className="flex items-center gap-2 mb-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={copySearch}
                      onChange={(e) => setCopySearch(e.target.value)}
                      placeholder="Tapis nama kelas berdaftar..."
                      className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <select
                    value={copyCurriculumFilter}
                    onChange={(e) => setCopyCurriculumFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ALL">Semua Aliran</option>
                    {schoolLevel === 'rendah' ? (
                      <>
                        <option value="KP27">KP27</option>
                        <option value="KSSR">KSSR</option>
                      </>
                    ) : (
                      <option value="KSSM">KSSM</option>
                    )}
                  </select>
                </div>

                <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {availableCopyTargets.length === 0 ? (
                    <p className="p-4 text-xs text-center text-slate-500 dark:text-slate-400">
                      Tiada kelas berdaftar lain yang sepadan dengan penapis.
                    </p>
                  ) : (
                    availableCopyTargets.map((c) => {
                      const checked = copyTargetIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center justify-between px-3 py-2.5 cursor-pointer text-sm ${
                            checked
                              ? 'bg-blue-50/70 dark:bg-blue-950/50'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setCopyTargetIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== c.id)
                                    : [...prev, c.id]
                                )
                              }
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                            />
                            <span className="font-medium text-slate-900 dark:text-slate-100">
                              {c.name}
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {c.defaultCurriculum}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  Gantikan pemetaan sedia ada pada kelas sasaran (jika tidak ditanda, pemetaan akan ditambah)
                </span>
              </label>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={copyTargetIds.length === 0 || sourceMappingCount === 0}
                onClick={() => {
                  onCopyMappingsToClasses(
                    copySourceClassId,
                    copyTargetIds,
                    replaceExisting
                  );
                  setShowCopyModal(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4" />
                Salin ke {copyTargetIds.length} Kelas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
