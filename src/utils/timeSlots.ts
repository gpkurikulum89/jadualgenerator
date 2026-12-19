import {
  CurriculumType,
  DailySlotTemplate,
  DayPattern,
  ScheduleTrack,
  SchoolClass,
  SchoolSettings,
  SpecialRecessGroup,
  Subject,
  TimetableSlot,
} from '../types/timetable';

export interface PeriodTimeInfo {
  id: string;
  periodIndex: number; // 0-based index into slot array
  periodNumber: number; // 1-based slot number
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number;
  hasCustomStart?: boolean;
  label: string;
  kind: DailySlotTemplate['kind'];
  slotLabel: string;
  customName?: string;
  customShortCode?: string;
  defaultTeacherIds?: string[];
  defaultTeacherMode?: 'agihan' | 'co_teaching';
  defaultClassIds?: string[];
  lockedSubjectByDay?: DailySlotTemplate['lockedSubjectByDay'];
}

export function getMaxSlotsForDay(
  settings: SchoolSettings,
  track: ScheduleTrack,
  dayIndex: number
): number {
  const slots = track === 'KP27' ? settings.kp27Slots : settings.kssrKssmSlots;
  const map =
    track === 'KP27'
      ? settings.kp27MaxSlotsByDay
      : settings.kssrKssmMaxSlotsByDay;
  const configured = map?.[dayIndex];
  if (typeof configured === 'number' && configured >= 1) {
    return Math.min(slots.length, configured);
  }
  return slots.length;
}

export function getTrackForCurriculum(
  curriculum: CurriculumType
): ScheduleTrack {
  return curriculum === 'KP27' ? 'KP27' : 'KSSR_KSSM';
}

export function getDayNames(pattern: DayPattern): string[] {
  if (pattern === 'ahad-khamis') {
    return ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis'];
  }
  return ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'];
}

export function getDefaultKokurikulumDayIndex(pattern: DayPattern): number {
  // Rabu is index 3 in Ahad-Khamis, index 2 in Isnin-Jumaat
  return pattern === 'ahad-khamis' ? 3 : 2;
}

