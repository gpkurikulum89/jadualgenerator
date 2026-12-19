/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  DailyAttendanceRecord,
  ReliefAssignment,
  ReliefStrategySettings,
  ScheduleTrack,
  SchoolClass,
  SchoolSettings,
  SidebarTabId,
  SlotKind,
  Subject,
  SubjectMapping,
  Teacher,
  TeacherAssignment,
  ThemeMode,
  TimetableSlot,
} from './types/timetable';
import {
  clearStoredState,
  loadStateFromStorage,
  saveStateToStorage,
} from './utils/storage';
import {
  computeTrackPeriodTimes,
  getMaxSlotsForDay,
  getTrackForCurriculum,
} from './utils/timeSlots';
import {
  detectAllClashes,
  generateSmartTimetable,
  syncMappingsMergeRelations,
} from './utils/scheduler';
import {
  exportClassTimetablePDF,
  exportMasterTimetablePDF,
  exportReliefExcel,
  exportReliefPDF,
  exportTeacherTimetablePDF,
  exportTimetableExcel,
} from './utils/exportTimetable';
import { CuteSchoolMascotIcon } from './components/CuteIcons';
import { LeftSidebar } from './components/LeftSidebar';
import { SchoolSettingsPanel } from './components/SchoolSettingsPanel';
import { TeachersPanel } from './components/TeachersPanel';
import { ClassesPanel } from './components/ClassesPanel';
import { SubjectsPanel } from './components/SubjectsPanel';
import { MappingPanel } from './components/MappingPanel';
import { MasterTimetableView } from './components/MasterTimetableView';
import { ClassTimetableView } from './components/ClassTimetableView';
import { TeacherTimetableView } from './components/TeacherTimetableView';
import { EReliefPanel } from './components/EReliefPanel';
import {
  PdfPreviewModal,
  PdfPreviewRequest,
} from './components/PdfPreviewModal';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Lock,
  Menu,
  X,
} from 'lucide-react';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

const SYNC_TEACHER_SLOT_KINDS = new Set<SlotKind>([
  'pembentukan_karakter',
  'literasi',
  'numerasi',
  'lain_lain',
]);

function arraysEqual(a?: string[], b?: string[]): boolean {
  const arrA = a ?? [];
  const arrB = b ?? [];
  if (arrA.length !== arrB.length) return false;
  return arrA.every((val, idx) => val === arrB[idx]);
}

function resolveSyncedSlotTeachers(
  currentTeacherIds: string[],
  prevIds: string[],
  nextIds: string[],
  prevMode: 'agihan' | 'co_teaching',
  nextMode: 'agihan' | 'co_teaching',
  dayIndex: number,
  classOrderIndex: number
): { teacherIds: string[]; isCoTeaching: boolean } {
  if (nextIds.length === 0) {
    return { teacherIds: [], isCoTeaching: false };
  }
  if (nextIds.length === 1) {
    return { teacherIds: [nextIds[0]], isCoTeaching: false };
  }
  if (nextMode === 'co_teaching') {
    return { teacherIds: [...nextIds], isCoTeaching: true };
  }
  // Agihan mode with 2+ teachers: keep valid single teacher if unchanged, else map cleanly
  if (
    prevMode === 'agihan' &&
    currentTeacherIds.length === 1 &&
    nextIds.includes(currentTeacherIds[0])
  ) {
    return { teacherIds: [currentTeacherIds[0]], isCoTeaching: false };
  }
  if (
    prevMode === 'agihan' &&
    currentTeacherIds.length === 1 &&
    !nextIds.includes(currentTeacherIds[0])
  ) {
    const added = nextIds.filter((id) => !prevIds.includes(id));
    if (added.length === 1) {
      return { teacherIds: [added[0]], isCoTeaching: false };
    }
  }
  const idx = (dayIndex + Math.max(0, classOrderIndex)) % nextIds.length;
  return { teacherIds: [nextIds[idx]], isCoTeaching: false };
}

function mergeSlotTeachersIntoSettingList(
  currentList: string[] | undefined,
  oldSlotTeachers: string[],
  newSlotTeachers: string[],
  isCoTeaching: boolean
): string[] {
  if (isCoTeaching || newSlotTeachers.length >= 2) {
    return Array.from(new Set(newSlotTeachers));
  }
  const existing = currentList ?? [];
  if (newSlotTeachers.length === 0) {
    if (existing.length <= 1) return [];
    if (oldSlotTeachers.length === 1) {
      return existing.filter((id) => id !== oldSlotTeachers[0]);
    }
    return existing;
  }
  const newTid = newSlotTeachers[0];
  if (existing.length <= 1) {
    return [newTid];
  }
  if (oldSlotTeachers.length === 1 && existing.includes(oldSlotTeachers[0])) {
    return Array.from(
      new Set(existing.map((id) => (id === oldSlotTeachers[0] ? newTid : id)))
    );
  }
  if (!existing.includes(newTid)) {
    return [...existing, newTid];
  }
  return existing;
}

function buildSyncedTeacherAssignments(
  slotTeacherLists: string[][],
  existingAssignments: TeacherAssignment[],
  existingMode: 'co_teaching' | 'agihan' | undefined
): {
  assignments: TeacherAssignment[];
  multiTeacherMode: 'co_teaching' | 'agihan';
} {
  const existingTotal =
    existingAssignments.length === 0
      ? 0
      : existingMode === 'co_teaching'
      ? Math.max(...existingAssignments.map((a) => a.periodsPerWeek), 0)
      : existingAssignments.reduce((sum, a) => sum + a.periodsPerWeek, 0);

  const counts = new Map<string, number>();
  const orderedIds: string[] = [];
  let hasCoTeachSlot = false;

  for (const list of slotTeacherLists) {
    const uniq = Array.from(new Set(list.filter(Boolean)));
    if (uniq.length >= 2) hasCoTeachSlot = true;
    for (const tid of uniq) {
      if (!counts.has(tid)) orderedIds.push(tid);
      counts.set(tid, (counts.get(tid) ?? 0) + 1);
    }
  }

  if (orderedIds.length === 0) {
    return {
      assignments: [],
      multiTeacherMode: existingMode ?? 'co_teaching',
    };
  }

  const totalSlots = slotTeacherLists.length;

  if (orderedIds.length === 1) {
    const tid = orderedIds[0];
    return {
      assignments: [
        {
          teacherId: tid,
          periodsPerWeek: Math.max(existingTotal, counts.get(tid) ?? 1),
        },
      ],
      multiTeacherMode: existingMode ?? 'co_teaching',
    };
  }

  if (hasCoTeachSlot) {
    const allTeachEverySlot = orderedIds.every(
      (tid) => counts.get(tid) === totalSlots
    );
    const sharedTotal = Math.max(existingTotal, totalSlots);
    return {
      assignments: orderedIds.map((tid) => ({
        teacherId: tid,
        periodsPerWeek: allTeachEverySlot
          ? sharedTotal
          : counts.get(tid) ?? 1,
      })),
      multiTeacherMode: 'co_teaching',
    };
  }

  // Split across different slots (agihan)
  const assignments = orderedIds.map((tid) => ({
    teacherId: tid,
    periodsPerWeek: counts.get(tid) ?? 1,
  }));
  const sumAssigned = assignments.reduce((s, a) => s + a.periodsPerWeek, 0);
  if (existingTotal > sumAssigned && assignments.length > 0) {
    assignments[0] = {
      ...assignments[0],
      periodsPerWeek:
        assignments[0].periodsPerWeek + (existingTotal - sumAssigned),
    };
  }
  return {
    assignments,
    multiTeacherMode: 'agihan',
  };
}

