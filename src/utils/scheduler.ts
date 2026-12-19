import {
  ClashInfo,
  CurriculumType,
  GenerationReport,
  ReliefAssignment,
  ReliefStrategySettings,
  ScheduleTrack,
  SchoolClass,
  SchoolSettings,
  Subject,
  SubjectMapping,
  Teacher,
  TimetableSlot,
  UnplacedMappingInfo,
} from '../types/timetable';
import {
  PeriodTimeInfo,
  computeClassPeriodTimes,
  computeTrackPeriodTimes,
  getCustomPkTimeForSlot,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
  intervalsOverlap,
} from './timeSlots';

interface TeachingBlock {
  id: string;
  mappingId: string;
  classId: string;
  track: ScheduleTrack;
  subjectId: string;
  teacherIds: string[];
  primaryTeacherIds?: string[];
  mergedSubjectId?: string;
  mergedTeacherIds?: string[];
  curriculum: CurriculumType;
  isCoTeaching: boolean;
  length: 1 | 2 | 3;
  priorityScore: number;
}

export function isSpecialRotatingSubject(subject?: Subject): boolean {
  if (!subject) return false;
  const n = subject.name.toLowerCase();
  const c = subject.code.toLowerCase();
  return (
    n.includes('karakter') ||
    c === 'pk' ||
    n.includes('kokurikulum') ||
    n.includes('ko-kurikulum') ||
    c === 'koko' ||
    c === 'kk' ||
    n.includes('literasi') ||
    c === 'lit' ||
    n.includes('numerasi') ||
    c === 'num'
  );
}

export function getEffectiveMultiTeacherMode(
  mapping: SubjectMapping,
  subject?: Subject
): 'co_teaching' | 'agihan' {
  const valid = mapping.teacherAssignments.filter(
    (a) => a.teacherId && a.periodsPerWeek > 0
  );
  if (
    mapping.multiTeacherMode === 'co_teaching' ||
    mapping.multiTeacherMode === 'agihan'
  ) {
    return mapping.multiTeacherMode;
  }
  if (valid.length <= 1) return 'co_teaching';
  if (isSpecialRotatingSubject(subject)) return 'agihan';
  if (valid.length >= 3) return 'agihan';
  return 'co_teaching';
}

export function expandMappingToPeriods(
  mapping: SubjectMapping,
  subject?: Subject
): {
  teacherIds: string[];
  primaryTeacherIds?: string[];
  mergedTeacherIds?: string[];
  isCoTeaching: boolean;
}[] {
  const validAssignments = mapping.teacherAssignments.filter(
    (a) => a.teacherId && a.periodsPerWeek > 0
  );

  // Merged subjects mode (e.g. Pendidikan Islam / Pendidikan Moral or Bahasa Arab / Bahasa Iban)
  if (mapping.isMergedSubject && mapping.mergedSubjectId) {
    const validMerged = (mapping.mergedTeacherAssignments ?? []).filter(
      (a) => a.teacherId && a.periodsPerWeek > 0
    );
    const maxPrimary =
      validAssignments.length > 0
        ? Math.max(...validAssignments.map((a) => Math.ceil(a.periodsPerWeek)))
        : 0;
    const maxMerged =
      validMerged.length > 0
        ? Math.max(...validMerged.map((a) => Math.ceil(a.periodsPerWeek)))
        : 0;
    const maxPeriods = Math.max(maxPrimary, maxMerged);
    if (maxPeriods === 0) return [];

    const result: {
      teacherIds: string[];
      primaryTeacherIds?: string[];
      mergedTeacherIds?: string[];
      isCoTeaching: boolean;
    }[] = [];

    for (let p = 1; p <= maxPeriods; p++) {
      const pTeachers = validAssignments
        .filter((a) => Math.ceil(a.periodsPerWeek) >= p)
        .map((a) => a.teacherId);
      const mTeachers = validMerged
        .filter((a) => Math.ceil(a.periodsPerWeek) >= p)
        .map((a) => a.teacherId);
      const allTeachers = Array.from(new Set([...pTeachers, ...mTeachers]));
      if (allTeachers.length > 0) {
        result.push({
          teacherIds: allTeachers,
          primaryTeacherIds: pTeachers,
          mergedTeacherIds: mTeachers,
          isCoTeaching: allTeachers.length >= 2,
        });
      }
    }
    return result;
  }

  if (validAssignments.length === 0) return [];

  const mode = getEffectiveMultiTeacherMode(mapping, subject);

  if (mode === 'agihan' && validAssignments.length >= 2) {
    const result: { teacherIds: string[]; isCoTeaching: boolean }[] = [];
    for (const a of validAssignments) {
      const count = Math.max(1, Math.ceil(a.periodsPerWeek));
      for (let i = 0; i < count; i++) {
        result.push({
          teacherIds: [a.teacherId],
          isCoTeaching: false,
        });
      }
    }
    return result;
  }

  const maxPeriods = Math.max(
    ...validAssignments.map((a) => Math.ceil(a.periodsPerWeek))
  );
  const result: { teacherIds: string[]; isCoTeaching: boolean }[] = [];

  for (let p = 1; p <= maxPeriods; p++) {
    const activeTeachers = validAssignments
      .filter((a) => Math.ceil(a.periodsPerWeek) >= p)
      .map((a) => a.teacherId);
    if (activeTeachers.length > 0) {
      result.push({
        teacherIds: activeTeachers,
        isCoTeaching: activeTeachers.length >= 2,
      });
    }
  }

  return result;
}

export function getMappingTotalClassPeriods(
  mapping: SubjectMapping,
  subject?: Subject
): number {
  const valid = mapping.teacherAssignments.filter(
    (a) => a.teacherId && a.periodsPerWeek > 0
  );
  if (mapping.isMergedSubject && mapping.mergedSubjectId) {
    const validMerged = (mapping.mergedTeacherAssignments ?? []).filter(
      (a) => a.teacherId && a.periodsPerWeek > 0
    );
    const maxPrimary =
      valid.length > 0 ? Math.max(...valid.map((a) => a.periodsPerWeek)) : 0;
    const maxMerged =
      validMerged.length > 0
        ? Math.max(...validMerged.map((a) => a.periodsPerWeek))
        : 0;
    return Math.max(maxPrimary, maxMerged);
  }
  if (valid.length === 0) return 0;
  const mode = getEffectiveMultiTeacherMode(mapping, subject);
  if (mode === 'agihan' && valid.length >= 2) {
    return valid.reduce((sum, a) => sum + a.periodsPerWeek, 0);
  }
  return Math.max(...valid.map((a) => a.periodsPerWeek));
}

export function getMergedParentByClassAndSubject(
  mappings: SubjectMapping[]
): Map<string, SubjectMapping> {
  const map = new Map<string, SubjectMapping>();
  for (const m of mappings) {
    if (
      m.isMergedSubject &&
      m.mergedSubjectId &&
      m.mergedSubjectId !== m.subjectId
    ) {
      map.set(`${m.classId}__${m.mergedSubjectId}`, m);
    }
  }
  return map;
}

export function getConsumedStandaloneMappingIds(
  mappings: SubjectMapping[]
): Set<string> {
  const parentMap = getMergedParentByClassAndSubject(mappings);
  const consumed = new Set<string>();
  for (const m of mappings) {
    if (m.isMergedSubject) continue;
    const parent = parentMap.get(`${m.classId}__${m.subjectId}`);
    if (parent && parent.id !== m.id) {
      consumed.add(m.id);
    }
  }
  return consumed;
}

export function resolveEffectiveMappingForSchedule(
  mapping: SubjectMapping,
  mappings: SubjectMapping[]
): SubjectMapping {
  if (!mapping.isMergedSubject || !mapping.mergedSubjectId) return mapping;
  const hasValidMerged = (mapping.mergedTeacherAssignments ?? []).some(
    (a) => a.teacherId && a.periodsPerWeek > 0
  );
  if (hasValidMerged) return mapping;
  const standalone = mappings.find(
    (x) =>
      x.id !== mapping.id &&
      x.classId === mapping.classId &&
      x.subjectId === mapping.mergedSubjectId &&
      !x.isMergedSubject &&
      x.teacherAssignments.some((a) => a.teacherId && a.periodsPerWeek > 0)
  );
  if (!standalone) return mapping;
  return {
    ...mapping,
    mergedTeacherAssignments: standalone.teacherAssignments.map((a) => ({
      ...a,
    })),
  };
}

export function syncMappingsMergeRelations(
  mappings: SubjectMapping[],
  changedId?: string
): SubjectMapping[] {
  let next = mappings.map((m) => ({
    ...m,
    teacherAssignments: m.teacherAssignments.map((ta) => ({ ...ta })),
    ...(m.mergedTeacherAssignments
      ? {
          mergedTeacherAssignments: m.mergedTeacherAssignments.map((ta) => ({
            ...ta,
          })),
        }
      : {}),
  }));

  if (changedId) {
    const changed = next.find((m) => m.id === changedId);
    if (changed) {
      if (
        changed.isMergedSubject &&
        changed.mergedSubjectId &&
        changed.mergedSubjectId !== changed.subjectId
      ) {
        const mergedTa = changed.mergedTeacherAssignments ?? [];
        const hasValidMerged = mergedTa.some(
          (a) => a.teacherId && a.periodsPerWeek > 0
        );
        if (hasValidMerged) {
          next = next.map((m) =>
            m.id !== changed.id &&
            !m.isMergedSubject &&
            m.classId === changed.classId &&
            m.subjectId === changed.mergedSubjectId
              ? {
                  ...m,
                  teacherAssignments: mergedTa.map((ta) => ({ ...ta })),
                }
              : m
          );
        }
      } else if (!changed.isMergedSubject) {
        const hasValidPrimary = changed.teacherAssignments.some(
          (a) => a.teacherId && a.periodsPerWeek > 0
        );
        if (hasValidPrimary) {
          next = next.map((m) =>
            m.id !== changed.id &&
            m.isMergedSubject &&
            m.classId === changed.classId &&
            m.mergedSubjectId === changed.subjectId
              ? {
                  ...m,
                  mergedTeacherAssignments: changed.teacherAssignments.map(
                    (ta) => ({ ...ta })
                  ),
                }
              : m
          );
        }
      }
      return next;
    }
  }

  for (const parent of next) {
    if (
      !parent.isMergedSubject ||
      !parent.mergedSubjectId ||
      parent.mergedSubjectId === parent.subjectId
    ) {
      continue;
    }
    const hasValidMerged = (parent.mergedTeacherAssignments ?? []).some(
      (a) => a.teacherId && a.periodsPerWeek > 0
    );
    if (hasValidMerged) continue;
    const standalone = next.find(
      (x) =>
        x.id !== parent.id &&
        !x.isMergedSubject &&
        x.classId === parent.classId &&
        x.subjectId === parent.mergedSubjectId &&
        x.teacherAssignments.some((a) => a.teacherId && a.periodsPerWeek > 0)
    );
    if (standalone) {
      parent.mergedTeacherAssignments = standalone.teacherAssignments.map(
        (ta) => ({ ...ta })
      );
    }
  }
  return next;
}

