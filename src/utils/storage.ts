import { AppState, SchoolSettings } from '../types/timetable';
import {
  buildDefaultKp27Slots,
  buildDefaultKssrKssmSlots,
} from './timeSlots';
import { syncMappingsMergeRelations } from './scheduler';

export const STORAGE_KEY = 'susunwaktu_school_scheduler_v1';

export const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: '',
  schoolLevel: 'rendah',
  dayPattern: 'isnin-jumaat',
  startTime: '07:30',
  periodDurationMinutes: 30,
  periodsPerDay: 10,
  recessAfterPeriod: 5,
  recessDurationMinutes: 20,
  kp27Slots: buildDefaultKp27Slots(),
  kssrKssmSlots: buildDefaultKssrKssmSlots(30, 10, 5, 20),
  kp27MaxSlotsByDay: {},
  kssrKssmMaxSlotsByDay: {},
  schoolLogoDataUrl: '',
  effectiveDate: '',
  schoolYear: String(new Date().getFullYear()),
  themeMode: 'light',
  reliefStrategy: {
    distributionMode: 'split_one',
    maxDailyReliefPerTeacher: null,
    avoidThreeConsecutivePeriods: false,
    avoidOverSevenPeriodsPerDay: true,
    reliefPolicyVersion: 2,
  },
};

export function createEmptyState(): AppState {
  return {
    settings: {
      ...DEFAULT_SETTINGS,
      kp27Slots: buildDefaultKp27Slots(),
      kssrKssmSlots: buildDefaultKssrKssmSlots(30, 10, 5, 20),
      kp27MaxSlotsByDay: {},
      kssrKssmMaxSlotsByDay: {},
    },
    teachers: [],
    classes: [],
    subjects: [],
    mappings: [],
    timetable: [],
    lastReport: null,
    attendanceByDate: {},
    reliefByDate: {},
  };
}

export function loadStateFromStorage(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const rawSettings = parsed.settings;
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...(rawSettings ?? {}),
        kp27Slots:
          Array.isArray(rawSettings?.kp27Slots) &&
          rawSettings.kp27Slots.length > 0
            ? rawSettings.kp27Slots
            : buildDefaultKp27Slots(),
        kssrKssmSlots:
          Array.isArray(rawSettings?.kssrKssmSlots) &&
          rawSettings.kssrKssmSlots.length > 0
            ? rawSettings.kssrKssmSlots
            : buildDefaultKssrKssmSlots(
                rawSettings?.periodDurationMinutes ?? 30,
                rawSettings?.periodsPerDay ?? 10,
                rawSettings?.recessAfterPeriod ?? 5,
                rawSettings?.recessDurationMinutes ?? 20
              ),
        kp27MaxSlotsByDay:
          rawSettings?.kp27MaxSlotsByDay &&
          typeof rawSettings.kp27MaxSlotsByDay === 'object'
            ? rawSettings.kp27MaxSlotsByDay
            : {},
        kssrKssmMaxSlotsByDay:
          rawSettings?.kssrKssmMaxSlotsByDay &&
          typeof rawSettings.kssrKssmMaxSlotsByDay === 'object'
            ? rawSettings.kssrKssmMaxSlotsByDay
            : {},
        reliefStrategy: {
          ...DEFAULT_SETTINGS.reliefStrategy!,
          ...(rawSettings?.reliefStrategy ?? {}),
          ...(Number(rawSettings?.reliefStrategy?.reliefPolicyVersion ?? 1) < 2
            ? { avoidThreeConsecutivePeriods: false, reliefPolicyVersion: 2 }
            : {}),
        },
      },
      teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
      classes: Array.isArray(parsed.classes) ? parsed.classes : [],
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
      mappings: Array.isArray(parsed.mappings)
        ? syncMappingsMergeRelations(parsed.mappings)
        : [],
      timetable: Array.isArray(parsed.timetable)
        ? parsed.timetable.map((s) => {
            if (!s.id.startsWith('manual_') && s.mergedSubjectId) {
              const mIds = s.mergedTeacherIds ?? [];
              const pIds =
                s.primaryTeacherIds ?? (mIds.length === 0 ? s.teacherIds : []);
              if (mIds.length === 0 && pIds.length > 0) {
                return {
                  ...s,
                  teacherIds: pIds,
                  primaryTeacherIds: undefined,
                  mergedSubjectId: undefined,
                  mergedTeacherIds: undefined,
                  isCoTeaching: pIds.length >= 2,
                };
              }
              if (pIds.length === 0 && mIds.length > 0) {
                return {
                  ...s,
                  subjectId: s.mergedSubjectId,
                  teacherIds: mIds,
                  primaryTeacherIds: undefined,
                  mergedSubjectId: undefined,
                  mergedTeacherIds: undefined,
                  isCoTeaching: mIds.length >= 2,
                };
              }
            }
            return s;
          })
        : [],
      lastReport: parsed.lastReport ?? null,
      attendanceByDate:
        parsed.attendanceByDate && typeof parsed.attendanceByDate === 'object'
          ? parsed.attendanceByDate
          : {},
      reliefByDate:
        parsed.reliefByDate && typeof parsed.reliefByDate === 'object'
          ? parsed.reliefByDate
          : {},
    };
  } catch {
    return createEmptyState();
  }
}

export function saveStateToStorage(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearStoredState(): AppState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return createEmptyState();
}