export function getDayIndexForDate(
  dateStr: string,
  pattern: DayPattern
): number | null {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const jsDay = d.getDay(); // 0=Sun, 1=Mon..5=Fri, 6=Sat
  if (pattern === 'ahad-khamis') {
    // 0..4 => 0..4
    return jsDay >= 0 && jsDay <= 4 ? jsDay : null;
  }
  // isnin-jumaat: 1..5 => 0..4
  return jsDay >= 1 && jsDay <= 5 ? jsDay - 1 : null;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr || '7', 10);
  const m = Number.parseInt(mStr || '30', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 7 * 60 + 30;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildDefaultKp27Slots(): DailySlotTemplate[] {
  // Matches image_b07112db.png: 1..4 PdP (30m), 5 Pembentukan Karakter (15m), 6 REHAT (35m), 7..10 PdP (30m)
  return [
    { id: 'kp27_1', slotNumber: 1, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    { id: 'kp27_2', slotNumber: 2, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    { id: 'kp27_3', slotNumber: 3, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    { id: 'kp27_4', slotNumber: 4, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    {
      id: 'kp27_5',
      slotNumber: 5,
      durationMinutes: 15,
      kind: 'pembentukan_karakter',
      label: 'Pembentukan Karakter',
    },
    { id: 'kp27_6', slotNumber: 6, durationMinutes: 35, kind: 'rehat', label: 'REHAT' },
    { id: 'kp27_7', slotNumber: 7, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    { id: 'kp27_8', slotNumber: 8, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    { id: 'kp27_9', slotNumber: 9, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
    { id: 'kp27_10', slotNumber: 10, durationMinutes: 30, kind: 'pdp', label: 'PdP' },
  ];
}

export function buildDefaultKssrKssmSlots(
  periodDuration = 30,
  totalPeriods = 10,
  recessAfter = 5,
  recessDuration = 20
): DailySlotTemplate[] {
  // Matches image_b07112db.png: 1..5 PdP (30m), 6 REHAT (20m), 7..10 PdP (30m)
  const slots: DailySlotTemplate[] = [];
  for (let i = 1; i <= totalPeriods; i++) {
    if (recessAfter > 0 && i === recessAfter + 1) {
      slots.push({
        id: `kssr_${i}_rehat`,
        slotNumber: slots.length + 1,
        durationMinutes: recessDuration,
        kind: 'rehat',
        label: 'REHAT',
      });
    }
    slots.push({
      id: `kssr_${i}`,
      slotNumber: slots.length + 1,
      durationMinutes: periodDuration,
      kind: 'pdp',
      label: 'PdP',
    });
  }
  return slots;
}

function computePeriodsFromTemplates(
  settings: SchoolSettings,
  templates: DailySlotTemplate[],
  specialRecessGroups?: SpecialRecessGroup[]
): PeriodTimeInfo[] {
  let cursor = parseTimeToMinutes(settings.startTime);
  const specialGroupByIndex = new Map<number, SpecialRecessGroup>();
  if (specialRecessGroups && specialRecessGroups.length > 0) {
    for (const grp of specialRecessGroups) {
      if (
        grp.rehatSlotIndex >= 0 &&
        grp.rehatSlotIndex < templates.length &&
        !specialGroupByIndex.has(grp.rehatSlotIndex)
      ) {
        specialGroupByIndex.set(grp.rehatSlotIndex, grp);
      }
    }
  }
  const hasSpecialRecess = specialGroupByIndex.size > 0;

  return templates.map((tpl, idx) => {
    const matchedSpecialGroup = specialGroupByIndex.get(idx);
    const isSpecialRehatSlot = Boolean(matchedSpecialGroup);
    const isOverriddenOldRehat =
      hasSpecialRecess && tpl.kind === 'rehat' && !isSpecialRehatSlot;

    const effectiveKind: DailySlotTemplate['kind'] = isSpecialRehatSlot
      ? 'rehat'
      : isOverriddenOldRehat
      ? 'pdp'
      : tpl.kind;

    let dur = Math.max(
      5,
      isOverriddenOldRehat
        ? settings.periodDurationMinutes || 30
        : tpl.durationMinutes || 30
    );

    const trimmedCustom = tpl.customStartTime?.trim() ?? '';
    let hasCustomStart = !isOverriddenOldRehat && /^\d{1,2}:\d{2}$/.test(trimmedCustom);
    let startMin = hasCustomStart ? parseTimeToMinutes(trimmedCustom) : cursor;

    if (isSpecialRehatSlot && matchedSpecialGroup) {
      const spStart = matchedSpecialGroup.startTime?.trim() ?? '';
      const spEnd = matchedSpecialGroup.endTime?.trim() ?? '';
      const hasSpStart = /^\d{1,2}:\d{2}$/.test(spStart);
      const hasSpEnd = /^\d{1,2}:\d{2}$/.test(spEnd);
      if (hasSpStart) {
        startMin = parseTimeToMinutes(spStart);
        hasCustomStart = true;
      }
      if (hasSpEnd) {
        const endCandidate = parseTimeToMinutes(spEnd);
        if (endCandidate > startMin) {
          dur = Math.max(5, endCandidate - startMin);
        }
      } else if (
        typeof matchedSpecialGroup.durationMinutes === 'number' &&
        matchedSpecialGroup.durationMinutes >= 5
      ) {
        dur = matchedSpecialGroup.durationMinutes;
      } else {
        dur = Math.max(5, settings.recessDurationMinutes || 20);
      }
    }

    cursor = startMin + dur;
    const endMin = cursor;
    const start = formatMinutesToHHMM(startMin);
    const end = formatMinutesToHHMM(endMin);

    const customShort = tpl.customShortCode?.trim() || '';
    const customFull = tpl.customName?.trim() || '';

    const defaultLabel =
      effectiveKind === 'rehat'
        ? 'REHAT'
        : effectiveKind === 'perhimpunan'
        ? 'PER'
        : effectiveKind === 'pembentukan_karakter'
        ? 'Pembentukan Karakter'
        : effectiveKind === 'kokurikulum'
        ? 'Kokurikulum'
        : effectiveKind === 'literasi'
        ? 'Literasi'
        : effectiveKind === 'numerasi'
        ? 'Numerasi'
        : effectiveKind === 'lain_lain'
        ? customShort || customFull || 'Lain-lain'
        : 'PdP';

    const effectiveSlotLabel = isSpecialRehatSlot
      ? 'REHAT'
      : isOverriddenOldRehat
      ? 'PdP'
      : effectiveKind === 'lain_lain'
      ? customShort || customFull || tpl.label || defaultLabel
      : tpl.label || defaultLabel;

    let effectiveLockedByDay = tpl.lockedSubjectByDay;
    if (isSpecialRehatSlot) {
      effectiveLockedByDay = undefined;
    } else if (isOverriddenOldRehat) {
      effectiveLockedByDay = undefined;
    }

    return {
      id: tpl.id,
      periodIndex: idx,
      periodNumber: idx + 1,
      start,
      end,
      startMinutes: startMin,
      endMinutes: endMin,
      durationMinutes: dur,
      hasCustomStart,
      label: `${start} - ${end}`,
      kind: effectiveKind,
      slotLabel: effectiveSlotLabel,
      customName: effectiveKind === 'lain_lain' ? customFull || undefined : undefined,
      customShortCode:
        effectiveKind === 'lain_lain' ? customShort || undefined : undefined,
      defaultTeacherIds: isOverriddenOldRehat || isSpecialRehatSlot ? undefined : tpl.defaultTeacherIds,
      defaultTeacherMode: isOverriddenOldRehat || isSpecialRehatSlot ? undefined : tpl.defaultTeacherMode,
      defaultClassIds: isOverriddenOldRehat || isSpecialRehatSlot ? undefined : tpl.defaultClassIds,
      lockedSubjectByDay: effectiveLockedByDay,
    };
  });
}

export function getSpecialRecessGroupsForClass(
  settings: SchoolSettings,
  classId: string
): SpecialRecessGroup[] {
  if (!settings.specialRecess?.enabled) return [];
  const groups = settings.specialRecess.groups ?? [];
  return groups.filter((g) => g.classIds.includes(classId));
}

export function getSpecialRecessGroupForClass(
  settings: SchoolSettings,
  classId: string
): SpecialRecessGroup | null {
  return getSpecialRecessGroupsForClass(settings, classId)[0] ?? null;
}

export function computeTrackPeriodTimes(
  settings: SchoolSettings,
  track: ScheduleTrack
): PeriodTimeInfo[] {
  const templates =
    track === 'KP27' ? settings.kp27Slots : settings.kssrKssmSlots;
  return computePeriodsFromTemplates(settings, templates, undefined);
}

export function computeClassPeriodTimes(
  settings: SchoolSettings,
  cls: Pick<SchoolClass, 'id' | 'defaultCurriculum'>
): PeriodTimeInfo[] {
  const track = getTrackForCurriculum(cls.defaultCurriculum);
  const templates =
    track === 'KP27' ? settings.kp27Slots : settings.kssrKssmSlots;
  const groups = getSpecialRecessGroupsForClass(settings, cls.id);
  return computePeriodsFromTemplates(settings, templates, groups);
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export interface TeacherDisplayColumn {
  key: string;
  periodIndex: number;
  periodNumber: number;
  subKind: 'single' | 'pk' | 'pdp';
  isTwin: boolean;
  isRehat: boolean;
  start: string;
  end: string;
  durationMinutes: number;
  pkLabel?: string;
  rehatKp27Start?: string;
  rehatKp27End?: string;
  rehatSecondaryLabel?: 'KSSR' | 'KSSM';
  rehatSecondaryStart?: string;
  rehatSecondaryEnd?: string;
  matchesSlot: (slot: TimetableSlot) => boolean;
}

export function isPembentukanKarakterSlot(
  slot: TimetableSlot,
  subjectMap: Map<string, Subject>
): boolean {
  if (slot.slotKind === 'pembentukan_karakter') return true;
  if (!slot.subjectId) return false;
  const subj = subjectMap.get(slot.subjectId);
  if (!subj) return false;
  const name = subj.name.trim().toLowerCase();
  // Short code 'PK' commonly denotes Pendidikan Kesihatan, NOT Pembentukan Karakter.
  return name.includes('pembentukan karakter');
}

export function getCustomPkTimeForSlot(
  settings: SchoolSettings,
  track: ScheduleTrack,
  periodIndex: number,
  dayIndex: number,
  basePeriod: PeriodTimeInfo
): { start: string; end: string; startMinutes: number; endMinutes: number; durationMinutes: number } | null {
  const tplList = track === 'KP27' ? settings.kp27Slots : settings.kssrKssmSlots;
  const tpl = tplList[periodIndex];
  if (!tpl?.lockedSubjectByDay) return null;
  const rule = tpl.lockedSubjectByDay[dayIndex] ?? tpl.lockedSubjectByDay[-1];
  if (
    !rule ||
    rule.kind !== 'pembentukan_karakter' ||
    typeof rule.pkDurationMinutes !== 'number' ||
    rule.pkDurationMinutes <= 0 ||
    rule.pkDurationMinutes >= basePeriod.durationMinutes
  ) {
    return null;
  }
  const dur = rule.pkDurationMinutes;
  const align = rule.pkAlign ?? 'end';
  const startMin =
    align === 'end' ? basePeriod.endMinutes - dur : basePeriod.startMinutes;
  const endMin =
    align === 'end' ? basePeriod.endMinutes : basePeriod.startMinutes + dur;
  return {
    start: formatMinutesToHHMM(startMin),
    end: formatMinutesToHHMM(endMin),
    startMinutes: startMin,
    endMinutes: endMin,
    durationMinutes: dur,
  };
}

export function buildTeacherDisplayColumns(params: {
  settings: SchoolSettings;
  teacherSlots: TimetableSlot[];
  subjectMap: Map<string, Subject>;
  classMap: Map<string, SchoolClass>;
  kp27Periods?: PeriodTimeInfo[];
  kssrPeriods?: PeriodTimeInfo[];
}): TeacherDisplayColumn[] {
  const { settings, teacherSlots, subjectMap, classMap } = params;
  const kp27Periods =
    params.kp27Periods ?? computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods =
    params.kssrPeriods ?? computeTrackPeriodTimes(settings, 'KSSR_KSSM');
  const maxSlots = Math.max(kp27Periods.length, kssrPeriods.length);

  const getSlotTrack = (s: TimetableSlot): ScheduleTrack => {
    const c = classMap.get(s.classId);
    return getTrackForCurriculum(c?.defaultCurriculum ?? s.curriculum);
  };

  const teacherTracks = new Set(teacherSlots.map(getSlotTrack));
  const primaryPeriods =
    teacherTracks.size === 1 && teacherTracks.has('KP27')
      ? kp27Periods
      : kssrPeriods.length > 0
      ? kssrPeriods
      : kp27Periods;

  const kp27RehatPeriod = kp27Periods.find((p) => p.kind === 'rehat');
  const kssrRehatPeriod = kssrPeriods.find((p) => p.kind === 'rehat');
  const allClasses = Array.from(classMap.values());
  const hasKssrOrKssmClass =
    allClasses.length === 0 ||
    allClasses.some(
      (c) => c.defaultCurriculum === 'KSSR' || c.defaultCurriculum === 'KSSM'
    );
  const secondaryRehatLabel: 'KSSR' | 'KSSM' | undefined = hasKssrOrKssmClass
    ? settings.schoolLevel === 'rendah'
      ? 'KSSR'
      : 'KSSM'
    : undefined;

  const hasSpecialRecess = Boolean(
    settings.specialRecess?.enabled &&
      (settings.specialRecess.groups ?? []).some((g) => g.classIds.length > 0)
  );
  const classPeriodsList = hasSpecialRecess
    ? allClasses.map((c) => computeClassPeriodTimes(settings, c))
    : [];

  const columns: TeacherDisplayColumn[] = [];

  for (let pIdx = 0; pIdx < maxSlots; pIdx++) {
    const kp27 = kp27Periods[pIdx];
    const kssr = kssrPeriods[pIdx];
    const fallback = primaryPeriods[pIdx] ?? kssr ?? kp27;
    if (!fallback) continue;

    const slotsAtP = teacherSlots.filter((s) => s.periodIndex === pIdx);
    const allClassesRehatAtP = hasSpecialRecess && classPeriodsList.length > 0
      ? classPeriodsList.every((cp) => !cp[pIdx] || cp[pIdx].kind === 'rehat')
      : fallback.kind === 'rehat' ||
        kssr?.kind === 'rehat' ||
        kp27?.kind === 'rehat';

    const isRehatDef = allClassesRehatAtP && slotsAtP.length === 0;

    if (isRehatDef) {
      const rKp27 = (kp27?.kind === 'rehat' ? kp27 : kp27RehatPeriod) ?? fallback;
      const rSec = (kssr?.kind === 'rehat' ? kssr : kssrRehatPeriod) ?? fallback;
      const isDualRehat = Boolean(secondaryRehatLabel) && !hasSpecialRecess;
      columns.push({
        key: `${pIdx}_rehat`,
        periodIndex: pIdx,
        periodNumber: fallback.periodNumber || pIdx + 1,
        subKind: 'single',
        isTwin: false,
        isRehat: true,
        start: isDualRehat ? rSec.start : rKp27.start,
        end: isDualRehat ? rSec.end : rKp27.end,
        durationMinutes: isDualRehat
          ? rSec.durationMinutes
          : rKp27.durationMinutes,
        rehatKp27Start: rKp27.start,
        rehatKp27End: rKp27.end,
        rehatSecondaryLabel: secondaryRehatLabel,
        rehatSecondaryStart: isDualRehat ? rSec.start : undefined,
        rehatSecondaryEnd: isDualRehat ? rSec.end : undefined,
        matchesSlot: () => false,
      });
      continue;
    }

    const pkSlotsAtP = slotsAtP.filter((s) =>
      isPembentukanKarakterSlot(s, subjectMap)
    );
    const shouldTwin = pkSlotsAtP.length > 0;

    if (shouldTwin) {
      const pdpBase = kssr ?? kp27 ?? fallback;
      const pkSlotSample = pkSlotsAtP[0];
      const pkSampleTrack = pkSlotSample ? getSlotTrack(pkSlotSample) : 'KSSR_KSSM';
      const pkTrackBase =
        pkSampleTrack === 'KP27' && kp27 ? kp27 : pdpBase;

      const customPkTime = pkSlotSample
        ? getCustomPkTimeForSlot(
            settings,
            pkSampleTrack,
            pIdx,
            pkSlotSample.dayIndex,
            pkTrackBase
          )
        : null;

      let pkStart = pdpBase.start;
      let pkEnd = pdpBase.end;
      let pkDur = pdpBase.durationMinutes;

      if (customPkTime) {
        pkStart = customPkTime.start;
        pkEnd = customPkTime.end;
        pkDur = customPkTime.durationMinutes;
      } else if (
        settings.schoolLevel === 'rendah' &&
        kp27 &&
        (pkSampleTrack === 'KP27' || kp27.kind === 'pembentukan_karakter')
      ) {
        pkStart = kp27.start;
        pkEnd = kp27.end;
        pkDur = kp27.durationMinutes;
      }

      const goesToPkSubCol = (s: TimetableSlot): boolean =>
        isPembentukanKarakterSlot(s, subjectMap);

      columns.push({
        key: `${pIdx}_pk`,
        periodIndex: pIdx,
        periodNumber: pdpBase.periodNumber || pIdx + 1,
        subKind: 'pk',
        isTwin: true,
        isRehat: false,
        start: pkStart,
        end: pkEnd,
        durationMinutes: pkDur,
        pkLabel: 'PK',
        matchesSlot: (s) => goesToPkSubCol(s),
      });

      columns.push({
        key: `${pIdx}_pdp`,
        periodIndex: pIdx,
        periodNumber: pdpBase.periodNumber || pIdx + 1,
        subKind: 'pdp',
        isTwin: true,
        isRehat: false,
        start: pdpBase.start,
        end: pdpBase.end,
        durationMinutes: pdpBase.durationMinutes,
        matchesSlot: (s) => !goesToPkSubCol(s),
      });
      continue;
    }

    columns.push({
      key: `${pIdx}_single`,
      periodIndex: pIdx,
      periodNumber: fallback.periodNumber || pIdx + 1,
      subKind: 'single',
      isTwin: false,
      isRehat: false,
      start: fallback.start,
      end: fallback.end,
      durationMinutes: fallback.durationMinutes,
      matchesSlot: () => true,
    });
  }

  return columns;
}

export function buildKokurikulumSlotKeySet(
  timetable: TimetableSlot[]
): Set<string> {
  const keys = new Set<string>();
  for (const s of timetable) {
    if (s.slotKind === 'kokurikulum') {
      keys.add(`${s.dayIndex}_${s.periodIndex}`);
    }
  }
  return keys;
}
