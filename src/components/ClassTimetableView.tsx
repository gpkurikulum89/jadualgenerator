import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClashInfo,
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
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';

interface ClassTimetableViewProps {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  timetable: TimetableSlot[];
  clashes: ClashInfo[];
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
  onResetClassTimetable: (classId: string) => void;
  onUndoLastMove: () => void;
  canUndo: boolean;
  onExportClassPDF: (classId: string | 'ALL') => void;
  onExportExcel: () => void;
}

export const ClassTimetableView: React.FC<ClassTimetableViewProps> = ({
  settings,
  teachers,
  classes,
  subjects,
  mappings,
  timetable,
  clashes,
  onMoveOrSwapSlot,
  onSaveManualSlot,
  onClearManualSlot,
  onToggleLockSlot,
  onToggleLockClass,
  onResetClassTimetable,
  onUndoLastMove,
  canUndo,
  onExportClassPDF,
  onExportExcel,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    classes[0]?.id ?? ''
  );
  const [editingCell, setEditingCell] = useState<{
    dayIndex: number;
    period: PeriodTimeInfo;
    existingSlot: TimetableSlot | null;
  } | null>(null);
  const [draggedSlotId, setDraggedSlotId] = useState<string | null>(null);
  const [moveSlotId, setMoveSlotId] = useState<string | null>(null);
  const [swapMode, setSwapMode] = useState<boolean>(false);
  const [hoverTarget, setHoverTarget] = useState<{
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

  useEffect(() => {
    if (
      classes.length > 0 &&
      !classes.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const days = getDayNames(settings.dayPattern);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const clashSlotIds = new Set(clashes.map((c) => c.slotId));

  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const track = selectedClass
    ? getTrackForCurriculum(selectedClass.defaultCurriculum)
    : 'KSSR_KSSM';
  const periods = selectedClass
    ? computeClassPeriodTimes(settings, selectedClass)
    : computeTrackPeriodTimes(settings, track);
  const classSlots = timetable.filter((s) => s.classId === selectedClassId);
  const classSlotIdSet = new Set(classSlots.map((s) => s.id));
  const classClashes = clashes.filter((c) => classSlotIdSet.has(c.slotId));

  const draggedSlot = draggedSlotId
    ? classSlots.find((s) => s.id === draggedSlotId) ?? null
    : null;
  const activeMoveSlotId = draggedSlotId ?? moveSlotId;
  const activeMoveSlot = activeMoveSlotId
    ? classSlots.find((s) => s.id === activeMoveSlotId) ?? null
    : null;

  const { suggestedEmptyKeys, conflictEmptyKeys } = useMemo(() => {
    const suggested = new Set<string>();
    const conflicted = new Set<string>();
    if (!activeMoveSlot || !selectedClass || selectedClass.isScheduleLocked) {
      return { suggestedEmptyKeys: suggested, conflictEmptyKeys: conflicted };
    }
    const occupied = new Set(
      classSlots.map((s) => `${s.dayIndex}_${s.periodIndex}`)
    );
    days.forEach((_, dIdx) => {
      const limit = getMaxSlotsForDay(settings, track, dIdx);
      periods.forEach((p) => {
        if (p.kind === 'rehat' || p.periodIndex >= limit) return;
        const key = `${dIdx}_${p.periodIndex}`;
        if (occupied.has(key)) return;
        const predicted = previewMoveClashes({
          timetable,
          movingSlot: activeMoveSlot,
          targetClassId: selectedClass.id,
          targetDay: dIdx,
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
    });
    return { suggestedEmptyKeys: suggested, conflictEmptyKeys: conflicted };
  }, [
    activeMoveSlot,
    selectedClass,
    classSlots,
    days,
    settings,
    track,
    periods,
    timetable,
    teachers,
    classes,
  ]);

  const hoverClashes: ClashInfo[] =
    draggedSlot &&
    hoverTarget &&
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

  const requestResetClassWithConfirm = () => {
    if (!selectedClass) return;
    if (selectedClass.isScheduleLocked) {
      setPromptModal({
        variant: 'warning_only',
        title: 'Kelas Dikunci',
        description:
          'Kelas yang dikunci tidak boleh direset melainkan kunci dibuka dahulu.',
        warningText: `Jadual kelas ${selectedClass.name} sedang dikunci. Klik "Buka Kunci" terlebih dahulu jika mahu mereset kelas ini.`,
        confirmLabel: 'Faham',
      });
      return;
    }

    setPromptModal({
      variant: 'confirm_reset',
      title: 'Anda pasti?',
      description: `Adakah anda pasti mahu mereset semua slot janaan jadual bagi kelas ${selectedClass.name}?`,
      confirmLabel: 'Ya, Reset',
      cancelLabel: 'Tidak',
      onConfirm: () => {
        onResetClassTimetable(selectedClass.id);
        setDropWarning(null);
      },
    });
  };

  const executeMoveToCell = (
    movingSlot: TimetableSlot,
    dayIndex: number,
    period: PeriodTimeInfo
  ) => {
    if (!selectedClass) return;
    if (selectedClass.isScheduleLocked) {
      setDropWarning(
        `Jadual kelas ${selectedClass.name} telah dikunci. Sila buka kunci kelas dahulu untuk mengubah slot.`
      );
      clearMoveState();
      return;
    }
    if (period.kind === 'rehat') {
      setDropWarning('Slot tidak boleh diletakkan ke dalam waktu REHAT.');
      clearMoveState();
      return;
    }
    const dayLimit = getMaxSlotsForDay(settings, track, dayIndex);
    if (period.periodIndex >= dayLimit) {
      setDropWarning(
        'Slot ini melebihi had waktu hari pulang awal yang ditetapkan.'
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
      targetClassId: selectedClass.id,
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
    dayIndex: number,
    period: PeriodTimeInfo,
    existingSlot: TimetableSlot | null
  ) => {
    lastTapRef.current = null;
    clearMoveState();
    setEditingCell((prev) => {
      if (
        prev &&
        prev.dayIndex === dayIndex &&
        prev.period.periodIndex === period.periodIndex &&
        (prev.existingSlot?.id ?? null) === (existingSlot?.id ?? null)
      ) {
        return prev;
      }
      return {
        dayIndex,
        period,
        existingSlot,
      };
    });
  };

  const handleCellClick = (
    e: React.MouseEvent,
    dayIndex: number,
    period: PeriodTimeInfo,
    slot: TimetableSlot | undefined,
    isClassLocked: boolean
  ) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;

    if (isClassLocked) {
      setDropWarning(
        `Jadual kelas ${selectedClass?.name} dikunci. Klik "Buka Kunci" dahulu untuk menyunting slot.`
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
        openSlotEditor(dayIndex, period, slot);
        return;
      }
      lastTapRef.current = { slotId: slot.id, time: now };

      if (moveSlotId && swapMode && moveSlotId !== slot.id) {
        const moving = classSlots.find((s) => s.id === moveSlotId);
        if (moving) {
          lastTapRef.current = null;
          executeMoveToCell(moving, dayIndex, period);
          return;
        }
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

    // Empty cell
    lastTapRef.current = null;
    if (moveSlotId) {
      const moving = classSlots.find((s) => s.id === moveSlotId);
      if (moving) {
        executeMoveToCell(moving, dayIndex, period);
        return;
      }
      setMoveSlotId(null);
      setSwapMode(false);
    }
    openSlotEditor(dayIndex, period, null);
  };

  const handleDropOnCell = (dayIndex: number, period: PeriodTimeInfo) => {
    if (!draggedSlot) return;
    executeMoveToCell(draggedSlot, dayIndex, period);
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="jadual-kelas" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Jadual Kelas
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              1× klik slot subjek untuk lihat cadangan slot kosong (hijau), 2× klik untuk sunting & kunci slot, atau seret & lepas untuk pindah/tukar.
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
            disabled={!selectedClass || classSlots.length === 0}
            onClick={requestResetClassWithConfirm}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset Kelas
          </button>
          <button
            type="button"
            disabled={!selectedClass || timetable.length === 0}
            onClick={() => onExportClassPDF(selectedClassId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            PDF Kelas Ini
          </button>
          <button
            type="button"
            disabled={classes.length === 0 || timetable.length === 0}
            onClick={() => onExportClassPDF('ALL')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            PDF Semua Kelas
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
            disabled={!selectedClass || timetable.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {classes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Tiada kelas berdaftar
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Daftar kelas di panel Daftar Kelas dan jana jadual terlebih dahulu.
          </p>
        </div>
      ) : (
        <>
          <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                Pilih Kelas:
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setDropWarning(null);
                  lastTapRef.current = null;
                  clearMoveState();
                }}
                className="flex-1 sm:flex-initial min-w-0 max-w-full px-3.5 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.defaultCurriculum})
                    {c.isScheduleLocked ? ' — Dikunci' : ''}
                  </option>
                ))}
              </select>

              {selectedClass && (
                <button
                  type="button"
                  onClick={() => onToggleLockClass(selectedClass.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap ${
                    selectedClass.isScheduleLocked
                      ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-200'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300'
                  }`}
                  title={
                    selectedClass.isScheduleLocked
                      ? 'Jadual kelas ini dikunci dan tidak akan terganggu semasa janaan semula. Klik untuk buka kunci.'
                      : 'Kunci seluruh jadual kelas ini supaya tidak berubah apabila jadual dijana semula.'
                  }
                >
                  {selectedClass.isScheduleLocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                      Jadual Dikunci (Buka Kunci)
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      Kunci Seluruh Jadual Kelas
                    </>
                  )}
                </button>
              )}
            </div>
            <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
              Jumlah slot diisi:{' '}
              <strong className="text-slate-900 dark:text-white">
                {classSlots.length}
              </strong>
              {' · '}
              <span className="text-amber-700 dark:text-amber-400 font-semibold">
                {classSlots.filter((s) => s.locked).length} slot dikunci
              </span>
            </div>
          </div>

          {selectedClass?.isScheduleLocked && (
            <div className="no-print bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  Seluruh jadual kelas <strong>{selectedClass.name}</strong> telah dikunci. Janaan semula atau reset tidak boleh dibuat selagi kunci tidak dibuka.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleLockClass(selectedClass.id)}
                className="px-2.5 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-md hover:bg-amber-100 shrink-0"
              >
                Buka Kunci
              </button>
            </div>
          )}

          {(classClashes.length > 0 || dropWarning) && (
            <div
              role="alert"
              className="no-print bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-red-900 dark:text-red-200">
                    Amaran Pertembungan Masa Guru ({classClashes.length} slot dalam kelas ini)
                  </h3>
                  {dropWarning && (
                    <p className="text-xs font-semibold text-red-800 dark:text-red-300">
                      {dropWarning}
                    </p>
                  )}
                  {classClashes.length > 0 && (
                    <ul className="text-xs text-red-800 dark:text-red-300 space-y-0.5 list-disc list-inside">
                      {Array.from(new Set(classClashes.map((c) => c.message)))
                        .slice(0, 4)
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

          {hoverClashes.length > 0 && (
            <div className="no-print fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl bg-amber-50 dark:bg-amber-950 border border-amber-400 dark:border-amber-600 rounded-xl px-4 py-2.5 shadow-xl flex items-center gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 pointer-events-none">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Perhatian jika dilepaskan di sini: {hoverClashes[0].message}
              </span>
            </div>
          )}

          {selectedClass && (
            <div className="print-area bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  {settings.schoolLogoDataUrl && (
                    <img
                      src={settings.schoolLogoDataUrl}
                      alt="Logo Sekolah"
                      className="w-10 h-10 object-contain rounded-lg bg-white border border-slate-200 p-0.5 shrink-0"
                    />
                  )}
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Jadual Kelas: {selectedClass.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {settings.schoolName ? `${settings.schoolName} · ` : ''}
                      Aliran {selectedClass.defaultCurriculum} (Susunan{' '}
                      {track === 'KP27'
                        ? 'KP27'
                        : settings.schoolLevel === 'rendah'
                        ? 'KSSR'
                        : 'KSSM'}
                      )
                      {(() => {
                        const gk =
                          selectedClass.classTeacherName?.trim() ||
                          (selectedClass.classTeacherId
                            ? teacherMap.get(selectedClass.classTeacherId)?.name
                            : '') ||
                          '';
                        return gk ? ` · Guru Kelas: ${gk}` : '';
                      })()}
                    </p>
                  </div>
                </div>
                <span className="no-print text-xs text-slate-500 dark:text-slate-400">
                  1× klik: cadangan slot kosong (hijau) · 2× klik: sunting & kunci · Seret: pindah/tukar
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr
                      className={`text-white ${
                        track === 'KP27' ? 'bg-indigo-700' : 'bg-blue-700'
                      }`}
                    >
                      <th
                        className={`px-2.5 py-2 text-left font-bold border-r border-white/20 w-20 min-w-[80px] sticky left-0 z-10 ${
                          track === 'KP27' ? 'bg-indigo-700' : 'bg-blue-700'
                        }`}
                      >
                        Hari / Slot
                      </th>
                      {periods.map((p) => {
                        const allDayKind = p.lockedSubjectByDay?.[-1]?.kind;
                        const hasSpecificOnly =
                          Boolean(
                            p.lockedSubjectByDay &&
                              Object.keys(p.lockedSubjectByDay).length > 0
                          ) && !allDayKind;
                        const colHeaderKind =
                          p.kind === 'rehat'
                            ? 'rehat'
                            : allDayKind
                            ? allDayKind
                            : hasSpecificOnly
                            ? 'pdp'
                            : p.kind === 'pembentukan_karakter' ||
                              p.kind === 'literasi' ||
                              p.kind === 'numerasi'
                            ? p.kind
                            : 'pdp';
                        return (
                          <th
                            key={p.id}
                            className={`px-1.5 py-2 text-center font-bold border-r border-white/20 ${
                              colHeaderKind === 'rehat'
                                ? 'bg-amber-500 w-[68px] min-w-[68px]'
                                : colHeaderKind === 'pembentukan_karakter'
                                ? 'bg-indigo-800 min-w-[78px]'
                                : colHeaderKind === 'literasi'
                                ? 'bg-sky-700 min-w-[78px]'
                                : colHeaderKind === 'numerasi'
                                ? 'bg-violet-700 min-w-[78px]'
                                : colHeaderKind === 'kokurikulum'
                                ? 'bg-emerald-700 min-w-[78px]'
                                : colHeaderKind === 'perhimpunan'
                                ? 'bg-teal-700 min-w-[68px]'
                                : 'min-w-[80px]'
                            }`}
                          >
                            <div className="text-[11px]">
                              {colHeaderKind === 'rehat'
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
                    {days.map((dayName, dayIndex) => {
                      const dayLimit = getMaxSlotsForDay(
                        settings,
                        track,
                        dayIndex
                      );
                      return (
                        <tr
                          key={dayName}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                        >
                          <td className="px-2.5 py-2 font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-800 sticky left-0 z-10">
                            <div className="text-xs">{dayName}</div>
                          </td>
                          {periods.map((p) => {
                            if (p.periodIndex >= dayLimit) {
                              return (
                                <td
                                  key={p.id}
                                  className="bg-slate-100/90 dark:bg-slate-800/80 border-r border-slate-200 dark:border-slate-800 text-center text-[10px] font-semibold text-slate-400 select-none align-middle"
                                  title={`Slot di luar had (${dayLimit} slot pada ${dayName})`}
                                >
                                  Pulang Awal
                                </td>
                              );
                            }

                            if (p.kind === 'rehat') {
                              return (
                                <td
                                  key={p.id}
                                  className="bg-amber-50 dark:bg-amber-950/40 border-r border-slate-200 dark:border-slate-800 text-center text-[10px] font-bold text-amber-800 dark:text-amber-300"
                                >
                                  REHAT
                                </td>
                              );
                            }

                            const slot = classSlots.find(
                              (s) =>
                                s.dayIndex === dayIndex &&
                                s.periodIndex === p.periodIndex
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
                            const isClash = slot
                              ? clashSlotIds.has(slot.id)
                              : false;
                            const isPerhimpunan =
                              slot?.slotKind === 'perhimpunan';
                            const isRehatSlot = slot?.slotKind === 'rehat';
                            const isPk =
                              slot?.slotKind === 'pembentukan_karakter';
                            const isLit = slot?.slotKind === 'literasi';
                            const isNum = slot?.slotKind === 'numerasi';
                            const isKoko =
                              slot?.slotKind === 'kokurikulum';
                            const isLain = slot?.slotKind === 'lain_lain';
                            const isMergedCard = Boolean(slot && mergedSubj);
                            const isCoTeachCard =
                              !isMergedCard &&
                              Boolean(slot?.isCoTeaching) &&
                              slotTeachers.length >= 2;

                            const isClassLocked = Boolean(
                              selectedClass?.isScheduleLocked
                            );
                            const isHovered =
                              hoverTarget &&
                              hoverTarget.dayIndex === dayIndex &&
                              hoverTarget.periodIndex === p.periodIndex;
                            const hasHoverClash =
                              isHovered && hoverClashes.length > 0;
                            const cellKey = `${dayIndex}_${p.periodIndex}`;
                            const isSuggestedEmpty =
                              !slot && suggestedEmptyKeys.has(cellKey);
                            const isConflictEmpty =
                              !slot && conflictEmptyKeys.has(cellKey);
                            const isActiveMovingCard = Boolean(
                              slot && activeMoveSlot?.id === slot.id
                            );

                            return (
                              <td
                                key={p.id}
                                onDragOver={(e) => {
                                  if (!isClassLocked && draggedSlot) {
                                    e.preventDefault();
                                    setHoverTarget({
                                      dayIndex,
                                      periodIndex: p.periodIndex,
                                    });
                                  }
                                }}
                                onDragLeave={() => {
                                  if (isHovered) setHoverTarget(null);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  if (!isClassLocked) {
                                    handleDropOnCell(dayIndex, p);
                                  }
                                }}
                                onClick={(e) =>
                                  handleCellClick(
                                    e,
                                    dayIndex,
                                    p,
                                    slot,
                                    isClassLocked
                                  )
                                }
                                onDoubleClick={(e) => {
                                  const target = e.target as HTMLElement | null;
                                  if (target?.closest('button')) return;
                                  if (isClassLocked) {
                                    setDropWarning(
                                      `Jadual kelas ${selectedClass?.name} dikunci. Klik "Buka Kunci" dahulu untuk menyunting slot.`
                                    );
                                    return;
                                  }
                                  openSlotEditor(dayIndex, p, slot ?? null);
                                }}
                                className={`p-1 border-r border-slate-200 dark:border-slate-800 align-middle transition-colors touch-manipulation ${
                                  isClassLocked
                                    ? 'cursor-default'
                                    : 'cursor-pointer'
                                } ${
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
                                    : isClash
                                    ? 'bg-red-50 dark:bg-red-950/60 hover:bg-red-100/70'
                                    : isPerhimpunan
                                    ? 'bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100/60'
                                    : isRehatSlot
                                    ? 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100/60'
                                    : isPk
                                    ? 'bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/60'
                                    : isLit
                                    ? 'bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100/60'
                                    : isNum
                                    ? 'bg-violet-50/70 dark:bg-violet-950/40 hover:bg-violet-100/60'
                                    : isKoko
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/60'
                                    : isLain
                                    ? 'bg-cyan-50/70 dark:bg-cyan-950/40 hover:bg-cyan-100/60'
                                    : isMergedCard || isCoTeachCard
                                    ? 'bg-indigo-50/30 dark:bg-indigo-950/30 hover:bg-indigo-50/60'
                                    : 'hover:bg-blue-50/40 dark:hover:bg-slate-800/50'
                                }`}
                              >
                                {slot ? (
                                  <div
                                    draggable={!isClassLocked}
                                    onDragStart={(e) => {
                                      if (isClassLocked) return;
                                      e.stopPropagation();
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
                                    className={`group relative rounded-md px-1.5 py-1 select-none touch-manipulation transition-all ${
                                      isClassLocked
                                        ? 'cursor-default'
                                        : 'cursor-grab active:cursor-grabbing'
                                    } ${
                                      isActiveMovingCard
                                        ? swapMode
                                          ? 'ring-2 ring-amber-500 dark:ring-amber-400 bg-amber-100 dark:bg-amber-950/70'
                                          : 'slot-selected-blue border border-blue-600'
                                        : moveSlotId && swapMode
                                        ? 'hover:ring-2 hover:ring-amber-400'
                                        : ''
                                    }`}
                                  >
                                    {!isClassLocked && (
                                      <div className="flex items-center gap-0.5 absolute top-0.5 right-0.5 z-20">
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
                                              : 'Tukar dengan slot lain'
                                          }
                                          className={`no-print p-0.5 rounded transition-opacity ${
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
                                        <GripVertical className="no-print hidden sm:block w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-slate-300" />
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onToggleLockSlot(slot.id);
                                          }}
                                          title={
                                            slot.locked
                                              ? 'Slot dikunci'
                                              : 'Kunci slot'
                                          }
                                          className={`no-print p-0.5 rounded ${
                                            slot.locked
                                              ? 'text-amber-600 dark:text-amber-400'
                                              : 'opacity-0 group-hover:opacity-100 text-slate-300 hover:text-amber-600'
                                          }`}
                                        >
                                          <Lock className="w-2.5 h-2.5" />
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
                                          <polygon
                                            points="0,0 100,0 0,100"
                                            fill="#E0F2FE"
                                          />
                                          <polygon
                                            points="100,0 100,100 0,100"
                                            fill="#EDE9FE"
                                          />
                                          <line
                                            x1="0"
                                            y1="100"
                                            x2="100"
                                            y2="0"
                                            stroke="#6366F1"
                                            strokeWidth="2"
                                            vectorEffect="non-scaling-stroke"
                                          />
                                        </svg>
                                        <div className="relative z-10 min-h-12 flex flex-col justify-between gap-1 px-1 py-0.5 leading-tight">
                                          <div className="flex flex-col items-start max-w-[85%] text-sky-950">
                                            <div className="flex items-center gap-0.5">
                                              {subj && (
                                                <CuteSubjectIcon
                                                  iconKey={subj.iconKey}
                                                  color={
                                                    isClash ? '#DC2626' : subj.color
                                                  }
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
                                                color={
                                                  isClash
                                                    ? '#DC2626'
                                                    : mergedSubj.color
                                                }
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
                                          {subj && (
                                            <CuteSubjectIcon
                                              iconKey={subj.iconKey}
                                              color={
                                                isClash ? '#DC2626' : subj.color
                                              }
                                              size={13}
                                            />
                                          )}
                                          <span
                                            className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-slate-100 leading-tight text-center truncate"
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
                                              title={slotTeachers
                                                .map((t) => t.name)
                                                .join(' + ')}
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
                                              title={slotTeachers
                                                .map((t) => t.name)
                                                .join(' + ')}
                                            >
                                              <svg
                                                viewBox="0 0 100 100"
                                                preserveAspectRatio="none"
                                                className="absolute inset-0 w-full h-full pointer-events-none"
                                                aria-hidden="true"
                                              >
                                                <polygon
                                                  points="0,0 100,0 0,100"
                                                  fill="#E0F2FE"
                                                />
                                                <polygon
                                                  points="100,0 100,100 0,100"
                                                  fill="#EDE9FE"
                                                />
                                                <line
                                                  x1="0"
                                                  y1="100"
                                                  x2="100"
                                                  y2="0"
                                                  stroke="#6366F1"
                                                  strokeWidth="2"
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
                                          <div
                                            className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-slate-600 dark:text-slate-300 text-center"
                                            title={slotTeachers
                                              .map((t) => t.name)
                                              .join(' + ')}
                                          >
                                            {tCodes.length > 0 ? (
                                              <span
                                                className={`font-mono-tabular font-semibold ${
                                                  tCodes.length > 2
                                                    ? 'break-words leading-tight'
                                                    : 'truncate'
                                                }`}
                                              >
                                                {tCodes.join('/')}
                                              </span>
                                            ) : (
                                              <span className="italic text-amber-700 dark:text-amber-400 text-[9.5px]">
                                                Belum tag
                                              </span>
                                            )}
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
                                ) : (
                                  <div className="h-9 flex items-center justify-center text-[10px]">
                                    {isSuggestedEmpty ? (
                                      <span className="font-bold text-emerald-800 dark:text-emerald-200 tracking-tight">
                                        {isHovered
                                          ? 'Lepas'
                                          : moveSlotId
                                          ? 'Pindah'
                                          : 'Sesuai'}
                                      </span>
                                    ) : isConflictEmpty ? (
                                      <span className="font-semibold text-[9px] text-rose-600 dark:text-rose-300">
                                        Bertembung
                                      </span>
                                    ) : draggedSlot ? (
                                      <span className="text-slate-400">Lepas</span>
                                    ) : (
                                      <Plus className="w-3 h-3 text-slate-300 dark:text-slate-600 hover:text-blue-500 no-print" />
                                    )}
                                  </div>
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
          )}
        </>
      )}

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
                  const lbl =
                    s?.code ||
                    s?.name ||
                    activeMoveSlot.customLabel ||
                    'Slot';
                  return `${lbl} (${days[activeMoveSlot.dayIndex]} Slot ${activeMoveSlot.periodIndex + 1})`;
                })()}
              </strong>
              {' · '}
              <strong className="font-mono-tabular text-emerald-700 dark:text-emerald-300">
                {suggestedEmptyKeys.size} slot kosong sesuai
              </strong>
              {moveSlotId && (
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  {swapMode
                    ? ' — ketik slot lain untuk tukar masa'
                    : ' — ketik petak hijau untuk pindah · 2× ketik untuk sunting'}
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
                  const targetPeriod = periods.find(
                    (pr) => pr.periodIndex === activeMoveSlot.periodIndex
                  );
                  if (targetPeriod) {
                    openSlotEditor(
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

      {selectedClass && editingCell && (
        <SlotEditorModal
          cls={selectedClass}
          dayName={days[editingCell.dayIndex]}
          dayIndex={editingCell.dayIndex}
          periodIndex={editingCell.period.periodIndex}
          periodNumber={editingCell.period.periodNumber}
          timeLabel={editingCell.period.label}
          existingSlot={editingCell.existingSlot}
          subjects={subjects}
          teachers={teachers}
          mappings={mappings}
          classTimetableSlots={classSlots}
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
