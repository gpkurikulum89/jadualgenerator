import React, { useState } from 'react';
import {
  SchoolClass,
  SlotKind,
  Subject,
  SubjectMapping,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import { CuteSubjectIcon } from './CuteIcons';
import { Lock, Unlock, Trash2, X, Users, Check, Plus } from 'lucide-react';

interface SlotEditorModalProps {
  cls: SchoolClass;
  dayName: string;
  dayIndex: number;
  periodIndex: number;
  periodNumber: number;
  timeLabel: string;
  existingSlot: TimetableSlot | null;
  subjects: Subject[];
  teachers: Teacher[];
  mappings: SubjectMapping[];
  classTimetableSlots?: TimetableSlot[];
  onSaveSlot: (
    slot: TimetableSlot,
    options?: { applyTeachersToAllSubjectSlots?: boolean }
  ) => void;
  onClearSlot: (slotId: string) => void;
  onClose: () => void;
}

export const SlotEditorModal: React.FC<SlotEditorModalProps> = ({
  cls,
  dayName,
  dayIndex,
  periodIndex,
  periodNumber,
  timeLabel,
  existingSlot,
  subjects,
  teachers,
  mappings,
  classTimetableSlots = [],
  onSaveSlot,
  onClearSlot,
  onClose,
}) => {
  const classTrack: 'KP27' | 'KSSR_KSSM' =
    cls.defaultCurriculum === 'KP27' ? 'KP27' : 'KSSR_KSSM';
  const validSubjects = subjects.filter((s) => s.name.trim() !== '');
  const trackMatchingSubjects = validSubjects.filter(
    (s) => !s.curriculumTag || s.curriculumTag === classTrack
  );
  const selectableSubjects =
    trackMatchingSubjects.length > 0 ? trackMatchingSubjects : validSubjects;
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const [slotKind, setSlotKind] = useState<SlotKind>(
    existingSlot?.slotKind ?? 'pdp'
  );
  const [subjectId, setSubjectId] = useState<string>(
    existingSlot?.subjectId || selectableSubjects[0]?.id || ''
  );
  const initialPrimaryList = (() => {
    const base =
      existingSlot?.primaryTeacherIds ??
      (existingSlot?.mergedSubjectId
        ? existingSlot.teacherIds.filter(
            (id) => !existingSlot.mergedTeacherIds?.includes(id)
          )
        : existingSlot?.teacherIds ?? []);
    const clean = base.filter(Boolean);
    return [clean[0] ?? '', clean[1] ?? '', ...clean.slice(2)];
  })();
  const [coTeacherIds, setCoTeacherIds] = useState<string[]>(initialPrimaryList);
  const [isMergedSubject, setIsMergedSubject] = useState<boolean>(
    Boolean(existingSlot?.mergedSubjectId)
  );
  const [mergedSubjectId, setMergedSubjectId] = useState<string>(
    existingSlot?.mergedSubjectId || ''
  );
  const initialMergedList = (() => {
    const clean = (existingSlot?.mergedTeacherIds ?? []).filter(Boolean);
    return [clean[0] ?? '', clean[1] ?? '', ...clean.slice(2)];
  })();
  const [mergedCoTeacherIds, setMergedCoTeacherIds] = useState<string[]>(
    initialMergedList
  );
  const [locked, setLocked] = useState<boolean>(existingSlot?.locked ?? true);
  const [customLabel, setCustomLabel] = useState<string>(
    existingSlot?.customLabel ?? ''
  );
  const [customActivityName, setCustomActivityName] = useState<string>(
    existingSlot?.customActivityName ?? ''
  );
  const [applyTeachersToAll, setApplyTeachersToAll] = useState<boolean>(false);

  const mergedSubjectOptions = validSubjects.filter((s) => s.id !== subjectId);

  const otherSameSubjectCount =
    slotKind === 'pdp' && subjectId
      ? classTimetableSlots.filter(
          (s) =>
            s.id !== existingSlot?.id &&
            (s.slotKind ?? 'pdp') === 'pdp' &&
            s.subjectId === subjectId &&
            (isMergedSubject
              ? (s.mergedSubjectId ?? '') === mergedSubjectId
              : !s.mergedSubjectId)
        ).length
      : 0;

  const hasMatchingMapping =
    Boolean(subjectId) &&
    mappings.some(
      (m) =>
        m.classId === cls.id &&
        (m.subjectId === subjectId || m.mergedSubjectId === subjectId)
    );

  const initialPrimaryKey = (
    existingSlot?.primaryTeacherIds ??
    (existingSlot?.mergedSubjectId
      ? existingSlot.teacherIds.filter(
          (id) => !existingSlot.mergedTeacherIds?.includes(id)
        )
      : existingSlot?.teacherIds ?? [])
  )
    .filter(Boolean)
    .join(',');
  const currentPrimaryKey = Array.from(
    new Set(coTeacherIds.filter(Boolean))
  ).join(',');
  const initialMergedKey = (existingSlot?.mergedTeacherIds ?? [])
    .filter(Boolean)
    .join(',');
  const currentMergedKey = isMergedSubject
    ? Array.from(new Set(mergedCoTeacherIds.filter(Boolean))).join(',')
    : '';
  const teacherTaggingChanged =
    Boolean(existingSlot) &&
    existingSlot?.subjectId === subjectId &&
    (initialPrimaryKey !== currentPrimaryKey ||
      initialMergedKey !== currentMergedKey);

  // When subject changes in PdP mode, auto-suggest teacher(s) from Pemetaan if empty
  const handleSubjectChange = (nextSubjId: string) => {
    setSubjectId(nextSubjId);
    const map = mappings.find(
      (m) => m.classId === cls.id && m.subjectId === nextSubjId
    );
    if (map) {
      const mappedPrimary = map.teacherAssignments
        .map((a) => a.teacherId)
        .filter(Boolean);
      setCoTeacherIds([
        mappedPrimary[0] ?? '',
        mappedPrimary[1] ?? '',
        ...mappedPrimary.slice(2),
      ]);
      if (map.isMergedSubject && map.mergedSubjectId) {
        setIsMergedSubject(true);
        setMergedSubjectId(map.mergedSubjectId);
        const mappedMerged = (map.mergedTeacherAssignments ?? [])
          .map((a) => a.teacherId)
          .filter(Boolean);
        setMergedCoTeacherIds([
          mappedMerged[0] ?? '',
          mappedMerged[1] ?? '',
          ...mappedMerged.slice(2),
        ]);
      } else {
        setIsMergedSubject(false);
        setMergedSubjectId('');
        setMergedCoTeacherIds(['', '']);
      }
    } else if (mergedSubjectId === nextSubjId) {
      const alt = validSubjects.find((s) => s.id !== nextSubjId);
      setMergedSubjectId(alt?.id ?? '');
    }
  };

  const handleSave = () => {
    const baseId =
      existingSlot?.id &&
      !existingSlot.id.startsWith('tpl_') &&
      !existingSlot.id.startsWith('lock_')
        ? existingSlot.id
        : `manual_${cls.id}_${dayIndex}_${periodIndex}_${Date.now().toString(36)}`;

    if (slotKind === 'perhimpunan') {
      onSaveSlot({
        id: baseId,
        classId: cls.id,
        dayIndex,
        periodIndex,
        mappingId: '',
        subjectId: '',
        teacherIds: [], // Perhimpunan: Tanpa tagging guru
        curriculum: cls.defaultCurriculum,
        isCoTeaching: false,
        locked: true,
        slotKind,
        customLabel: customLabel.trim() || 'PER',
      });
      onClose();
      return;
    }

    if (slotKind === 'lain_lain') {
      const uniqueTIds = Array.from(new Set(coTeacherIds.filter(Boolean)));
      const shortLabel =
        customLabel.trim() || customActivityName.trim() || 'Lain';
      const fullName = customActivityName.trim() || undefined;
      onSaveSlot({
        id: baseId,
        classId: cls.id,
        dayIndex,
        periodIndex,
        mappingId: '',
        subjectId: '',
        teacherIds: uniqueTIds,
        curriculum: cls.defaultCurriculum,
        isCoTeaching: uniqueTIds.length >= 2,
        locked,
        slotKind: 'lain_lain',
        customLabel: shortLabel,
        customActivityName: fullName,
      });
      onClose();
      return;
    }

    const primaryIds = Array.from(new Set(coTeacherIds.filter(Boolean)));
    const activeMergedSubjectId =
      slotKind === 'pdp' && isMergedSubject && mergedSubjectId && mergedSubjectId !== subjectId
        ? mergedSubjectId
        : undefined;
    const mergedIds = activeMergedSubjectId
      ? Array.from(new Set(mergedCoTeacherIds.filter(Boolean)))
      : [];
    const uniqueTIds = Array.from(new Set([...primaryIds, ...mergedIds]));
    const isSpecialKind =
      slotKind === 'pembentukan_karakter' ||
      slotKind === 'kokurikulum' ||
      slotKind === 'literasi' ||
      slotKind === 'numerasi';
    const chosenSubjectId = isSpecialKind ? subjectId || '' : subjectId;
    const map = chosenSubjectId
      ? mappings.find(
          (m) => m.classId === cls.id && m.subjectId === chosenSubjectId
        )
      : undefined;

    onSaveSlot(
      {
        id: baseId,
        classId: cls.id,
        dayIndex,
        periodIndex,
        mappingId: map?.id ?? existingSlot?.mappingId ?? '',
        subjectId: chosenSubjectId,
        teacherIds: uniqueTIds,
        primaryTeacherIds: activeMergedSubjectId ? primaryIds : undefined,
        mergedSubjectId: activeMergedSubjectId,
        mergedTeacherIds: activeMergedSubjectId ? mergedIds : undefined,
        curriculum: map?.curriculum ?? cls.defaultCurriculum,
        isCoTeaching: uniqueTIds.length >= 2,
        locked,
        slotKind,
        customLabel:
          slotKind === 'pembentukan_karakter'
            ? customLabel.trim() || 'Pembentukan Karakter'
            : slotKind === 'kokurikulum'
            ? customLabel.trim() || 'Kokurikulum'
            : slotKind === 'literasi'
            ? customLabel.trim() || 'Literasi'
            : slotKind === 'numerasi'
            ? customLabel.trim() || 'Numerasi'
            : undefined,
      },
      {
        applyTeachersToAllSubjectSlots:
          slotKind === 'pdp' &&
          otherSameSubjectCount > 0 &&
          teacherTaggingChanged &&
          applyTeachersToAll,
      }
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="no-glass bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Sunting & Kunci Slot — {cls.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
              {dayName} · Slot {periodNumber} ({timeLabel}) · {cls.defaultCurriculum}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Slot Kind Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Jenis Slot
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setSlotKind('pdp')}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'pdp'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Subjek PdP
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotKind('perhimpunan');
                  setLocked(true);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'perhimpunan'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                PER
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotKind('pembentukan_karakter');
                  setLocked(true);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'pembentukan_karakter'
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                P. Karakter
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotKind('literasi');
                  setLocked(true);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'literasi'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Literasi
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotKind('numerasi');
                  setLocked(true);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'numerasi'
                    ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Numerasi
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotKind('kokurikulum');
                  setLocked(true);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'kokurikulum'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Kokurikulum
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotKind('lain_lain');
                  setLocked(true);
                }}
                className={`col-span-2 sm:col-span-2 py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                  slotKind === 'lain_lain'
                    ? 'bg-white dark:bg-slate-900 text-cyan-700 dark:text-cyan-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Lain-lain
              </button>
            </div>
          </div>

          {slotKind !== 'perhimpunan' ? (
            <>
              {slotKind === 'lain_lain' ? (
                <div className="p-3 rounded-xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/60 dark:bg-cyan-950/30 space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-cyan-900 dark:text-cyan-200 mb-1">
                      Nama Aktiviti
                    </label>
                    <input
                      type="text"
                      value={customActivityName}
                      onChange={(e) => setCustomActivityName(e.target.value)}
                      placeholder="Contoh: Bacaan Pagi / Solat Dhuha / NILAM"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-cyan-300 dark:border-cyan-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-cyan-900 dark:text-cyan-200 mb-1">
                      Singkatan (Dipaparkan pada Jadual)
                    </label>
                    <input
                      type="text"
                      value={customLabel}
                      onChange={(e) => setCustomLabel(e.target.value)}
                      placeholder="Contoh: BP / DHUHA / NILAM"
                      className="w-full px-3 py-2 text-sm font-bold uppercase bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-cyan-300 dark:border-cyan-700 rounded-lg"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {(slotKind === 'pembentukan_karakter' ||
                    slotKind === 'kokurikulum' ||
                    slotKind === 'literasi' ||
                    slotKind === 'numerasi') && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Label Slot
                      </label>
                      <input
                        type="text"
                        value={customLabel}
                        onChange={(e) => setCustomLabel(e.target.value)}
                        placeholder={
                          slotKind === 'kokurikulum'
                            ? 'Kokurikulum'
                            : slotKind === 'literasi'
                            ? 'Literasi'
                            : slotKind === 'numerasi'
                            ? 'Numerasi'
                            : 'Pembentukan Karakter'
                        }
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {slotKind === 'pembentukan_karakter' ||
                      slotKind === 'kokurikulum' ||
                      slotKind === 'literasi' ||
                      slotKind === 'numerasi'
                        ? 'Subjek (Pilihan)'
                        : isMergedSubject
                        ? 'Subjek 1 (Atas Kiri)'
                        : 'Subjek'}
                    </label>
                    {validSubjects.length === 0 ? (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 p-2 rounded-lg border border-amber-200 dark:border-amber-800">
                        Tiada subjek berdaftar. Sila tambah subjek di panel Daftar Subjek.
                      </p>
                    ) : (
                      <div className="flex items-center gap-2">
                        {subjectId && subjectMap.get(subjectId) && (
                          <CuteSubjectIcon
                            iconKey={subjectMap.get(subjectId)!.iconKey}
                            color={subjectMap.get(subjectId)!.color}
                            size={20}
                          />
                        )}
                        <select
                          value={subjectId}
                          onChange={(e) => handleSubjectChange(e.target.value)}
                          className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                        >
                          {(slotKind === 'pembentukan_karakter' ||
                            slotKind === 'kokurikulum' ||
                            slotKind === 'literasi' ||
                            slotKind === 'numerasi') && (
                            <option value="">-- Tiada / Guna Label Sahaja --</option>
                          )}
                          {selectableSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {coTeacherIds.map((tid, idx) => (
                    <div key={idx}>
                      <label className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        <span className="flex items-center gap-1">
                          {idx >= 1 && (
                            <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          )}
                          {idx === 0
                            ? isMergedSubject
                              ? 'Guru Subjek 1'
                              : slotKind === 'lain_lain'
                              ? 'Guru Utama (Pilihan)'
                              : 'Guru Utama'
                            : isMergedSubject
                            ? `Guru Subjek 1 (${idx + 1})`
                            : `Guru ${idx + 1} (Co-Teaching)`}
                        </span>
                        {idx >= 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCoTeacherIds((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-slate-400 hover:text-red-600 p-0.5 rounded"
                            title="Buang guru ini"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </label>
                      <select
                        value={tid}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setCoTeacherIds((prev) =>
                            prev.map((item, i) => (i === idx ? nextVal : item))
                          );
                        }}
                        className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      >
                        <option value="">
                          {idx === 0 ? '-- Pilih Guru --' : '-- Tiada --'}
                        </option>
                        {teachers
                          .filter(
                            (t) =>
                              t.id === tid ||
                              !coTeacherIds.some((other, i) => i !== idx && other === t.id)
                          )
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.code})
                            </option>
                          ))}
                      </select>
                    </div>
                  ))}
                </div>
                {teachers.length > coTeacherIds.length && (
                  <button
                    type="button"
                    onClick={() => {
                      const used = new Set(coTeacherIds.filter(Boolean));
                      const nextTeacher = teachers.find((t) => !used.has(t.id));
                      setCoTeacherIds((prev) => [...prev, nextTeacher?.id ?? '']);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-800 rounded-lg transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Tambah Guru Co-Teaching
                  </button>
                )}
              </div>

              {slotKind === 'pdp' && mergedSubjectOptions.length > 0 && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isMergedSubject}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIsMergedSubject(checked);
                        if (checked && !mergedSubjectId) {
                          setMergedSubjectId(mergedSubjectOptions[0]?.id ?? '');
                        }
                      }}
                      className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-600"
                    />
                    <span>Merge dengan subjek lain (Diagonal / Co-Teaching)</span>
                  </label>

                  {isMergedSubject && (
                    <div className="space-y-2.5 pt-1 border-t border-indigo-200/70 dark:border-indigo-800/60">
                      <div>
                        <label className="block text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 mb-1">
                          Subjek 2 (Merge · Bawah Kanan)
                        </label>
                        <div className="flex items-center gap-2">
                          {mergedSubjectId && subjectMap.get(mergedSubjectId) && (
                            <CuteSubjectIcon
                              iconKey={subjectMap.get(mergedSubjectId)!.iconKey}
                              color={subjectMap.get(mergedSubjectId)!.color}
                              size={18}
                            />
                          )}
                          <select
                            value={mergedSubjectId}
                            onChange={(e) => setMergedSubjectId(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-indigo-300 dark:border-indigo-700 rounded-lg"
                          >
                            {mergedSubjectOptions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.code})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {mergedCoTeacherIds.map((mtid, mIdx) => (
                            <div key={mIdx}>
                              <label className="flex items-center justify-between gap-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 mb-1">
                                <span>
                                  {mIdx === 0
                                    ? 'Guru Subjek 2'
                                    : `Guru Subjek 2 (${mIdx + 1})`}
                                </span>
                                {mIdx >= 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMergedCoTeacherIds((prev) =>
                                        prev.filter((_, i) => i !== mIdx)
                                      )
                                    }
                                    className="text-indigo-400 hover:text-red-600 p-0.5 rounded"
                                    title="Buang guru ini"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </label>
                              <select
                                value={mtid}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setMergedCoTeacherIds((prev) =>
                                    prev.map((item, i) =>
                                      i === mIdx ? nextVal : item
                                    )
                                  );
                                }}
                                className="w-full px-2 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-indigo-300 dark:border-indigo-700 rounded-lg"
                              >
                                <option value="">
                                  {mIdx === 0 ? '-- Pilih Guru --' : '-- Tiada --'}
                                </option>
                                {teachers
                                  .filter(
                                    (t) =>
                                      t.id === mtid ||
                                      !mergedCoTeacherIds.some(
                                        (other, i) => i !== mIdx && other === t.id
                                      )
                                  )
                                  .map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} ({t.code})
                                    </option>
                                  ))}
                              </select>
                            </div>
                          ))}
                        </div>
                        {teachers.length > mergedCoTeacherIds.length && (
                          <button
                            type="button"
                            onClick={() => {
                              const used = new Set(
                                mergedCoTeacherIds.filter(Boolean)
                              );
                              const nextTeacher = teachers.find(
                                (t) => !used.has(t.id)
                              );
                              setMergedCoTeacherIds((prev) => [
                                ...prev,
                                nextTeacher?.id ?? '',
                              ]);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                          >
                            <Plus className="w-3 h-3" />
                            Tambah Guru Subjek 2
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {slotKind === 'pdp' && hasMatchingMapping && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/35 p-3 space-y-2 text-xs text-blue-900 dark:text-blue-200">
                  <p className="leading-relaxed">
                    Perubahan tagging guru bagi subjek ini akan{' '}
                    <strong>diselaraskan secara automatik</strong> ke bahagian{' '}
                    <strong>Pemetaan Jadual</strong>.
                  </p>
                  {teacherTaggingChanged && otherSameSubjectCount > 0 && (
                    <label className="flex items-start gap-2 pt-1.5 border-t border-blue-200/80 dark:border-blue-800/70 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={applyTeachersToAll}
                        onChange={(e) => setApplyTeachersToAll(e.target.checked)}
                        className="mt-0.5 rounded border-blue-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>
                        Terapkan guru ini ke semua{' '}
                        {otherSameSubjectCount + 1} slot subjek ini dalam kelas{' '}
                        {cls.name}
                      </span>
                    </label>
                  )}
                </div>
              )}

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={locked}
                  onChange={(e) => setLocked(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <div className="text-xs">
                  <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    {locked ? (
                      <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    Kunci Slot Ini
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Slot yang dikunci akan dilangkau dan dikekalkan apabila menjana semula jadual automatik. Perubahan turut dikemas kini dalam Jadual Individu Guru.
                  </p>
                </div>
              </label>
            </>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Label Paparan
                </label>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="PER"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <p className="text-xs text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg p-3">
                Waktu Perhimpunan (PER) dikunci tanpa tagging guru dan tidak akan menyebabkan pertembungan waktu guru.
              </p>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {existingSlot ? (
            <button
              type="button"
              onClick={() => {
                onClearSlot(existingSlot.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Kosongkan Slot
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                (slotKind === 'pdp' &&
                  (!subjectId || (isMergedSubject && !mergedSubjectId))) ||
                (slotKind === 'lain_lain' &&
                  !customLabel.trim() &&
                  !customActivityName.trim())
              }
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-300 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              Simpan Perubahan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