function assignmentsEqual(
  a?: TeacherAssignment[],
  b?: TeacherAssignment[]
): boolean {
  const listA = a ?? [];
  const listB = b ?? [];
  if (listA.length !== listB.length) return false;
  return listA.every(
    (item, idx) =>
      item.teacherId === listB[idx].teacherId &&
      item.periodsPerWeek === listB[idx].periodsPerWeek
  );
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadStateFromStorage());
  const [activeTab, setActiveTab] = useState<SidebarTabId>('tetapan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [timetableHistory, setTimetableHistory] = useState<TimetableSlot[][]>(
    []
  );
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [pdfPreviewRequest, setPdfPreviewRequest] =
    useState<PdfPreviewRequest | null>(null);
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false);

  const themeMode: ThemeMode = state.settings.themeMode ?? 'light';

  useEffect(() => {
    saveStateToStorage(state);
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.classList.toggle('theme-glass', themeMode === 'glass');
  }, [themeMode]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const clashes = useMemo(
    () =>
      detectAllClashes(
        state.timetable,
        state.teachers,
        state.classes,
        state.settings
      ),
    [state.timetable, state.teachers, state.classes, state.settings]
  );

  // Settings handlers (with bidirectional teacher sync for PK / Literasi / Numerasi)
  const handleUpdateSettings = (next: SchoolSettings) => {
    setState((prev) => {
      const specialActivitiesChanged =
        prev.settings.specialActivities !== next.specialActivities;

      if (prev.timetable.length === 0 && !specialActivitiesChanged) {
        return { ...prev, settings: next };
      }

      const classMap = new Map(prev.classes.map((c) => [c.id, c]));
      const classIndexMap = new Map(prev.classes.map((c, idx) => [c.id, idx]));
      const validTeacherIds = new Set(prev.teachers.map((t) => t.id));
      let nextTimetable = prev.timetable;
      let changed = false;

      if (specialActivitiesChanged) {
        // Remove stale special_act_* slots first
        const filtered = nextTimetable.filter(
          (s) => !s.id.startsWith('special_act_')
        );
        if (filtered.length !== nextTimetable.length) {
          changed = true;
        }
        nextTimetable = filtered;

        if (next.specialActivities?.enabled) {
          const kp27Times = computeTrackPeriodTimes(next, 'KP27');
          const kssrTimes = computeTrackPeriodTimes(next, 'KSSR_KSSM');
          const slotsToAdd: TimetableSlot[] = [];
          const occupiedKeys = new Set<string>();

          for (const item of next.specialActivities.items) {
            const shortLabel = (item.shortCode || item.name).trim();
            if (!shortLabel || item.classIds.length === 0) continue;
            const baseName = (item.name || item.shortCode).trim();
            const targetDays =
              item.dayIndices.length > 0
                ? item.dayIndices
                : [0, 1, 2, 3, 4];
            const uniqueTeachers = Array.from(
              new Set(
                (item.teacherIds ?? []).filter((tid) => validTeacherIds.has(tid))
              )
            );

            for (const classId of item.classIds) {
              const cls = classMap.get(classId);
              if (!cls) continue;
              const track = getTrackForCurriculum(cls.defaultCurriculum);
              const classIdx = classIndexMap.get(cls.id) ?? 0;
              const trackTimes = track === 'KP27' ? kp27Times : kssrTimes;
              const pInfo = trackTimes[item.slotIndex];
              if (!pInfo) continue;
              const timeNote =
                item.startTime &&
                item.endTime &&
                (item.startTime !== pInfo.start || item.endTime !== pInfo.end)
                  ? ` (${item.startTime}–${item.endTime})`
                  : '';
              const fullActivityName = `${baseName}${timeNote}`;

              for (const d of targetDays) {
                if (d < 0 || d > 4) continue;
                if (item.slotIndex >= getMaxSlotsForDay(next, track, d)) {
                  continue;
                }
                const cellKey = `${cls.id}__${d}__${item.slotIndex}`;
                occupiedKeys.add(cellKey);

                const resolvedTeachers =
                  item.teacherMode === 'agihan' && uniqueTeachers.length >= 2
                    ? [
                        uniqueTeachers[
                          (d + classIdx) % uniqueTeachers.length
                        ],
                      ]
                    : uniqueTeachers;

                slotsToAdd.push({
                  id: `special_act_${item.id}_${cls.id}_${d}_${item.slotIndex}`,
                  classId: cls.id,
                  dayIndex: d,
                  periodIndex: item.slotIndex,
                  mappingId: '',
                  subjectId: '',
                  teacherIds: resolvedTeachers,
                  curriculum: cls.defaultCurriculum,
                  isCoTeaching: resolvedTeachers.length >= 2,
                  locked: true,
                  slotKind: 'lain_lain',
                  customLabel: shortLabel,
                  customActivityName: fullActivityName,
                });
              }
            }
          }

          if (slotsToAdd.length > 0) {
            nextTimetable = [
              ...nextTimetable.filter(
                (s) =>
                  !occupiedKeys.has(
                    `${s.classId}__${s.dayIndex}__${s.periodIndex}`
                  )
              ),
              ...slotsToAdd,
            ];
            changed = true;
          }
        }
      }

      const applySyncUpdate = (
        track: ScheduleTrack,
        periodIndex: number,
        kind: SlotKind,
        dayFilter: number | null,
        prevIds: string[],
        nextIds: string[],
        prevMode: 'agihan' | 'co_teaching',
        nextMode: 'agihan' | 'co_teaching',
        skipDayOverrides?: Record<number, { teacherIds?: string[] }>
      ) => {
        nextTimetable = nextTimetable.map((slot) => {
          const cls = classMap.get(slot.classId);
          const slotTrack = getTrackForCurriculum(
            cls?.defaultCurriculum ?? slot.curriculum
          );
          if (slot.id.startsWith('special_act_')) return slot;
          if (slotTrack !== track) return slot;
          if (slot.periodIndex !== periodIndex) return slot;
          if (slot.slotKind !== kind) return slot;
          if (dayFilter !== null && slot.dayIndex !== dayFilter) return slot;
          if (
            dayFilter === null &&
            skipDayOverrides?.[slot.dayIndex]?.teacherIds &&
            skipDayOverrides[slot.dayIndex].teacherIds!.length > 0
          ) {
            return slot;
          }

          const resolved = resolveSyncedSlotTeachers(
            slot.teacherIds,
            prevIds,
            nextIds,
            prevMode,
            nextMode,
            slot.dayIndex,
            classIndexMap.get(slot.classId) ?? 0
          );
          if (
            arraysEqual(slot.teacherIds, resolved.teacherIds) &&
            slot.isCoTeaching === resolved.isCoTeaching
          ) {
            return slot;
          }
          changed = true;
          return {
            ...slot,
            teacherIds: resolved.teacherIds,
            isCoTeaching: resolved.isCoTeaching,
          };
        });
      };

      (['KP27', 'KSSR_KSSM'] as ScheduleTrack[]).forEach((track) => {
        const prevSlots =
          track === 'KP27'
            ? prev.settings.kp27Slots
            : prev.settings.kssrKssmSlots;
        const nextSlots =
          track === 'KP27' ? next.kp27Slots : next.kssrKssmSlots;

        nextSlots.forEach((nextSlot, pIdx) => {
          const prevSlot =
            prevSlots.find((s) => s.id === nextSlot.id) ?? prevSlots[pIdx];

          if (SYNC_TEACHER_SLOT_KINDS.has(nextSlot.kind)) {
            const prevIds = prevSlot?.defaultTeacherIds ?? [];
            const nextIds = nextSlot.defaultTeacherIds ?? [];
            const prevMode = prevSlot?.defaultTeacherMode ?? 'agihan';
            const nextMode = nextSlot.defaultTeacherMode ?? 'agihan';
            if (!arraysEqual(prevIds, nextIds) || prevMode !== nextMode) {
              applySyncUpdate(
                track,
                pIdx,
                nextSlot.kind,
                null,
                prevIds,
                nextIds,
                prevMode,
                nextMode,
                nextSlot.lockedSubjectByDay
              );
            }
          }

          const nextRules = nextSlot.lockedSubjectByDay ?? {};
          const prevRules = prevSlot?.lockedSubjectByDay ?? {};
          Object.entries(nextRules).forEach(([dayKeyStr, rule]) => {
            if (!rule || !SYNC_TEACHER_SLOT_KINDS.has(rule.kind)) return;
            const dayKey = Number(dayKeyStr);
            const prevRule = prevRules[dayKey];
            const prevRuleIds = prevRule?.teacherIds ?? [];
            const nextRuleIds = rule.teacherIds ?? [];
            const prevRuleMode = prevRule?.teacherMode ?? 'agihan';
            const nextRuleMode = rule.teacherMode ?? 'agihan';
            if (
              !arraysEqual(prevRuleIds, nextRuleIds) ||
              prevRuleMode !== nextRuleMode
            ) {
              applySyncUpdate(
                track,
                pIdx,
                rule.kind,
                dayKey === -1 ? null : dayKey,
                prevRuleIds,
                nextRuleIds,
                prevRuleMode,
                nextRuleMode
              );
            }
          });

          // Live-sync customShortCode / customName on existing Lain-lain slots
          if (nextSlot.kind === 'lain_lain') {
            const nextShort = (
              nextSlot.customShortCode ||
              nextSlot.customName ||
              'Lain-lain'
            ).trim();
            const nextName = (nextSlot.customName || nextShort).trim();
            nextTimetable = nextTimetable.map((slot) => {
              const cls = classMap.get(slot.classId);
              const slotTrack = getTrackForCurriculum(
                cls?.defaultCurriculum ?? slot.curriculum
              );
              if (
                slot.id.startsWith('special_act_') ||
                slotTrack !== track ||
                slot.periodIndex !== pIdx ||
                slot.slotKind !== 'lain_lain'
              ) {
                return slot;
              }
              const rule =
                nextSlot.lockedSubjectByDay?.[slot.dayIndex] ??
                nextSlot.lockedSubjectByDay?.[-1];
              const targetShort = (
                rule?.customShortCode ||
                rule?.customName ||
                nextShort
              ).trim();
              const targetName = (rule?.customName || nextName).trim();
              if (
                slot.customLabel === targetShort &&
                slot.customActivityName === targetName
              ) {
                return slot;
              }
              changed = true;
              return {
                ...slot,
                customLabel: targetShort,
                customActivityName: targetName,
              };
            });
          }
        });
      });

      return {
        ...prev,
        settings: next,
        timetable: changed ? nextTimetable : prev.timetable,
      };
    });
  };

  // Teacher handlers
  const handleAddTeacher = (teacher: Omit<Teacher, 'id'>) => {
    const created: Teacher = { ...teacher, id: makeId('t') };
    setState((prev) => ({
      ...prev,
      teachers: [...prev.teachers, created],
    }));
  };

  const handleUpdateTeacher = (updated: Teacher) => {
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (t.id === updated.id ? updated : t)),
    }));
  };

  const handleDeleteTeacher = (id: string) => {
    setState((prev) => {
      const nextMappings = prev.mappings
        .map((m) => {
          const nextPrimary = m.teacherAssignments.filter(
            (ta) => ta.teacherId !== id
          );
          const nextMerged = m.mergedTeacherAssignments?.filter(
            (ta) => ta.teacherId !== id
          );
          return {
            ...m,
            teacherAssignments: nextPrimary,
            mergedTeacherAssignments: nextMerged,
          };
        })
        .filter(
          (m) =>
            m.teacherAssignments.length > 0 ||
            (m.isMergedSubject && (m.mergedTeacherAssignments?.length ?? 0) > 0)
        );

      const nextTimetable = prev.timetable
        .map((s) => {
          const nextTeacherIds = s.teacherIds.filter((tid) => tid !== id);
          return {
            ...s,
            teacherIds: nextTeacherIds,
            primaryTeacherIds: s.primaryTeacherIds?.filter((tid) => tid !== id),
            mergedTeacherIds: s.mergedTeacherIds?.filter((tid) => tid !== id),
            isCoTeaching: nextTeacherIds.length >= 2,
          };
        })
        .filter(
          (s) =>
            s.teacherIds.length > 0 ||
            s.slotKind === 'perhimpunan' ||
            s.slotKind === 'pembentukan_karakter' ||
            s.slotKind === 'kokurikulum' ||
            s.slotKind === 'literasi' ||
            s.slotKind === 'numerasi' ||
            s.slotKind === 'lain_lain'
        );

      return {
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== id),
        mappings: nextMappings,
        timetable: nextTimetable,
      };
    });
  };

  // Class handlers
  const handleAddClasses = (newClasses: Omit<SchoolClass, 'id'>[]) => {
    const created = newClasses.map((c) => ({ ...c, id: makeId('c') }));
    setState((prev) => ({
      ...prev,
      classes: [...prev.classes, ...created],
    }));
  };

  const handleUpdateClass = (updated: SchoolClass) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteClass = (id: string) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== id),
      mappings: prev.mappings.filter((m) => m.classId !== id),
      timetable: prev.timetable.filter((s) => s.classId !== id),
    }));
  };

  // Subject handlers
  const handleAddSubjectRows = (rows: Omit<Subject, 'id'>[]) => {
    const created = rows.map((r) => ({ ...r, id: makeId('s') }));
    setState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, ...created],
    }));
  };

  const handleUpdateSubject = (updated: Subject) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteSubject = (id: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
      mappings: prev.mappings
        .filter((m) => m.subjectId !== id)
        .map((m) =>
          m.mergedSubjectId === id
            ? {
                ...m,
                isMergedSubject: false,
                mergedSubjectId: undefined,
                mergedTeacherAssignments: undefined,
              }
            : m
        ),
      timetable: prev.timetable
        .filter((s) => s.subjectId !== id)
        .map((s) => {
          if (s.mergedSubjectId !== id) return s;
          const remainingTeachers = s.primaryTeacherIds
            ? [...s.primaryTeacherIds]
            : s.teacherIds.filter((tid) => !s.mergedTeacherIds?.includes(tid));
          return {
            ...s,
            teacherIds: remainingTeachers,
            primaryTeacherIds: undefined,
            mergedSubjectId: undefined,
            mergedTeacherIds: undefined,
            isCoTeaching: remainingTeachers.length >= 2,
          };
        }),
    }));
  };

  // Mapping handlers
  const handleAddMapping = (mapping: Omit<SubjectMapping, 'id'>) => {
    const created: SubjectMapping = { ...mapping, id: makeId('m') };
    setState((prev) => ({
      ...prev,
      mappings: syncMappingsMergeRelations(
        [...prev.mappings, created],
        created.id
      ),
    }));
  };

  const handleUpdateMapping = (updated: SubjectMapping) => {
    setState((prev) => ({
      ...prev,
      mappings: syncMappingsMergeRelations(
        prev.mappings.map((m) => (m.id === updated.id ? updated : m)),
        updated.id
      ),
    }));
  };

  const handleDeleteMapping = (id: string) => {
    setState((prev) => ({
      ...prev,
      mappings: prev.mappings.filter((m) => m.id !== id),
    }));
  };

  const handleCopyMappingsToClasses = (
    sourceClassId: string,
    targetClassIds: string[],
    replaceExisting: boolean
  ) => {
    setState((prev) => {
      const sourceMappings = prev.mappings.filter(
        (m) => m.classId === sourceClassId
      );
      if (sourceMappings.length === 0) return prev;

      const targetSet = new Set(targetClassIds);
      const classMap = new Map(prev.classes.map((c) => [c.id, c]));

      const baseMappings = replaceExisting
        ? prev.mappings.filter((m) => !targetSet.has(m.classId))
        : [...prev.mappings];

      const copied: SubjectMapping[] = [];
      for (const targetId of targetClassIds) {
        const targetClass = classMap.get(targetId);
        for (const src of sourceMappings) {
          copied.push({
            ...src,
            id: makeId('m'),
            classId: targetId,
            curriculum: targetClass?.defaultCurriculum ?? src.curriculum,
            teacherAssignments: src.teacherAssignments.map((ta) => ({ ...ta })),
            mergedTeacherAssignments: src.mergedTeacherAssignments?.map((ta) => ({
              ...ta,
            })),
          });
        }
      }

      return {
        ...prev,
        mappings: [...baseMappings, ...copied],
      };
    });

    setBannerNotice({
      type: 'success',
      text: `Pemetaan berjaya disalin ke ${targetClassIds.length} kelas berdaftar.`,
    });
  };

  // Toggle lock for an entire class schedule
  const handleToggleLockClass = (classId: string) => {
    const targetClass = state.classes.find((c) => c.id === classId);
    if (!targetClass) return;
    const nextLocked = !targetClass.isScheduleLocked;

    setState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId ? { ...c, isScheduleLocked: nextLocked } : c
      ),
    }));

    setBannerNotice({
      type: 'success',
      text: nextLocked
        ? `Jadual kelas ${targetClass.name} telah dikunci. Penjanaan semula tidak akan mengganggu kelas ini.`
        : `Jadual kelas ${targetClass.name} telah dibuka kunci dan boleh dijana semula atau disunting.`,
    });
  };

  // Execute smart generation (preserves locked classes & locked individual slots)
  const executeGenerateTimetable = () => {
    const unlockedClasses = state.classes.filter((c) => !c.isScheduleLocked);
    if (unlockedClasses.length === 0) {
      setBannerNotice({
        type: 'warning',
        text: 'Semua kelas telah dikunci. Sila buka kunci sekurang-kurangnya satu kelas jika mahu menjana semula jadual.',
      });
      return;
    }

    const { timetable, report } = generateSmartTimetable({
      settings: state.settings,
      teachers: state.teachers,
      classes: state.classes,
      subjects: state.subjects,
      mappings: state.mappings,
      existingTimetable: state.timetable,
    });

    const lockedClassCount = state.classes.filter(
      (c) => c.isScheduleLocked
    ).length;

    setTimetableHistory([]);
    setState((prev) => ({
      ...prev,
      timetable,
      lastReport: report,
    }));
    setActiveTab('jadual-induk');

    if (report.unplacedItems.length > 0) {
      setBannerNotice({
        type: 'warning',
        text: `Jadual dijana (${report.placedPeriods}/${report.requestedPeriods} waktu PdP untuk ${unlockedClasses.length} kelas tidak dikunci; ${lockedClassCount} kelas dikunci dikekalkan). Sila semak ${report.unplacedItems.length} item yang memerlukan pelarasan beban guru/kelas.`,
      });
    } else {
      setBannerNotice({
        type: 'success',
        text: `Jadual berjaya dijana untuk ${unlockedClasses.length} kelas (${report.placedPeriods} waktu PdP baru, ${lockedClassCount} kelas dikunci & ${report.lockedPreservedCount} slot dikunci dikekalkan) dengan sifar pertembungan!`,
      });
    }
  };

  // Smart Generation entrypoint with safety prompt when timetable already exists
  const handleGenerateTimetable = () => {
    if (
      state.teachers.length === 0 ||
      state.classes.length === 0 ||
      state.subjects.filter((s) => s.name.trim()).length === 0 ||
      state.mappings.length === 0
    ) {
      setBannerNotice({
        type: 'warning',
        text: 'Sila lengkapkan Daftar Guru, Daftar Kelas, Daftar Subjek dan Pemetaan Jadual sebelum menjana jadual.',
      });
      if (state.mappings.length === 0) {
        setActiveTab(
          state.teachers.length === 0
            ? 'guru'
            : state.classes.length === 0
            ? 'kelas'
            : state.subjects.length === 0
            ? 'subjek'
            : 'pemetaan'
        );
      }
      return;
    }

    if (state.classes.every((c) => c.isScheduleLocked)) {
      setBannerNotice({
        type: 'warning',
        text: 'Semua kelas telah dikunci. Sila buka kunci sekurang-kurangnya satu kelas jika mahu menjana semula jadual.',
      });
      return;
    }

    if (state.timetable.length > 0) {
      setConfirmGenerateOpen(true);
      return;
    }

    executeGenerateTimetable();
  };

  // Drag & Drop slot move / swap in Jadual Induk / Jadual Kelas
  const handleMoveOrSwapSlot = (
    movingSlotId: string,
    targetDay: number,
    targetPeriod: number
  ) => {
    const moving = state.timetable.find((s) => s.id === movingSlotId);
    if (!moving) return;
    const cls = state.classes.find((c) => c.id === moving.classId);
    if (cls?.isScheduleLocked) return;

    setTimetableHistory((hist) => [...hist.slice(-19), state.timetable]);

    setState((prev) => {
      const currentMoving = prev.timetable.find((s) => s.id === movingSlotId);
      if (!currentMoving) return prev;
      const occupant = prev.timetable.find(
        (s) =>
          s.classId === currentMoving.classId &&
          s.dayIndex === targetDay &&
          s.periodIndex === targetPeriod
      );

      const nextTimetable = prev.timetable.map((s) => {
        if (s.id === currentMoving.id) {
          return { ...s, dayIndex: targetDay, periodIndex: targetPeriod };
        }
        if (occupant && s.id === occupant.id) {
          return {
            ...s,
            dayIndex: currentMoving.dayIndex,
            periodIndex: currentMoving.periodIndex,
          };
        }
        return s;
      });

      return { ...prev, timetable: nextTimetable };
    });
  };

  // Manual slot lock / edit / Perhimpunan in Jadual Induk or Jadual Kelas
  // (auto-syncs to TeacherTimetableView, Pemetaan Jadual teacher tagging, & Tetapan Sekolah PK/Lit/Num teachers)
  const handleSaveManualSlot = (
    slot: TimetableSlot,
    options?: { applyTeachersToAllSubjectSlots?: boolean }
  ) => {
    const targetCls = state.classes.find((c) => c.id === slot.classId);
    if (targetCls?.isScheduleLocked) return;

    setTimetableHistory((hist) => [...hist.slice(-19), state.timetable]);

    const prevSlotSnap = state.timetable.find(
      (s) =>
        s.id === slot.id ||
        (s.classId === slot.classId &&
          s.dayIndex === slot.dayIndex &&
          s.periodIndex === slot.periodIndex)
    );
    const snapOldPrimary = prevSlotSnap
      ? prevSlotSnap.primaryTeacherIds ??
        (prevSlotSnap.mergedSubjectId
          ? prevSlotSnap.teacherIds.filter(
              (id) => !prevSlotSnap.mergedTeacherIds?.includes(id)
            )
          : prevSlotSnap.teacherIds)
      : [];
    const snapNewPrimary =
      slot.primaryTeacherIds ??
      (slot.mergedSubjectId
        ? slot.teacherIds.filter(
            (id) => !slot.mergedTeacherIds?.includes(id)
          )
        : slot.teacherIds);
    const snapTaggingChanged =
      (slot.slotKind ?? 'pdp') === 'pdp' &&
      Boolean(slot.subjectId) &&
      state.mappings.some(
        (m) =>
          m.classId === slot.classId &&
          (m.subjectId === slot.subjectId ||
            (m.isMergedSubject && m.mergedSubjectId === slot.subjectId))
      ) &&
      (!prevSlotSnap ||
        prevSlotSnap.subjectId !== slot.subjectId ||
        (prevSlotSnap.mergedSubjectId ?? '') !== (slot.mergedSubjectId ?? '') ||
        !arraysEqual(snapOldPrimary, snapNewPrimary) ||
        !arraysEqual(
          prevSlotSnap.mergedTeacherIds ?? [],
          slot.mergedTeacherIds ?? []
        ));

    setState((prev) => {
      const cls = prev.classes.find((c) => c.id === slot.classId);
      if (cls?.isScheduleLocked) return prev;

      const oldSlot = prev.timetable.find(
        (s) =>
          s.id === slot.id ||
          (s.classId === slot.classId &&
            s.dayIndex === slot.dayIndex &&
            s.periodIndex === slot.periodIndex)
      );
      const oldTeacherIds = oldSlot?.teacherIds ?? [];

      let withoutTargetCell = prev.timetable.filter(
        (s) =>
          !(
            s.id === slot.id ||
            (s.classId === slot.classId &&
              s.dayIndex === slot.dayIndex &&
              s.periodIndex === slot.periodIndex)
          )
      );

      // Optionally apply the updated teacher tagging to all slots of the same subject in this class
      if (
        options?.applyTeachersToAllSubjectSlots &&
        (slot.slotKind ?? 'pdp') === 'pdp' &&
        slot.subjectId
      ) {
        withoutTargetCell = withoutTargetCell.map((s) => {
          if (
            s.classId === slot.classId &&
            (s.slotKind ?? 'pdp') === 'pdp' &&
            s.subjectId === slot.subjectId &&
            (slot.mergedSubjectId
              ? s.mergedSubjectId === slot.mergedSubjectId
              : !s.mergedSubjectId)
          ) {
            return {
              ...s,
              teacherIds: [...slot.teacherIds],
              primaryTeacherIds: slot.primaryTeacherIds
                ? [...slot.primaryTeacherIds]
                : undefined,
              mergedTeacherIds: slot.mergedTeacherIds
                ? [...slot.mergedTeacherIds]
                : undefined,
              isCoTeaching: slot.teacherIds.length >= 2,
            };
          }
          return s;
        });
      }

      const nextTimetable = [...withoutTargetCell, slot];

      let nextSettings = prev.settings;
      const slotKind = slot.slotKind;
      if (slotKind && SYNC_TEACHER_SLOT_KINDS.has(slotKind)) {
        const track = getTrackForCurriculum(
          cls?.defaultCurriculum ?? slot.curriculum
        );
        const sourceSlots =
          track === 'KP27'
            ? prev.settings.kp27Slots
            : prev.settings.kssrKssmSlots;
        const tpl = sourceSlots[slot.periodIndex];

        if (tpl) {
          const updatedTpl = { ...tpl };
          let tplChanged = false;

          if (tpl.kind === slotKind) {
            const mergedDefaults = mergeSlotTeachersIntoSettingList(
              tpl.defaultTeacherIds,
              oldTeacherIds,
              slot.teacherIds,
              slot.isCoTeaching
            );
            updatedTpl.defaultTeacherIds = mergedDefaults;
            if (slot.isCoTeaching || slot.teacherIds.length >= 2) {
              updatedTpl.defaultTeacherMode = 'co_teaching';
            }
            tplChanged = true;
          }

          if (tpl.lockedSubjectByDay) {
            const nextLockedMap = { ...tpl.lockedSubjectByDay };
            let lockedMapChanged = false;
            [slot.dayIndex, -1].forEach((dayKey) => {
              const rule = nextLockedMap[dayKey];
              if (rule && rule.kind === slotKind) {
                nextLockedMap[dayKey] = {
                  ...rule,
                  teacherIds: mergeSlotTeachersIntoSettingList(
                    rule.teacherIds,
                    oldTeacherIds,
                    slot.teacherIds,
                    slot.isCoTeaching
                  ),
                  ...(slot.isCoTeaching || slot.teacherIds.length >= 2
                    ? { teacherMode: 'co_teaching' as const }
                    : {}),
                };
                lockedMapChanged = true;
              }
            });
            if (lockedMapChanged) {
              updatedTpl.lockedSubjectByDay = nextLockedMap;
              tplChanged = true;
            }
          }

          if (tplChanged) {
            const nextTrackSlots = sourceSlots.map((item, idx) =>
              idx === slot.periodIndex ? updatedTpl : item
            );
            nextSettings =
              track === 'KP27'
                ? { ...prev.settings, kp27Slots: nextTrackSlots }
                : { ...prev.settings, kssrKssmSlots: nextTrackSlots };
          }
        }
      }

      // Auto-sync PdP teacher tagging changes back to Pemetaan Jadual (state.mappings)
      let nextMappings = prev.mappings;
      const isPdpSlot = (slot.slotKind ?? 'pdp') === 'pdp';
      if (isPdpSlot && slot.subjectId) {
        const oldPrimaryIds = oldSlot
          ? oldSlot.primaryTeacherIds ??
            (oldSlot.mergedSubjectId
              ? oldSlot.teacherIds.filter(
                  (id) => !oldSlot.mergedTeacherIds?.includes(id)
                )
              : oldSlot.teacherIds)
          : [];
        const newPrimaryIds =
          slot.primaryTeacherIds ??
          (slot.mergedSubjectId
            ? slot.teacherIds.filter(
                (id) => !slot.mergedTeacherIds?.includes(id)
              )
            : slot.teacherIds);
        const oldMergedIds = oldSlot?.mergedTeacherIds ?? [];
        const newMergedIds = slot.mergedTeacherIds ?? [];

        const taggingChanged =
          !oldSlot ||
          oldSlot.subjectId !== slot.subjectId ||
          (oldSlot.mergedSubjectId ?? '') !== (slot.mergedSubjectId ?? '') ||
          !arraysEqual(oldPrimaryIds, newPrimaryIds) ||
          !arraysEqual(oldMergedIds, newMergedIds);

        if (taggingChanged) {
          const primaryMapping =
            prev.mappings.find(
              (m) =>
                m.classId === slot.classId && m.subjectId === slot.subjectId
            ) ??
            prev.mappings.find(
              (m) =>
                slot.mappingId &&
                m.id === slot.mappingId &&
                m.classId === slot.classId &&
                m.subjectId === slot.subjectId
            );

          if (primaryMapping) {
            const classSubjectSlots = nextTimetable.filter(
              (s) =>
                s.classId === slot.classId &&
                (s.slotKind ?? 'pdp') === 'pdp' &&
                (s.subjectId === primaryMapping.subjectId ||
                  s.mergedSubjectId === primaryMapping.subjectId)
            );
            const primaryRoleLists = classSubjectSlots.map((s) => {
              if (s.subjectId === primaryMapping.subjectId) {
                return (
                  s.primaryTeacherIds ??
                  (s.mergedSubjectId
                    ? s.teacherIds.filter(
                        (id) => !s.mergedTeacherIds?.includes(id)
                      )
                    : s.teacherIds)
                );
              }
              return s.mergedTeacherIds ?? [];
            });

            const syncedPrimary = buildSyncedTeacherAssignments(
              primaryRoleLists,
              primaryMapping.teacherAssignments,
              primaryMapping.multiTeacherMode
            );

            let updatedMapping: SubjectMapping = {
              ...primaryMapping,
              teacherAssignments: syncedPrimary.assignments,
              multiTeacherMode: syncedPrimary.multiTeacherMode,
            };

            const activeMergedSubjId =
              slot.mergedSubjectId ||
              (primaryMapping.isMergedSubject
                ? primaryMapping.mergedSubjectId
                : undefined);

            if (activeMergedSubjId) {
              const mergedRoleSlots = nextTimetable.filter(
                (s) =>
                  s.classId === slot.classId &&
                  (s.slotKind ?? 'pdp') === 'pdp' &&
                  (s.mergedSubjectId === activeMergedSubjId ||
                    s.subjectId === activeMergedSubjId)
              );
              const mergedRoleLists = mergedRoleSlots.map((s) =>
                s.mergedSubjectId === activeMergedSubjId
                  ? s.mergedTeacherIds ?? []
                  : s.primaryTeacherIds ?? s.teacherIds
              );
              const syncedMerged = buildSyncedTeacherAssignments(
                mergedRoleLists,
                primaryMapping.mergedTeacherAssignments ?? [],
                primaryMapping.multiTeacherMode
              );
              updatedMapping = {
                ...updatedMapping,
                isMergedSubject: true,
                mergedSubjectId: activeMergedSubjId,
                mergedTeacherAssignments: syncedMerged.assignments,
              };
            }

            const didChange =
              !assignmentsEqual(
                primaryMapping.teacherAssignments,
                updatedMapping.teacherAssignments
              ) ||
              primaryMapping.multiTeacherMode !==
                updatedMapping.multiTeacherMode ||
              primaryMapping.isMergedSubject !==
                updatedMapping.isMergedSubject ||
              primaryMapping.mergedSubjectId !==
                updatedMapping.mergedSubjectId ||
              !assignmentsEqual(
                primaryMapping.mergedTeacherAssignments,
                updatedMapping.mergedTeacherAssignments
              );

            if (didChange) {
              nextMappings = syncMappingsMergeRelations(
                prev.mappings.map((m) =>
                  m.id === updatedMapping.id ? updatedMapping : m
                ),
                updatedMapping.id
              );
            }
          } else {
            // Fallback: subject only exists as the merged partner on another mapping
            const reverseMergedMapping = prev.mappings.find(
              (m) =>
                m.classId === slot.classId &&
                m.isMergedSubject &&
                m.mergedSubjectId === slot.subjectId
            );
            if (reverseMergedMapping) {
              const roleSlots = nextTimetable.filter(
                (s) =>
                  s.classId === slot.classId &&
                  (s.slotKind ?? 'pdp') === 'pdp' &&
                  (s.subjectId === slot.subjectId ||
                    s.mergedSubjectId === slot.subjectId)
              );
              const roleLists = roleSlots.map((s) =>
                s.subjectId === slot.subjectId
                  ? s.primaryTeacherIds ?? s.teacherIds
                  : s.mergedTeacherIds ?? []
              );
              const synced = buildSyncedTeacherAssignments(
                roleLists,
                reverseMergedMapping.mergedTeacherAssignments ?? [],
                reverseMergedMapping.multiTeacherMode
              );
              if (
                !assignmentsEqual(
                  reverseMergedMapping.mergedTeacherAssignments,
                  synced.assignments
                )
              ) {
                const updatedReverse: SubjectMapping = {
                  ...reverseMergedMapping,
                  mergedTeacherAssignments: synced.assignments,
                };
                nextMappings = syncMappingsMergeRelations(
                  prev.mappings.map((m) =>
                    m.id === updatedReverse.id ? updatedReverse : m
                  ),
                  updatedReverse.id
                );
              }
            }
          }
        }
      }

      return {
        ...prev,
        settings: nextSettings,
        mappings: nextMappings,
        timetable: nextTimetable,
      };
    });

    if (snapTaggingChanged) {
      setBannerNotice({
        type: 'success',
        text: options?.applyTeachersToAllSubjectSlots
          ? 'Tagging guru dikemas kini untuk semua slot subjek ini dan diselaraskan ke Pemetaan Jadual.'
          : 'Tagging guru berjaya diselaraskan secara automatik ke Pemetaan Jadual.',
      });
    }
  };

  const handleClearManualSlot = (slotId: string) => {
    const target = state.timetable.find((s) => s.id === slotId);
    if (!target) return;
    const cls = state.classes.find((c) => c.id === target.classId);
    if (cls?.isScheduleLocked) return;

    setTimetableHistory((hist) => [...hist.slice(-19), state.timetable]);
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.filter((s) => s.id !== slotId),
    }));
  };

  const handleToggleLockSlot = (slotId: string) => {
    setState((prev) => {
      const target = prev.timetable.find((s) => s.id === slotId);
      if (!target) return prev;
      const cls = prev.classes.find((c) => c.id === target.classId);
      if (cls?.isScheduleLocked) return prev;

      return {
        ...prev,
        timetable: prev.timetable.map((s) =>
          s.id === slotId ? { ...s, locked: !s.locked } : s
        ),
      };
    });
  };

  const handleUndoLastMove = () => {
    if (timetableHistory.length === 0) return;
    const previous = timetableHistory[timetableHistory.length - 1];
    const lockedIds = new Set(
      state.classes.filter((c) => c.isScheduleLocked).map((c) => c.id)
    );
    const restoredTimetable =
      lockedIds.size > 0
        ? [
            ...state.timetable.filter((s) => lockedIds.has(s.classId)),
            ...previous.filter((s) => !lockedIds.has(s.classId)),
          ]
        : previous;

    setTimetableHistory((hist) => hist.slice(0, -1));
    setState((prev) => ({ ...prev, timetable: restoredTimetable }));
    setBannerNotice({
      type: 'success',
      text: 'Gerakan terakhir telah diundur.',
    });
  };

  const handleResetGeneratedTimetable = () => {
    const lockedIds = new Set(
      state.classes.filter((c) => c.isScheduleLocked).map((c) => c.id)
    );
    if (state.classes.length > 0 && lockedIds.size === state.classes.length) {
      setBannerNotice({
        type: 'warning',
        text: 'Kelas yang dikunci tidak boleh direset melainkan kunci dibuka dahulu.',
      });
      return;
    }

    if (state.timetable.length > 0) {
      setTimetableHistory((hist) => [...hist.slice(-19), state.timetable]);
    }
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.filter((s) => lockedIds.has(s.classId)),
      lastReport: null,
    }));
    setBannerNotice({
      type: 'success',
      text:
        lockedIds.size > 0
          ? `Janaan jadual bagi kelas tidak dikunci telah direset (${lockedIds.size} kelas yang dikunci kekal terpelihara).`
          : 'Janaan jadual telah direset. Semua data guru, kelas, subjek dan pemetaan dikekalkan.',
    });
  };

  const handleResetClassTimetable = (classId: string) => {
    const targetClass = state.classes.find((c) => c.id === classId);
    if (!targetClass) return;
    if (targetClass.isScheduleLocked) {
      setBannerNotice({
        type: 'warning',
        text: `Kelas ${targetClass.name} sedang dikunci. Kelas yang dikunci tidak boleh direset melainkan kunci dibuka dahulu.`,
      });
      return;
    }
    const hasClassSlots = state.timetable.some((s) => s.classId === classId);
    if (hasClassSlots) {
      setTimetableHistory((hist) => [...hist.slice(-19), state.timetable]);
    }
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.filter((s) => s.classId !== classId),
    }));
    setBannerNotice({
      type: 'success',
      text: `Janaan jadual bagi kelas ${targetClass.name} telah direset.`,
    });
  };

  // e-Relief handlers
  const handleUpdateAttendance = (
    date: string,
    record: DailyAttendanceRecord
  ) => {
    setState((prev) => ({
      ...prev,
      attendanceByDate: {
        ...prev.attendanceByDate,
        [date]: record,
      },
    }));
  };

  const handleSaveReliefForDate = (
    date: string,
    assignments: ReliefAssignment[]
  ) => {
    setState((prev) => ({
      ...prev,
      reliefByDate: {
        ...prev.reliefByDate,
        [date]: assignments,
      },
    }));
  };

  // Backup / Reset
  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SusunWaktu_Sandaran.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<AppState>;
        if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
          setImportMessage('Fail sandaran JSON tidak sah.');
          return;
        }
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            ...parsed.settings,
          },
          teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
          classes: Array.isArray(parsed.classes) ? parsed.classes : [],
          subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
          mappings: Array.isArray(parsed.mappings) ? parsed.mappings : [],
          timetable: Array.isArray(parsed.timetable) ? parsed.timetable : [],
          lastReport: parsed.lastReport ?? null,
          attendanceByDate: parsed.attendanceByDate ?? {},
          reliefByDate: parsed.reliefByDate ?? {},
        }));
        setImportMessage('Data sandaran berjaya dimuatkan!');
      } catch {
        setImportMessage('Ralat membaca fail JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetAll = () => {
    const empty = clearStoredState();
    setState(empty);
    setTimetableHistory([]);
    setBannerNotice({
      type: 'success',
      text: 'Semua data telah dipadam daripada storan tempatan.',
    });
  };

  const exportCtx = {
    settings: state.settings,
    teachers: state.teachers,
    classes: state.classes,
    subjects: state.subjects,
    mappings: state.mappings,
    timetable: state.timetable,
  };

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-clip transition-colors duration-300 ${
        themeMode === 'glass'
          ? 'bg-transparent text-slate-900'
          : themeMode === 'dark'
          ? 'bg-[#0b1120] text-slate-100'
          : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Top Bar Contract: 3 zones (Wordmark | Concise Nav Links | 1 Primary CTA) */}
      <header className="no-print sticky top-0 z-30 glass-shell-header bg-white dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-6">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Buka menu navigasi"
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('tetapan');
              setMobileMenuOpen(false);
            }}
            className="group flex items-center gap-2 sm:gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
          >
            <CuteSchoolMascotIcon className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              JadualGenerator
            </span>
          </button>
        </div>

        <nav
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          aria-label="Navigasi utama"
        >
          {(
            [
              { id: 'pemetaan', label: 'Pemetaan' },
              { id: 'jadual-induk', label: 'Jadual Induk' },
              { id: 'jadual-kelas', label: 'Jadual Kelas' },
              { id: 'jadual-guru', label: 'Jadual Guru' },
              { id: 'e-relief', label: 'e-Relief' },
            ] as { id: SidebarTabId; label: string }[]
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === nav.id
                  ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400 font-semibold'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleGenerateTimetable}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Jana Jadual Automatik</span>
            <span className="sm:hidden">Jana Jadual</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        <LeftSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          schoolLevel={state.settings.schoolLevel}
          themeMode={themeMode}
          onChangeTheme={(mode) =>
            handleUpdateSettings({ ...state.settings, themeMode: mode })
          }
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          counts={{
            teachers: state.teachers.length,
            classes: state.classes.length,
            subjects: state.subjects.filter((s) => s.name.trim()).length,
            mappings: state.mappings.length,
            slots: state.timetable.length,
            clashes: clashes.length,
          }}
        />

        <main className="flex-1 min-w-0 w-full p-3 sm:p-6 lg:p-8 max-w-[1440px]">
          {bannerNotice && (
            <div
              className={`no-print mb-5 px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-sm ${
                bannerNotice.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {bannerNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span className="font-medium">{bannerNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                aria-label="Tutup notis"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'tetapan' && (
            <SchoolSettingsPanel
              settings={state.settings}
              subjects={state.subjects}
              teachers={state.teachers}
              classes={state.classes}
              mappings={state.mappings}
              onUpdateSettings={handleUpdateSettings}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetAll={handleResetAll}
              importMessage={importMessage}
            />
          )}

          {activeTab === 'guru' && (
            <TeachersPanel
              teachers={state.teachers}
              mappings={state.mappings}
              onAddTeacher={handleAddTeacher}
              onUpdateTeacher={handleUpdateTeacher}
              onDeleteTeacher={handleDeleteTeacher}
            />
          )}

          {activeTab === 'kelas' && (
            <ClassesPanel
              schoolLevel={state.settings.schoolLevel}
              classes={state.classes}
              teachers={state.teachers}
              subjects={state.subjects}
              mappings={state.mappings}
              onAddClasses={handleAddClasses}
              onUpdateClass={handleUpdateClass}
              onDeleteClass={handleDeleteClass}
            />
          )}

          {activeTab === 'subjek' && (
            <SubjectsPanel
              schoolLevel={state.settings.schoolLevel}
              subjects={state.subjects}
              onAddSubjectRows={handleAddSubjectRows}
              onUpdateSubject={handleUpdateSubject}
              onDeleteSubject={handleDeleteSubject}
            />
          )}

          {activeTab === 'pemetaan' && (
            <MappingPanel
              schoolLevel={state.settings.schoolLevel}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              onAddMapping={handleAddMapping}
              onUpdateMapping={handleUpdateMapping}
              onDeleteMapping={handleDeleteMapping}
              onCopyMappingsToClasses={handleCopyMappingsToClasses}
            />
          )}

          {activeTab === 'jadual-induk' && (
            <MasterTimetableView
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              timetable={state.timetable}
              clashes={clashes}
              lastReport={state.lastReport}
              onMoveOrSwapSlot={handleMoveOrSwapSlot}
              onSaveManualSlot={handleSaveManualSlot}
              onClearManualSlot={handleClearManualSlot}
              onToggleLockSlot={handleToggleLockSlot}
              onToggleLockClass={handleToggleLockClass}
              onUndoLastMove={handleUndoLastMove}
              canUndo={timetableHistory.length > 0}
              onGenerate={handleGenerateTimetable}
              onResetTimetable={handleResetGeneratedTimetable}
              onExportPDF={() => setPdfPreviewRequest({ mode: 'master' })}
              onExportExcel={() => exportTimetableExcel(exportCtx)}
            />
          )}

          {activeTab === 'jadual-kelas' && (
            <ClassTimetableView
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              timetable={state.timetable}
              clashes={clashes}
              onMoveOrSwapSlot={handleMoveOrSwapSlot}
              onSaveManualSlot={handleSaveManualSlot}
              onClearManualSlot={handleClearManualSlot}
              onToggleLockSlot={handleToggleLockSlot}
              onToggleLockClass={handleToggleLockClass}
              onUndoLastMove={handleUndoLastMove}
              canUndo={timetableHistory.length > 0}
              onResetClassTimetable={handleResetClassTimetable}
              onExportClassPDF={(cid) =>
                setPdfPreviewRequest({ mode: 'class', classId: cid })
              }
              onExportExcel={() => exportTimetableExcel(exportCtx)}
            />
          )}

          {activeTab === 'jadual-guru' && (
            <TeacherTimetableView
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              timetable={state.timetable}
              clashes={clashes}
              onExportTeacherPDF={(tid) =>
                setPdfPreviewRequest({ mode: 'teacher', teacherId: tid })
              }
              onExportExcel={() => exportTimetableExcel(exportCtx)}
            />
          )}

          {activeTab === 'e-relief' && (
            <EReliefPanel
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              timetable={state.timetable}
              attendanceByDate={state.attendanceByDate}
              reliefByDate={state.reliefByDate}
              onUpdateAttendance={handleUpdateAttendance}
              onSaveReliefForDate={handleSaveReliefForDate}
              onUpdateReliefStrategy={(reliefStrategy: ReliefStrategySettings) =>
                handleUpdateSettings({
                  ...state.settings,
                  reliefStrategy,
                })
              }
              onExportReliefPDF={(date, dayName, attendance, assignments) =>
                setPdfPreviewRequest({
                  mode: 'relief',
                  date,
                  dayName,
                  attendance,
                  assignments,
                })
              }
              onExportReliefExcel={(date, dayName, attendance, assignments) =>
                exportReliefExcel({
                  date,
                  dayName,
                  settings: state.settings,
                  teachers: state.teachers,
                  classes: state.classes,
                  subjects: state.subjects,
                  attendance,
                  assignments,
                })
              }
            />
          )}
        </main>
      </div>

      <PdfPreviewModal
        request={pdfPreviewRequest}
        settings={state.settings}
        teachers={state.teachers}
        classes={state.classes}
        subjects={state.subjects}
        timetable={state.timetable}
        onUpdateSettings={handleUpdateSettings}
        onUpdateClass={handleUpdateClass}
        onDownloadPDF={(effectiveDate, schoolYear, options) => {
          if (!pdfPreviewRequest) return;
          const ctxWithOverrides = {
            ...exportCtx,
            settings: {
              ...exportCtx.settings,
              effectiveDate,
              schoolYear,
            },
          };
          if (pdfPreviewRequest.mode === 'class') {
            exportClassTimetablePDF(
              ctxWithOverrides,
              pdfPreviewRequest.classId,
              options?.excludedPeriodsByClass
            );
          } else if (pdfPreviewRequest.mode === 'teacher') {
            exportTeacherTimetablePDF(
              ctxWithOverrides,
              pdfPreviewRequest.teacherId
            );
          } else if (pdfPreviewRequest.mode === 'relief') {
            exportReliefPDF({
              date: pdfPreviewRequest.date,
              dayName: pdfPreviewRequest.dayName,
              settings: state.settings,
              teachers: state.teachers,
              classes: state.classes,
              subjects: state.subjects,
              attendance: pdfPreviewRequest.attendance,
              assignments: pdfPreviewRequest.assignments,
            });
          } else {
            exportMasterTimetablePDF(ctxWithOverrides);
          }
        }}
        onClose={() => setPdfPreviewRequest(null)}
      />

      {confirmGenerateOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-generate-title"
        >
          <div className="no-glass w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h2
                  id="confirm-generate-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Adakah jadual yang dijana telah dikunci?
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Hanya kelas yang belum dijana dan tidak dikunci akan dijana
                  semula. Kelas yang telah dikunci akan dikekalkan tanpa
                  sebarang gangguan.
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Kelas dikunci (kekal):
                </span>
                <span className="font-bold text-amber-700 dark:text-amber-300">
                  {state.classes.filter((c) => c.isScheduleLocked).length} kelas
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Kelas akan dijana semula:
                </span>
                <span className="font-bold text-blue-700 dark:text-blue-300">
                  {state.classes.filter((c) => !c.isScheduleLocked).length}{' '}
                  kelas
                </span>
              </div>
            </div>

            <div className="px-6 py-4 flex items-center justify-end gap-2.5 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmGenerateOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Tidak
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmGenerateOpen(false);
                  executeGenerateTimetable();
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Ya
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
