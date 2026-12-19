import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClashInfo,
  GenerationReport,
  ScheduleTrack,
  SchoolClass,
  SchoolSettings,
  Subject,
  SubjectMapping,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import {
  PeriodTimeInfo,
  computeClassPeriodTimes,
  computeTrackPeriodTimes,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
} from '../utils/timeSlots';
import { previewMoveClashes } from '../utils/scheduler';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import { SlotEditorModal } from './SlotEditorModal';
import { ConfirmPromptConfig, ConfirmPromptModal } from './ConfirmPromptModal';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';

interface MasterTimetableViewProps {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  timetable: TimetableSlot[];
  clashes: ClashInfo[];
  lastReport: GenerationReport | null;
  onMoveOrSwapSlot: (
    movingSlotId: string,
    targetDay: number,
    targetPeriod: number
  ) => void;
  onSaveManualSlot: (
    slot: TimetableSlot,
    options?: { applyTeachersToAllSubjectSlots?: boolean }
  ) => void;
  onClearManualSlot: (slotId: string) => void;
  onToggleLockSlot: (slotId: string) => void;
  onToggleLockClass: (classId: string) => void;
  onUndoLastMove: () => void;
  canUndo: boolean;
  onGenerate: () => void;
  onResetTimetable: () => void;
  onExportPDF: () => void;
  onExportExcel: () => void;
}

