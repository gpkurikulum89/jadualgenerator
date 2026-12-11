import React, { useEffect, useMemo, useState } from 'react';
import {
  ReliefAssignment,
  ReliefStrategySettings,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import {
  computeTrackPeriodTimes,
  getDayNames,
  intervalsOverlap,
} from '../utils/timeSlots';
import {
  DEFAULT_RELIEF_STRATEGY,
  evaluateReliefCandidate,
  getCoTeachingPartnerIdsForAbsentTeacher,
  getSlotClockInterval,
} from '../utils/scheduler';
import { CheckCircle2, Users, X } from 'lucide-react';

interface ReliefMasterScheduleModalProps {
  open: boolean;
  selectedDate: string;
  effectiveDayIndex: number;
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  absentTeacherIds: string[];
  currentReliefs: ReliefAssignment[];
  strategy?: ReliefStrategySettings;
  onAssignReliefTeacher?: (assignmentId: string, teacherId: string) => void;
  onClose: () => void;
}

export const ReliefMasterScheduleModal: React.FC<
  ReliefMasterScheduleModalProps
> = ({
  open,
  selectedDate,
  effectiveDayIndex,
  settings,
  teachers,
  classes,
  subjects,
  timetable,
  absentTeacherIds,
  currentReliefs,
  strategy,
  onAssignReliefTeacher,
  onClose,
}) => {
  const days = getDayNames(settings.dayPattern);
  const [viewDayIndex, setViewDayIndex] = useState<number>(effectiveDayIndex);
  const [selectedAbsentSlotId, setSelectedAbsentSlotId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (open) {
      setViewDayIndex(effectiveDayIndex);
      setSelectedAbsentSlotId(null);
    }
  }, [open, effectiveDayIndex]);

  const activeStrategy =
    strategy ?? settings.reliefStrategy ?? DEFAULT_RELIEF_STRATEGY;

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );
  const teacherMap = useMemo(
    () => new Map(teachers.map((t) => [t.id, t])),
    [teachers]
  );
  const absentSet = useMemo(
    () => new Set(absentTeacherIds),
    [absentTeacherIds]
  );

  const kp27Periods = useMemo(
    () => computeTrackPeriodTimes(settings, 'KP27'),
    [settings]
  );
  const kssrPeriods = useMemo(
    () => computeTrackPeriodTimes(settings, 'KSSR_KSSM'),
    [settings]
  );

  // Absent slots on the currently viewed day
  const dayAbsentSlots = useMemo(() => {
    return timetable.filter(
      (s) =>
        s.dayIndex === viewDayIndex &&
        (s.slotKind ?? 'pdp') !== 'perhimpunan' &&
        s.teacherIds.some((tid) => absentSet.has(tid))
    );
  }, [timetable, viewDayIndex, absentSet]);

  const isViewingEffectiveDay = viewDayIndex === effectiveDayIndex;
  const reliefsForEvaluation = isViewingEffectiveDay ? currentReliefs : [];

  const effectiveSelectedAbsentSlot = useMemo(() => {
    if (selectedAbsentSlotId) {
      const found = dayAbsentSlots.find((s) => s.id === selectedAbsentSlotId);
      if (found) return found;
    }
    if (isViewingEffectiveDay) {
      const unassigned = dayAbsentSlots.find((s) => {
        const rel = currentReliefs.find((r) => r.slotId === s.id);
        return rel && !rel.reliefTeacherId;
      });
      if (unassigned) return unassigned;
    }
    return dayAbsentSlots[0] ?? null;
  }, [
    selectedAbsentSlotId,
    dayAbsentSlots,
    isViewingEffectiveDay,
    currentReliefs,
  ]);

  if (!open) return null;

  const teacherMatrixPeriods =
    kssrPeriods.length >= kp27Periods.length ? kssrPeriods : kp27Periods;

  const focusedClass = effectiveSelectedAbsentSlot
    ? classMap.get(effectiveSelectedAbsentSlot.classId)
    : undefined;
  const focusedSubject = effectiveSelectedAbsentSlot?.subjectId
    ? subjectMap.get(effectiveSelectedAbsentSlot.subjectId)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relief-matrix-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1360px] max-h-[92vh] bg-white dark:bg-slate-900 no-glass rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="relief-matrix-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Matriks Guru Mengikut Hari — {days[viewDayIndex]}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tarikh e-Relief: {selectedDate} · Klik slot merah untuk fokus slot terjejas dan klik sel hijau untuk memilih guru ganti.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {days.map((dName, dIdx) => (
                <button
                  key={dName}
                  type="button"
                  onClick={() => setViewDayIndex(dIdx)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    viewDayIndex === dIdx
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {dName}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Legend & Status Strip */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-red-500 border border-red-700 inline-block shrink-0" />
              <span className="font-semibold text-red-900 dark:text-red-300">
                Slot Guru Tidak Hadir (Merah)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-emerald-600 border border-emerald-800 inline-block shrink-0" />
              <span className="font-semibold text-emerald-900 dark:text-emerald-300">
                Guru Sesuai Mengganti (Hijau)
              </span>
            </div>
          </div>

          {absentTeacherIds.length === 0 ? (
            <span className="text-slate-500 dark:text-slate-400">
              Tiada guru ditandakan Tidak Hadir pada tarikh {selectedDate}.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 font-mono-tabular">
              <span>
                {absentTeacherIds.length} guru tidak hadir ·{' '}
                {dayAbsentSlots.length} slot terlibat pada {days[viewDayIndex]}
              </span>
              {effectiveSelectedAbsentSlot && (
                <span className="text-red-700 dark:text-red-300 font-semibold">
                  · Fokus: Slot {effectiveSelectedAbsentSlot.periodIndex + 1} (
                  {focusedClass?.name ?? 'Kelas'} ·{' '}
                  {focusedSubject?.code ||
                    focusedSubject?.name ||
                    effectiveSelectedAbsentSlot.customLabel ||
                    effectiveSelectedAbsentSlot.customActivityName ||
                    'Aktiviti'}
                  )
                </span>
              )}
            </div>
          )}
        </div>

        {/* Content: Teacher Matrix */}
        <div className="p-5 overflow-y-auto flex-1">
          {teachers.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">
              Tiada guru berdaftar lagi.
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 no-glass border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-800 text-white">
                      <th className="px-3 py-2.5 text-left font-bold border-r border-white/20 min-w-[160px] sticky left-0 bg-slate-800 z-10">
                        Nama Guru
                      </th>
                      {teacherMatrixPeriods.map((p) => (
                        <th
                          key={p.id}
                          className={`px-1.5 py-2 text-center font-bold border-r border-white/20 ${
                            p.kind === 'rehat'
                              ? 'bg-amber-600 min-w-[64px]'
                              : 'min-w-[92px]'
                          }`}
                        >
                          <div>
                            {p.kind === 'rehat'
                              ? 'REHAT'
                              : `Slot ${p.periodNumber}`}
                          </div>
                          <div className="text-[9.5px] font-mono-tabular font-normal opacity-90 whitespace-nowrap">
                            {p.start}-{p.end}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {teachers.map((t) => {
                      const isAbsentTeacher = absentSet.has(t.id);
                      return (
                        <tr
                          key={t.id}
                          className={
                            isAbsentTeacher
                              ? 'bg-red-50/40 dark:bg-red-950/20'
                              : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                          }
                        >
                          <td className="px-3 py-2 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky left-0 z-10">
                            <div className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[165px]">
                              {t.name}
                            </div>
                            <div className="text-[9.5px] font-mono-tabular text-slate-500 dark:text-slate-400">
                              {t.code}
                              {isAbsentTeacher ? ' · Tidak Hadir' : ''}
                            </div>
                          </td>
                          {teacherMatrixPeriods.map((p) => {
                            const teachingSlot = timetable.find((s) => {
                              if (
                                s.dayIndex !== viewDayIndex ||
                                !s.teacherIds.includes(t.id)
                              ) {
                                return false;
                              }
                              const iv = getSlotClockInterval(
                                s,
                                classMap,
                                kp27Periods,
                                kssrPeriods,
                                settings
                              );
                              return (
                                iv !== null &&
                                intervalsOverlap(
                                  iv.startMinutes,
                                  iv.endMinutes,
                                  p.startMinutes,
                                  p.endMinutes
                                )
                              );
                            });

                            if (teachingSlot) {
                              const cls = classMap.get(teachingSlot.classId);
                              const subj = teachingSlot.subjectId
                                ? subjectMap.get(teachingSlot.subjectId)
                                : undefined;
                              const isFocusedAbsentSlot =
                                effectiveSelectedAbsentSlot?.id ===
                                teachingSlot.id;
                              const matchingRel = isViewingEffectiveDay
                                ? currentReliefs.find(
                                    (r) =>
                                      r.slotId === teachingSlot.id &&
                                      r.absentTeacherId === t.id
                                  )
                                : undefined;
                              const reliefTeacher =
                                matchingRel?.reliefTeacherId
                                  ? teacherMap.get(matchingRel.reliefTeacherId)
                                  : undefined;

                              const coTeachingRelObj =
                                !isAbsentTeacher && isViewingEffectiveDay
                                  ? currentReliefs.find(
                                      (r) =>
                                        r.slotId === teachingSlot.id &&
                                        getCoTeachingPartnerIdsForAbsentTeacher(
                                          teachingSlot,
                                          r.absentTeacherId
                                        ).includes(t.id)
                                    )
                                  : undefined;
                              const isAssignedCoTeacherHere = Boolean(
                                coTeachingRelObj &&
                                  coTeachingRelObj.reliefTeacherId === t.id
                              );
                              const isCoTeacherForFocusedSlot = Boolean(
                                !isAbsentTeacher &&
                                  isFocusedAbsentSlot &&
                                  teachingSlot.teacherIds.some(
                                    (tid) =>
                                      absentSet.has(tid) &&
                                      getCoTeachingPartnerIdsForAbsentTeacher(
                                        teachingSlot,
                                        tid
                                      ).includes(t.id)
                                  )
                              );

                              return (
                                <td
                                  key={p.id}
                                  className="p-1 border-r border-slate-200 dark:border-slate-800"
                                >
                                  {isAbsentTeacher ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedAbsentSlotId(teachingSlot.id)
                                      }
                                      className={`w-full text-left rounded px-1.5 py-1 border bg-red-100 dark:bg-red-950/80 border-red-500 text-red-950 dark:text-red-100 transition-colors cursor-pointer ${
                                        isFocusedAbsentSlot
                                          ? 'ring-2 ring-red-600 dark:ring-red-400'
                                          : 'hover:bg-red-200/70 dark:hover:bg-red-900/70'
                                      }`}
                                    >
                                      <div className="font-bold truncate">
                                        {cls?.name ?? 'Kelas'}
                                      </div>
                                      <div className="text-[9.5px] truncate">
                                        {subj?.code ||
                                          subj?.name ||
                                          teachingSlot.customLabel ||
                                          teachingSlot.customActivityName ||
                                          'Aktiviti'}
                                      </div>
                                      {reliefTeacher && (
                                        <div className="mt-0.5 px-1 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold font-mono-tabular truncate">
                                          Ganti: {reliefTeacher.code}
                                        </div>
                                      )}
                                    </button>
                                  ) : isAssignedCoTeacherHere ? (
                                    <div className="rounded px-1.5 py-1 bg-emerald-600 text-white border border-emerald-700 font-bold">
                                      <div className="font-bold truncate">
                                        {cls?.name ?? 'Kelas'}
                                      </div>
                                      <div className="flex items-center gap-1 text-[9px] truncate">
                                        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                        <span>Ganti (Co-Teach)</span>
                                      </div>
                                    </div>
                                  ) : isCoTeacherForFocusedSlot &&
                                    coTeachingRelObj &&
                                    onAssignReliefTeacher ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onAssignReliefTeacher(
                                          coTeachingRelObj.id,
                                          t.id
                                        )
                                      }
                                      className="w-full text-left rounded px-1.5 py-1 bg-emerald-100 dark:bg-emerald-950/75 border border-emerald-500 text-emerald-950 dark:text-emerald-100 hover:bg-emerald-200 transition-colors"
                                      title={`Rakan Co-Teaching — klik untuk tugaskan ${t.name} mengganti`}
                                    >
                                      <div className="font-bold truncate">
                                        {cls?.name ?? 'Kelas'}
                                      </div>
                                      <div className="text-[9px] font-bold truncate">
                                        Rakan Co-Teach · Sesuai
                                      </div>
                                    </button>
                                  ) : (
                                    <div className="rounded px-1.5 py-1 border bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                                      <div className="font-bold truncate">
                                        {cls?.name ?? 'Kelas'}
                                      </div>
                                      <div className="text-[9.5px] truncate">
                                        {subj?.code ||
                                          subj?.name ||
                                          teachingSlot.customLabel ||
                                          teachingSlot.customActivityName ||
                                          'Aktiviti'}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              );
                            }

                            const overlappingAbsentSlots =
                              dayAbsentSlots.filter((s) => {
                                const iv = getSlotClockInterval(
                                  s,
                                  classMap,
                                  kp27Periods,
                                  kssrPeriods,
                                  settings
                                );
                                return (
                                  iv &&
                                  intervalsOverlap(
                                    iv.startMinutes,
                                    iv.endMinutes,
                                    p.startMinutes,
                                    p.endMinutes
                                  )
                                );
                              });

                            if (
                              p.kind === 'rehat' &&
                              overlappingAbsentSlots.length === 0
                            ) {
                              return (
                                <td
                                  key={p.id}
                                  className="bg-amber-50/70 dark:bg-amber-950/30 border-r border-slate-200 dark:border-slate-800 text-center text-[9.5px] font-bold text-amber-800 dark:text-amber-300"
                                >
                                  REHAT
                                </td>
                              );
                            }

                            if (isAbsentTeacher) {
                              return (
                                <td
                                  key={p.id}
                                  className="p-1 border-r border-slate-200 dark:border-slate-800 text-center text-[9.5px] text-red-400"
                                >
                                  —
                                </td>
                              );
                            }

                            const assignedRelHere = isViewingEffectiveDay
                              ? currentReliefs.find((r) => {
                                  if (r.reliefTeacherId !== t.id) return false;
                                  const rs = timetable.find(
                                    (s) => s.id === r.slotId
                                  );
                                  if (!rs) return false;
                                  const iv = getSlotClockInterval(
                                    rs,
                                    classMap,
                                    kp27Periods,
                                    kssrPeriods,
                                    settings
                                  );
                                  return (
                                    iv !== null &&
                                    intervalsOverlap(
                                      iv.startMinutes,
                                      iv.endMinutes,
                                      p.startMinutes,
                                      p.endMinutes
                                    )
                                  );
                                })
                              : undefined;

                            if (assignedRelHere) {
                              const rCls = classMap.get(assignedRelHere.classId);
                              return (
                                <td
                                  key={p.id}
                                  className="p-1 border-r border-slate-200 dark:border-slate-800"
                                >
                                  <div className="rounded px-1.5 py-1 bg-emerald-600 text-white border border-emerald-700 font-bold">
                                    <div className="flex items-center gap-1 truncate">
                                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                                      <span>Ganti {rCls?.name ?? ''}</span>
                                    </div>
                                  </div>
                                </td>
                              );
                            }

                            if (overlappingAbsentSlots.length > 0) {
                              const targetAbs =
                                effectiveSelectedAbsentSlot &&
                                overlappingAbsentSlots.some(
                                  (s) => s.id === effectiveSelectedAbsentSlot.id
                                )
                                  ? effectiveSelectedAbsentSlot
                                  : overlappingAbsentSlots[0];
                              const relObj = isViewingEffectiveDay
                                ? currentReliefs.find(
                                    (r) => r.slotId === targetAbs.id
                                  )
                                : undefined;
                              const ev = evaluateReliefCandidate({
                                teacherId: t.id,
                                dayIndex: viewDayIndex,
                                targetInterval: {
                                  startMinutes: p.startMinutes,
                                  endMinutes: p.endMinutes,
                                },
                                absentTeacherIds,
                                settings,
                                classes,
                                timetable,
                                currentDayReliefs: reliefsForEvaluation,
                                strategy: activeStrategy,
                                excludeAssignmentId: relObj?.id,
                                targetSlot: targetAbs,
                                absentTeacherId: relObj?.absentTeacherId,
                              });

                              if (ev.isSuitable) {
                                return (
                                  <td
                                    key={p.id}
                                    className="p-1 border-r border-slate-200 dark:border-slate-800"
                                  >
                                    {relObj &&
                                    onAssignReliefTeacher &&
                                    isViewingEffectiveDay ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onAssignReliefTeacher(relObj.id, t.id)
                                        }
                                        className="w-full rounded px-1.5 py-1 bg-emerald-100 dark:bg-emerald-950/75 border border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold hover:bg-emerald-200 text-center"
                                        title={`Klik untuk tugaskan ${t.name} mengganti`}
                                      >
                                        Sesuai
                                      </button>
                                    ) : (
                                      <div className="rounded px-1.5 py-1 bg-emerald-100 dark:bg-emerald-950/75 border border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold text-center">
                                        Sesuai
                                      </div>
                                    )}
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={p.id}
                                  className="p-1 border-r border-slate-200 dark:border-slate-800 text-center text-[9.5px] text-amber-700 dark:text-amber-300"
                                  title={ev.statusTag}
                                >
                                  {ev.statusTag}
                                </td>
                              );
                            }

                            return (
                              <td
                                key={p.id}
                                className="p-1 border-r border-slate-200 dark:border-slate-800 text-center text-[9.5px] text-slate-400"
                              >
                                Lapang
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
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            {isViewingEffectiveDay && currentReliefs.length > 0
              ? 'Tip: Klik mana-mana sel hijau (Sesuai) untuk menetapkan guru ganti terus ke slot merah yang difokuskan.'
              : 'Paparan matriks guru harian untuk menyemak kekosongan dan kesesuaian guru ganti.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
