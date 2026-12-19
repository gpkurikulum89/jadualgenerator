export type SchoolLevel = 'rendah' | 'menengah';

export type CurriculumType = 'KP27' | 'KSSR' | 'KSSM';

export type ScheduleTrack = 'KP27' | 'KSSR_KSSM';

export type DayPattern = 'isnin-jumaat' | 'ahad-khamis';

export type ThemeMode = 'light' | 'dark' | 'glass';

export type SlotKind =
  | 'pdp'
  | 'rehat'
  | 'perhimpunan'
  | 'pembentukan_karakter'
  | 'kokurikulum'
  | 'literasi'
  | 'numerasi'
  | 'lain_lain';

export type SubjectIconKey =
  | 'book'
  | 'calculator'
  | 'flask'
  | 'globe'
  | 'palette'
  | 'music'
  | 'laptop'
  | 'heart'
  | 'leaf'
  | 'trophy'
  | 'languages'
  | 'compass';

export type SidebarTabId =
  | 'tetapan'
  | 'guru'
  | 'kelas'
  | 'subjek'
  | 'pemetaan'
  | 'jadual-induk'
  | 'jadual-kelas'
  | 'jadual-guru'
  | 'e-relief';

export interface DailySlotTemplate {
  id: string;
  slotNumber: number; // 1-based visual number
  durationMinutes: number;
  /** Optional manual start time override (HH:mm). Subsequent slots auto-cascade from this slot's end time. */
  customStartTime?: string;
  kind: SlotKind;
  label?: string;
  /** Custom activity full name when kind === 'lain_lain' */
  customName?: string;
  /** Short abbreviation shown in timetables when kind === 'lain_lain' */
  customShortCode?: string;
  /** Optional default teachers when kind is pembentukan_karakter, kokurikulum, literasi, numerasi, lain_lain, or pdp */
  defaultTeacherIds?: string[];
  /** How multiple default teachers are scheduled across days ('agihan' = 1 teacher/day rotated smartly, 'co_teaching' = all together) */
  defaultTeacherMode?: 'agihan' | 'co_teaching';
  /** Optional class filter when kind is kokurikulum (empty = all classes in track) */
  defaultClassIds?: string[];
  /** Optional pre-lock for specific day (0..4) or -1 for all days */
  lockedSubjectByDay?: Record<
    number,
    {
      kind:
        | 'perhimpunan'
        | 'rehat'
        | 'pdp'
        | 'pembentukan_karakter'
        | 'kokurikulum'
        | 'literasi'
        | 'numerasi'
        | 'lain_lain';
      subjectId?: string;
      teacherIds?: string[];
      teacherMode?: 'agihan' | 'co_teaching';
      classIds?: string[];
      pkDurationMinutes?: number;
      pkAlign?: 'start' | 'end';
      customName?: string;
      customShortCode?: string;
    }
  >;
}

export type ReliefDistributionMode =
  | 'split_one'
  | 'balanced_lightest'
  | 'keep_same_double';

export interface ReliefStrategySettings {
  distributionMode: ReliefDistributionMode;
  maxDailyReliefPerTeacher: 1 | 2 | 3 | null;
  avoidThreeConsecutivePeriods: boolean;
  avoidOverSevenPeriodsPerDay: boolean;
  reliefPolicyVersion?: number;
}

export interface SpecialRecessGroup {
  id: string;
  name: string;
  classIds: string[];
  /** 0-based slot index in the class's track template that becomes REHAT */
  rehatSlotIndex: number;
  /** Optional explicit recess start time HH:mm */
  startTime?: string;
  /** Optional explicit recess end time HH:mm */
  endTime?: string;
  /** Fallback duration in minutes if endTime is not explicitly provided */
  durationMinutes?: number;
}

export interface SpecialRecessSettings {
  enabled: boolean;
  groups: SpecialRecessGroup[];
}

export interface SpecialActivityItem {
  id: string;
  /** Full activity name e.g. "Bacaan Yasin" / "Solat Zohor" */
  name: string;
  /** Short code displayed inside timetable cells e.g. "BY" / "SZ" */
  shortCode: string;
  /** Participating class IDs selected via checkbox */
  classIds: string[];
  /** Day indices (0..4). Empty array means all school days */
  dayIndices: number[];
  /** 0-based slot index in the class's track template */
  slotIndex: number;
  /** Optional explicit start time HH:mm */
  startTime?: string;
  /** Optional explicit end time HH:mm */
  endTime?: string;
  /** Fallback duration in minutes if endTime not explicitly provided */
  durationMinutes?: number;
  /** Optional involved teacher IDs (reflected in Teacher Timetable) */
  teacherIds?: string[];
  /** Multiple teacher handling: 'co_teaching' (all together) or 'agihan' (rotated) */
  teacherMode?: 'co_teaching' | 'agihan';
}

export interface SpecialActivitySettings {
  enabled: boolean;
  items: SpecialActivityItem[];
}