export function getSlotClockInterval(
  slot: TimetableSlot,
  classMap: Map<string, SchoolClass>,
  kp27Periods: PeriodTimeInfo[],
  kssrPeriods: PeriodTimeInfo[],
  settings?: SchoolSettings
): { startMinutes: number; endMinutes: number; label: string } | null {
  const cls = classMap.get(slot.classId);
  const curr = cls?.defaultCurriculum ?? slot.curriculum;
  const track = getTrackForCurriculum(curr);
  const periods =
    settings && cls
      ? computeClassPeriodTimes(settings, cls)
      : track === 'KP27'
      ? kp27Periods
      : kssrPeriods;
  const p = periods[slot.periodIndex];
  if (!p) return null;
  if (settings && slot.slotKind === 'pembentukan_karakter') {
    const customPk = getCustomPkTimeForSlot(
      settings,
      track,
      slot.periodIndex,
      slot.dayIndex,
      p
    );
    if (customPk) {
      return {
        startMinutes: customPk.startMinutes,
        endMinutes: customPk.endMinutes,
        label: `${customPk.start}-${customPk.end}`,
      };
    }
  }
  return {
    startMinutes: p.startMinutes,
    endMinutes: p.endMinutes,
    label: p.label,
  };
}

export function generateSmartTimetable(params: {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  existingTimetable?: TimetableSlot[];
}): { timetable: TimetableSlot[]; report: GenerationReport } {
  const {
    settings,
    teachers,
    classes,
    subjects,
    mappings,
    existingTimetable = [],
  } = params;
  const daysCount = 5;

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const trackPeriods: Record<ScheduleTrack, PeriodTimeInfo[]> = {
    KP27: computeTrackPeriodTimes(settings, 'KP27'),
    KSSR_KSSM: computeTrackPeriodTimes(settings, 'KSSR_KSSM'),
  };
  const classPeriodsMap = new Map<string, PeriodTimeInfo[]>();
  for (const cls of classes) {
    classPeriodsMap.set(cls.id, computeClassPeriodTimes(settings, cls));
  }

  const slots: TimetableSlot[] = [];
  const slotById = new Map<string, TimetableSlot>();
  const classOccupied = new Map<string, Map<string, string>>(); // classId -> "day_period" -> slotId
  const teacherIntervals = new Map<
    string,
    { slotId: string; day: number; start: number; end: number }[]
  >();

  const getTrackForClass = (classId: string): ScheduleTrack => {
    const cls = classMap.get(classId);
    return getTrackForCurriculum(cls?.defaultCurriculum ?? 'KSSR');
  };

  const getPeriodsForClass = (classId: string): PeriodTimeInfo[] =>
    classPeriodsMap.get(classId) ?? trackPeriods[getTrackForClass(classId)];

  const markSlotOccupied = (slot: TimetableSlot) => {
    const pInfo = getPeriodsForClass(slot.classId)[slot.periodIndex];
    if (!pInfo) return;

    slots.push(slot);
    slotById.set(slot.id, slot);

    if (!classOccupied.has(slot.classId)) {
      classOccupied.set(slot.classId, new Map());
    }
    classOccupied
      .get(slot.classId)!
      .set(`${slot.dayIndex}_${slot.periodIndex}`, slot.id);

    for (const tid of slot.teacherIds) {
      if (!tid) continue;
      if (!teacherIntervals.has(tid)) teacherIntervals.set(tid, []);
      teacherIntervals.get(tid)!.push({
        slotId: slot.id,
        day: slot.dayIndex,
        start: pInfo.startMinutes,
        end: pInfo.endMinutes,
      });
    }
  };

  const unmarkSlot = (slot: TimetableSlot) => {
    const cMap = classOccupied.get(slot.classId);
    if (cMap && cMap.get(`${slot.dayIndex}_${slot.periodIndex}`) === slot.id) {
      cMap.delete(`${slot.dayIndex}_${slot.periodIndex}`);
    }
    for (const tid of slot.teacherIds) {
      const list = teacherIntervals.get(tid);
      if (list) {
        teacherIntervals.set(
          tid,
          list.filter((item) => item.slotId !== slot.id)
        );
      }
    }
    slotById.delete(slot.id);
    const idx = slots.findIndex((s) => s.id === slot.id);
    if (idx !== -1) slots.splice(idx, 1);
  };

  // 1. Preserve ALL slots of classes whose entire schedule is locked (isScheduleLocked = true),
  //    plus truly manual user-locked slots on unlocked classes.
  const lockedClassIds = new Set(
    classes.filter((c) => c.isScheduleLocked).map((c) => c.id)
  );
  let lockedPreservedCount = 0;

  for (const existing of existingTimetable) {
    if (!lockedClassIds.has(existing.classId)) continue;
    const cls = classMap.get(existing.classId);
    if (!cls) continue;
    const track = getTrackForClass(cls.id);
    const dayLimit = getMaxSlotsForDay(settings, track, existing.dayIndex);
    if (existing.periodIndex >= dayLimit) continue;
    const pInfo = getPeriodsForClass(cls.id)[existing.periodIndex];
    if (!pInfo || pInfo.kind === 'rehat') continue;

    if (
      classOccupied
        .get(existing.classId)
        ?.has(`${existing.dayIndex}_${existing.periodIndex}`)
    ) {
      continue;
    }

    markSlotOccupied({ ...existing });
    lockedPreservedCount++;
  }

  for (const existing of existingTimetable) {
    if (lockedClassIds.has(existing.classId)) continue;
    if (!existing.locked) continue;
    if (
      existing.id.startsWith('tpl_') ||
      existing.id.startsWith('lock_') ||
      existing.id.startsWith('special_act_')
    ) {
      continue;
    }
    const cls = classMap.get(existing.classId);
    if (!cls) continue;
    const track = getTrackForClass(cls.id);
    const dayLimit = getMaxSlotsForDay(settings, track, existing.dayIndex);
    if (existing.periodIndex >= dayLimit) continue;
    const pInfo = getPeriodsForClass(cls.id)[existing.periodIndex];
    if (!pInfo || pInfo.kind === 'rehat') continue;

    // Avoid duplicate lock at same cell
    if (
      classOccupied
        .get(existing.classId)
        ?.has(`${existing.dayIndex}_${existing.periodIndex}`)
    ) {
      continue;
    }

    markSlotOccupied({ ...existing });
    lockedPreservedCount++;
  }

  const consumedStandaloneIds = getConsumedStandaloneMappingIds(mappings);

  // Compute teacher & class demand early so smart PK/Koko assignment also respects overall teacher load
  const teacherLoad = new Map<string, number>();
  const classLoad = new Map<string, number>();

  for (const rawMapping of mappings) {
    if (consumedStandaloneIds.has(rawMapping.id)) continue;
    const m = resolveEffectiveMappingForSchedule(rawMapping, mappings);
    const subj = subjectMap.get(m.subjectId);
    const periods = expandMappingToPeriods(m, subj);
    classLoad.set(m.classId, (classLoad.get(m.classId) ?? 0) + periods.length);
    for (const p of periods) {
      for (const tid of p.teacherIds) {
        teacherLoad.set(tid, (teacherLoad.get(tid) ?? 0) + 1);
      }
    }
  }

  // Helper to locate a class's Pembentukan Karakter, Kokurikulum, Literasi, or Numerasi mapping from Pemetaan Jadual
  const findSpecialMappingForClass = (
    classId: string,
    kind: 'pembentukan_karakter' | 'kokurikulum' | 'literasi' | 'numerasi',
    preferredSubjectId?: string
  ) => {
    if (preferredSubjectId) {
      const exact = mappings.find(
        (m) => m.classId === classId && m.subjectId === preferredSubjectId
      );
      if (exact) return exact;
    }
    return mappings.find((m) => {
      if (m.classId !== classId) return false;
      const subj = subjectMap.get(m.subjectId);
      if (!subj) return false;
      const n = subj.name.toLowerCase();
      const c = subj.code.toLowerCase();
      if (kind === 'pembentukan_karakter') {
        return (
          n.includes('pembentukan karakter') ||
          (n.includes('karakter') && !n.includes('kesihatan'))
        );
      }
      if (kind === 'literasi') {
        return n.includes('literasi') || c === 'lit';
      }
      if (kind === 'numerasi') {
        return n.includes('numerasi') || c === 'num';
      }
      return (
        n.includes('kokurikulum') ||
        n.includes('ko-kurikulum') ||
        n.includes('koko') ||
        c === 'koko' ||
        c === 'kk'
      );
    });
  };

  interface RotatingTask {
    groupKey: string;
    cls: SchoolClass;
    pInfo: PeriodTimeInfo;
    dayIndex: number;
    kind:
      | 'pembentukan_karakter'
      | 'kokurikulum'
      | 'literasi'
      | 'numerasi'
      | 'lain_lain';
    mappingId: string;
    subjectId: string;
    customLabel: string;
    customActivityName?: string;
    pool: string[];
    fromDayRule: boolean;
  }

  const rotatingTasks: RotatingTask[] = [];
  const rotatingGroupBySlotId = new Map<string, string>();
  const rotatingSlotsByGroup = new Map<string, string[]>();

  // 1B. Apply manual Special Activities configured in "Tetapan Aktiviti Khas"
  if (settings.specialActivities?.enabled) {
    const validTeacherIds = new Set(teachers.map((t) => t.id));
    for (const item of settings.specialActivities.items) {
      const shortLabel = (item.shortCode || item.name).trim();
      if (!shortLabel || item.classIds.length === 0) continue;
      const baseName = (item.name || item.shortCode).trim();
      const targetDays =
        item.dayIndices.length > 0
          ? item.dayIndices
          : Array.from({ length: daysCount }, (_, i) => i);
      const uniqueTeachers = Array.from(
        new Set((item.teacherIds ?? []).filter((tid) => validTeacherIds.has(tid)))
      );

      for (const classId of item.classIds) {
        if (lockedClassIds.has(classId)) continue;
        const cls = classMap.get(classId);
        if (!cls) continue;
        const track = getTrackForClass(cls.id);
        const pList = getPeriodsForClass(cls.id);
        const pInfo = pList[item.slotIndex];
        if (!pInfo) continue;
        const timeNote =
          item.startTime &&
          item.endTime &&
          (item.startTime !== pInfo.start || item.endTime !== pInfo.end)
            ? ` (${item.startTime}–${item.endTime})`
            : '';
        const fullActivityName = `${baseName}${timeNote}`;

        for (const d of targetDays) {
          if (d < 0 || d >= daysCount) continue;
          const dayLimit = getMaxSlotsForDay(settings, track, d);
          if (item.slotIndex >= dayLimit) continue;
          if (classOccupied.get(cls.id)?.has(`${d}_${item.slotIndex}`)) {
            continue;
          }

          if (item.teacherMode === 'agihan' && uniqueTeachers.length >= 2) {
            rotatingTasks.push({
              groupKey: `special_act__${item.id}__${cls.id}__${item.slotIndex}`,
              cls,
              pInfo,
              dayIndex: d,
              kind: 'lain_lain',
              mappingId: '',
              subjectId: '',
              customLabel: shortLabel,
              customActivityName: fullActivityName,
              pool: uniqueTeachers,
              fromDayRule: true,
            });
          } else {
            markSlotOccupied({
              id: `special_act_${item.id}_${cls.id}_${d}_${item.slotIndex}`,
              classId: cls.id,
              dayIndex: d,
              periodIndex: item.slotIndex,
              mappingId: '',
              subjectId: '',
              teacherIds: uniqueTeachers,
              curriculum: cls.defaultCurriculum,
              isCoTeaching: uniqueTeachers.length >= 2,
              locked: true,
              slotKind: 'lain_lain',
              customLabel: shortLabel,
              customActivityName: fullActivityName,
            });
            lockedPreservedCount++;
          }
        }
      }
    }
  }

  // 2. Apply pre-locked template slots configured in "Pratonton Susunan Waktu Harian"
  //    Collect multi-teacher Agihan tasks for Pembentukan Karakter / Kokurikulum to distribute smartly across days
  for (const cls of classes) {
    if (lockedClassIds.has(cls.id)) continue;
    const track = getTrackForClass(cls.id);
    const pList = getPeriodsForClass(cls.id);

    for (const pInfo of pList) {
      for (let d = 0; d < daysCount; d++) {
        const dayLimit = getMaxSlotsForDay(settings, track, d);
        if (pInfo.periodIndex >= dayLimit) continue;

        if (
          classOccupied.get(cls.id)?.has(`${d}_${pInfo.periodIndex}`)
        ) {
          continue;
        }

        const specificDayRule = pInfo.lockedSubjectByDay?.[d];
        const fallbackAllDayRule = pInfo.lockedSubjectByDay?.[-1];
        const dayRule = specificDayRule ?? fallbackAllDayRule;

        if (dayRule) {
          if (dayRule.kind === 'perhimpunan') {
            markSlotOccupied({
              id: `lock_ph_${cls.id}_${d}_${pInfo.periodIndex}`,
              classId: cls.id,
              dayIndex: d,
              periodIndex: pInfo.periodIndex,
              mappingId: '',
              subjectId: '',
              teacherIds: [], // Perhimpunan: tanpa tagging guru
              curriculum: cls.defaultCurriculum,
              isCoTeaching: false,
              locked: true,
              slotKind: 'perhimpunan',
              customLabel: 'PER',
            });
            lockedPreservedCount++;
          } else if (dayRule.kind === 'rehat') {
            markSlotOccupied({
              id: `lock_rehat_${cls.id}_${d}_${pInfo.periodIndex}`,
              classId: cls.id,
              dayIndex: d,
              periodIndex: pInfo.periodIndex,
              mappingId: '',
              subjectId: '',
              teacherIds: [], // REHAT: tanpa tagging guru
              curriculum: cls.defaultCurriculum,
              isCoTeaching: false,
              locked: true,
              slotKind: 'rehat',
              customLabel: 'REHAT',
            });
            lockedPreservedCount++;
          } else if (
            dayRule.kind === 'pembentukan_karakter' ||
            dayRule.kind === 'kokurikulum' ||
            dayRule.kind === 'literasi' ||
            dayRule.kind === 'numerasi'
          ) {
            if (
              dayRule.kind === 'kokurikulum' &&
              dayRule.classIds &&
              dayRule.classIds.length > 0 &&
              !dayRule.classIds.includes(cls.id)
            ) {
              continue;
            }
            const specMap = findSpecialMappingForClass(
              cls.id,
              dayRule.kind,
              dayRule.subjectId
            );
            const specSubj = specMap
              ? subjectMap.get(specMap.subjectId)
              : undefined;

            const specialDefaultLabel =
              dayRule.kind === 'pembentukan_karakter'
                ? 'Pembentukan Karakter'
                : dayRule.kind === 'literasi'
                ? 'Literasi'
                : dayRule.kind === 'numerasi'
                ? 'Numerasi'
                : 'Kokurikulum';

            let rawPool: string[] = [];
            let effectiveMode: 'agihan' | 'co_teaching' = 'co_teaching';

            if (dayRule.teacherIds && dayRule.teacherIds.length > 0) {
              rawPool = dayRule.teacherIds.filter(Boolean);
              effectiveMode =
                dayRule.teacherMode ??
                (dayRule.kind !== 'kokurikulum' &&
                rawPool.length >= 2 &&
                !specificDayRule
                  ? 'agihan'
                  : 'co_teaching');
            } else if (
              pInfo.defaultTeacherIds &&
              pInfo.defaultTeacherIds.length > 0
            ) {
              rawPool = pInfo.defaultTeacherIds.filter(Boolean);
              effectiveMode =
                pInfo.defaultTeacherMode ??
                (dayRule.kind !== 'kokurikulum' && rawPool.length >= 2
                  ? 'agihan'
                  : 'co_teaching');
            } else if (specMap) {
              const specMode = getEffectiveMultiTeacherMode(specMap, specSubj);
              effectiveMode = specMode;
              if (specMode === 'agihan') {
                rawPool = expandMappingToPeriods(specMap, specSubj).flatMap(
                  (e) => e.teacherIds
                );
              } else {
                rawPool = specMap.teacherAssignments
                  .map((a) => a.teacherId)
                  .filter(Boolean);
              }
            }

            if (effectiveMode === 'agihan' && new Set(rawPool).size >= 2) {
              rotatingTasks.push({
                groupKey: `${cls.id}__${pInfo.periodIndex}__${dayRule.kind}`,
                cls,
                pInfo,
                dayIndex: d,
                kind: dayRule.kind,
                mappingId: specMap?.id ?? '',
                subjectId: dayRule.subjectId || specMap?.subjectId || '',
                customLabel: specialDefaultLabel,
                pool: rawPool,
                fromDayRule: true,
              });
            } else {
              const uniqueTeachers = Array.from(new Set(rawPool));
              markSlotOccupied({
                id: `lock_${dayRule.kind}_${cls.id}_${d}_${pInfo.periodIndex}`,
                classId: cls.id,
                dayIndex: d,
                periodIndex: pInfo.periodIndex,
                mappingId: specMap?.id ?? '',
                subjectId: dayRule.subjectId || specMap?.subjectId || '',
                teacherIds: uniqueTeachers,
                curriculum: cls.defaultCurriculum,
                isCoTeaching: uniqueTeachers.length >= 2,
                locked: true,
                slotKind: dayRule.kind,
                customLabel: specialDefaultLabel,
              });
              lockedPreservedCount++;
            }
          } else if (dayRule.kind === 'lain_lain') {
            const shortLabel = (
              dayRule.customShortCode ||
              pInfo.customShortCode ||
              dayRule.customName ||
              pInfo.customName ||
              'Lain'
            ).trim();
            const fullActivityName = (
              dayRule.customName ||
              pInfo.customName ||
              shortLabel
            ).trim();
            const rawPool = (
              dayRule.teacherIds && dayRule.teacherIds.length > 0
                ? dayRule.teacherIds
                : pInfo.defaultTeacherIds ?? []
            ).filter(Boolean);
            const effectiveMode: 'agihan' | 'co_teaching' =
              dayRule.teacherMode ??
              pInfo.defaultTeacherMode ??
              'co_teaching';
            if (effectiveMode === 'agihan' && new Set(rawPool).size >= 2) {
              rotatingTasks.push({
                groupKey: `${cls.id}__${pInfo.periodIndex}__lain_lain`,
                cls,
                pInfo,
                dayIndex: d,
                kind: 'lain_lain',
                mappingId: '',
                subjectId: '',
                customLabel: shortLabel,
                customActivityName: fullActivityName,
                pool: rawPool,
                fromDayRule: true,
              });
            } else {
              const uniqueTeachers = Array.from(new Set(rawPool));
              markSlotOccupied({
                id: `lock_lain_lain_${cls.id}_${d}_${pInfo.periodIndex}`,
                classId: cls.id,
                dayIndex: d,
                periodIndex: pInfo.periodIndex,
                mappingId: '',
                subjectId: '',
                teacherIds: uniqueTeachers,
                curriculum: cls.defaultCurriculum,
                isCoTeaching: uniqueTeachers.length >= 2,
                locked: true,
                slotKind: 'lain_lain',
                customLabel: shortLabel,
                customActivityName: fullActivityName,
              });
              lockedPreservedCount++;
            }
          } else if (dayRule.kind === 'pdp' && dayRule.subjectId) {
            const matchingMap = mappings.find(
              (m) =>
                m.classId === cls.id && m.subjectId === dayRule.subjectId
            );
            const tIds =
              dayRule.teacherIds && dayRule.teacherIds.length > 0
                ? dayRule.teacherIds
                : matchingMap
                ? matchingMap.teacherAssignments
                    .map((a) => a.teacherId)
                    .filter(Boolean)
                : [];
            markSlotOccupied({
              id: `lock_subj_${cls.id}_${d}_${pInfo.periodIndex}`,
              classId: cls.id,
              dayIndex: d,
              periodIndex: pInfo.periodIndex,
              mappingId: matchingMap?.id ?? '',
              subjectId: dayRule.subjectId,
              teacherIds: tIds,
              curriculum: matchingMap?.curriculum ?? cls.defaultCurriculum,
              isCoTeaching: tIds.length >= 2,
              locked: true,
              slotKind: 'pdp',
            });
            lockedPreservedCount++;
          }
        } else {
          const hasExplicitDayLocks = Boolean(
            pInfo.lockedSubjectByDay &&
              Object.keys(pInfo.lockedSubjectByDay).length > 0
          );

          // If user set day-specific locks on this slot (e.g. Perhimpunan only on first day, Kokurikulum only on Rabu),
          // DO NOT fall back to placing that slot kind on unlocked days!
          if (hasExplicitDayLocks) {
            continue;
          }

          if (pInfo.kind === 'perhimpunan') {
            // Default Perhimpunan without explicit day rule: only on first school day (d === 0: Isnin / Ahad)
            if (d !== 0) continue;
            markSlotOccupied({
              id: `tpl_ph_${cls.id}_${d}_${pInfo.periodIndex}`,
              classId: cls.id,
              dayIndex: d,
              periodIndex: pInfo.periodIndex,
              mappingId: '',
              subjectId: '',
              teacherIds: [],
              curriculum: cls.defaultCurriculum,
              isCoTeaching: false,
              locked: true,
              slotKind: 'perhimpunan',
              customLabel: 'PER',
            });
          } else if (
            pInfo.kind === 'pembentukan_karakter' ||
            pInfo.kind === 'kokurikulum' ||
            pInfo.kind === 'literasi' ||
            pInfo.kind === 'numerasi'
          ) {
            // Default Kokurikulum without explicit day rule: never every day; default only to Rabu (2 for Isnin-Jumaat, 3 for Ahad-Khamis)
            const defaultKokoDay = getDefaultKokurikulumDayIndex(
              settings.dayPattern
            );
            if (pInfo.kind === 'kokurikulum' && d !== defaultKokoDay) {
              continue;
            }
            if (
              pInfo.kind === 'kokurikulum' &&
              pInfo.defaultClassIds &&
              pInfo.defaultClassIds.length > 0 &&
              !pInfo.defaultClassIds.includes(cls.id)
            ) {
              continue;
            }
            const specMap = findSpecialMappingForClass(cls.id, pInfo.kind);
            const specSubj = specMap
              ? subjectMap.get(specMap.subjectId)
              : undefined;

            const specialDefaultLabel =
              pInfo.slotLabel ||
              (pInfo.kind === 'pembentukan_karakter'
                ? 'Pembentukan Karakter'
                : pInfo.kind === 'literasi'
                ? 'Literasi'
                : pInfo.kind === 'numerasi'
                ? 'Numerasi'
                : 'Kokurikulum');

            let rawPool: string[] = [];
            let effectiveMode: 'agihan' | 'co_teaching' = 'co_teaching';

            if (pInfo.defaultTeacherIds && pInfo.defaultTeacherIds.length > 0) {
              rawPool = pInfo.defaultTeacherIds.filter(Boolean);
              effectiveMode =
                pInfo.defaultTeacherMode ??
                (pInfo.kind !== 'kokurikulum' && rawPool.length >= 2
                  ? 'agihan'
                  : 'co_teaching');
            } else if (specMap) {
              const specMode = getEffectiveMultiTeacherMode(specMap, specSubj);
              effectiveMode = specMode;
              if (specMode === 'agihan') {
                rawPool = expandMappingToPeriods(specMap, specSubj).flatMap(
                  (e) => e.teacherIds
                );
              } else {
                rawPool = specMap.teacherAssignments
                  .map((a) => a.teacherId)
                  .filter(Boolean);
              }
            }

            if (effectiveMode === 'agihan' && new Set(rawPool).size >= 2) {
              rotatingTasks.push({
                groupKey: `${cls.id}__${pInfo.periodIndex}__${pInfo.kind}`,
                cls,
                pInfo,
                dayIndex: d,
                kind: pInfo.kind,
                mappingId: specMap?.id ?? '',
                subjectId: specMap?.subjectId ?? '',
                customLabel: specialDefaultLabel,
                pool: rawPool,
                fromDayRule: false,
              });
            } else {
              const uniqueTeachers = Array.from(new Set(rawPool));
              markSlotOccupied({
                id: `tpl_${pInfo.kind}_${cls.id}_${d}_${pInfo.periodIndex}`,
                classId: cls.id,
                dayIndex: d,
                periodIndex: pInfo.periodIndex,
                mappingId: specMap?.id ?? '',
                subjectId: specMap?.subjectId ?? '',
                teacherIds: uniqueTeachers,
                curriculum: cls.defaultCurriculum,
                isCoTeaching: uniqueTeachers.length >= 2,
                locked: true,
                slotKind: pInfo.kind,
                customLabel: specialDefaultLabel,
              });
            }
          } else if (pInfo.kind === 'lain_lain') {
            const shortLabel = (
              pInfo.customShortCode ||
              pInfo.customName ||
              pInfo.slotLabel ||
              'Lain'
            ).trim();
            const fullActivityName = (
              pInfo.customName ||
              shortLabel
            ).trim();
            const rawPool = (pInfo.defaultTeacherIds ?? []).filter(Boolean);
            const effectiveMode: 'agihan' | 'co_teaching' =
              pInfo.defaultTeacherMode ?? 'co_teaching';
            if (effectiveMode === 'agihan' && new Set(rawPool).size >= 2) {
              rotatingTasks.push({
                groupKey: `${cls.id}__${pInfo.periodIndex}__lain_lain`,
                cls,
                pInfo,
                dayIndex: d,
                kind: 'lain_lain',
                mappingId: '',
                subjectId: '',
                customLabel: shortLabel,
                customActivityName: fullActivityName,
                pool: rawPool,
                fromDayRule: false,
              });
            } else {
              const uniqueTeachers = Array.from(new Set(rawPool));
              markSlotOccupied({
                id: `tpl_lain_lain_${cls.id}_${d}_${pInfo.periodIndex}`,
                classId: cls.id,
                dayIndex: d,
                periodIndex: pInfo.periodIndex,
                mappingId: '',
                subjectId: '',
                teacherIds: uniqueTeachers,
                curriculum: cls.defaultCurriculum,
                isCoTeaching: uniqueTeachers.length >= 2,
                locked: true,
                slotKind: 'lain_lain',
                customLabel: shortLabel,
                customActivityName: fullActivityName,
              });
            }
          }
        }
      }
    }
  }

  const isTeacherFreeAtInterval = (
    teacherId: string,
    day: number,
    startMin: number,
    endMin: number
  ): boolean => {
    const intervals = teacherIntervals.get(teacherId);
    if (!intervals) return true;
    for (const iv of intervals) {
      if (iv.day === day && intervalsOverlap(iv.start, iv.end, startMin, endMin)) {
        return false;
      }
    }
    return true;
  };

  // 2B. Smart distribution of rotating multi-teacher PK / Kokurikulum tasks across days & classes
  if (rotatingTasks.length > 0) {
    const remainingPoolByGroup = new Map<string, string[]>();
    for (const t of rotatingTasks) {
      if (!remainingPoolByGroup.has(t.groupKey)) {
        remainingPoolByGroup.set(t.groupKey, [...t.pool]);
      }
    }

    const totalRotatingAssigned = new Map<string, number>();

    // Sort by fewest free candidates first (MRV) so constrained classes/days get priority
    const pendingTasks = [...rotatingTasks];
    while (pendingTasks.length > 0) {
      let bestTaskIdx = 0;
      let fewestOptions = Infinity;

      for (let i = 0; i < pendingTasks.length; i++) {
        const task = pendingTasks[i];
        const rem = remainingPoolByGroup.get(task.groupKey) ?? [];
        const candidates = Array.from(
          new Set(rem.length > 0 ? rem : task.pool)
        );
        const freeCount = candidates.filter((tid) =>
          isTeacherFreeAtInterval(
            tid,
            task.dayIndex,
            task.pInfo.startMinutes,
            task.pInfo.endMinutes
          )
        ).length;
        if (freeCount < fewestOptions) {
          fewestOptions = freeCount;
          bestTaskIdx = i;
        }
      }

      const [task] = pendingTasks.splice(bestTaskIdx, 1);
      let rem = remainingPoolByGroup.get(task.groupKey) ?? [];
      if (rem.length === 0) {
        rem = [...task.pool];
        remainingPoolByGroup.set(task.groupKey, rem);
      }

      const uniqueCandidates = Array.from(new Set(rem));
      const freeCandidates = uniqueCandidates.filter((tid) =>
        isTeacherFreeAtInterval(
          tid,
          task.dayIndex,
          task.pInfo.startMinutes,
          task.pInfo.endMinutes
        )
      );

      const poolToScore =
        freeCandidates.length > 0 ? freeCandidates : uniqueCandidates;

      // Score each candidate teacher for suitability on this day & class
      let chosenTid = poolToScore[0];
      let bestScore = -Infinity;

      for (const tid of poolToScore) {
        let s = 1000;
        const isFree = isTeacherFreeAtInterval(
          tid,
          task.dayIndex,
          task.pInfo.startMinutes,
          task.pInfo.endMinutes
        );
        if (!isFree) s -= 2000;

        // Prefer teachers appearing more times in remaining pool
        const remCount = rem.filter((id) => id === tid).length;
        s += remCount * 40;

        // Balance daily teaching/activity count for this teacher
        const dayBusy = (teacherIntervals.get(tid) ?? []).filter(
          (iv) => iv.day === task.dayIndex
        ).length;
        s -= dayBusy * 25;

        // Balance total rotating assignments across all classes
        s -= (totalRotatingAssigned.get(tid) ?? 0) * 18;

        // Mild preference to keep heaviest KSSR/PdP teachers flexible
        s -= (teacherLoad.get(tid) ?? 0) * 2;

        // Gentle deterministic rotation offset across classes & days
        const idxInPool = task.pool.indexOf(tid);
        const targetIdx =
          (task.dayIndex + task.cls.name.length) % Math.max(1, task.pool.length);
        if (idxInPool === targetIdx) s += 8;

        if (s > bestScore) {
          bestScore = s;
          chosenTid = tid;
        }
      }

      // Consume one instance of chosenTid from remaining pool
      const removeIdx = rem.indexOf(chosenTid);
      if (removeIdx !== -1) rem.splice(removeIdx, 1);

      totalRotatingAssigned.set(
        chosenTid,
        (totalRotatingAssigned.get(chosenTid) ?? 0) + 1
      );

      const isSpecialAct = task.groupKey.startsWith('special_act__');
      const slotId = isSpecialAct
        ? `special_act_rot_${task.cls.id}_${task.dayIndex}_${task.pInfo.periodIndex}`
        : `tpl_rot_${task.kind}_${task.cls.id}_${task.dayIndex}_${task.pInfo.periodIndex}`;
      markSlotOccupied({
        id: slotId,
        classId: task.cls.id,
        dayIndex: task.dayIndex,
        periodIndex: task.pInfo.periodIndex,
        mappingId: task.mappingId,
        subjectId: task.subjectId,
        teacherIds: [chosenTid],
        curriculum: task.cls.defaultCurriculum,
        isCoTeaching: false,
        locked: true,
        slotKind: task.kind,
        customLabel: task.customLabel,
        ...(task.customActivityName
          ? { customActivityName: task.customActivityName }
          : {}),
      });

      rotatingGroupBySlotId.set(slotId, task.groupKey);
      const grpList = rotatingSlotsByGroup.get(task.groupKey) ?? [];
      grpList.push(slotId);
      rotatingSlotsByGroup.set(task.groupKey, grpList);

      if (task.fromDayRule) {
        lockedPreservedCount++;
      }
    }
  }

  // Count locked PdP / Pembentukan Karakter / Kokurikulum / Literasi / Numerasi periods already fulfilled
  // Track per (classId, subjectId, teacherId) AND total per (classId, subjectId)
  const lockedFulfilledByTeacher = new Map<string, number>();
  const lockedFulfilledCount = new Map<string, number>();
  for (const s of slots) {
    if (
      s.locked &&
      s.subjectId &&
      ((s.slotKind ?? 'pdp') === 'pdp' ||
        s.slotKind === 'pembentukan_karakter' ||
        s.slotKind === 'kokurikulum' ||
        s.slotKind === 'literasi' ||
        s.slotKind === 'numerasi')
    ) {
      const key = `${s.classId}__${s.subjectId}`;
      lockedFulfilledCount.set(key, (lockedFulfilledCount.get(key) ?? 0) + 1);
      for (const tid of s.teacherIds) {
        const tKey = `${s.classId}__${s.subjectId}__${tid}`;
        lockedFulfilledByTeacher.set(
          tKey,
          (lockedFulfilledByTeacher.get(tKey) ?? 0) + 1
        );
      }
    }
  }

  // 3. Build remaining PdP teaching blocks (skipping periods already locked!)
  const blocks: TeachingBlock[] = [];
  let requestedPeriods = 0;

  for (const rawMapping of mappings) {
    if (lockedClassIds.has(rawMapping.classId)) continue;
    if (consumedStandaloneIds.has(rawMapping.id)) continue;
    const m = resolveEffectiveMappingForSchedule(rawMapping, mappings);
    const subj = subjectMap.get(m.subjectId);
    if (!classMap.has(m.classId) || !subj) continue;
    const expanded = expandMappingToPeriods(m, subj);
    if (expanded.length === 0) continue;
    requestedPeriods += expanded.length;

    const mode = getEffectiveMultiTeacherMode(m, subj);
    const lockKey = `${m.classId}__${m.subjectId}`;
    let remainingExpanded: typeof expanded = [];

    if (mode === 'agihan' && m.teacherAssignments.length >= 2) {
      for (const periodItem of expanded) {
        const tid = periodItem.teacherIds[0];
        const tKey = `${m.classId}__${m.subjectId}__${tid}`;
        const lockedForT = lockedFulfilledByTeacher.get(tKey) ?? 0;
        const lockedTotal = lockedFulfilledCount.get(lockKey) ?? 0;
        if (lockedForT > 0 && lockedTotal > 0) {
          lockedFulfilledByTeacher.set(tKey, lockedForT - 1);
          lockedFulfilledCount.set(lockKey, lockedTotal - 1);
        } else {
          remainingExpanded.push(periodItem);
        }
      }
    } else {
      const alreadyLocked = lockedFulfilledCount.get(lockKey) ?? 0;
      const toSkip = Math.min(expanded.length, alreadyLocked);
      if (toSkip > 0) {
        lockedFulfilledCount.set(lockKey, alreadyLocked - toSkip);
      }
      remainingExpanded = expanded.slice(toSkip);
    }

    if (remainingExpanded.length === 0) continue;

    const track = getTrackForCurriculum(m.curriculum);
    const targetBlockSize: 1 | 2 | 3 =
      m.preferredBlockSize ?? (m.preferDoublePeriod ? 2 : 1);
    const isMergedMapping = Boolean(m.isMergedSubject && m.mergedSubjectId);

    const isSameGroup = (
      a: (typeof remainingExpanded)[number],
      b: (typeof remainingExpanded)[number]
    ) =>
      a.isCoTeaching === b.isCoTeaching &&
      a.teacherIds.join(',') === b.teacherIds.join(',') &&
      (a.primaryTeacherIds ?? []).join(',') ===
        (b.primaryTeacherIds ?? []).join(',') &&
      (a.mergedTeacherIds ?? []).join(',') ===
        (b.mergedTeacherIds ?? []).join(',');

    let idx = 0;
    while (idx < remainingExpanded.length) {
      const curr = remainingExpanded[idx];
      const next1 = remainingExpanded[idx + 1];
      const next2 = remainingExpanded[idx + 2];

      let blockLen: 1 | 2 | 3 = 1;
      if (
        targetBlockSize === 3 &&
        next1 &&
        next2 &&
        isSameGroup(curr, next1) &&
        isSameGroup(curr, next2)
      ) {
        blockLen = 3;
      } else if (targetBlockSize >= 2 && next1 && isSameGroup(curr, next1)) {
        blockLen = 2;
      }

      const primaryIds = curr.primaryTeacherIds ?? [];
      const mergedIds = curr.mergedTeacherIds ?? [];
      const hasPrimary = isMergedMapping ? primaryIds.length > 0 : true;
      const hasMerged = isMergedMapping ? mergedIds.length > 0 : false;
      const isBothMerged = isMergedMapping && hasPrimary && hasMerged;

      const resolvedSubjectId =
        isMergedMapping && hasMerged && !hasPrimary
          ? m.mergedSubjectId!
          : m.subjectId;
      const resolvedTeacherIds = isBothMerged
        ? curr.teacherIds
        : isMergedMapping && hasMerged && !hasPrimary
        ? mergedIds
        : isMergedMapping
        ? primaryIds
        : curr.teacherIds;
      const resolvedIsCoTeaching = isBothMerged
        ? curr.isCoTeaching
        : resolvedTeacherIds.length >= 2;

      const maxTeacherLoad = Math.max(
        0,
        ...resolvedTeacherIds.map((tid) => teacherLoad.get(tid) ?? 0)
      );
      const clsLoad = classLoad.get(m.classId) ?? 0;

      blocks.push({
        id: `${m.id}_b_${idx}`,
        mappingId: m.id,
        classId: m.classId,
        track,
        subjectId: resolvedSubjectId,
        teacherIds: resolvedTeacherIds,
        primaryTeacherIds: isBothMerged ? primaryIds : undefined,
        mergedSubjectId: isBothMerged ? m.mergedSubjectId : undefined,
        mergedTeacherIds: isBothMerged ? mergedIds : undefined,
        curriculum: m.curriculum,
        isCoTeaching: resolvedIsCoTeaching,
        length: blockLen,
        priorityScore:
          (resolvedIsCoTeaching ? 500 : 0) +
          (isBothMerged ? 150 : 0) +
          (blockLen === 3 ? 350 : blockLen === 2 ? 200 : 0) +
          maxTeacherLoad * 3 +
          clsLoad * 2 +
          (m.curriculum === 'KP27' ? 30 : 0),
      });
      idx += blockLen;
    }
  }

  blocks.sort((a, b) => b.priorityScore - a.priorityScore);

  const canPlaceBlock = (
    block: TeachingBlock,
    day: number,
    periodIdx: number
  ): boolean => {
    const pList = getPeriodsForClass(block.classId);
    const dayLimit = getMaxSlotsForDay(settings, block.track, day);
    if (periodIdx + block.length > Math.min(pList.length, dayLimit)) {
      return false;
    }

    const cOcc = classOccupied.get(block.classId);

    for (let offset = 0; offset < block.length; offset++) {
      const pInfo = pList[periodIdx + offset];
      // Allow placing PdP into any non-rehat slot that is not already occupied/locked on this day
      if (!pInfo || pInfo.kind === 'rehat') {
        return false;
      }
      if (cOcc?.has(`${day}_${pInfo.periodIndex}`)) return false;

      for (const tid of block.teacherIds) {
        if (
          !isTeacherFreeAtInterval(tid, day, pInfo.startMinutes, pInfo.endMinutes)
        ) {
          return false;
        }
      }
    }
    return true;
  };

  const scoreCandidate = (
    block: TeachingBlock,
    day: number,
    periodIdx: number
  ): number => {
    let score = 1000;
    const pList = getPeriodsForClass(block.classId);
    const cOcc = classOccupied.get(block.classId);

    // 1. Spread same subject across different days
    let sameSubjectOnDay = 0;
    for (const p of pList) {
      const sid = cOcc?.get(`${day}_${p.periodIndex}`);
      if (sid) {
        const existing = slotById.get(sid);
        if (existing && existing.subjectId === block.subjectId) {
          sameSubjectOnDay++;
        }
      }
    }
    score -= sameSubjectOnDay * 120;

    // 2. Prefer earlier periods
    score -= periodIdx * 4;

    // 3. Balance teacher daily load
    for (const tid of block.teacherIds) {
      const intervals = teacherIntervals.get(tid) ?? [];
      const dayCount = intervals.filter((iv) => iv.day === day).length;
      score -= dayCount * 15;
    }

    if (
      block.curriculum === 'KP27' &&
      periodIdx < Math.ceil(pList.length * 0.7)
    ) {
      score += 18;
    }

    score -= ((day * 7 + block.classId.length) % 5) * 2;
    return score;
  };

  const placeBlock = (block: TeachingBlock, day: number, periodIdx: number) => {
    for (let offset = 0; offset < block.length; offset++) {
      const slot: TimetableSlot = {
        id: `slot_${block.id}_${offset}_${Math.random().toString(36).slice(2, 7)}`,
        classId: block.classId,
        dayIndex: day,
        periodIndex: periodIdx + offset,
        mappingId: block.mappingId,
        subjectId: block.subjectId,
        teacherIds: [...block.teacherIds],
        ...(block.primaryTeacherIds
          ? { primaryTeacherIds: [...block.primaryTeacherIds] }
          : {}),
        ...(block.mergedSubjectId
          ? { mergedSubjectId: block.mergedSubjectId }
          : {}),
        ...(block.mergedTeacherIds
          ? { mergedTeacherIds: [...block.mergedTeacherIds] }
          : {}),
        curriculum: block.curriculum,
        isCoTeaching: block.isCoTeaching,
        locked: false,
        slotKind: 'pdp',
      };
      markSlotOccupied(slot);
    }
  };

  const findBestPlacement = (
    block: TeachingBlock
  ): { day: number; period: number; score: number } | null => {
    const pList = getPeriodsForClass(block.classId);
    let best: { day: number; period: number; score: number } | null = null;
    for (let d = 0; d < daysCount; d++) {
      for (let p = 0; p < pList.length; p++) {
        if (canPlaceBlock(block, d, p)) {
          const s = scoreCandidate(block, d, p);
          if (!best || s > best.score) {
            best = { day: d, period: p, score: s };
          }
        }
      }
    }
    return best;
  };

  // Phase 1: Greedy MRV
  const unplacedBlocks: TeachingBlock[] = [];
  for (const block of blocks) {
    const best = findBestPlacement(block);
    if (best) {
      placeBlock(block, best.day, best.period);
    } else if (block.length === 3) {
      // Split 3-block into 2 + 1 (and if 2 fails, split into 1 + 1)
      const b2: TeachingBlock = { ...block, id: `${block.id}_p2`, length: 2 };
      const b1: TeachingBlock = { ...block, id: `${block.id}_p1`, length: 1 };
      const best2 = findBestPlacement(b2);
      if (best2) {
        placeBlock(b2, best2.day, best2.period);
      } else {
        const s1: TeachingBlock = { ...block, id: `${block.id}_s1`, length: 1 };
        const s2: TeachingBlock = { ...block, id: `${block.id}_s2`, length: 1 };
        const bs1 = findBestPlacement(s1);
        if (bs1) placeBlock(s1, bs1.day, bs1.period);
        else unplacedBlocks.push(s1);
        const bs2 = findBestPlacement(s2);
        if (bs2) placeBlock(s2, bs2.day, bs2.period);
        else unplacedBlocks.push(s2);
      }
      const best1 = findBestPlacement(b1);
      if (best1) placeBlock(b1, best1.day, best1.period);
      else unplacedBlocks.push(b1);
    } else if (block.length === 2) {
      const s1: TeachingBlock = { ...block, id: `${block.id}_s1`, length: 1 };
      const s2: TeachingBlock = { ...block, id: `${block.id}_s2`, length: 1 };
      const b1 = findBestPlacement(s1);
      if (b1) placeBlock(s1, b1.day, b1.period);
      else unplacedBlocks.push(s1);

      const b2 = findBestPlacement(s2);
      if (b2) placeBlock(s2, b2.day, b2.period);
      else unplacedBlocks.push(s2);
    } else {
      unplacedBlocks.push(block);
    }
  }

  // Phase 2: Swap-Repair pass (respecting locked slots!)
  const stillUnplaced: TeachingBlock[] = [];
  for (const block of unplacedBlocks) {
    let placedViaSwap = false;
    const pList = getPeriodsForClass(block.classId);
    const cOcc = classOccupied.get(block.classId);

    outer: for (let d = 0; d < daysCount; d++) {
      const dayLimit = getMaxSlotsForDay(settings, block.track, d);
      for (let pIdx = 0; pIdx < Math.min(pList.length, dayLimit); pIdx++) {
        const pInfo = pList[pIdx];
        if (!pInfo || pInfo.kind === 'rehat') {
          continue;
        }
        if (cOcc?.has(`${d}_${pIdx}`)) continue;

        // Collect overlapping teacher blockers
        const blockerIds = new Set<string>();
        for (const tid of block.teacherIds) {
          const tList = teacherIntervals.get(tid) ?? [];
          for (const iv of tList) {
            if (
              iv.day === d &&
              intervalsOverlap(
                iv.start,
                iv.end,
                pInfo.startMinutes,
                pInfo.endMinutes
              )
            ) {
              blockerIds.add(iv.slotId);
            }
          }
        }

        if (blockerIds.size === 1) {
          const [blockerSlotId] = Array.from(blockerIds);
          const blockerSlot = slotById.get(blockerSlotId);
          if (!blockerSlot || lockedClassIds.has(blockerSlot.classId)) continue;

          // Case A: blocker is a rotating PK/Kokurikulum slot -> try swapping teachers with another day in same rotating group!
          const rotGroup = rotatingGroupBySlotId.get(blockerSlot.id);
          if (rotGroup && blockerSlot.teacherIds.length === 1) {
            const partnerSlotIds = rotatingSlotsByGroup.get(rotGroup) ?? [];
            const blockerTeacherId = blockerSlot.teacherIds[0];
            const blockerPInfo =
              getPeriodsForClass(blockerSlot.classId)[blockerSlot.periodIndex];

            let swapped = false;
            if (blockerPInfo) {
              for (const partnerId of partnerSlotIds) {
                if (partnerId === blockerSlot.id) continue;
                const partnerSlot = slotById.get(partnerId);
                if (!partnerSlot || partnerSlot.teacherIds.length !== 1) continue;
                const partnerTeacherId = partnerSlot.teacherIds[0];
                if (partnerTeacherId === blockerTeacherId) continue;
                const partnerPInfo =
                  getPeriodsForClass(partnerSlot.classId)[partnerSlot.periodIndex];
                if (!partnerPInfo) continue;

                // Temporarily swap teacherIds between blockerSlot and partnerSlot
                unmarkSlot(blockerSlot);
                unmarkSlot(partnerSlot);

                const blockerCanTakePartner = isTeacherFreeAtInterval(
                  partnerTeacherId,
                  blockerSlot.dayIndex,
                  blockerPInfo.startMinutes,
                  blockerPInfo.endMinutes
                );
                const partnerCanTakeBlocker = isTeacherFreeAtInterval(
                  blockerTeacherId,
                  partnerSlot.dayIndex,
                  partnerPInfo.startMinutes,
                  partnerPInfo.endMinutes
                );

                if (blockerCanTakePartner && partnerCanTakeBlocker) {
                  const newBlocker: TimetableSlot = {
                    ...blockerSlot,
                    teacherIds: [partnerTeacherId],
                  };
                  const newPartner: TimetableSlot = {
                    ...partnerSlot,
                    teacherIds: [blockerTeacherId],
                  };
                  markSlotOccupied(newBlocker);
                  markSlotOccupied(newPartner);

                  if (canPlaceBlock(block, d, pIdx)) {
                    placeBlock(block, d, pIdx);
                    placedViaSwap = true;
                    swapped = true;
                    break outer;
                  }

                  unmarkSlot(newBlocker);
                  unmarkSlot(newPartner);
                }

                markSlotOccupied(blockerSlot);
                markSlotOccupied(partnerSlot);
              }
            }
            if (swapped) break outer;
            continue;
          }

          if (blockerSlot.locked) continue;

          const blockerTrack = getTrackForClass(blockerSlot.classId);
          const blockerAsBlock: TeachingBlock = {
            id: `reloc_${blockerSlot.id}`,
            mappingId: blockerSlot.mappingId,
            classId: blockerSlot.classId,
            track: blockerTrack,
            subjectId: blockerSlot.subjectId,
            teacherIds: blockerSlot.teacherIds,
            primaryTeacherIds: blockerSlot.primaryTeacherIds,
            mergedSubjectId: blockerSlot.mergedSubjectId,
            mergedTeacherIds: blockerSlot.mergedTeacherIds,
            curriculum: blockerSlot.curriculum,
            isCoTeaching: blockerSlot.isCoTeaching,
            length: 1,
            priorityScore: 0,
          };

          unmarkSlot(blockerSlot);
          const alt = findBestPlacement(blockerAsBlock);
          if (alt) {
            placeBlock(blockerAsBlock, alt.day, alt.period);
            if (canPlaceBlock(block, d, pIdx)) {
              placeBlock(block, d, pIdx);
              placedViaSwap = true;
              break outer;
            }
            // Undo alt placement if block still couldn't be placed
            const placedAlt = slots[slots.length - 1];
            if (placedAlt) unmarkSlot(placedAlt);
          }

          // Restore blockerSlot
          markSlotOccupied(blockerSlot);
        }
      }
    }

    if (!placedViaSwap) {
      stillUnplaced.push(block);
    }
  }

  // Summarize unplaced items
  const unplacedMap = new Map<string, UnplacedMappingInfo>();
  for (const b of stillUnplaced) {
    const cls = classMap.get(b.classId);
    const subj = subjectMap.get(b.subjectId);
    const tNames = b.teacherIds.map((tid) => teacherMap.get(tid)?.name ?? 'Guru');
    const existing = unplacedMap.get(b.mappingId);
    if (existing) {
      existing.remainingPeriods += b.length;
    } else {
      const cLoad = classLoad.get(b.classId) ?? 0;
      const availablePdpPerDay = getPeriodsForClass(b.classId).filter(
        (p) => p.kind === 'pdp'
      ).length;
      const totalAvailable = daysCount * availablePdpPerDay;
      const reason =
        cLoad > totalAvailable
          ? `Jumlah waktu kelas (${cLoad}) melebihi slot PdP yang ada (${totalAvailable}).`
          : 'Kekangan pertindihan masa guru dengan kelas lain atau slot terkunci.';
      unplacedMap.set(b.mappingId, {
        mappingId: b.mappingId,
        className: cls?.name ?? 'Kelas',
        subjectName: subj?.name ?? 'Subjek',
        teacherNames: tNames,
        curriculum: b.curriculum,
        remainingPeriods: b.length,
        reason,
      });
    }
  }

  const curriculumBreakdown: GenerationReport['curriculumBreakdown'] = {
    KP27: { classes: 0, mappings: 0, periods: 0, coTeachingMappings: 0 },
    KSSR: { classes: 0, mappings: 0, periods: 0, coTeachingMappings: 0 },
    KSSM: { classes: 0, mappings: 0, periods: 0, coTeachingMappings: 0 },
  };

  const classByCurr: Record<CurriculumType, Set<string>> = {
    KP27: new Set(),
    KSSR: new Set(),
    KSSM: new Set(),
  };

  for (const rawMapping of mappings) {
    if (consumedStandaloneIds.has(rawMapping.id)) continue;
    const m = resolveEffectiveMappingForSchedule(rawMapping, mappings);
    const subj = subjectMap.get(m.subjectId);
    const periodsCount = expandMappingToPeriods(m, subj).length;
    const isCo =
      getEffectiveMultiTeacherMode(m, subj) === 'co_teaching' &&
      m.teacherAssignments.filter((a) => a.teacherId && a.periodsPerWeek > 0)
        .length >= 2;
    classByCurr[m.curriculum].add(m.classId);
    curriculumBreakdown[m.curriculum].mappings += 1;
    curriculumBreakdown[m.curriculum].periods += periodsCount;
    if (isCo) curriculumBreakdown[m.curriculum].coTeachingMappings += 1;
  }

  (['KP27', 'KSSR', 'KSSM'] as CurriculumType[]).forEach((curr) => {
    curriculumBreakdown[curr].classes = classByCurr[curr].size;
  });

  const unplacedTotal = stillUnplaced.reduce((sum, b) => sum + b.length, 0);
  const placedPeriodsCount = Math.max(0, requestedPeriods - unplacedTotal);

  return {
    timetable: slots,
    report: {
      placedPeriods: placedPeriodsCount,
      requestedPeriods,
      lockedPreservedCount,
      unplacedItems: Array.from(unplacedMap.values()),
      curriculumBreakdown,
      generatedAt: new Date().toISOString(),
    },
  };
}