export const MasterTimetableView: React.FC<MasterTimetableViewProps> = ({
  settings,
  teachers,
  classes,
  subjects,
  mappings,
  timetable,
  clashes,
  lastReport,
  onMoveOrSwapSlot,
  onSaveManualSlot,
  onClearManualSlot,
  onToggleLockSlot,
  onToggleLockClass,
  onUndoLastMove,
  canUndo,
  onGenerate,
  onResetTimetable,
  onExportPDF,
  onExportExcel,
}) => {
  const days = getDayNames(settings.dayPattern);
  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');

  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [trackFilter, setTrackFilter] = useState<'ALL' | ScheduleTrack>('ALL');

  // Drag-and-drop & tap-to-move state
  const [draggedSlotId, setDraggedSlotId] = useState<string | null>(null);
  const [moveSlotId, setMoveSlotId] = useState<string | null>(null);
  const [swapMode, setSwapMode] = useState<boolean>(false);
  const [hoverTarget, setHoverTarget] = useState<{
    classId: string;
    dayIndex: number;
    periodIndex: number;
  } | null>(null);
  const [dropWarning, setDropWarning] = useState<string | null>(null);
  const [promptModal, setPromptModal] = useState<ConfirmPromptConfig | null>(
    null
  );
  const lastTapRef = useRef<{ slotId: string; time: number } | null>(null);

  const clearMoveState = () => {
    setDraggedSlotId(null);
    setMoveSlotId(null);
    setSwapMode(false);
    setHoverTarget(null);
  };

  useEffect(() => {
    if (!moveSlotId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoveSlotId(null);
        setSwapMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveSlotId]);

  // Slot lock/edit modal state
  const [editingCell, setEditingCell] = useState<{
    cls: SchoolClass;
    dayIndex: number;
    period: PeriodTimeInfo;
    existingSlot: TimetableSlot | null;
  } | null>(null);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const clashSlotIds = new Set(clashes.map((c) => c.slotId));

  const kp27Classes = classes.filter(
    (c) => getTrackForCurriculum(c.defaultCurriculum) === 'KP27'
  );
  const kssrClasses = classes.filter(
    (c) => getTrackForCurriculum(c.defaultCurriculum) === 'KSSR_KSSM'
  );
  const secondaryTrackLabel =
    settings.schoolLevel === 'rendah' ? 'KSSR' : 'KSSM';

  const draggedSlot = draggedSlotId
    ? timetable.find((s) => s.id === draggedSlotId) ?? null
    : null;
  const activeMoveSlotId = draggedSlotId ?? moveSlotId;
  const activeMoveSlot = activeMoveSlotId
    ? timetable.find((s) => s.id === activeMoveSlotId) ?? null
    : null;

  const { suggestedEmptyKeys, conflictEmptyKeys } = useMemo(() => {
    const suggested = new Set<string>();
    const conflicted = new Set<string>();
    if (!activeMoveSlot) {
      return { suggestedEmptyKeys: suggested, conflictEmptyKeys: conflicted };
    }
    const cls = classes.find((c) => c.id === activeMoveSlot.classId);
    if (!cls || cls.isScheduleLocked) {
      return { suggestedEmptyKeys: suggested, conflictEmptyKeys: conflicted };
    }
    const clsTrack = getTrackForCurriculum(cls.defaultCurriculum);
    const classPeriods = computeClassPeriodTimes(settings, cls);
    const limit = getMaxSlotsForDay(settings, clsTrack, selectedDay);
    const occupied = new Set(
      timetable
        .filter((s) => s.classId === cls.id && s.dayIndex === selectedDay)
        .map((s) => s.periodIndex)
    );
    classPeriods.forEach((p) => {
      if (p.kind === 'rehat' || p.periodIndex >= limit) return;
      if (occupied.has(p.periodIndex)) return;
      const key = `${cls.id}_${selectedDay}_${p.periodIndex}`;
      const predicted = previewMoveClashes({
        timetable,
        movingSlot: activeMoveSlot,
        targetClassId: cls.id,
        targetDay: selectedDay,
        targetPeriod: p.periodIndex,
        teachers,
        classes,
        settings,
      });
      if (predicted.length === 0) {
        suggested.add(key);
      } else {
        conflicted.add(key);
      }
    });
    return { suggestedEmptyKeys: suggested, conflictEmptyKeys: conflicted };
  }, [
    activeMoveSlot,
    classes,
    kp27Periods,
    kssrPeriods,
    settings,
    selectedDay,
    timetable,
    teachers,
  ]);

  const hoverClashes: ClashInfo[] =
    draggedSlot &&
    hoverTarget &&
    hoverTarget.classId === draggedSlot.classId &&
    (hoverTarget.dayIndex !== draggedSlot.dayIndex ||
      hoverTarget.periodIndex !== draggedSlot.periodIndex)
      ? previewMoveClashes({
          timetable,
          movingSlot: draggedSlot,
          targetClassId: draggedSlot.classId,
          targetDay: hoverTarget.dayIndex,
          targetPeriod: hoverTarget.periodIndex,
          teachers,
          classes,
          settings,
        })
      : [];

  const requestUndoWithConfirm = () => {
    setPromptModal({
      variant: 'confirm_undo',
      title: 'Anda pasti?',
      description:
        'Adakah anda pasti mahu mengundur gerakan terakhir pada jadual?',
      confirmLabel: 'Ya, Undur',
      cancelLabel: 'Tidak',
      onConfirm: () => {
        onUndoLastMove();
        setDropWarning(null);
      },
    });
  };

  const requestResetWithConfirm = () => {
    const lockedClasses = classes.filter((c) => c.isScheduleLocked);
    const unlockedClassesWithSlots = classes.filter(
      (c) => !c.isScheduleLocked && timetable.some((s) => s.classId === c.id)
    );

    if (lockedClasses.length > 0 && unlockedClassesWithSlots.length === 0) {
      setPromptModal({
        variant: 'warning_only',
        title: 'Kelas Dikunci',
        description:
          'Kelas yang dikunci tidak boleh direset melainkan kunci dibuka dahulu.',
        warningText: `Kelas sedang dikunci: ${lockedClasses
          .map((c) => c.name)
          .join(', ')}.`,
        confirmLabel: 'Faham',
      });
      return;
    }

    setPromptModal({
      variant: 'confirm_reset',
      title: 'Anda pasti?',
      description:
        lockedClasses.length > 0
          ? 'Adakah anda pasti mahu mereset janaan jadual bagi kelas yang tidak dikunci sahaja?'
          : 'Adakah anda pasti mahu mereset semua slot janaan jadual?',
      warningText:
        lockedClasses.length > 0
          ? `Peringatan: Kelas yang dikunci (${lockedClasses
              .map((c) => c.name)
              .join(', ')}) tidak boleh direset melainkan kunci dibuka dahulu.`
          : undefined,
      confirmLabel: 'Ya, Reset',
      cancelLabel: 'Tidak',
      onConfirm: () => {
        onResetTimetable();
        setDropWarning(null);
      },
    });
  };

  const executeMoveToCell = (
    movingSlot: TimetableSlot,
    classId: string,
    dayIndex: number,
    period: PeriodTimeInfo
  ) => {
    const targetCls = classes.find((c) => c.id === classId);
    const effectivePeriod = targetCls
      ? computeClassPeriodTimes(settings, targetCls).find(
          (cp) => cp.periodIndex === period.periodIndex
        ) ?? period
      : period;
    if (effectivePeriod.kind === 'rehat') {
      setDropWarning('Slot tidak boleh diletakkan ke dalam waktu REHAT.');
      clearMoveState();
      return;
    }
    if (targetCls?.isScheduleLocked) {
      setDropWarning(
        `Jadual kelas ${targetCls.name} telah dikunci. Sila buka kunci kelas terlebih dahulu.`
      );
      clearMoveState();
      return;
    }
    const targetTrack = getTrackForCurriculum(
      targetCls?.defaultCurriculum ?? 'KSSR'
    );
    const dayLimit = getMaxSlotsForDay(settings, targetTrack, dayIndex);
    if (period.periodIndex >= dayLimit) {
      setDropWarning(
        'Slot ini melebihi had waktu hari pulang awal yang ditetapkan.'
      );
      clearMoveState();
      return;
    }
    if (movingSlot.classId !== classId) {
      setDropWarning(
        'Slot hanya boleh digerakkan atau ditukar dalam baris kelas yang sama.'
      );
      clearMoveState();
      return;
    }

    if (
      movingSlot.dayIndex === dayIndex &&
      movingSlot.periodIndex === period.periodIndex
    ) {
      clearMoveState();
      return;
    }

    const predicted = previewMoveClashes({
      timetable,
      movingSlot,
      targetClassId: classId,
      targetDay: dayIndex,
      targetPeriod: period.periodIndex,
      teachers,
      classes,
      settings,
    });

    onMoveOrSwapSlot(movingSlot.id, dayIndex, period.periodIndex);

    if (predicted.length > 0) {
      setDropWarning(
        `AMARAN PERTEMBUNGAN GURU: ${predicted
          .map((c) => c.message)
          .slice(0, 2)
          .join(' | ')}`
      );
    } else {
      setDropWarning(null);
    }

    clearMoveState();
  };

  const openSlotEditor = (
    cls: SchoolClass,
    dayIndex: number,
    period: PeriodTimeInfo,
    existingSlot: TimetableSlot | null
  ) => {
    lastTapRef.current = null;
    clearMoveState();
    setEditingCell((prev) => {
      if (
        prev &&
        prev.cls.id === cls.id &&
        prev.dayIndex === dayIndex &&
        prev.period.periodIndex === period.periodIndex &&
        (prev.existingSlot?.id ?? null) === (existingSlot?.id ?? null)
      ) {
        return prev;
      }
      return {
        cls,
        dayIndex,
        period,
        existingSlot,
      };
    });
  };

  const handleCellClick = (
    e: React.MouseEvent,
    cls: SchoolClass,
    period: PeriodTimeInfo,
    slot: TimetableSlot | undefined,
    isClassLocked: boolean
  ) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;

    if (isClassLocked) {
      setDropWarning(
        `Jadual kelas ${cls.name} dikunci. Klik ikon kunci kelas untuk menyunting slot.`
      );
      return;
    }

    if (slot) {
      const now = Date.now();
      const isDoubleTap =
        e.detail >= 2 ||
        (lastTapRef.current !== null &&
          lastTapRef.current.slotId === slot.id &&
          now - lastTapRef.current.time <= 550);
      if (isDoubleTap) {
        openSlotEditor(cls, selectedDay, period, slot);
        return;
      }
      lastTapRef.current = { slotId: slot.id, time: now };

      if (
        moveSlotId &&
        swapMode &&
        activeMoveSlot &&
        activeMoveSlot.classId === cls.id &&
        moveSlotId !== slot.id
      ) {
        lastTapRef.current = null;
        executeMoveToCell(activeMoveSlot, cls.id, selectedDay, period);
        return;
      }

      if (moveSlotId === slot.id) {
        setMoveSlotId(null);
        setSwapMode(false);
      } else {
        setMoveSlotId(slot.id);
        setSwapMode(false);
        setDropWarning(null);
      }
      return;
    }

    lastTapRef.current = null;
    if (moveSlotId && activeMoveSlot && activeMoveSlot.classId === cls.id) {
      executeMoveToCell(activeMoveSlot, cls.id, selectedDay, period);
    }
  };

  const handleDropOnCell = (
    classId: string,
    dayIndex: number,
    period: PeriodTimeInfo
  ) => {
    if (!draggedSlot) return;
    executeMoveToCell(draggedSlot, classId, dayIndex, period);
  };

  const renderTrackTable = (
    track: ScheduleTrack,
    title: string,
    subtitle: string,
    headerBgClass: string,
    trackClasses: SchoolClass[],
    periods: PeriodTimeInfo[]
  ) => {
    if (trackClasses.length === 0) return null;
    const dayLimit = getMaxSlotsForDay(settings, track, selectedDay);
    const trackClassPeriodsMap = new Map(
      trackClasses.map((cls) => [cls.id, computeClassPeriodTimes(settings, cls)])
    );
    const hasSpecialRecessInTrack = Boolean(
      settings.specialRecess?.enabled &&
        trackClasses.some((cls) =>
          settings.specialRecess?.groups.some((g) => g.classIds.includes(cls.id))
        )
    );

    return (
      <div className="print-area bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-bold text-white ${
                track === 'KP27' ? 'bg-indigo-600' : 'bg-blue-600'
              }`}
            >
              {track === 'KP27' ? 'KP27' : secondaryTrackLabel}
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {title} — {days[selectedDay]}
                {settings.schoolName ? ` · ${settings.schoolName}` : ''}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            </div>
          </div>

          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            {trackClasses.length} kelas · {dayLimit} / {periods.length} slot ({days[selectedDay]})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className={`${headerBgClass} text-white`}>
                <th className="px-2.5 py-2 text-left font-bold border-r border-white/20 min-w-[108px] sticky left-0 bg-inherit z-10">
                  Kelas / Aliran
                </th>
                {periods.map((p) => {
                  const dayRule =
                    p.lockedSubjectByDay?.[selectedDay] ??
                    p.lockedSubjectByDay?.[-1];
                  const hasExplicitLocks = Boolean(
                    p.lockedSubjectByDay &&
                      Object.keys(p.lockedSubjectByDay).length > 0
                  );
                  const defaultKokoDay = getDefaultKokurikulumDayIndex(
                    settings.dayPattern
                  );
                  const allTrackClassesRehat = hasSpecialRecessInTrack
                    ? trackClasses.every(
                        (cls) =>
                          trackClassPeriodsMap.get(cls.id)?.[p.periodIndex]
                            ?.kind === 'rehat'
                      )
                    : p.kind === 'rehat';
                  const effectiveDayKind =
                    allTrackClassesRehat
                      ? 'rehat'
                      : dayRule
                      ? dayRule.kind
                      : hasExplicitLocks
                      ? 'pdp'
                      : p.kind === 'perhimpunan'
                      ? selectedDay === 0
                        ? 'perhimpunan'
                        : 'pdp'
                      : p.kind === 'kokurikulum'
                      ? selectedDay === defaultKokoDay
                        ? 'kokurikulum'
                        : 'pdp'
                      : p.kind === 'rehat'
                      ? 'pdp'
                      : p.kind;

                  return (
                    <th
                      key={p.id}
                      className={`px-1.5 py-2 text-center font-bold border-r border-white/20 ${
                        effectiveDayKind === 'rehat'
                          ? 'bg-amber-500 min-w-[68px] w-[68px]'
                          : effectiveDayKind === 'pembentukan_karakter'
                          ? 'bg-indigo-800 min-w-[78px]'
                          : effectiveDayKind === 'literasi'
                          ? 'bg-sky-700 min-w-[78px]'
                          : effectiveDayKind === 'numerasi'
                          ? 'bg-violet-700 min-w-[78px]'
                          : effectiveDayKind === 'kokurikulum'
                          ? 'bg-emerald-700 min-w-[78px]'
                          : effectiveDayKind === 'lain_lain'
                          ? 'bg-cyan-700 min-w-[78px]'
                          : effectiveDayKind === 'perhimpunan'
                          ? 'bg-teal-700 min-w-[68px]'
                          : 'min-w-[80px]'
                      }`}
                    >
                      <div className="text-[11px]">
                        {effectiveDayKind === 'rehat'
                          ? 'REHAT'
                          : `Slot ${p.periodNumber}`}
                      </div>
                      <div className="text-[9.5px] font-mono-tabular font-normal opacity-90 whitespace-nowrap">
                        {p.start}-{p.end}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {trackClasses.map((cls) => {
                const isClassLocked = Boolean(cls.isScheduleLocked);
                const clsPeriods =
                  trackClassPeriodsMap.get(cls.id) ?? periods;
                return (
                  <tr
                    key={cls.id}
                    className={
                      isClassLocked
                        ? 'bg-amber-50/25 dark:bg-amber-950/20'
                        : 'hover:bg-slate-50/40 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td
                      className={`px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800 sticky left-0 z-10 ${
                        isClassLocked
                          ? 'bg-amber-50 dark:bg-amber-950/80'
                          : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                        {cls.name}
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <span
                          className={`text-[10px] font-semibold ${
                            cls.defaultCurriculum === 'KP27'
                              ? 'text-indigo-700 dark:text-indigo-400'
                              : cls.defaultCurriculum === 'KSSR'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-blue-700 dark:text-blue-400'
                          }`}
                        >
                          {cls.defaultCurriculum}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleLockClass(cls.id)}
                          title={
                            isClassLocked
                              ? 'Jadual kelas ini dikunci. Klik untuk buka kunci.'
                              : 'Kunci seluruh jadual kelas ini supaya tidak berubah apabila dijana semula.'
                          }
                          className={`no-print inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors ${
                            isClassLocked
                              ? 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-200'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300'
                          }`}
                        >
                          {isClassLocked ? (
                            <>
                              <Lock className="w-2.5 h-2.5" />
                              Dikunci
                            </>
                          ) : (
                            <>
                              <Unlock className="w-2.5 h-2.5" />
                              Kunci
                            </>
                          )}
                        </button>
                      </div>
                    </td>

                    {periods.map((p) => {
                      const clsP = clsPeriods[p.periodIndex] ?? p;
                      if (clsP.periodIndex >= dayLimit) {
                        return (
                          <td
                            key={p.id}
                            className="bg-slate-100/90 dark:bg-slate-800/80 border-r border-slate-200 dark:border-slate-800 text-center text-[10px] font-semibold text-slate-400 select-none"
                            title={`Slot di luar had (${dayLimit} slot pada ${days[selectedDay]})`}
                          >
                            Pulang Awal
                          </td>
                        );
                      }

                      if (clsP.kind === 'rehat') {
                        return (
                          <td
                            key={p.id}
                            className="bg-amber-50/80 dark:bg-amber-950/40 border-r border-slate-200 dark:border-slate-800 text-center text-[10px] font-bold text-amber-800 dark:text-amber-300 select-none px-1"
                          >
                            <div>REHAT</div>
                            {hasSpecialRecessInTrack && (
                              <div className="text-[8.5px] font-mono-tabular font-normal text-amber-700 dark:text-amber-400 whitespace-nowrap">
                                {clsP.start}-{clsP.end}
                              </div>
                            )}
                          </td>
                        );
                      }

                      const slot = timetable.find(
                        (s) =>
                          s.classId === cls.id &&
                          s.dayIndex === selectedDay &&
                          s.periodIndex === p.periodIndex
                      );
                      const isClash = slot ? clashSlotIds.has(slot.id) : false;
                      const isSameRowAsDragged = Boolean(
                        draggedSlot && draggedSlot.classId === cls.id
                      );
                      const isSameRowAsActive = Boolean(
                        activeMoveSlot && activeMoveSlot.classId === cls.id
                      );
                      const isHovered =
                        hoverTarget &&
                        hoverTarget.classId === cls.id &&
                        hoverTarget.dayIndex === selectedDay &&
                        hoverTarget.periodIndex === p.periodIndex;
                      const hasHoverClash = isHovered && hoverClashes.length > 0;
                      const cellKey = `${cls.id}_${selectedDay}_${p.periodIndex}`;
                      const isSuggestedEmpty =
                        !slot && suggestedEmptyKeys.has(cellKey);
                      const isConflictEmpty =
                        !slot && conflictEmptyKeys.has(cellKey);
                      const isActiveMovingCard = Boolean(
                        slot && activeMoveSlot?.id === slot.id
                      );

                      const subj = slot?.subjectId
                        ? subjectMap.get(slot.subjectId)
                        : undefined;
                      const mergedSubj = slot?.mergedSubjectId
                        ? subjectMap.get(slot.mergedSubjectId)
                        : undefined;
                      const slotTeachers = slot
                        ? slot.teacherIds
                            .map((tid) => teacherMap.get(tid))
                            .filter((t): t is Teacher => Boolean(t))
                        : [];
                      const primaryTeacherIdsList = slot
                        ? slot.primaryTeacherIds ??
                          (mergedSubj
                            ? slot.teacherIds.filter(
                                (id) => !slot.mergedTeacherIds?.includes(id)
                              )
                            : slot.teacherIds)
                        : [];
                      const primaryTeachers = primaryTeacherIdsList
                        .map((tid) => teacherMap.get(tid))
                        .filter((t): t is Teacher => Boolean(t));
                      const mergedTeachers = (slot?.mergedTeacherIds ?? [])
                        .map((tid) => teacherMap.get(tid))
                        .filter((t): t is Teacher => Boolean(t));
                      const tCodes = slotTeachers.map(
                        (t) => t.code || t.name.split(' ')[0]
                      );
                      const primaryTCodes = primaryTeachers.map(
                        (t) => t.code || t.name.split(' ')[0]
                      );
                      const mergedTCodes = mergedTeachers.map(
                        (t) => t.code || t.name.split(' ')[0]
                      );
                      const isPerhimpunan = slot?.slotKind === 'perhimpunan';
                      const isRehatSlot = slot?.slotKind === 'rehat';
                      const isPk = slot?.slotKind === 'pembentukan_karakter';
                      const isLit = slot?.slotKind === 'literasi';
                      const isNum = slot?.slotKind === 'numerasi';
                      const isKoko = slot?.slotKind === 'kokurikulum';
                      const isLain = slot?.slotKind === 'lain_lain';
                      const isMergedCard = Boolean(slot && mergedSubj);
                      const isCoTeachCard =
                        !isMergedCard &&
                        Boolean(slot?.isCoTeaching) &&
                        slotTeachers.length >= 2;

                      return (
                        <td
                          key={p.id}
                          onDragOver={(e) => {
                            if (isSameRowAsDragged) {
                              e.preventDefault();
                              setHoverTarget({
                                classId: cls.id,
                                dayIndex: selectedDay,
                                periodIndex: clsP.periodIndex,
                              });
                            }
                          }}
                          onDragLeave={() => {
                            if (isHovered) setHoverTarget(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleDropOnCell(cls.id, selectedDay, clsP);
                          }}
                          onClick={(e) =>
                            handleCellClick(e, cls, clsP, slot, isClassLocked)
                          }
                          onDoubleClick={(e) => {
                            const target = e.target as HTMLElement | null;
                            if (target?.closest('button')) return;
                            if (isClassLocked) {
                              setDropWarning(
                                `Jadual kelas ${cls.name} dikunci. Klik ikon kunci kelas untuk menyunting slot.`
                              );
                              return;
                            }
                            openSlotEditor(cls, selectedDay, clsP, slot ?? null);
                          }}
                          className={`p-1 border-r border-slate-200 dark:border-slate-800 align-middle transition-colors touch-manipulation ${
                            hasHoverClash
                              ? 'bg-red-100 dark:bg-red-950/60 ring-2 ring-inset ring-red-500'
                              : isActiveMovingCard && !swapMode
                              ? 'slot-selected-blue-cell'
                              : isHovered && isSuggestedEmpty
                              ? 'bg-emerald-300 dark:bg-emerald-800/90 ring-2 ring-inset ring-emerald-700'
                              : isHovered
                              ? 'bg-blue-100/70 dark:bg-blue-950/60 ring-2 ring-inset ring-blue-500'
                              : isSuggestedEmpty
                              ? 'slot-suggest-glow'
                              : isConflictEmpty
                              ? 'bg-rose-50/70 dark:bg-rose-950/35 ring-1 ring-inset ring-rose-300 dark:ring-rose-800'
                              : isSameRowAsActive
                              ? 'bg-blue-50/20 dark:bg-blue-950/20'
                              : ''
                          }`}
                        >
                          {slot ? (
                            <div
                              draggable={!isClassLocked}
                              onDragStart={() => {
                                if (isClassLocked) return;
                                lastTapRef.current = null;
                                setDraggedSlotId(slot.id);
                                setMoveSlotId(null);
                                setSwapMode(false);
                                setDropWarning(null);
                              }}
                              onDragEnd={() => {
                                setDraggedSlotId(null);
                                setHoverTarget(null);
                              }}
                              title={
                                isClassLocked
                                  ? 'Jadual kelas dikunci'
                                  : '1× ketik: pilih (biru) & papar slot kosong sesuai (hijau) · 2× ketik: sunting & kunci · Seret: pindah/tukar'
                              }
                              className={`group relative rounded-md border px-1.5 py-1 select-none touch-manipulation transition-all ${
                                isClassLocked
                                  ? 'cursor-default'
                                  : 'cursor-grab active:cursor-grabbing'
                              } ${
                                isActiveMovingCard
                                  ? swapMode
                                    ? 'ring-2 ring-amber-500 dark:ring-amber-400 border-amber-500 bg-amber-100 dark:bg-amber-950/70'
                                    : 'slot-selected-blue border-blue-600 text-slate-900 dark:text-white'
                                  : isClash
                                  ? 'bg-red-50 dark:bg-red-950/70 border-red-400 text-red-950 dark:text-red-100 ring-1 ring-red-400'
                                  : isPerhimpunan
                                  ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-950 dark:text-teal-100'
                                  : isRehatSlot
                                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                                  : isPk
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-950 dark:text-indigo-100'
                                  : isLit
                                  ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-950 dark:text-sky-100'
                                  : isNum
                                  ? 'bg-violet-50 dark:bg-violet-950/60 border-violet-300 dark:border-violet-700 text-violet-950 dark:text-violet-100'
                                  : isKoko
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
                                  : isLain
                                  ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-300 dark:border-cyan-700 text-cyan-950 dark:text-cyan-100'
                                  : isMergedCard || isCoTeachCard
                                  ? 'bg-white dark:bg-slate-800 border-indigo-300 dark:border-indigo-700 text-slate-900 dark:text-slate-100'
                                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-blue-400'
                              } ${
                                !isActiveMovingCard &&
                                moveSlotId &&
                                swapMode &&
                                isSameRowAsActive
                                  ? 'hover:ring-2 hover:ring-amber-400'
                                  : ''
                              }`}
                            >
                              {!isClassLocked && (
                                <div className="flex items-center justify-end gap-0.5 absolute top-0.5 right-0.5 z-20 no-print">
                                  {isClash && (
                                    <AlertTriangle className="w-3 h-3 text-red-600 dark:text-red-400" />
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      lastTapRef.current = null;
                                      if (moveSlotId === slot.id && swapMode) {
                                        setMoveSlotId(null);
                                        setSwapMode(false);
                                      } else {
                                        setMoveSlotId(slot.id);
                                        setSwapMode(true);
                                        setDropWarning(null);
                                      }
                                    }}
                                    title={
                                      moveSlotId === slot.id && swapMode
                                        ? 'Batal tukar slot'
                                        : 'Tukar dengan slot lain dalam kelas ini'
                                    }
                                    className={`p-0.5 rounded transition-opacity ${
                                      moveSlotId === slot.id && swapMode
                                        ? 'bg-amber-600 text-white opacity-100'
                                        : moveSlotId === slot.id
                                        ? 'bg-emerald-600 text-white opacity-100'
                                        : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950'
                                    }`}
                                    aria-label="Tukar slot"
                                  >
                                    <ArrowLeftRight className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleLockSlot(slot.id);
                                    }}
                                    title={
                                      slot.locked
                                        ? 'Slot dikunci (klik untuk buka kunci)'
                                        : 'Klik untuk kunci slot'
                                    }
                                    className={`p-0.5 rounded ${
                                      slot.locked
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'opacity-0 group-hover:opacity-100 text-slate-300 hover:text-amber-600'
                                    }`}
                                  >
                                    <Lock className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openSlotEditor(cls, selectedDay, clsP, slot);
                                    }}
                                    title="Sunting subjek / guru / kunci (atau 2× klik slot)"
                                    className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-slate-300 hover:text-blue-600 rounded"
                                  >
                                    <GripVertical className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              )}

                              {isMergedCard && mergedSubj ? (
                                <div
                                  className="relative min-h-12 rounded overflow-hidden border border-indigo-200/90 dark:border-indigo-700/80"
                                  title={`${subj?.name || slot.customLabel || ''} (${
                                    primaryTeachers.map((t) => t.name).join(' + ') || '-'
                                  }) / ${mergedSubj.name} (${
                                    mergedTeachers.map((t) => t.name).join(' + ') || '-'
                                  })`}
                                >
                                  <svg
                                    viewBox="0 0 100 100"
                                    preserveAspectRatio="none"
                                    className="absolute inset-0 w-full h-full pointer-events-none"
                                    aria-hidden="true"
                                  >
                                    <polygon points="0,0 100,0 0,100" fill="#E0F2FE" />
                                    <polygon points="100,0 100,100 0,100" fill="#EDE9FE" />
                                    <line
                                      x1="0"
                                      y1="100"
                                      x2="100"
                                      y2="0"
                                      stroke="#6366F1"
                                      strokeWidth="1.8"
                                      vectorEffect="non-scaling-stroke"
                                    />
                                  </svg>
                                  <div className="relative z-10 min-h-12 flex flex-col justify-between gap-1 px-1 py-0.5 leading-tight">
                                    <div className="flex flex-col items-start max-w-[85%] text-sky-950">
                                      <div className="flex items-center gap-0.5">
                                        {subj && (
                                          <CuteSubjectIcon
                                            iconKey={subj.iconKey}
                                            color={isClash ? '#DC2626' : subj.color}
                                            size={10}
                                          />
                                        )}
                                        <span className="font-extrabold text-[11px] leading-none truncate">
                                          {subj
                                            ? subj.code || subj.name
                                            : slot.customLabel || 'SUB 1'}
                                        </span>
                                      </div>
                                      <span className="text-[9px] font-mono-tabular font-semibold break-words leading-tight text-sky-900/90">
                                        {primaryTCodes.length > 0
                                          ? primaryTCodes.join('/')
                                          : 'Belum tag'}
                                      </span>
                                    </div>
                                    <div className="flex flex-col items-end max-w-[85%] self-end text-indigo-950">
                                      <div className="flex items-center gap-0.5">
                                        <span className="font-extrabold text-[11px] leading-none truncate">
                                          {mergedSubj.code || mergedSubj.name}
                                        </span>
                                        <CuteSubjectIcon
                                          iconKey={mergedSubj.iconKey}
                                          color={isClash ? '#DC2626' : mergedSubj.color}
                                          size={10}
                                        />
                                      </div>
                                      <span className="text-[9px] font-mono-tabular font-semibold break-words text-right leading-tight text-indigo-900/90">
                                        {mergedTCodes.length > 0
                                          ? mergedTCodes.join('/')
                                          : 'Belum tag'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center justify-center gap-1 px-2 pt-0.5">
                                    {subj ? (
                                      <CuteSubjectIcon
                                        iconKey={subj.iconKey}
                                        color={isClash ? '#DC2626' : subj.color}
                                        size={13}
                                      />
                                    ) : null}
                                    <span
                                      className="font-extrabold tracking-tight text-center leading-tight truncate text-sm"
                                      title={
                                        isPerhimpunan
                                          ? 'Perhimpunan (PER)'
                                          : isRehatSlot
                                          ? 'REHAT'
                                          : subj?.name ||
                                            slot.customActivityName ||
                                            slot.customLabel
                                      }
                                    >
                                      {subj
                                        ? subj.code || subj.name
                                        : isPerhimpunan
                                        ? 'PER'
                                        : isRehatSlot
                                        ? 'REHAT'
                                        : slot.customLabel || 'Aktiviti'}
                                    </span>
                                  </div>

                                  {isPerhimpunan || isRehatSlot ? null : isCoTeachCard ? (
                                    slotTeachers.length > 2 ? (
                                      <div
                                        className="mt-1 rounded overflow-hidden border border-indigo-200/90 dark:border-indigo-700/80 bg-gradient-to-br from-sky-50 via-indigo-50/80 to-violet-50 dark:from-indigo-950/60 dark:via-slate-900/80 dark:to-violet-950/50 px-1 py-1"
                                        title={slotTeachers.map((t) => t.name).join(' + ')}
                                      >
                                        <div className="flex items-center justify-between gap-1 px-0.5 pb-0.5 mb-0.5 border-b border-indigo-200/70 dark:border-indigo-700/60">
                                          <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300 leading-none">
                                            <Users className="w-2.5 h-2.5 shrink-0" />
                                            Co-Teach
                                          </span>
                                          <span className="text-[8px] font-mono-tabular font-bold text-indigo-700 dark:text-indigo-300 leading-none">
                                            {slotTeachers.length} guru
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-0.5">
                                          {slotTeachers.map((t) => (
                                            <div
                                              key={t.id}
                                              className="flex items-center gap-1 min-w-0 rounded-xs bg-white/80 dark:bg-slate-800/80 px-1 py-0.5"
                                              title={t.name}
                                            >
                                              <span
                                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                                style={{
                                                  backgroundColor: t.avatarColor,
                                                }}
                                              />
                                              <span className="truncate font-mono-tabular text-[9px] font-bold text-slate-900 dark:text-slate-100 leading-none">
                                                {t.code || t.name.split(' ')[0]}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    ) : (
                                      <div
                                        className="mt-1 relative h-8 rounded overflow-hidden border border-indigo-200/90"
                                        title={slotTeachers.map((t) => t.name).join(' + ')}
                                      >
                                        <svg
                                          viewBox="0 0 100 100"
                                          preserveAspectRatio="none"
                                          className="absolute inset-0 w-full h-full pointer-events-none"
                                          aria-hidden="true"
                                        >
                                          <polygon points="0,0 100,0 0,100" fill="#E0F2FE" />
                                          <polygon points="100,0 100,100 0,100" fill="#EDE9FE" />
                                          <line
                                            x1="0"
                                            y1="100"
                                            x2="100"
                                            y2="0"
                                            stroke="#6366F1"
                                            strokeWidth="1.8"
                                            vectorEffect="non-scaling-stroke"
                                          />
                                        </svg>
                                        <div className="relative z-10 h-full flex flex-col justify-between px-1 py-0.5 text-[9.5px] font-bold leading-none">
                                          <div className="flex items-center gap-0.5 text-blue-950 max-w-[85%]">
                                            <span
                                              className="w-1.5 h-1.5 rounded-full shrink-0"
                                              style={{
                                                backgroundColor:
                                                  slotTeachers[0].avatarColor,
                                              }}
                                            />
                                            <span className="truncate font-mono-tabular">
                                              {slotTeachers[0].code ||
                                                slotTeachers[0].name.split(' ')[0]}
                                            </span>
                                          </div>
                                          <div className="flex items-center justify-end gap-0.5 text-indigo-950 max-w-[85%] self-end">
                                            <span className="truncate font-mono-tabular">
                                              {slotTeachers[1].code ||
                                                slotTeachers[1].name.split(' ')[0]}
                                            </span>
                                            <span
                                              className="w-1.5 h-1.5 rounded-full shrink-0"
                                              style={{
                                                backgroundColor:
                                                  slotTeachers[1].avatarColor,
                                              }}
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    )
                                  ) : (isKoko || isLain) && tCodes.length === 0 ? null : (
                                    <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-slate-600 dark:text-slate-300 text-center">
                                      <span
                                        className={`font-mono-tabular font-semibold ${
                                          tCodes.length > 2
                                            ? 'break-words leading-tight'
                                            : 'truncate'
                                        }`}
                                      >
                                        {tCodes.length > 0 ? (
                                          tCodes.join('/')
                                        ) : (
                                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                            Belum tag
                                          </span>
                                        )}
                                      </span>
                                      {slot.isCoTeaching && (
                                        <Users
                                          className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400 shrink-0"
                                          aria-label="Co-Teaching"
                                        />
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ) : isClassLocked ? (
                            <div className="w-full h-9 flex items-center justify-center text-[10px] text-slate-300 dark:text-slate-600">
                              —
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                lastTapRef.current = null;
                                if (
                                  moveSlotId &&
                                  activeMoveSlot &&
                                  activeMoveSlot.classId === cls.id
                                ) {
                                  executeMoveToCell(
                                    activeMoveSlot,
                                    cls.id,
                                    selectedDay,
                                    clsP
                                  );
                                  return;
                                }
                                openSlotEditor(cls, selectedDay, clsP, null);
                              }}
                              className={`w-full h-9 rounded-md border border-dashed flex items-center justify-center text-[10px] transition-colors ${
                                isSuggestedEmpty
                                  ? 'border-emerald-500 text-emerald-800 dark:text-emerald-200 font-bold'
                                  : isConflictEmpty
                                  ? 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-300 font-semibold text-[9px]'
                                  : 'border-transparent hover:border-blue-300 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 text-slate-300 hover:text-blue-600'
                              }`}
                              title={
                                isSuggestedEmpty
                                  ? 'Slot kosong cadangan (tiada pertembungan guru)'
                                  : isConflictEmpty
                                  ? 'Guru bertembung pada slot ini'
                                  : 'Klik untuk kunci subjek atau perhimpunan pada slot ini'
                              }
                            >
                              {isSuggestedEmpty ? (
                                isHovered
                                  ? 'Lepas'
                                  : moveSlotId
                                  ? 'Pindah'
                                  : 'Sesuai'
                              ) : isConflictEmpty ? (
                                'Bertembung'
                              ) : isSameRowAsDragged ? (
                                'Lepas'
                              ) : (
                                <Plus className="w-3 h-3 opacity-60 no-print" />
                              )}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const trackFilterButtons: { id: 'ALL' | ScheduleTrack; label: string }[] =
    settings.schoolLevel === 'menengah' && kp27Classes.length === 0
      ? [
          { id: 'ALL', label: 'Semua Jadual Induk' },
          { id: 'KSSR_KSSM', label: `KSSM (${kssrClasses.length})` },
        ]
      : [
          { id: 'ALL', label: 'Semua Jadual Induk' },
          { id: 'KP27', label: `KP27 (${kp27Classes.length})` },
          {
            id: 'KSSR_KSSM',
            label: `${secondaryTrackLabel} (${kssrClasses.length})`,
          },
        ];

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="jadual-induk" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {settings.schoolLevel === 'rendah'
                ? 'Jadual Induk (KP27 & KSSR Terasing)'
                : 'Jadual Induk (Aliran KSSM)'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              1× klik slot subjek untuk papar cadangan slot kosong (hijau), 2× klik untuk sunting & kunci slot, atau seret & lepas untuk pindah/tukar.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canUndo && (
            <button
              type="button"
              onClick={requestUndoWithConfirm}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undur Gerakan
            </button>
          )}
          <button
            type="button"
            disabled={timetable.length === 0}
            onClick={requestResetWithConfirm}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
            title="Kosongkan slot janaan jadual bagi kelas yang tidak dikunci"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset Janaan
          </button>
          <button
            type="button"
            disabled={timetable.length === 0}
            onClick={onExportPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            Eksport PDF
          </button>
          <button
            type="button"
            disabled={timetable.length === 0}
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Eksport Excel
          </button>
          <button
            type="button"
            disabled={timetable.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
            Cetak
          </button>
        </div>
      </div>

      {/* Real-time Clash Warning Banner */}
      {(clashes.length > 0 || dropWarning) && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-red-900 dark:text-red-200">
                Amaran Pertembungan Masa Guru ({clashes.length} slot terlibat)
              </h3>
              {dropWarning && (
                <p className="text-xs font-semibold text-red-800 dark:text-red-300">
                  {dropWarning}
                </p>
              )}
              {clashes.length > 0 && (
                <ul className="text-xs text-red-800 dark:text-red-300 space-y-0.5 list-disc list-inside">
                  {Array.from(new Set(clashes.map((c) => c.message)))
                    .slice(0, 5)
                    .map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                </ul>
              )}
            </div>
          </div>
          {canUndo && (
            <button
              type="button"
              onClick={requestUndoWithConfirm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-800 dark:text-red-200 bg-white dark:bg-slate-900 border border-red-300 dark:border-red-700 rounded-lg hover:bg-red-100 shrink-0 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undur ke Susunan Asal
            </button>
          )}
        </div>
      )}

      {/* Drag Hover Live Clash Preview (fixed to avoid table layout shift) */}
      {hoverClashes.length > 0 && (
        <div className="no-print fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl bg-amber-50 dark:bg-amber-950 border border-amber-400 dark:border-amber-600 rounded-xl px-4 py-2.5 shadow-xl flex items-center gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 pointer-events-none">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            Perhatian jika dilepaskan di sini: {hoverClashes[0].message}
          </span>
        </div>
      )}

      {/* Generation Summary */}
      {lastReport && timetable.length > 0 && (
        <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Ringkasan Janaan Pintar:
              </span>
              <span className="font-mono-tabular">
                {lastReport.placedPeriods} / {lastReport.requestedPeriods} waktu PdP
              </span>
              {lastReport.lockedPreservedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-amber-700 dark:text-amber-400 font-semibold">
                    {lastReport.lockedPreservedCount} slot terkunci dikekalkan
                  </span>
                </>
              )}
              {(settings.schoolLevel === 'rendah' || kp27Classes.length > 0) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                    KP27 ({kp27Classes.length} kelas)
                  </span>
                  <span aria-hidden="true">/</span>
                </>
              )}
              <span className="font-semibold text-blue-700 dark:text-blue-400">
                {secondaryTrackLabel} ({kssrClasses.length} kelas)
              </span>
            </div>
          </div>

          {lastReport.unplacedItems.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg p-3 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-semibold mb-1">
                Waktu tidak dapat dimuatkan tanpa pertembungan ({lastReport.unplacedItems.length} item):
              </p>
              <ul className="space-y-0.5 list-disc list-inside">
                {lastReport.unplacedItems.map((u) => (
                  <li key={u.mappingId}>
                    <strong>{u.className}</strong> — {u.subjectName} ({u.teacherNames.join(' + ')}, {u.curriculum}): baki{' '}
                    <span className="font-mono-tabular font-semibold">
                      {u.remainingPeriods}
                    </span>{' '}
                    waktu ({u.reason})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {classes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
            <CutePanelIcon kind="jadual-induk" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Tiada kelas berdaftar lagi
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Daftarkan Guru, Kelas, Subjek dan Pemetaan Jadual dahulu, kemudian klik{' '}
            <strong>Jana Jadual Automatik</strong>.
          </p>
          <button
            type="button"
            onClick={onGenerate}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <Sparkles className="w-4 h-4" />
            Jana Jadual Automatik
          </button>
        </div>
      ) : (
        <>
          {/* Day Tabs & Track Filter */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
              {days.map((dayName, dIdx) => {
                const dayClashCount = clashes.filter(
                  (c) => c.dayIndex === dIdx
                ).length;
                return (
                  <button
                    key={dayName}
                    type="button"
                    onClick={() => setSelectedDay(dIdx)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      selectedDay === dIdx
                        ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{dayName}</span>
                    {dayClashCount > 0 && (
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
              {trackFilterButtons.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrackFilter(t.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trackFilter === t.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {timetable.length === 0 && (
            <div className="no-print bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900 dark:text-blue-200">
              <span>
                Anda boleh klik mana-mana kotak kosong (+) di bawah untuk <strong>kunci awal subjek atau perhimpunan</strong> sebelum menekan butang <strong>Jana Jadual Automatik</strong>.
              </span>
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Jana Jadual Automatik
              </button>
            </div>
          )}

          {/* SEPARATED MASTER TIMETABLE TABLES */}
          <div className="space-y-6">
            {(trackFilter === 'ALL' || trackFilter === 'KP27') &&
              renderTrackTable(
                'KP27',
                'Jadual Induk Aliran KP27',
                'Menggunakan susunan waktu khas KP27 (termasuk Pembentukan Karakter & Rehat KP27)',
                'bg-indigo-700',
                kp27Classes,
                kp27Periods
              )}

            {(trackFilter === 'ALL' || trackFilter === 'KSSR_KSSM') &&
              renderTrackTable(
                'KSSR_KSSM',
                `Jadual Induk Aliran ${secondaryTrackLabel}`,
                `Menggunakan susunan waktu standard ${secondaryTrackLabel}`,
                'bg-blue-700',
                kssrClasses,
                kssrPeriods
              )}
          </div>
        </>
      )}

      {/* Floating Bottom Dock for Selected Slot (no vertical layout shift) */}
      {activeMoveSlot && !editingCell && (
        <div className="no-print fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-3xl no-glass bg-white dark:bg-slate-900 border-2 border-emerald-500 dark:border-emerald-500 rounded-xl px-3.5 py-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100">
          <div className="flex items-center gap-2 font-semibold min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="leading-snug">
              <strong className="text-blue-700 dark:text-blue-300">
                {(() => {
                  const s = activeMoveSlot.subjectId
                    ? subjectMap.get(activeMoveSlot.subjectId)
                    : undefined;
                  const c = classes.find((x) => x.id === activeMoveSlot.classId);
                  const lbl =
                    s?.code || s?.name || activeMoveSlot.customLabel || 'Slot';
                  return `${c?.name ?? ''} · ${lbl} (${days[activeMoveSlot.dayIndex]} Slot ${activeMoveSlot.periodIndex + 1})`;
                })()}
              </strong>
              {' · '}
              <strong className="font-mono-tabular text-emerald-700 dark:text-emerald-300">
                {suggestedEmptyKeys.size} slot kosong sesuai ({days[selectedDay]})
              </strong>
              {moveSlotId && (
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  {swapMode
                    ? ' — ketik slot lain kelas sama untuk tukar'
                    : ' — ketik petak hijau untuk pindah (boleh tukar tab hari) · 2× ketik untuk sunting'}
                </span>
              )}
            </span>
          </div>
          {moveSlotId && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSwapMode((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border rounded-md transition-colors ${
                  swapMode
                    ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                }`}
              >
                <ArrowLeftRight className="w-3 h-3" />
                {swapMode ? 'Tukar Aktif' : 'Tukar Slot'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetCls = classes.find(
                    (c) => c.id === activeMoveSlot.classId
                  );
                  if (!targetCls) return;
                  const targetPeriod = computeClassPeriodTimes(
                    settings,
                    targetCls
                  ).find(
                    (pr) => pr.periodIndex === activeMoveSlot.periodIndex
                  );
                  if (targetPeriod) {
                    openSlotEditor(
                      targetCls,
                      activeMoveSlot.dayIndex,
                      targetPeriod,
                      activeMoveSlot
                    );
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-blue-600 text-white border border-blue-700 rounded-md hover:bg-blue-700"
              >
                <Pencil className="w-3 h-3" />
                Sunting
              </button>
              <button
                type="button"
                onClick={() => {
                  lastTapRef.current = null;
                  clearMoveState();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="w-3 h-3" />
                Batal
              </button>
            </div>
          )}
        </div>
      )}

      {/* Slot Editor / Lock Modal */}
      {editingCell && (
        <SlotEditorModal
          cls={editingCell.cls}
          dayName={days[editingCell.dayIndex]}
          dayIndex={editingCell.dayIndex}
          periodIndex={editingCell.period.periodIndex}
          periodNumber={editingCell.period.periodNumber}
          timeLabel={editingCell.period.label}
          existingSlot={editingCell.existingSlot}
          subjects={subjects}
          teachers={teachers}
          mappings={mappings}
          classTimetableSlots={timetable.filter(
            (s) => s.classId === editingCell.cls.id
          )}
          onSaveSlot={onSaveManualSlot}
          onClearSlot={onClearManualSlot}
          onClose={() => setEditingCell(null)}
        />
      )}

      <ConfirmPromptModal
        prompt={promptModal}
        onClose={() => setPromptModal(null)}
      />
    </div>
  );
};