export interface SchoolSettings {
  schoolName: string;
  schoolLevel: SchoolLevel;
  dayPattern: DayPattern;
  startTime: string; // HH:mm e.g. "07:30"
  periodDurationMinutes: number;
  periodsPerDay: number;
  recessAfterPeriod: number;
  recessDurationMinutes: number;
  /** Separate customizable slot structure for KP27 vs KSSR/KSSM */
  kp27Slots: DailySlotTemplate[];
  kssrKssmSlots: DailySlotTemplate[];
  /** Per-day active slot limit (dayIndex 0..4 -> count of slots, e.g. early dismissal on Friday) */
  kp27MaxSlotsByDay: Record<number, number>;
  kssrKssmMaxSlotsByDay: Record<number, number>;
  /** Custom class/group-based recess sessions (supports 2 or 3 staggered recess times) */
  specialRecess?: SpecialRecessSettings;
  /** Manual special activities with custom slot time, classes, days, and optional teachers */
  specialActivities?: SpecialActivitySettings;
  /** Uploaded school logo (PNG/JPEG data URL) saved in localStorage and embedded in generated PDFs */
  schoolLogoDataUrl?: string;
  /** Default effective date shown on printed PDFs (editable in PDF preview) */
  effectiveDate?: string;
  /** School year displayed on PDF header e.g. 2026 */
  schoolYear?: string;
  /** UI visual theme mode */
  themeMode?: ThemeMode;
  /** Saved e-Relief distribution strategy and daily constraints */
  reliefStrategy?: ReliefStrategySettings;
}

export interface Teacher {
  id: string;
  name: string;
  code: string;
  maxPeriodsPerWeek: number;
  avatarColor: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  levelNumber: number; // 1-6 (Tahun 1-6 / Tingkatan 1-6)
  levelType?: 'Tahun' | 'Tingkatan';
  defaultCurriculum: CurriculumType;
  classTeacherId?: string;
  classTeacherName?: string;
  isScheduleLocked?: boolean;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  color: string;
  iconKey: SubjectIconKey;
  curriculumTag?: 'KP27' | 'KSSR_KSSM';
}

export interface TeacherAssignment {
  teacherId: string;
  periodsPerWeek: number;
}

export interface SubjectMapping {
  id: string;
  subjectId: string;
  classId: string;
  curriculum: CurriculumType;
  teacherAssignments: TeacherAssignment[];
  /** 'co_teaching' = teachers enter together; 'agihan' = split/rotated across different slots/days */
  multiTeacherMode?: 'co_teaching' | 'agihan';
  preferDoublePeriod: boolean;
  /** Preferred consecutive block length (1, 2, or 3 periods) */
  preferredBlockSize?: 1 | 2 | 3;
  /** Merge two subjects simultaneously in the same slot (e.g. PI / PM or BA / BIban) */
  isMergedSubject?: boolean;
  mergedSubjectId?: string;
  mergedTeacherAssignments?: TeacherAssignment[];
}

export interface TimetableSlot {
  id: string;
  classId: string;
  dayIndex: number; // 0..4
  periodIndex: number; // 0-based index into track's DailySlotTemplate[]
  mappingId: string;
  subjectId: string; // empty string if perhimpunan / pembentukan_karakter without subject
  teacherIds: string[]; // all teachers in slot (primary + merged)
  primaryTeacherIds?: string[]; // teachers for primary subjectId when merged
  mergedSubjectId?: string; // second subject when slot represents merged subjects
  mergedTeacherIds?: string[]; // teachers for mergedSubjectId
  curriculum: CurriculumType;
  isCoTeaching: boolean;
  locked?: boolean;
  slotKind?: SlotKind; // defaults to 'pdp'
  customLabel?: string; // e.g., 'Perhimpunan Rasmi', 'Pembentukan Karakter', or abbreviation for 'lain_lain'
  customActivityName?: string; // full activity name when slotKind === 'lain_lain'
}

export interface ClashInfo {
  slotId: string;
  teacherId: string;
  teacherName: string;
  dayIndex: number;
  periodIndex: number;
  conflictingClassIds: string[];
  conflictingClassNames: string[];
  message: string;
}

export interface UnplacedMappingInfo {
  mappingId: string;
  className: string;
  subjectName: string;
  teacherNames: string[];
  curriculum: CurriculumType;
  remainingPeriods: number;
  reason: string;
}

export interface GenerationReport {
  placedPeriods: number;
  requestedPeriods: number;
  lockedPreservedCount: number;
  unplacedItems: UnplacedMappingInfo[];
  curriculumBreakdown: Record<
    CurriculumType,
    {
      classes: number;
      mappings: number;
      periods: number;
      coTeachingMappings: number;
    }
  >;
  generatedAt: string;
}

export interface AbsentTeacherEntry {
  reason: string;
}

export interface DailyAttendanceRecord {
  date: string; // YYYY-MM-DD
  dayIndexOverride?: number;
  absentTeachers: Record<string, AbsentTeacherEntry>;
}

export interface ReliefAssignment {
  id: string;
  date: string; // YYYY-MM-DD
  dayIndex: number;
  slotId: string;
  classId: string;
  periodIndex: number;
  timeLabel: string;
  curriculum: CurriculumType;
  subjectId: string;
  absentTeacherId: string;
  reliefTeacherId: string | null;
  note?: string;
}

export interface AppState {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  timetable: TimetableSlot[];
  lastReport: GenerationReport | null;
  attendanceByDate: Record<string, DailyAttendanceRecord>;
  reliefByDate: Record<string, ReliefAssignment[]>;
}