export function detectAllClashes(
  timetable: TimetableSlot[],
  teachers: Teacher[],
  classes: SchoolClass[],
  settings: SchoolSettings
): ClashInfo[] {
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const dayNames = getDayNames(settings.dayPattern);

  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');

  // Build per-teacher list of (slot, interval)
  const byTeacher = new Map<
    string,
    { slot: TimetableSlot; start: number; end: number; label: string }[]
  >();

  for (const slot of timetable) {
    if (slot.teacherIds.length === 0) continue;
    const iv = getSlotClockInterval(
      slot,
      classMap,
      kp27Periods,
      kssrPeriods,
      settings
    );
    if (!iv) continue;

    for (const tid of slot.teacherIds) {
      if (!tid) continue;
      const list = byTeacher.get(tid) ?? [];
      list.push({
        slot,
        start: iv.startMinutes,
        end: iv.endMinutes,
        label: iv.label,
      });
      byTeacher.set(tid, list);
    }
  }

  const clashes: ClashInfo[] = [];
  const seenKey = new Set<string>();

  for (const [tid, entries] of byTeacher.entries()) {
    for (let i = 0; i < entries.length; i++) {
      const a = entries[i];
      const conflictingClasses: { id: string; name: string }[] = [];

      for (let j = 0; j < entries.length; j++) {
        if (i === j) continue;
        const b = entries[j];
        if (
          a.slot.dayIndex === b.slot.dayIndex &&
          a.slot.classId !== b.slot.classId &&
          intervalsOverlap(a.start, a.end, b.start, b.end)
        ) {
          const cName = classMap.get(b.slot.classId)?.name ?? 'Kelas Lain';
          if (!conflictingClasses.some((x) => x.id === b.slot.classId)) {
            conflictingClasses.push({ id: b.slot.classId, name: cName });
          }
        }
      }

      if (conflictingClasses.length > 0) {
        const dedupe = `${a.slot.id}__${tid}`;
        if (seenKey.has(dedupe)) continue;
        seenKey.add(dedupe);

        const tName = teacherMap.get(tid)?.name ?? 'Guru';
        const dayName =
          dayNames[a.slot.dayIndex] ?? `Hari ${a.slot.dayIndex + 1}`;
        clashes.push({
          slotId: a.slot.id,
          teacherId: tid,
          teacherName: tName,
          dayIndex: a.slot.dayIndex,
          periodIndex: a.slot.periodIndex,
          conflictingClassIds: conflictingClasses.map((x) => x.id),
          conflictingClassNames: conflictingClasses.map((x) => x.name),
          message: `${tName} bertembung masa pada ${dayName} (${a.label}) bersama kelas ${conflictingClasses
            .map((x) => x.name)
            .join(', ')}`,
        });
      }
    }
  }

  return clashes;
}

export function previewMoveClashes(params: {
  timetable: TimetableSlot[];
  movingSlot: TimetableSlot;
  targetClassId: string;
  targetDay: number;
  targetPeriod: number;
  teachers: Teacher[];
  classes: SchoolClass[];
  settings: SchoolSettings;
}): ClashInfo[] {
  const {
    timetable,
    movingSlot,
    targetClassId,
    targetDay,
    targetPeriod,
    teachers,
    classes,
    settings,
  } = params;

  const targetSlot = timetable.find(
    (s) =>
      s.classId === targetClassId &&
      s.dayIndex === targetDay &&
      s.periodIndex === targetPeriod
  );

  const simulated = timetable.map((s) => {
    if (s.id === movingSlot.id) {
      return {
        ...s,
        classId: targetClassId,
        dayIndex: targetDay,
        periodIndex: targetPeriod,
      };
    }
    if (targetSlot && s.id === targetSlot.id) {
      return {
        ...s,
        classId: movingSlot.classId,
        dayIndex: movingSlot.dayIndex,
        periodIndex: movingSlot.periodIndex,
      };
    }
    return s;
  });

  const allClashes = detectAllClashes(simulated, teachers, classes, settings);
  return allClashes.filter(
    (c) =>
      c.slotId === movingSlot.id ||
      (targetSlot !== undefined && c.slotId === targetSlot.id)
  );
}

export const DEFAULT_RELIEF_STRATEGY: ReliefStrategySettings = {
  distributionMode: 'split_one',
  maxDailyReliefPerTeacher: null,
  avoidThreeConsecutivePeriods: false,
  avoidOverSevenPeriodsPerDay: true,
  reliefPolicyVersion: 2,
};

export function hasThreeConsecutivePeriods(
  existingIntervals: { start: number; end: number }[],
  extraIntervals: { start: number; end: number }[] = []
): boolean {
  const combined = [...existingIntervals, ...extraIntervals];
  if (combined.length < 3) return false;
  const sorted = [...combined].sort(
    (a, b) => a.start - b.start || a.end - b.end
  );
  const nonOverlapping: { start: number; end: number }[] = [];
  for (const iv of sorted) {
    const last = nonOverlapping[nonOverlapping.length - 1];
    if (last && iv.start < last.end) {
      last.end = Math.max(last.end, iv.end);
    } else {
      nonOverlapping.push({ start: iv.start, end: iv.end });
    }
  }
  if (nonOverlapping.length < 3) return false;
  let run = 1;
  for (let i = 1; i < nonOverlapping.length; i++) {
    const gap = nonOverlapping[i].start - nonOverlapping[i - 1].end;
    if (gap <= 5) {
      run += 1;
      if (run >= 3) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

export interface ReliefCandidateEvaluation {
  teacherId: string;
  isAbsent: boolean;
  isBusyInTimetable: boolean;
  isBusyInRelief: boolean;
  isFree: boolean;
  exceedsDailyCap: boolean;
  wouldHaveThreeConsecutive: boolean;
  wouldExceedSevenPeriods: boolean;
  isSuitable: boolean;
  isCoTeachingPartner?: boolean;
  dailyPdpCount: number;
  dailyReliefCount: number;
  projectedDayTotal: number;
  statusTag: string;
}

export function getCoTeachingPartnerIdsForAbsentTeacher(
  slot: TimetableSlot,
  absentTeacherId: string
): string[] {
  if (!slot.teacherIds.includes(absentTeacherId)) return [];
  if (slot.mergedSubjectId) {
    const primaryIds =
      slot.primaryTeacherIds ??
      slot.teacherIds.filter((id) => !slot.mergedTeacherIds?.includes(id));
    const mergedIds = slot.mergedTeacherIds ?? [];
    const isMergedTeacherOnly =
      mergedIds.includes(absentTeacherId) &&
      !primaryIds.includes(absentTeacherId);
    const groupIds = isMergedTeacherOnly ? mergedIds : primaryIds;
    return groupIds.filter((id) => id !== absentTeacherId);
  }
  return slot.teacherIds.filter((id) => id !== absentTeacherId);
}

export function evaluateReliefCandidate(params: {
  teacherId: string;
  dayIndex: number;
  targetInterval: { startMinutes: number; endMinutes: number };
  absentTeacherIds: string[];
  settings: SchoolSettings;
  classes: SchoolClass[];
  timetable: TimetableSlot[];
  currentDayReliefs: ReliefAssignment[];
  strategy?: ReliefStrategySettings;
  excludeAssignmentId?: string;
  targetSlot?: TimetableSlot;
  absentTeacherId?: string;
}): ReliefCandidateEvaluation {
  const {
    teacherId,
    dayIndex,
    targetInterval,
    absentTeacherIds,
    settings,
    classes,
    timetable,
    currentDayReliefs,
    excludeAssignmentId,
    targetSlot,
    absentTeacherId,
  } = params;

  const activeStrategy =
    params.strategy ?? settings.reliefStrategy ?? DEFAULT_RELIEF_STRATEGY;
  const isAbsent = absentTeacherIds.includes(teacherId);
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');

  const isCoTeachingPartner = Boolean(
    !isAbsent &&
      targetSlot &&
      (() => {
        const refAbsentIds = absentTeacherId
          ? [absentTeacherId]
          : targetSlot.teacherIds.filter((tid) =>
              absentTeacherIds.includes(tid)
            );
        return refAbsentIds.some((absId) =>
          getCoTeachingPartnerIdsForAbsentTeacher(targetSlot, absId).includes(
            teacherId
          )
        );
      })()
  );

  const regularDayIntervals: { start: number; end: number }[] = [];
  const otherClassIntervals: { start: number; end: number }[] = [];
  let dailyPdpCount = 0;

  for (const s of timetable) {
    if (s.dayIndex !== dayIndex) continue;
    if (!s.teacherIds.includes(teacherId)) continue;
    const iv = getSlotClockInterval(
      s,
      classMap,
      kp27Periods,
      kssrPeriods,
      settings
    );
    if (!iv) continue;
    regularDayIntervals.push({ start: iv.startMinutes, end: iv.endMinutes });
    if (!isCoTeachingPartner || s.id !== targetSlot?.id) {
      otherClassIntervals.push({ start: iv.startMinutes, end: iv.endMinutes });
    }
    if ((s.slotKind ?? 'pdp') !== 'perhimpunan') {
      dailyPdpCount += 1;
    }
  }

  const slotById = new Map(timetable.map((s) => [s.id, s]));
  const reliefIntervals: { start: number; end: number }[] = [];
  let dailyReliefCount = 0;

  for (const rel of currentDayReliefs) {
    if (excludeAssignmentId && rel.id === excludeAssignmentId) continue;
    if (rel.reliefTeacherId !== teacherId) continue;
    dailyReliefCount += 1;
    const relSlot = slotById.get(rel.slotId);
    if (relSlot) {
      const iv = getSlotClockInterval(
        relSlot,
        classMap,
        kp27Periods,
        kssrPeriods,
        settings
      );
      if (iv) {
        reliefIntervals.push({ start: iv.startMinutes, end: iv.endMinutes });
      }
    }
  }

  const isBusyInTimetable = otherClassIntervals.some((dIv) =>
    intervalsOverlap(
      dIv.start,
      dIv.end,
      targetInterval.startMinutes,
      targetInterval.endMinutes
    )
  );
  const isBusyInRelief = reliefIntervals.some((rIv) =>
    intervalsOverlap(
      rIv.start,
      rIv.end,
      targetInterval.startMinutes,
      targetInterval.endMinutes
    )
  );
  const isFree = !isAbsent && !isBusyInTimetable && !isBusyInRelief;

  const cap = activeStrategy.maxDailyReliefPerTeacher;
  const exceedsDailyCap =
    !isCoTeachingPartner &&
    cap !== null &&
    cap !== undefined &&
    dailyReliefCount >= cap;

  const combinedIntervals = [...regularDayIntervals, ...reliefIntervals];
  const wouldHaveThreeConsecutive =
    !isCoTeachingPartner &&
    hasThreeConsecutivePeriods(combinedIntervals, [
      { start: targetInterval.startMinutes, end: targetInterval.endMinutes },
    ]);

  const projectedDayTotal = isCoTeachingPartner
    ? dailyPdpCount + dailyReliefCount
    : dailyPdpCount + dailyReliefCount + 1;
  const wouldExceedSevenPeriods =
    !isCoTeachingPartner && projectedDayTotal > 7;

  const failsThreeConsecutive =
    activeStrategy.avoidThreeConsecutivePeriods && wouldHaveThreeConsecutive;
  const failsOverSeven =
    activeStrategy.avoidOverSevenPeriodsPerDay && wouldExceedSevenPeriods;

  const isSuitable =
    isFree && !exceedsDailyCap && !failsThreeConsecutive && !failsOverSeven;

  let statusTag = isCoTeachingPartner
    ? 'Rakan Co-Teaching (Disyorkan)'
    : 'Sesuai';
  if (isAbsent) {
    statusTag = 'Tidak Hadir';
  } else if (isBusyInTimetable) {
    statusTag = 'Ada Kelas';
  } else if (isBusyInRelief) {
    statusTag = 'Ada Relief';
  } else if (exceedsDailyCap) {
    statusTag = `Had Penuh (${dailyReliefCount}/${cap})`;
  } else if (failsOverSeven) {
    statusTag = `Lapang · >7 Masa (${projectedDayTotal})`;
  } else if (failsThreeConsecutive) {
    statusTag = 'Lapang · 3 Masa Berkembar';
  }

  return {
    teacherId,
    isAbsent,
    isBusyInTimetable,
    isBusyInRelief,
    isFree,
    exceedsDailyCap,
    wouldHaveThreeConsecutive,
    wouldExceedSevenPeriods,
    isSuitable,
    isCoTeachingPartner,
    dailyPdpCount,
    dailyReliefCount,
    projectedDayTotal,
    statusTag,
  };
}

export function generateDailyRelief(params: {
  date: string;
  dayIndex: number;
  absentTeacherIds: string[];
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  timetable: TimetableSlot[];
  existingReliefByDate: Record<string, ReliefAssignment[]>;
  strategy?: ReliefStrategySettings;
}): ReliefAssignment[] {
  const {
    date,
    dayIndex,
    absentTeacherIds,
    settings,
    teachers,
    classes,
    timetable,
    existingReliefByDate,
  } = params;

  if (absentTeacherIds.length === 0) return [];

  const activeStrategy =
    params.strategy ?? settings.reliefStrategy ?? DEFAULT_RELIEF_STRATEGY;
  const absentSet = new Set(absentTeacherIds);
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');

  // Historical relief count across other dates for fairness
  const historicalReliefCount = new Map<string, number>();
  for (const [dStr, list] of Object.entries(existingReliefByDate)) {
    if (dStr === date) continue;
    for (const r of list) {
      if (r.reliefTeacherId) {
        historicalReliefCount.set(
          r.reliefTeacherId,
          (historicalReliefCount.get(r.reliefTeacherId) ?? 0) + 1
        );
      }
    }
  }

  // Daily teaching count & intervals on `dayIndex` for each teacher
  const teacherDayIntervals = new Map<
    string,
    { start: number; end: number }[]
  >();
  const teacherDayPdpCount = new Map<string, number>();
  const teacherWeeklyCount = new Map<string, number>();

  for (const slot of timetable) {
    const iv = getSlotClockInterval(
      slot,
      classMap,
      kp27Periods,
      kssrPeriods,
      settings
    );
    for (const tid of slot.teacherIds) {
      if (!tid) continue;
      teacherWeeklyCount.set(tid, (teacherWeeklyCount.get(tid) ?? 0) + 1);
      if (slot.dayIndex === dayIndex && iv) {
        const list = teacherDayIntervals.get(tid) ?? [];
        list.push({ start: iv.startMinutes, end: iv.endMinutes });
        teacherDayIntervals.set(tid, list);
        if ((slot.slotKind ?? 'pdp') !== 'perhimpunan') {
          teacherDayPdpCount.set(tid, (teacherDayPdpCount.get(tid) ?? 0) + 1);
        }
      }
    }
  }

  // Relief assignments already placed on `date`
  const assignedReliefIntervals = new Map<
    string,
    { start: number; end: number }[]
  >();
  const dailyReliefCount = new Map<string, number>();

  // Find slots on `dayIndex` where an absent teacher is scheduled
  const affectedSlots = timetable
    .filter(
      (s) =>
        s.dayIndex === dayIndex &&
        (s.slotKind ?? 'pdp') !== 'perhimpunan' &&
        s.teacherIds.some((tid) => absentSet.has(tid))
    )
    .sort((a, b) => a.periodIndex - b.periodIndex);

  interface PendingReliefTask {
    slot: TimetableSlot;
    iv: { startMinutes: number; endMinutes: number; label: string };
    absentTid: string;
    presentCoTeachers: string[];
    effectiveSubjectId: string;
  }

  const tasks: PendingReliefTask[] = [];
  for (const slot of affectedSlots) {
    const iv = getSlotClockInterval(
      slot,
      classMap,
      kp27Periods,
      kssrPeriods,
      settings
    );
    if (!iv) continue;
    const absentInSlot = slot.teacherIds.filter((tid) => absentSet.has(tid));
    for (const absentTid of absentInSlot) {
      const presentCoTeachers = getCoTeachingPartnerIdsForAbsentTeacher(
        slot,
        absentTid
      ).filter((tid) => !absentSet.has(tid));
      const isMergedSubjectTeacher =
        Boolean(slot.mergedSubjectId) &&
        Boolean(slot.mergedTeacherIds?.includes(absentTid)) &&
        !(slot.primaryTeacherIds?.includes(absentTid) ?? false);
      const effectiveSubjectId = isMergedSubjectTeacher
        ? slot.mergedSubjectId!
        : slot.subjectId;
      tasks.push({
        slot,
        iv,
        absentTid,
        presentCoTeachers,
        effectiveSubjectId,
      });
    }
  }

  const canTeacherTakeIntervals = (
    teacherId: string,
    targetIvs: { startMinutes: number; endMinutes: number }[]
  ): boolean => {
    if (absentSet.has(teacherId)) return false;

    const currentRel = dailyReliefCount.get(teacherId) ?? 0;
    const cap = activeStrategy.maxDailyReliefPerTeacher;
    if (cap !== null && cap !== undefined && currentRel + targetIvs.length > cap) {
      return false;
    }

    const dayPdp = teacherDayPdpCount.get(teacherId) ?? 0;
    if (
      activeStrategy.avoidOverSevenPeriodsPerDay &&
      dayPdp + currentRel + targetIvs.length > 7
    ) {
      return false;
    }

    const dayIvs = teacherDayIntervals.get(teacherId) ?? [];
    const relIvs = assignedReliefIntervals.get(teacherId) ?? [];

    for (const tIv of targetIvs) {
      if (
        dayIvs.some((dIv) =>
          intervalsOverlap(dIv.start, dIv.end, tIv.startMinutes, tIv.endMinutes)
        )
      ) {
        return false;
      }
      if (
        relIvs.some((rIv) =>
          intervalsOverlap(rIv.start, rIv.end, tIv.startMinutes, tIv.endMinutes)
        )
      ) {
        return false;
      }
    }

    if (activeStrategy.avoidThreeConsecutivePeriods) {
      const combinedExisting = [...dayIvs, ...relIvs];
      const extras = targetIvs.map((tIv) => ({
        start: tIv.startMinutes,
        end: tIv.endMinutes,
      }));
      if (hasThreeConsecutivePeriods(combinedExisting, extras)) {
        return false;
      }
    }

    return true;
  };

  const sortCandidates = (candidates: Teacher[]) => {
    candidates.sort((a, b) => {
      const ra = dailyReliefCount.get(a.id) ?? 0;
      const rb = dailyReliefCount.get(b.id) ?? 0;
      const ha = historicalReliefCount.get(a.id) ?? 0;
      const hb = historicalReliefCount.get(b.id) ?? 0;
      const da = teacherDayPdpCount.get(a.id) ?? 0;
      const db = teacherDayPdpCount.get(b.id) ?? 0;
      const wa = teacherWeeklyCount.get(a.id) ?? 0;
      const wb = teacherWeeklyCount.get(b.id) ?? 0;

      if (activeStrategy.distributionMode === 'balanced_lightest') {
        const totalDayA = da + ra;
        const totalDayB = db + rb;
        if (totalDayA !== totalDayB) return totalDayA - totalDayB;

        const totalHistA = ha + ra;
        const totalHistB = hb + rb;
        if (totalHistA !== totalHistB) return totalHistA - totalHistB;

        if (wa !== wb) return wa - wb;
        return ra - rb;
      }

      // 'split_one' (default) & 'keep_same_double' fallback:
      // Prioritize 0 reliefs today first (1 waktu dahulu & 1 waktu lain), then fewest daily reliefs
      if (ra !== rb) return ra - rb;
      if (ha !== hb) return ha - hb;
      if (da !== db) return da - db;
      return wa - wb;
    });
  };

  const findAvailableCoTeachingPartner = (
    task: PendingReliefTask
  ): Teacher | null => {
    if (task.presentCoTeachers.length === 0) return null;
    const candidates = task.presentCoTeachers
      .map((tid) => teachers.find((t) => t.id === tid))
      .filter((t): t is Teacher => Boolean(t))
      .filter((t) => {
        if (absentSet.has(t.id)) return false;
        const relIvs = assignedReliefIntervals.get(t.id) ?? [];
        return !relIvs.some((rIv) =>
          intervalsOverlap(
            rIv.start,
            rIv.end,
            task.iv.startMinutes,
            task.iv.endMinutes
          )
        );
      });
    if (candidates.length === 0) return null;
    sortCandidates(candidates);
    return candidates[0];
  };

  const assignTeacherToTask = (
    task: PendingReliefTask,
    chosen: Teacher | null
  ): ReliefAssignment => {
    const isCoPartnerChosen = Boolean(
      chosen && task.presentCoTeachers.includes(chosen.id)
    );
    if (chosen) {
      dailyReliefCount.set(chosen.id, (dailyReliefCount.get(chosen.id) ?? 0) + 1);
      const relList = assignedReliefIntervals.get(chosen.id) ?? [];
      relList.push({
        start: task.iv.startMinutes,
        end: task.iv.endMinutes,
      });
      assignedReliefIntervals.set(chosen.id, relList);
    }

    const baseNote = isCoPartnerChosen
      ? 'Cadangan Auto: Rakan Co-Teaching'
      : task.slot.mergedSubjectId
      ? 'Subjek Merge (guru pasangan masih mengajar)'
      : task.presentCoTeachers.length > 0
      ? 'Co-Teaching (rakan guru masih hadir)'
      : undefined;

    return {
      id: `rel_${date}_${task.slot.id}_${task.absentTid}`,
      date,
      dayIndex,
      slotId: task.slot.id,
      classId: task.slot.classId,
      periodIndex: task.slot.periodIndex,
      timeLabel: task.iv.label,
      curriculum: task.slot.curriculum,
      subjectId: task.effectiveSubjectId,
      absentTeacherId: task.absentTid,
      reliefTeacherId: chosen ? chosen.id : null,
      note:
        !chosen && !baseNote
          ? 'Tiada guru lapang yang memenuhi syarat strategi'
          : baseNote,
    };
  };

  const assignmentsByTaskIndex = new Array<ReliefAssignment>(tasks.length);

  if (activeStrategy.distributionMode === 'keep_same_double') {
    // Group consecutive tasks for the same absent teacher & same class & subject
    const visited = new Array<boolean>(tasks.length).fill(false);

    for (let i = 0; i < tasks.length; i++) {
      if (visited[i]) continue;
      const clusterIndices = [i];
      visited[i] = true;

      let lastTask = tasks[i];
      for (let j = i + 1; j < tasks.length; j++) {
        if (visited[j]) continue;
        const nextTask = tasks[j];
        if (
          nextTask.absentTid === lastTask.absentTid &&
          nextTask.slot.classId === lastTask.slot.classId &&
          nextTask.effectiveSubjectId === lastTask.effectiveSubjectId &&
          nextTask.iv.startMinutes >= lastTask.iv.endMinutes &&
          nextTask.iv.startMinutes - lastTask.iv.endMinutes <= 5
        ) {
          clusterIndices.push(j);
          visited[j] = true;
          lastTask = nextTask;
        }
      }

      // Prioritize present co-teaching partner(s) first for co-teaching slots
      const clusterHasCoTeachers = clusterIndices.some(
        (idx) => tasks[idx].presentCoTeachers.length > 0
      );
      if (clusterHasCoTeachers) {
        let allCoveredByPartner = true;
        for (const idx of clusterIndices) {
          const partner = findAvailableCoTeachingPartner(tasks[idx]);
          if (partner) {
            assignmentsByTaskIndex[idx] = assignTeacherToTask(
              tasks[idx],
              partner
            );
          } else {
            allCoveredByPartner = false;
          }
        }
        if (allCoveredByPartner) continue;
        for (const idx of clusterIndices) {
          if (assignmentsByTaskIndex[idx]) continue;
          const cands = teachers.filter((t) =>
            canTeacherTakeIntervals(t.id, [tasks[idx].iv])
          );
          sortCandidates(cands);
          assignmentsByTaskIndex[idx] = assignTeacherToTask(
            tasks[idx],
            cands[0] ?? null
          );
        }
        continue;
      }

      if (clusterIndices.length >= 2) {
        const clusterIvs = clusterIndices.map((idx) => tasks[idx].iv);
        const groupCandidates = teachers.filter((t) =>
          canTeacherTakeIntervals(t.id, clusterIvs)
        );
        sortCandidates(groupCandidates);
        const groupTeacher = groupCandidates[0] ?? null;

        if (groupTeacher) {
          for (const idx of clusterIndices) {
            assignmentsByTaskIndex[idx] = assignTeacherToTask(
              tasks[idx],
              groupTeacher
            );
          }
          continue;
        }

        // If cluster length >= 3 (e.g. blocked by 3 masa berkembar), try pairing first 2 slots
        if (clusterIndices.length >= 3) {
          const pairIvs = clusterIndices
            .slice(0, 2)
            .map((idx) => tasks[idx].iv);
          const pairCandidates = teachers.filter((t) =>
            canTeacherTakeIntervals(t.id, pairIvs)
          );
          sortCandidates(pairCandidates);
          const pairTeacher = pairCandidates[0] ?? null;
          if (pairTeacher) {
            for (const idx of clusterIndices.slice(0, 2)) {
              assignmentsByTaskIndex[idx] = assignTeacherToTask(
                tasks[idx],
                pairTeacher
              );
            }
            for (const idx of clusterIndices.slice(2)) {
              const cands = teachers.filter((t) =>
                canTeacherTakeIntervals(t.id, [tasks[idx].iv])
              );
              sortCandidates(cands);
              assignmentsByTaskIndex[idx] = assignTeacherToTask(
                tasks[idx],
                cands[0] ?? null
              );
            }
            continue;
          }
        }
      }

      // Single slot or fallback per slot
      for (const idx of clusterIndices) {
        const cands = teachers.filter((t) =>
          canTeacherTakeIntervals(t.id, [tasks[idx].iv])
        );
        sortCandidates(cands);
        assignmentsByTaskIndex[idx] = assignTeacherToTask(
          tasks[idx],
          cands[0] ?? null
        );
      }
    }
  } else {
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      const coPartner = findAvailableCoTeachingPartner(task);
      if (coPartner) {
        assignmentsByTaskIndex[i] = assignTeacherToTask(task, coPartner);
        continue;
      }
      const candidates = teachers.filter((t) =>
        canTeacherTakeIntervals(t.id, [task.iv])
      );
      sortCandidates(candidates);
      assignmentsByTaskIndex[i] = assignTeacherToTask(
        task,
        candidates[0] ?? null
      );
    }
  }

  return assignmentsByTaskIndex;
}
