import React, { useEffect, useState } from 'react';
import {
  DailySlotTemplate,
  DayPattern,
  ScheduleTrack,
  SchoolClass,
  SchoolLevel,
  SchoolSettings,
  SlotKind,
  SpecialActivityItem,
  SpecialActivitySettings,
  SpecialRecessGroup,
  SpecialRecessSettings,
  Subject,
  SubjectMapping,
  Teacher,
  ThemeMode,
} from '../types/timetable';
import {
  buildDefaultKp27Slots,
  buildDefaultKssrKssmSlots,
  computeTrackPeriodTimes,
  formatMinutesToHHMM,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
  parseTimeToMinutes,
} from '../utils/timeSlots';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  Image as ImageIcon,
  Lock,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';

interface SchoolSettingsPanelProps {
  settings: SchoolSettings;
  subjects: Subject[];
  teachers: Teacher[];
  classes: SchoolClass[];
  mappings: SubjectMapping[];
  onUpdateSettings: (next: SchoolSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetAll: () => void;
  importMessage: string | null;
}

const SlotTimeInput: React.FC<{
  value: string;
  onCommit: (nextHHMM: string) => void;
  ariaLabel: string;
  title?: string;
}> = ({ value, onCommit, ariaLabel, title }) => {
  const [draft, setDraft] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value);
    }
  }, [value, isFocused]);

  return (
    <input
      type="time"
      value={isFocused ? draft : value}
      aria-label={ariaLabel}
      title={title}
      onFocus={() => {
        setDraft(value);
        setIsFocused(true);
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        if (/^\d{2}:\d{2}$/.test(next)) {
          onCommit(next);
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        if (/^\d{2}:\d{2}$/.test(draft) && draft !== value) {
          onCommit(draft);
        } else {
          setDraft(value);
        }
      }}
      className="w-[86px] px-1 py-0.5 text-[11px] font-mono-tabular font-bold border border-slate-300 dark:border-slate-600 rounded bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
    />
  );
};

export const SchoolSettingsPanel: React.FC<SchoolSettingsPanelProps> = ({
  settings,
  subjects,
  teachers,
  classes,
  mappings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetAll,
  importMessage,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [editingLockModal, setEditingLockModal] = useState<{
    track: ScheduleTrack;
    slotIndex: number;
  } | null>(null);

  const [lockDayKey, setLockDayKey] = useState<number>(0); // 0..4 or -1 for all
  const [lockKind, setLockKind] = useState<
    | 'perhimpunan'
    | 'rehat'
    | 'pdp'
    | 'pembentukan_karakter'
    | 'kokurikulum'
    | 'literasi'
    | 'numerasi'
    | 'lain_lain'
  >('perhimpunan');
  const [lockSubjectId, setLockSubjectId] = useState<string>('');
  const [lockTeacherIds, setLockTeacherIds] = useState<string[]>([]);
  const [lockTeacherMode, setLockTeacherMode] = useState<'agihan' | 'co_teaching'>('agihan');
  const [lockClassIds, setLockClassIds] = useState<string[]>([]);
  const [lockCustomName, setLockCustomName] = useState<string>('');
  const [lockCustomShortCode, setLockCustomShortCode] = useState<string>('');
  const [showAllLockTeachers, setShowAllLockTeachers] = useState<boolean>(false);

  const [specialRecessModalOpen, setSpecialRecessModalOpen] = useState(false);
  const [specialRecessDraft, setSpecialRecessDraft] = useState<SpecialRecessSettings>({
    enabled: false,
    groups: [],
  });

  const [specialActivityModalOpen, setSpecialActivityModalOpen] = useState(false);
  const [specialActivityDraft, setSpecialActivityDraft] = useState<SpecialActivitySettings>({
    enabled: false,
    items: [],
  });

  const [logoError, setLogoError] = useState<string | null>(null);

  const days = getDayNames(settings.dayPattern);
  const kp27Times = computeTrackPeriodTimes(settings, 'KP27');
  const kssrTimes = computeTrackPeriodTimes(settings, 'KSSR_KSSM');

  const validSubjects = subjects.filter((s) => s.name.trim() !== '');
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const themeMode: ThemeMode = settings.themeMode ?? 'light';
  const secondaryTrackName = settings.schoolLevel === 'rendah' ? 'KSSR' : 'KSSM';

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setLogoError('Fail logo gagal dibaca.');
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const maxSize = 240;
        const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onUpdateSettings({ ...settings, schoolLogoDataUrl: result });
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const pngDataUrl = canvas.toDataURL('image/png');
        onUpdateSettings({ ...settings, schoolLogoDataUrl: pngDataUrl });
      };
      img.onerror = () => {
        setLogoError('Sila muat naik fail imej sah (PNG, JPG, WEBP atau SVG).');
      };
      img.src = result;
    };
    reader.onerror = () => {
      setLogoError('Fail logo gagal dibaca.');
    };
    reader.readAsDataURL(file);
  };

  const handleSchoolLevelChange = (level: SchoolLevel) => {
    onUpdateSettings({
      ...settings,
      schoolLevel: level,
      periodDurationMinutes:
        level === 'rendah' && settings.periodDurationMinutes === 35
          ? 30
          : level === 'menengah' && settings.periodDurationMinutes === 30
          ? 35
          : settings.periodDurationMinutes,
    });
  };

  const updateTrackSlots = (
    track: ScheduleTrack,
    updater: (slots: DailySlotTemplate[]) => DailySlotTemplate[]
  ) => {
    if (track === 'KP27') {
      const next = updater(settings.kp27Slots).map((s, idx) => ({
        ...s,
        slotNumber: idx + 1,
      }));
      onUpdateSettings({ ...settings, kp27Slots: next });
    } else {
      const next = updater(settings.kssrKssmSlots).map((s, idx) => ({
        ...s,
        slotNumber: idx + 1,
      }));
      onUpdateSettings({ ...settings, kssrKssmSlots: next });
    }
  };

  const handleSlotDurationChange = (
    track: ScheduleTrack,
    slotIndex: number,
    minutes: number
  ) => {
    const safeMin = Math.max(5, Math.min(240, minutes || 5));
    updateTrackSlots(track, (slots) =>
      slots.map((s, i) =>
        i === slotIndex ? { ...s, durationMinutes: safeMin } : s
      )
    );
  };

  const handleSlotStartTimeChange = (
    track: ScheduleTrack,
    slotIndex: number,
    newStartHHMM: string
  ) => {
    if (!/^\d{2}:\d{2}$/.test(newStartHHMM)) return;
    const trackTimes = track === 'KP27' ? kp27Times : kssrTimes;
    const autoBaseline =
      slotIndex === 0
        ? settings.startTime
        : trackTimes[slotIndex - 1]?.end ?? settings.startTime;

    updateTrackSlots(track, (slots) =>
      slots.map((s, i) => {
        if (i === slotIndex) {
          return {
            ...s,
            customStartTime:
              newStartHHMM === autoBaseline ? undefined : newStartHHMM,
          };
        }
        return s;
      })
    );
  };

  const handleSlotEndTimeChange = (
    track: ScheduleTrack,
    slotIndex: number,
    newEndHHMM: string
  ) => {
    if (!/^\d{2}:\d{2}$/.test(newEndHHMM)) return;
    const trackTimes = track === 'KP27' ? kp27Times : kssrTimes;
    const currentSlot = trackTimes[slotIndex];
    if (!currentSlot) return;
    const newEndMin = parseTimeToMinutes(newEndHHMM);
    const diff = newEndMin - currentSlot.startMinutes;
    if (diff < 5 || diff > 240) return;

    updateTrackSlots(track, (slots) =>
      slots.map((s, i) =>
        i === slotIndex ? { ...s, durationMinutes: diff } : s
      )
    );
  };

  const handleResetSlotAutoStart = (
    track: ScheduleTrack,
    slotIndex: number
  ) => {
    updateTrackSlots(track, (slots) =>
      slots.map((s, i) =>
        i === slotIndex ? { ...s, customStartTime: undefined } : s
      )
    );
  };

  const handleSlotKindChange = (
    track: ScheduleTrack,
    slotIndex: number,
    kind: SlotKind
  ) => {
    const defaultLabel =
      kind === 'rehat'
        ? 'REHAT'
        : kind === 'perhimpunan'
        ? 'PER'
        : kind === 'pembentukan_karakter'
        ? 'Pembentukan Karakter'
        : kind === 'kokurikulum'
        ? 'Kokurikulum'
        : kind === 'literasi'
        ? 'Literasi'
        : kind === 'numerasi'
        ? 'Numerasi'
        : kind === 'lain_lain'
        ? 'Lain-lain'
        : 'PdP';
    const defaultKokoDay = getDefaultKokurikulumDayIndex(settings.dayPattern);

    updateTrackSlots(track, (slots) =>
      slots.map((s, i) => {
        if (i !== slotIndex) return s;
        const currentLocks = { ...(s.lockedSubjectByDay ?? {}) };

        if (kind === 'rehat') {
          return {
            ...s,
            kind,
            label: defaultLabel,
            defaultTeacherIds: [],
            defaultTeacherMode: undefined,
            lockedSubjectByDay: s.lockedSubjectByDay,
          };
        }

        if (kind === 'perhimpunan') {
          const hasPh = Object.values(currentLocks).some(
            (r) => r.kind === 'perhimpunan'
          );
          if (!hasPh && !currentLocks[0]) {
            currentLocks[0] = { kind: 'perhimpunan' };
          }
          return {
            ...s,
            kind,
            label: defaultLabel,
            lockedSubjectByDay: currentLocks,
          };
        }

        if (kind === 'kokurikulum') {
          const hasKoko = Object.values(currentLocks).some(
            (r) => r.kind === 'kokurikulum'
          );
          if (!hasKoko && !currentLocks[defaultKokoDay]) {
            currentLocks[defaultKokoDay] = {
              kind: 'kokurikulum',
              teacherIds: [],
              classIds: s.defaultClassIds,
            };
          }
          return {
            ...s,
            kind,
            label: defaultLabel,
            defaultTeacherIds: [],
            defaultTeacherMode: undefined,
            lockedSubjectByDay: currentLocks,
          };
        }

        if (kind === 'lain_lain') {
          const nextShort = s.customShortCode?.trim() || '';
          const nextName = s.customName?.trim() || '';
          return {
            ...s,
            kind,
            label: nextShort || nextName || defaultLabel,
          };
        }

        if (kind === 'pdp') {
          for (const [k, v] of Object.entries(currentLocks)) {
            if (v.kind === s.kind) {
              delete currentLocks[Number(k)];
            }
          }
          return {
            ...s,
            kind,
            label: defaultLabel,
            lockedSubjectByDay: currentLocks,
          };
        }

        return { ...s, kind, label: defaultLabel };
      })
    );
  };

  const handleLainLainFieldChange = (
    track: ScheduleTrack,
    slotIndex: number,
    field: 'customName' | 'customShortCode',
    value: string
  ) => {
    updateTrackSlots(track, (slots) =>
      slots.map((s, i) => {
        if (i !== slotIndex) return s;
        const nextName = field === 'customName' ? value : s.customName ?? '';
        const nextShort =
          field === 'customShortCode' ? value : s.customShortCode ?? '';
        return {
          ...s,
          customName: nextName,
          customShortCode: nextShort,
          label: nextShort.trim() || nextName.trim() || 'Lain-lain',
        };
      })
    );
  };

  const handleAddSlot = (track: ScheduleTrack) => {
    updateTrackSlots(track, (slots) => [
      ...slots,
      {
        id: `${track.toLowerCase()}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        slotNumber: slots.length + 1,
        durationMinutes: settings.periodDurationMinutes || 30,
        kind: 'pdp',
        label: 'PdP',
      },
    ]);
  };

  const handleDeleteSlot = (track: ScheduleTrack, slotIndex: number) => {
    updateTrackSlots(track, (slots) =>
      slots.length <= 1 ? slots : slots.filter((_, i) => i !== slotIndex)
    );
  };

  const getTrackSubjects = (track: ScheduleTrack): Subject[] => {
    const filtered = validSubjects.filter((s) => {
      if (!s.curriculumTag) return true;
      return track === 'KP27'
        ? s.curriculumTag === 'KP27'
        : s.curriculumTag === 'KSSR_KSSM';
    });
    return filtered.length > 0 ? filtered : validSubjects;
  };

  const getDefaultSubjectIdForKind = (
    kind:
      | 'perhimpunan'
      | 'rehat'
      | 'pdp'
      | 'pembentukan_karakter'
      | 'kokurikulum'
      | 'literasi'
      | 'numerasi'
      | 'lain_lain',
    trackSubjects: Subject[]
  ): string => {
    if (kind === 'rehat' || kind === 'perhimpunan') return '';
    if (kind === 'pembentukan_karakter') {
      return (
        trackSubjects.find((s) =>
          s.name.toLowerCase().includes('pembentukan karakter')
        )?.id ?? ''
      );
    }
    if (kind === 'literasi') {
      return (
        trackSubjects.find(
          (s) =>
            s.code.trim().toUpperCase() === 'LIT' ||
            s.name.toLowerCase().includes('literasi')
        )?.id ?? ''
      );
    }
    if (kind === 'numerasi') {
      return (
        trackSubjects.find(
          (s) =>
            s.code.trim().toUpperCase() === 'NUM' ||
            s.name.toLowerCase().includes('numerasi')
        )?.id ?? ''
      );
    }
    if (kind === 'kokurikulum') {
      return (
        trackSubjects.find(
          (s) =>
            s.code.trim().toUpperCase() === 'KOKO' ||
            s.name.toLowerCase().includes('kokurikulum')
        )?.id ?? ''
      );
    }
    return trackSubjects[0]?.id ?? '';
  };

  const getMappedTeacherIdsForSubject = (subjectId: string): string[] => {
    if (!subjectId) return [];
    const seen = new Set<string>();
    for (const m of mappings) {
      if (m.subjectId === subjectId) {
        for (const ta of m.teacherAssignments) {
          if (ta.teacherId && ta.periodsPerWeek > 0) {
            seen.add(ta.teacherId);
          }
        }
      }
      if (m.isMergedSubject && m.mergedSubjectId === subjectId) {
        for (const ta of m.mergedTeacherAssignments ?? []) {
          if (ta.teacherId && ta.periodsPerWeek > 0) {
            seen.add(ta.teacherId);
          }
        }
      }
    }
    return Array.from(seen);
  };

  const openLockModal = (
    track: ScheduleTrack,
    slotIndex: number,
    preferredKind?:
      | 'perhimpunan'
      | 'rehat'
      | 'pdp'
      | 'pembentukan_karakter'
      | 'kokurikulum'
      | 'literasi'
      | 'numerasi'
      | 'lain_lain',
    preferredDayKey?: number
  ) => {
    const source =
      track === 'KP27' ? settings.kp27Slots : settings.kssrKssmSlots;
    const slot = source[slotIndex];
    const fallbackKind =
      preferredKind ??
      (slot?.kind === 'kokurikulum'
        ? 'kokurikulum'
        : slot?.kind === 'rehat'
        ? 'rehat'
        : slot?.kind === 'pembentukan_karakter'
        ? 'pembentukan_karakter'
        : slot?.kind === 'literasi'
        ? 'literasi'
        : slot?.kind === 'numerasi'
        ? 'numerasi'
        : slot?.kind === 'lain_lain'
        ? 'lain_lain'
        : 'perhimpunan');

    const matchingLockEntry = slot?.lockedSubjectByDay
      ? Object.entries(slot.lockedSubjectByDay).find(
          ([, r]) => r.kind === fallbackKind
        )
      : undefined;

    const defaultKokoDay = getDefaultKokurikulumDayIndex(settings.dayPattern);
    const firstDayKey =
      typeof preferredDayKey === 'number'
        ? preferredDayKey
        : matchingLockEntry
        ? Number(matchingLockEntry[0])
        : slot?.lockedSubjectByDay &&
          Object.keys(slot.lockedSubjectByDay).length > 0
        ? Number(Object.keys(slot.lockedSubjectByDay)[0])
        : fallbackKind === 'perhimpunan'
        ? 0
        : fallbackKind === 'kokurikulum'
        ? defaultKokoDay
        : -1;
    const safeDayKey = Number.isNaN(firstDayKey) ? 0 : firstDayKey;
    const existing = slot?.lockedSubjectByDay?.[safeDayKey];
    const resolvedKind = existing?.kind ?? fallbackKind;
    const trackSubjects = getTrackSubjects(track);

    setEditingLockModal({ track, slotIndex });
    setLockDayKey(safeDayKey);
    setLockKind(resolvedKind);
    setLockSubjectId(
      existing?.subjectId ?? getDefaultSubjectIdForKind(resolvedKind, trackSubjects)
    );
    setLockTeacherIds(
      resolvedKind === 'kokurikulum'
        ? []
        : existing?.teacherIds ?? slot?.defaultTeacherIds ?? []
    );
    setLockTeacherMode(
      existing?.teacherMode ??
        slot?.defaultTeacherMode ??
        (resolvedKind === 'pembentukan_karakter' ||
        resolvedKind === 'literasi' ||
        resolvedKind === 'numerasi'
          ? 'agihan'
          : 'co_teaching')
    );
    setLockClassIds(existing?.classIds ?? slot?.defaultClassIds ?? []);
    setLockCustomName(existing?.customName ?? slot?.customName ?? '');
    setLockCustomShortCode(
      existing?.customShortCode ?? slot?.customShortCode ?? ''
    );
    setShowAllLockTeachers(false);
  };

  const handleMaxSlotsForDayChange = (
    track: ScheduleTrack,
    dayIndex: number,
    slotCount: number
  ) => {
    const maxPossible =
      track === 'KP27'
        ? settings.kp27Slots.length
        : settings.kssrKssmSlots.length;
    const clamped = Math.min(maxPossible, Math.max(1, slotCount));
    if (track === 'KP27') {
      onUpdateSettings({
        ...settings,
        kp27MaxSlotsByDay: {
          ...settings.kp27MaxSlotsByDay,
          [dayIndex]: clamped,
        },
      });
    } else {
      onUpdateSettings({
        ...settings,
        kssrKssmMaxSlotsByDay: {
          ...settings.kssrKssmMaxSlotsByDay,
          [dayIndex]: clamped,
        },
      });
    }
  };

  const saveLockRule = () => {
    if (!editingLockModal) return;
    const { track, slotIndex } = editingLockModal;
    updateTrackSlots(track, (slots) =>
      slots.map((s, idx) => {
        if (idx !== slotIndex) return s;
        const currentMap = { ...(s.lockedSubjectByDay ?? {}) };
        if (
          lockDayKey >= 0 &&
          (lockKind === 'perhimpunan' ||
            lockKind === 'rehat' ||
            lockKind === 'kokurikulum') &&
          currentMap[-1]?.kind === lockKind
        ) {
          delete currentMap[-1];
        }

        const effectiveTeachers =
          lockKind === 'pdp' ||
          lockKind === 'pembentukan_karakter' ||
          lockKind === 'literasi' ||
          lockKind === 'numerasi' ||
          lockKind === 'lain_lain'
            ? lockTeacherIds
            : [];

        const trimmedCustomName = lockCustomName.trim();
        const trimmedCustomShort = lockCustomShortCode.trim();

        currentMap[lockDayKey] = {
          kind: lockKind,
          subjectId:
            lockKind === 'pdp' ||
            lockKind === 'pembentukan_karakter' ||
            lockKind === 'kokurikulum' ||
            lockKind === 'literasi' ||
            lockKind === 'numerasi'
              ? lockSubjectId || undefined
              : undefined,
          teacherIds: effectiveTeachers,
          teacherMode:
            (lockKind === 'pembentukan_karakter' ||
              lockKind === 'literasi' ||
              lockKind === 'numerasi' ||
              lockKind === 'lain_lain') &&
            effectiveTeachers.length >= 2
              ? lockTeacherMode
              : undefined,
          classIds:
            lockKind === 'kokurikulum' && lockClassIds.length > 0
              ? lockClassIds
              : undefined,
          ...(lockKind === 'lain_lain'
            ? {
                customName: trimmedCustomName || undefined,
                customShortCode: trimmedCustomShort || undefined,
              }
            : {}),
        };
        const syncDefaultTeachers =
          (lockDayKey === -1 &&
            (s.kind === lockKind ||
              (s.kind === 'pembentukan_karakter' &&
                lockKind === 'pembentukan_karakter') ||
              (s.kind === 'literasi' && lockKind === 'literasi') ||
              (s.kind === 'numerasi' && lockKind === 'numerasi') ||
              (s.kind === 'lain_lain' && lockKind === 'lain_lain'))) ||
          (s.kind === 'pembentukan_karakter' &&
            lockKind === 'pembentukan_karakter') ||
          (s.kind === 'literasi' && lockKind === 'literasi') ||
          (s.kind === 'numerasi' && lockKind === 'numerasi') ||
          (s.kind === 'lain_lain' && lockKind === 'lain_lain');
        return {
          ...s,
          lockedSubjectByDay: currentMap,
          ...(s.kind === 'lain_lain' &&
          lockKind === 'lain_lain' &&
          lockDayKey === -1
            ? {
                customName: trimmedCustomName || s.customName,
                customShortCode: trimmedCustomShort || s.customShortCode,
                label:
                  trimmedCustomShort ||
                  trimmedCustomName ||
                  s.label ||
                  'Lain-lain',
              }
            : {}),
          defaultTeacherIds:
            lockKind === 'kokurikulum'
              ? []
              : syncDefaultTeachers
              ? effectiveTeachers
              : s.defaultTeacherIds,
          defaultTeacherMode:
            lockKind === 'kokurikulum'
              ? undefined
              : syncDefaultTeachers
              ? lockTeacherMode
              : s.defaultTeacherMode,
          defaultClassIds:
            s.kind === 'kokurikulum' && lockKind === 'kokurikulum'
              ? lockClassIds.length > 0
                ? lockClassIds
                : undefined
              : s.defaultClassIds,
        };
      })
    );
  };

  const removeLockRule = (
    track: ScheduleTrack,
    slotIndex: number,
    dayKey: number
  ) => {
    updateTrackSlots(track, (slots) =>
      slots.map((s, idx) => {
        if (idx !== slotIndex || !s.lockedSubjectByDay) return s;
        const nextMap = { ...s.lockedSubjectByDay };
        delete nextMap[dayKey];
        return { ...s, lockedSubjectByDay: nextMap };
      })
    );
  };

  const renderTrackBuilder = (
    track: ScheduleTrack,
    title: string,
    badgeColor: string,
    headerBg: string,
    times: ReturnType<typeof computeTrackPeriodTimes>
  ) => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`px-2.5 py-0.5 rounded-md text-xs font-bold text-white ${badgeColor}`}
          >
            {track === 'KP27' ? 'KP27' : secondaryTrackName}
          </span>
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            ({times.length} slot · tamat {times[times.length - 1]?.end ?? '-'})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateTrackSlots(track, () =>
                track === 'KP27'
                  ? buildDefaultKp27Slots()
                  : buildDefaultKssrKssmSlots(
                      settings.periodDurationMinutes,
                      settings.periodsPerDay,
                      settings.recessAfterPeriod,
                      settings.recessDurationMinutes
                    )
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <RotateCcw className="w-3 h-3" />
            Set Lalai
          </button>
          <button
            type="button"
            onClick={() => handleAddSlot(track)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Slot
          </button>
        </div>
      </div>

      {/* Per-Day Slot Limit Bar */}
      <div className="px-4 py-2.5 bg-slate-50/60 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
          Jumlah Slot Mengikut Hari:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {days.map((dayName, dIdx) => {
            const currentCount = getMaxSlotsForDay(settings, track, dIdx);
            const isEarly = currentCount < times.length;
            const endAt = times[currentCount - 1]?.end ?? '-';
            return (
              <div
                key={dayName}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                  isEarly
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="font-semibold">{dayName}:</span>
                <select
                  value={currentCount}
                  onChange={(e) =>
                    handleMaxSlotsForDayChange(
                      track,
                      dIdx,
                      Number(e.target.value)
                    )
                  }
                  aria-label={`Jumlah slot hari ${dayName}`}
                  className="font-mono-tabular font-semibold bg-transparent focus:outline-none cursor-pointer"
                >
                  {times.map((_, n) => (
                    <option key={n + 1} value={n + 1}>
                      {n + 1} slot ({times[n]?.end})
                    </option>
                  ))}
                </select>
                {isEarly && (
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    · Awal ({endAt})
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Horizontal slot grid */}
      <div className="p-4 overflow-x-auto">
        <div className="inline-flex items-stretch gap-2 min-w-full">
          {times.map((pt, idx) => {
            const lockEntries = Object.entries(pt.lockedSubjectByDay ?? {});
            const isRehat = pt.kind === 'rehat';
            const isPK = pt.kind === 'pembentukan_karakter';
            const isKoko = pt.kind === 'kokurikulum';
            const isLit = pt.kind === 'literasi';
            const isNum = pt.kind === 'numerasi';
            const isPerhimpunan = pt.kind === 'perhimpunan';
            const isLain = pt.kind === 'lain_lain';

            return (
              <div
                key={pt.id}
                className={`w-40 shrink-0 rounded-xl border overflow-hidden flex flex-col ${
                  isRehat
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/30'
                    : isPK
                    ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/30'
                    : isLit
                    ? 'border-sky-300 dark:border-sky-700 bg-sky-50/50 dark:bg-sky-950/30'
                    : isNum
                    ? 'border-violet-300 dark:border-violet-700 bg-violet-50/50 dark:bg-violet-950/30'
                    : isKoko
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/30'
                    : isPerhimpunan
                    ? 'border-teal-300 dark:border-teal-700 bg-teal-50/50 dark:bg-teal-950/30'
                    : isLain
                    ? 'border-cyan-300 dark:border-cyan-700 bg-cyan-50/50 dark:bg-cyan-950/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/40'
                }`}
              >
                {/* Top Slot Number Bar */}
                <div
                  className={`px-2.5 py-1.5 text-white flex items-center justify-between text-xs font-bold ${
                    isRehat
                      ? 'bg-amber-500'
                      : isPK
                      ? 'bg-indigo-600'
                      : isLit
                      ? 'bg-sky-600'
                      : isNum
                      ? 'bg-violet-600'
                      : isKoko
                      ? 'bg-emerald-600'
                      : isPerhimpunan
                      ? 'bg-teal-600'
                      : isLain
                      ? 'bg-cyan-600'
                      : headerBg
                  }`}
                >
                  <span className="font-mono-tabular">Slot {pt.periodNumber}</span>
                  {times.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(track, idx)}
                      className="opacity-80 hover:opacity-100 p-0.5 rounded"
                      title="Buang slot ini"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Editable Clock Range & Duration */}
                <div className="px-2 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Mula
                    </span>
                    <div className="flex items-center gap-1">
                      {pt.hasCustomStart && (
                        <button
                          type="button"
                          onClick={() => handleResetSlotAutoStart(track, idx)}
                          className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          title="Sambung semula ikut masa akhir slot sebelumnya"
                        >
                          Auto
                        </button>
                      )}
                      <SlotTimeInput
                        value={pt.start}
                        onCommit={(val) =>
                          handleSlotStartTimeChange(track, idx, val)
                        }
                        ariaLabel={`Masa mula slot ${pt.periodNumber}`}
                        title="Ubah masa mula slot ini"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Tamat
                    </span>
                    <SlotTimeInput
                      value={pt.end}
                      onCommit={(val) =>
                        handleSlotEndTimeChange(track, idx, val)
                      }
                      ariaLabel={`Masa tamat slot ${pt.periodNumber}`}
                      title="Ubah masa tamat slot ini (tempoh dan slot selepasnya akan berubah automatik)"
                    />
                  </div>
                  <div className="pt-0.5 flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Tempoh
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={5}
                        max={240}
                        step={5}
                        value={pt.durationMinutes}
                        onChange={(e) =>
                          handleSlotDurationChange(
                            track,
                            idx,
                            Number(e.target.value)
                          )
                        }
                        aria-label={`Tempoh slot ${pt.periodNumber}`}
                        className="w-14 px-1.5 py-0.5 text-center text-xs font-mono-tabular font-semibold border border-slate-300 dark:border-slate-600 rounded bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        min
                      </span>
                    </div>
                  </div>
                </div>

                {/* Editable Slot Kind + Lock Controls */}
                <div className="p-2 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <select
                      value={pt.kind}
                      onChange={(e) =>
                        handleSlotKindChange(
                          track,
                          idx,
                          e.target.value as SlotKind
                        )
                      }
                      className="w-full px-2 py-1 text-[11px] font-semibold border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="pdp">PdP</option>
                      <option value="rehat">REHAT</option>
                      <option value="pembentukan_karakter">
                        Pembentukan Karakter
                      </option>
                      <option value="literasi">Literasi</option>
                      <option value="numerasi">Numerasi</option>
                      <option value="kokurikulum">Kokurikulum</option>
                      <option value="perhimpunan">Perhimpunan (PER)</option>
                      <option value="lain_lain">Lain-lain</option>
                    </select>
                  </div>

                  {/* Custom activity inputs when Lain-lain is selected */}
                  {isLain && (
                    <div className="space-y-1.5 bg-white/90 dark:bg-slate-900/90 border border-cyan-200 dark:border-cyan-800 rounded-md p-1.5">
                      <div>
                        <label className="block text-[9.5px] font-bold text-cyan-900 dark:text-cyan-200 mb-0.5">
                          Nama Aktiviti
                        </label>
                        <input
                          type="text"
                          value={pt.customName ?? ''}
                          onChange={(e) =>
                            handleLainLainFieldChange(
                              track,
                              idx,
                              'customName',
                              e.target.value
                            )
                          }
                          placeholder="cth: Solat Zohor"
                          className="w-full px-1.5 py-1 text-[10.5px] border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-bold text-cyan-900 dark:text-cyan-200 mb-0.5">
                          Singkatan
                        </label>
                        <input
                          type="text"
                          maxLength={14}
                          value={pt.customShortCode ?? ''}
                          onChange={(e) =>
                            handleLainLainFieldChange(
                              track,
                              idx,
                              'customShortCode',
                              e.target.value
                            )
                          }
                          placeholder="cth: SZ"
                          className="w-full px-1.5 py-1 text-[10.5px] font-mono-tabular font-bold border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-600"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => openLockModal(track, idx, 'lain_lain')}
                        className="w-full px-1.5 py-1 text-[10px] font-semibold text-cyan-800 dark:text-cyan-200 bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 border border-cyan-200 dark:border-cyan-700 rounded text-left truncate"
                      >
                        {(pt.defaultTeacherIds?.length ?? 0) > 0
                          ? `${pt.defaultTeacherIds!.length} Guru Ditag`
                          : '+ Tag Guru (Pilihan)'}
                      </button>
                    </div>
                  )}

                  {/* Teacher tagging ONLY for Pembentukan Karakter, Literasi, Numerasi (NOT Kokurikulum) */}
                  {(isPK || isLit || isNum) && (() => {
                    const teacherMap = new Map(teachers.map((t) => [t.id, t]));
                    const taggedIds = pt.defaultTeacherIds ?? [];
                    const taggedCodes = taggedIds
                      .map((id) => teacherMap.get(id)?.code)
                      .filter(Boolean);
                    const effMode =
                      pt.defaultTeacherMode ??
                      (taggedIds.length >= 2 ? 'agihan' : 'co_teaching');
                    const tagKind = isPK
                      ? 'pembentukan_karakter'
                      : isLit
                      ? 'literasi'
                      : 'numerasi';
                    const tagTitle = isPK
                      ? 'Tagging Guru PK:'
                      : isLit
                      ? 'Tagging Guru Literasi:'
                      : 'Tagging Guru Numerasi:';
                    return (
                      <div className="space-y-1.5">
                        <div>
                          <div
                            className={`text-[10px] font-semibold mb-1 ${
                              isPK
                                ? 'text-indigo-800 dark:text-indigo-300'
                                : isLit
                                ? 'text-sky-800 dark:text-sky-300'
                                : 'text-violet-800 dark:text-violet-300'
                            }`}
                          >
                            {tagTitle}
                          </div>
                          <button
                            type="button"
                            onClick={() => openLockModal(track, idx, tagKind)}
                            className={`w-full px-2 py-1.5 text-[10px] font-semibold border rounded-md text-left transition-colors ${
                              isPK
                                ? 'border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 hover:bg-indigo-50 text-indigo-900 dark:text-indigo-200'
                                : isLit
                                ? 'border-sky-200 dark:border-sky-700 bg-white dark:bg-slate-900 hover:bg-sky-50 text-sky-900 dark:text-sky-200'
                                : 'border-violet-200 dark:border-violet-700 bg-white dark:bg-slate-900 hover:bg-violet-50 text-violet-900 dark:text-violet-200'
                            }`}
                          >
                            {taggedIds.length === 0 ? (
                              <span className="text-slate-600 dark:text-slate-300">
                                + Tag Guru ({isLit ? 'Literasi' : isNum ? 'Numerasi' : 'PK'})
                              </span>
                            ) : taggedIds.length === 1 ? (
                              <span className="font-mono-tabular">
                                1 Guru: {taggedCodes[0] || 'Guru'}
                              </span>
                            ) : (
                              <div>
                                <div className="font-bold">
                                  {taggedIds.length} Guru (
                                  {effMode === 'agihan' ? 'Agihan' : 'Serentak'})
                                </div>
                                <div className="text-[9px] font-mono-tabular opacity-80 truncate">
                                  {taggedCodes.join(', ')}
                                </div>
                              </div>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Kokurikulum: only choose involved classes (no teacher tagging needed) */}
                  {isKoko && (
                    <button
                      type="button"
                      onClick={() =>
                        openLockModal(track, idx, 'kokurikulum')
                      }
                      className="w-full px-1.5 py-1.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-100/70 dark:bg-emerald-950/60 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-700 rounded text-center"
                    >
                      {pt.defaultClassIds && pt.defaultClassIds.length > 0
                        ? `${pt.defaultClassIds.length} Kelas Terlibat`
                        : 'Pilih Kelas Terlibat'}
                    </button>
                  )}

                  {/* Display any day-specific locked subjects/perhimpunan */}
                  {lockEntries.length > 0 && (
                    <div className="space-y-1">
                      {lockEntries.map(([dKeyStr, rule]) => {
                        const dKey = Number(dKeyStr);
                        const dayLabel =
                          dKey === -1 ? 'Semua' : days[dKey]?.slice(0, 3) ?? `H${dKey + 1}`;
                        const subj = rule.subjectId
                          ? subjectMap.get(rule.subjectId)
                          : undefined;
                        const kokoClassCount =
                          rule.kind === 'kokurikulum' &&
                          rule.classIds &&
                          rule.classIds.length > 0
                            ? ` (${rule.classIds.length} kls)`
                            : '';
                        return (
                          <div
                            key={dKeyStr}
                            className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px]"
                          >
                            <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                              {dayLabel}:{' '}
                              {rule.kind === 'perhimpunan'
                                ? 'PER'
                                : rule.kind === 'rehat'
                                ? 'REHAT'
                                : rule.kind === 'pembentukan_karakter'
                                ? 'P. Karakter'
                                : rule.kind === 'literasi'
                                ? 'Literasi'
                                : rule.kind === 'numerasi'
                                ? 'Numerasi'
                                : rule.kind === 'kokurikulum'
                                ? `Kokurikulum${kokoClassCount}`
                                : rule.kind === 'lain_lain'
                                ? rule.customShortCode ||
                                  rule.customName ||
                                  'Lain-lain'
                                : subj?.code || subj?.name || 'Subjek'}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeLockRule(track, idx, dKey)}
                              className="text-slate-400 hover:text-red-600 shrink-0"
                              title="Buang kunci"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => openLockModal(track, idx)}
                    className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    Kunci Hari/Subjek
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const modalSlot = editingLockModal
    ? (editingLockModal.track === 'KP27'
        ? settings.kp27Slots
        : settings.kssrKssmSlots)[editingLockModal.slotIndex]
    : null;

  const modalSubjects = editingLockModal
    ? getTrackSubjects(editingLockModal.track)
    : validSubjects;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="tetapan" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Tetapan Sekolah & Slot Masa
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Konfigurasi tema paparan, jenis sekolah, hari persekolahan dan susunan slot masa harian.
            </p>
          </div>
        </div>
      </div>

      {/* Theme Mode Selector (Cerah / Gelap / Glassmorphism Berkilau) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500 via-fuchsia-500 to-amber-400 text-white flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Mod Paparan Latar
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pilih mod Cerah, Gelap (Dark Mode), atau Glassmorphism Warna-Warni Berkilau.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'light',
                  label: 'Mod Cerah',
                  icon: <Sun className="w-4 h-4" />,
                  activeCls:
                    'bg-blue-50 border-blue-500 text-blue-800 ring-1 ring-blue-500',
                },
                {
                  id: 'dark',
                  label: 'Dark Mode',
                  icon: <Moon className="w-4 h-4" />,
                  activeCls:
                    'bg-slate-800 border-indigo-400 text-white ring-1 ring-indigo-400',
                },
                {
                  id: 'glass',
                  label: 'Glass Berkilau',
                  icon: <Sparkles className="w-4 h-4" />,
                  activeCls:
                    'bg-gradient-to-r from-sky-500 via-fuchsia-500 to-amber-500 border-transparent text-white shadow-sm',
                },
              ] as {
                id: ThemeMode;
                label: string;
                icon: React.ReactNode;
                activeCls: string;
              }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, themeMode: opt.id })
                }
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap ${
                  themeMode === opt.id
                    ? opt.activeCls
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* School Level Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => handleSchoolLevelChange('rendah')}
          className={`flex items-start gap-4 p-4 rounded-xl border text-left transition-colors ${
            settings.schoolLevel === 'rendah'
              ? 'bg-blue-50/70 dark:bg-blue-950/50 border-blue-500 ring-1 ring-blue-500'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center font-display font-bold text-base shrink-0">
            SR
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Sekolah Rendah
              </span>
              {settings.schoolLevel === 'rendah' && (
                <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Menyokong Tahun 1 hingga Tahun 6 dengan paparan terasing KP27 dan KSSR sahaja.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSchoolLevelChange('menengah')}
          className={`flex items-start gap-4 p-4 rounded-xl border text-left transition-colors ${
            settings.schoolLevel === 'menengah'
              ? 'bg-blue-50/70 dark:bg-blue-950/50 border-blue-500 ring-1 ring-blue-500'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <div className="w-10 h-10 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-display font-bold text-base shrink-0">
            SM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Sekolah Menengah
              </span>
              {settings.schoolLevel === 'menengah' && (
                <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Menyokong Tingkatan 1 hingga Tingkatan 6 dan bertukar automatik kepada aliran KSSM.
            </p>
          </div>
        </button>
      </div>

      {/* Basic School Info & School Logo */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Sekolah (untuk cetakan PDF & Excel)
            </label>
            <input
              type="text"
              value={settings.schoolName}
              onChange={(e) =>
                onUpdateSettings({ ...settings, schoolName: e.target.value })
              }
              placeholder="Contoh: SK BAGAN, BATU PAHAT, JOHOR"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Hari Persekolahan (Minggu Sekolah)
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'isnin-jumaat', label: 'Isnin – Jumaat' },
                  { id: 'ahad-khamis', label: 'Ahad – Khamis' },
                ] as { id: DayPattern; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      dayPattern: opt.id,
                    })
                  }
                  className={`py-1.5 px-2.5 text-xs font-semibold rounded-md transition-colors ${
                    settings.dayPattern === opt.id
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Aktif: {days.join(', ')}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Waktu Mula Sesi Harian
            </label>
            <input
              type="time"
              value={settings.startTime}
              onChange={(e) =>
                onUpdateSettings({ ...settings, startTime: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-6 flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
              {settings.schoolLogoDataUrl ? (
                <img
                  src={settings.schoolLogoDataUrl}
                  alt="Logo Sekolah"
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <ImageIcon className="w-7 h-7 text-slate-300 dark:text-slate-600" />
              )}
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Logo Sekolah (disimpan dalam jadual & cetakan PDF)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  {settings.schoolLogoDataUrl ? 'Tukar Logo' : 'Muat Naik Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {settings.schoolLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, schoolLogoDataUrl: '' })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Padam Logo
                  </button>
                )}
              </div>
              {logoError && (
                <p className="text-[11px] text-red-600 dark:text-red-400">
                  {logoError}
                </p>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tahun Persekolahan
            </label>
            <input
              type="text"
              value={settings.schoolYear ?? String(new Date().getFullYear())}
              onChange={(e) =>
                onUpdateSettings({ ...settings, schoolYear: e.target.value })
              }
              placeholder="2026"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tarikh Berkuatkuasa (boleh diubah juga di Preview PDF)
            </label>
            <input
              type="text"
              value={settings.effectiveDate ?? ''}
              onChange={(e) =>
                onUpdateSettings({ ...settings, effectiveDate: e.target.value })
              }
              placeholder="Contoh: ISNIN 8 JUN 2026"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Interactive Slot Builder separated by schoolLevel */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {settings.schoolLevel === 'rendah'
                  ? 'Pratonton & Ubah Suai Susunan Waktu Harian (KP27 & KSSR)'
                  : 'Pratonton & Ubah Suai Susunan Waktu Harian (KSSM)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ubah tempoh masa (minit), jenis slot, atau tagging guru Pembentukan Karakter / Literasi / Numerasi. Perubahan guru akan disegerakkan terus dengan Jadual Kelas dan Jadual Individu Guru.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const existingGroups = settings.specialRecess?.groups ?? [];
                const fallbackGroups: SpecialRecessGroup[] =
                  existingGroups.length >= 2
                    ? existingGroups.map((g) => ({
                        ...g,
                        classIds: [...g.classIds],
                      }))
                    : [
                        existingGroups[0]
                          ? {
                              ...existingGroups[0],
                              classIds: [...existingGroups[0].classIds],
                            }
                          : {
                              id: 'rehat_sesi_1',
                              name: 'Rehat Sesi 1',
                              classIds: [],
                              rehatSlotIndex: 4,
                              startTime: kssrTimes[4]?.start ?? '09:30',
                              endTime: formatMinutesToHHMM(
                                parseTimeToMinutes(kssrTimes[4]?.start ?? '09:30') +
                                  (settings.recessDurationMinutes || 20)
                              ),
                              durationMinutes: settings.recessDurationMinutes || 20,
                            },
                        {
                          id: 'rehat_sesi_2',
                          name: 'Rehat Sesi 2',
                          classIds: [],
                          rehatSlotIndex: 5,
                          startTime: kssrTimes[5]?.start ?? '10:00',
                          endTime: formatMinutesToHHMM(
                            parseTimeToMinutes(kssrTimes[5]?.start ?? '10:00') +
                              (settings.recessDurationMinutes || 20)
                          ),
                          durationMinutes: settings.recessDurationMinutes || 20,
                        },
                      ];
                setSpecialRecessDraft({
                  enabled: Boolean(settings.specialRecess?.enabled),
                  groups: fallbackGroups,
                });
                setSpecialRecessModalOpen(true);
              }}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                settings.specialRecess?.enabled
                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200 hover:bg-amber-100'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                Tetapan Rehat Khas
                {settings.specialRecess?.enabled
                  ? ` (${settings.specialRecess.groups.length} Sesi Aktif)`
                  : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const existingItems = settings.specialActivities?.items ?? [];
                const defaultStart = kssrTimes[0]?.start ?? settings.startTime ?? '07:30';
                const defaultDur = kssrTimes[0]?.durationMinutes ?? settings.periodDurationMinutes ?? 30;
                const defaultEnd =
                  kssrTimes[0]?.end ??
                  formatMinutesToHHMM(parseTimeToMinutes(defaultStart) + defaultDur);
                const draftItems: SpecialActivityItem[] =
                  existingItems.length > 0
                    ? existingItems.map((it) => ({
                        ...it,
                        classIds: [...it.classIds],
                        dayIndices: [...it.dayIndices],
                        teacherIds: [...(it.teacherIds ?? [])],
                        teacherMode: it.teacherMode ?? 'co_teaching',
                      }))
                    : [
                        {
                          id: `akt_${Date.now().toString(36)}`,
                          name: '',
                          shortCode: '',
                          classIds: [],
                          dayIndices: [],
                          slotIndex: 0,
                          startTime: defaultStart,
                          endTime: defaultEnd,
                          durationMinutes: defaultDur,
                          teacherIds: [],
                          teacherMode: 'co_teaching',
                        },
                      ];
                setSpecialActivityDraft({
                  enabled:
                    existingItems.length === 0
                      ? true
                      : Boolean(settings.specialActivities?.enabled),
                  items: draftItems,
                });
                setSpecialActivityModalOpen(true);
              }}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                settings.specialActivities?.enabled &&
                settings.specialActivities.items.length > 0
                  ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-400 dark:border-cyan-600 text-cyan-900 dark:text-cyan-200 hover:bg-cyan-100'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>
                Tetapan Aktiviti Khas
                {settings.specialActivities?.enabled &&
                settings.specialActivities.items.length > 0
                  ? ` (${settings.specialActivities.items.length} Aktiviti Aktif)`
                  : ''}
              </span>
            </button>
          </div>
        </div>

        {settings.schoolLevel === 'rendah' &&
          renderTrackBuilder(
            'KP27',
            'Jadual KP27 (Pembentukan Karakter & Aliran 2027)',
            'bg-indigo-600',
            'bg-indigo-600',
            kp27Times
          )}

        {renderTrackBuilder(
          'KSSR_KSSM',
          settings.schoolLevel === 'rendah' ? 'Jadual KSSR' : 'Jadual KSSM',
          settings.schoolLevel === 'rendah' ? 'bg-emerald-600' : 'bg-blue-600',
          'bg-blue-600',
          kssrTimes
        )}
      </div>

      {/* LocalStorage Backup & Reset */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Storan Tempatan (Local Storage)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Semua data disimpan automatik dalam pelayar anda. Anda boleh eksport salinan sandaran JSON atau set semula data.
          </p>
          {importMessage && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
              <AlertCircle className="w-3.5 h-3.5" />
              {importMessage}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Sandaran JSON
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Muat Naik JSON
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Padam Semua Data
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-700 rounded-lg px-2.5 py-1.5">
              <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                Pasti?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-red-600 text-white rounded hover:bg-red-700"
              >
                Ya, Padam
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Lock Slot */}
      {editingLockModal && modalSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Kunci Slot {modalSlot.slotNumber} (
                  {editingLockModal.track === 'KP27' ? 'KP27' : secondaryTrackName})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingLockModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Hari
                </label>
                <select
                  value={lockDayKey}
                  onChange={(e) => {
                    const nextDay = Number(e.target.value);
                    setLockDayKey(nextDay);
                    const existing = modalSlot?.lockedSubjectByDay?.[nextDay];
                    if (existing) {
                      setLockKind(existing.kind);
                      setLockSubjectId(
                        existing.subjectId ?? modalSubjects[0]?.id ?? ''
                      );
                      setLockTeacherIds(
                        existing.kind === 'kokurikulum'
                          ? []
                          : existing.teacherIds ?? []
                      );
                      setLockTeacherMode(
                        existing.teacherMode ??
                          (existing.kind === 'pembentukan_karakter' ||
                          existing.kind === 'literasi' ||
                          existing.kind === 'numerasi'
                            ? 'agihan'
                            : 'co_teaching')
                      );
                      setLockClassIds(existing.classIds ?? []);
                      setLockCustomName(
                        existing.customName ?? modalSlot?.customName ?? ''
                      );
                      setLockCustomShortCode(
                        existing.customShortCode ??
                          modalSlot?.customShortCode ??
                          ''
                      );
                      setShowAllLockTeachers(false);
                    } else {
                      setShowAllLockTeachers(false);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <option value={-1}>Semua Hari Persekolahan</option>
                  {days.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Jenis Kunci Slot
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'perhimpunan'}
                      onChange={() => {
                        setLockKind('perhimpunan');
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Waktu Perhimpunan (PER)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Janaan jadual akan melangkau slot ini tanpa mengikat mana-mana guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20 cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/40">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'rehat'}
                      onChange={() => {
                        setLockKind('rehat');
                        setLockTeacherIds([]);
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-amber-950 dark:text-amber-200">
                        Kunci Waktu Rehat (REHAT)
                      </div>
                      <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                        Janaan jadual akan melangkau slot ini sebagai waktu rehat tanpa mengikat mana-mana guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'pembentukan_karakter'}
                      onChange={() => {
                        setLockKind('pembentukan_karakter');
                        const defSubj = getDefaultSubjectIdForKind(
                          'pembentukan_karakter',
                          modalSubjects
                        );
                        if (defSubj) setLockSubjectId(defSubj);
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Pembentukan Karakter (Ikut Tagging Guru)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Slot pembentukan karakter murid beserta guru yang ditag (segerak dua hala dengan Jadual Kelas & Guru).
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'literasi'}
                      onChange={() => {
                        setLockKind('literasi');
                        const defSubj = getDefaultSubjectIdForKind(
                          'literasi',
                          modalSubjects
                        );
                        if (defSubj) setLockSubjectId(defSubj);
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Literasi (Ikut Tagging Guru)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Slot Literasi beserta guru yang ditag. Disegerak ke Jadual Kelas & Jadual Individu Guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'numerasi'}
                      onChange={() => {
                        setLockKind('numerasi');
                        const defSubj = getDefaultSubjectIdForKind(
                          'numerasi',
                          modalSubjects
                        );
                        if (defSubj) setLockSubjectId(defSubj);
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Numerasi (Ikut Tagging Guru)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Slot Numerasi beserta guru yang ditag. Disegerak ke Jadual Kelas & Jadual Individu Guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'kokurikulum'}
                      onChange={() => {
                        setLockKind('kokurikulum');
                        setLockTeacherIds([]);
                        const defSubj = getDefaultSubjectIdForKind(
                          'kokurikulum',
                          modalSubjects
                        );
                        if (defSubj) setLockSubjectId(defSubj);
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Kokurikulum
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Slot kokurikulum mingguan untuk kelas terlibat tanpa tagging guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'pdp'}
                      onChange={() => {
                        setLockKind('pdp');
                        if (!lockSubjectId && modalSubjects[0]?.id) {
                          setLockSubjectId(modalSubjects[0].id);
                        }
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Subjek Tertentu
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Janaan jadual automatik akan melangkau slot yang dikunci awal dengan subjek ini.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'lain_lain'}
                      onChange={() => {
                        setLockKind('lain_lain');
                        setShowAllLockTeachers(false);
                      }}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Kunci Aktiviti Lain-lain (Khas)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Isikan nama aktiviti dan singkatan untuk dipaparkan di Jadual Induk, Kelas & Guru.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {lockKind === 'lain_lain' && (
                <div className="rounded-xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/50 dark:bg-cyan-950/30 p-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nama Aktiviti
                      </label>
                      <input
                        type="text"
                        value={lockCustomName}
                        onChange={(e) => setLockCustomName(e.target.value)}
                        placeholder="cth: Bacaan Yasin"
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Singkatan (Di Jadual)
                      </label>
                      <input
                        type="text"
                        maxLength={14}
                        value={lockCustomShortCode}
                        onChange={(e) => setLockCustomShortCode(e.target.value)}
                        placeholder="cth: BY"
                        className="w-full px-3 py-1.5 text-xs font-mono-tabular font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(lockKind === 'pdp' ||
                lockKind === 'pembentukan_karakter' ||
                lockKind === 'literasi' ||
                lockKind === 'numerasi' ||
                lockKind === 'kokurikulum' ||
                lockKind === 'lain_lain') && (
                <div className="space-y-3 pt-1">
                  {lockKind !== 'lain_lain' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {lockKind === 'pdp'
                        ? 'Pilih Subjek'
                        : 'Subjek Berkaitan (Pilihan)'}
                    </label>
                    {modalSubjects.length === 0 ? (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 p-2 rounded-lg border border-amber-200 dark:border-amber-800">
                        Sila daftar subjek di panel Daftar Subjek terlebih dahulu.
                      </p>
                    ) : (
                      <div className="flex items-center gap-2">
                        {lockSubjectId && subjectMap.get(lockSubjectId) && (
                          <CuteSubjectIcon
                            iconKey={subjectMap.get(lockSubjectId)!.iconKey}
                            color={subjectMap.get(lockSubjectId)!.color}
                            size={20}
                          />
                        )}
                        <select
                          value={lockSubjectId}
                          onChange={(e) => {
                            setLockSubjectId(e.target.value);
                            setShowAllLockTeachers(false);
                          }}
                          className="flex-1 px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                        >
                          {lockKind === 'pembentukan_karakter' && (
                            <option value="">-- Label Pembentukan Karakter --</option>
                          )}
                          {lockKind === 'literasi' && (
                            <option value="">-- Label Literasi --</option>
                          )}
                          {lockKind === 'numerasi' && (
                            <option value="">-- Label Numerasi --</option>
                          )}
                          {lockKind === 'kokurikulum' && (
                            <option value="">-- Label Kokurikulum --</option>
                          )}
                          {modalSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  )}

                  {/* Teacher Tagging is shown for PdP, PK, Literasi, Numerasi, Lain-lain — NOT Kokurikulum */}
                  {teachers.length > 0 && lockKind !== 'kokurikulum' && (() => {
                    const mappedTeacherIdSet = new Set(
                      getMappedTeacherIdsForSubject(lockSubjectId)
                    );
                    const hasMapped = mappedTeacherIdSet.size > 0;
                    const mappedTeachers = teachers.filter((t) =>
                      mappedTeacherIdSet.has(t.id)
                    );
                    const otherTeachers = teachers.filter(
                      (t) => !mappedTeacherIdSet.has(t.id)
                    );
                    const displayedTeachers =
                      hasMapped && !showAllLockTeachers
                        ? [
                            ...mappedTeachers,
                            ...otherTeachers.filter((t) =>
                              lockTeacherIds.includes(t.id)
                            ),
                          ]
                        : hasMapped
                        ? [...mappedTeachers, ...otherTeachers]
                        : teachers;
                    const selectedSubjObj = lockSubjectId
                      ? subjectMap.get(lockSubjectId)
                      : undefined;

                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Tagging Guru ({lockTeacherIds.length} dipilih)
                          </label>
                          <div className="flex items-center gap-2.5">
                            {hasMapped && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLockTeacherIds(
                                    mappedTeachers.map((t) => t.id)
                                  )
                                }
                                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                Pilih Semua Dipetakan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setLockTeacherIds([])}
                              className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              Kosongkan (Ikut Pemetaan)
                            </button>
                          </div>
                        </div>

                        {hasMapped && (
                          <div className="flex items-center justify-between gap-2 text-[11px] text-indigo-800 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-lg px-2.5 py-1.5">
                            <span>
                              Memaparkan <strong>{mappedTeachers.length} guru</strong> yang telah dipetakan untuk{' '}
                              <strong>
                                {selectedSubjObj?.code ||
                                  selectedSubjObj?.name ||
                                  'subjek ini'}
                              </strong>
                              .
                            </span>
                            {otherTeachers.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShowAllLockTeachers((prev) => !prev)
                                }
                                className="font-bold text-indigo-700 dark:text-indigo-200 hover:underline shrink-0"
                              >
                                {showAllLockTeachers
                                  ? 'Dipetakan sahaja'
                                  : `+ Semua guru (${teachers.length})`}
                              </button>
                            )}
                          </div>
                        )}

                        <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                          {displayedTeachers.map((t) => {
                            const checked = lockTeacherIds.includes(t.id);
                            const isMappedForSubj = mappedTeacherIdSet.has(t.id);
                            return (
                              <label
                                key={t.id}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-white dark:bg-slate-900 border-blue-400 text-slate-900 dark:text-white font-semibold'
                                    : isMappedForSubj
                                    ? 'bg-white dark:bg-slate-900/80 border-indigo-200 dark:border-indigo-800 text-slate-800 dark:text-slate-200 hover:bg-indigo-50/50 dark:hover:bg-slate-800'
                                    : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setLockTeacherIds((prev) =>
                                      checked
                                        ? prev.filter((id) => id !== t.id)
                                        : [...prev, t.id]
                                    )
                                  }
                                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                                />
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: t.avatarColor }}
                                />
                                <span className="truncate">
                                  {t.name} ({t.code})
                                </span>
                              </label>
                            );
                          })}
                        </div>

                        {lockTeacherIds.length >= 2 &&
                          (lockKind === 'pembentukan_karakter' ||
                            lockKind === 'literasi' ||
                            lockKind === 'numerasi') && (
                            <div className="pt-1 space-y-1.5 border-t border-slate-200 dark:border-slate-700">
                              <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Susunan Guru Berbilang:
                              </span>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setLockTeacherMode('agihan')}
                                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border text-left transition-colors ${
                                    lockTeacherMode === 'agihan'
                                      ? 'bg-teal-600 text-white border-teal-600'
                                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  Agihan (1 guru / hari)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLockTeacherMode('co_teaching')}
                                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border text-left transition-colors ${
                                    lockTeacherMode === 'co_teaching'
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  Serentak (Co-Teach)
                                </button>
                              </div>
                              <p className="text-[10px] text-slate-600 dark:text-slate-400">
                                {lockTeacherMode === 'agihan'
                                  ? 'Sistem akan memilih 1 guru secara bergilir & bijak untuk setiap hari tanpa bertembung dengan jadual kelas lain.'
                                  : 'Semua guru yang ditanda akan masuk serentak dalam slot ini.'}
                              </p>
                            </div>
                          )}

                        {lockTeacherIds.length === 0 && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            Kosong bermaksud sistem akan membaca guru daripada Pemetaan Jadual kelas tersebut secara automatik.
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {lockKind === 'kokurikulum' && (() => {
                    const trackClasses = classes.filter(
                      (c) =>
                        getTrackForCurriculum(c.defaultCurriculum) ===
                        editingLockModal.track
                    );
                    return (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                            Kelas Terlibat (Kokurikulum)
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setLockClassIds([])}
                              className={`font-semibold ${
                                lockClassIds.length === 0
                                  ? 'text-emerald-700 dark:text-emerald-300 underline'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-emerald-700'
                              }`}
                            >
                              Semua Kelas
                            </button>
                            <span className="text-slate-300 dark:text-slate-600">|</span>
                            <button
                              type="button"
                              onClick={() =>
                                setLockClassIds(trackClasses.map((c) => c.id))
                              }
                              className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                            >
                              Pilih Semua
                            </button>
                          </div>
                        </div>

                        {trackClasses.length === 0 ? (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Tiada kelas berdaftar dalam aliran{' '}
                            {editingLockModal.track === 'KP27'
                              ? 'KP27'
                              : secondaryTrackName}
                            .
                          </p>
                        ) : (
                          <div className="max-h-36 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
                            {trackClasses.map((c) => {
                              const checked = lockClassIds.includes(c.id);
                              return (
                                <label
                                  key={c.id}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-white dark:bg-slate-900 border-emerald-400 text-emerald-950 dark:text-emerald-200 font-semibold'
                                      : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setLockClassIds((prev) =>
                                        checked
                                          ? prev.filter((id) => id !== c.id)
                                          : [...prev, c.id]
                                      )
                                    }
                                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                  />
                                  <span className="truncate">{c.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}

                        <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                          {lockClassIds.length === 0
                            ? 'Semua kelas dalam aliran ini terlibat. Tandakan kelas tertentu jika hanya sebahagian kelas terlibat (kelas lain kekal PdP biasa).'
                            : `${lockClassIds.length} kelas dipilih. Kelas yang tidak dipilih akan kekal diisi waktu PdP biasa.`}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingLockModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={
                  (lockKind === 'pdp' && !lockSubjectId) ||
                  (lockKind === 'lain_lain' &&
                    !lockCustomShortCode.trim() &&
                    !lockCustomName.trim())
                }
                onClick={() => {
                  saveLockRule();
                  setEditingLockModal(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700"
              >
                <Lock className="w-3.5 h-3.5" />
                Simpan Kunci Slot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tetapan Rehat Khas (2 atau 3 Sesi Rehat Mengikut Kelas / Kumpulan) */}
      {specialRecessModalOpen && (() => {
        const sortedClasses = [...classes].sort(
          (a, b) => a.levelNumber - b.levelNumber || a.name.localeCompare(b.name)
        );
        const maxSlotOptions = Math.max(
          settings.kp27Slots.length,
          settings.kssrKssmSlots.length,
          8
        );

        const applyPresetSessions = (count: 2 | 3) => {
          const tahap1Ids = sortedClasses
            .filter((c) => c.levelNumber <= (count === 3 ? 2 : 3))
            .map((c) => c.id);
          const tahapMidIds =
            count === 3
              ? sortedClasses
                  .filter((c) => c.levelNumber >= 3 && c.levelNumber <= 4)
                  .map((c) => c.id)
              : [];
          const tahap2Ids = sortedClasses
            .filter((c) => c.levelNumber >= (count === 3 ? 5 : 4))
            .map((c) => c.id);

          const dur = Math.max(10, settings.recessDurationMinutes || 20);
          const slot1Idx = Math.min(4, maxSlotOptions - 1);
          const slot2Idx = Math.min(5, maxSlotOptions - 1);
          const slot3Idx = Math.min(6, maxSlotOptions - 1);

          const s1Start = kssrTimes[slot1Idx]?.start ?? '09:30';
          const s1End = formatMinutesToHHMM(parseTimeToMinutes(s1Start) + dur);
          const s2Start = kssrTimes[slot2Idx]?.start ?? '10:00';
          const s2End = formatMinutesToHHMM(parseTimeToMinutes(s2Start) + dur);
          const s3Start = kssrTimes[slot3Idx]?.start ?? '10:30';
          const s3End = formatMinutesToHHMM(parseTimeToMinutes(s3Start) + dur);

          const nextGroups: SpecialRecessGroup[] =
            count === 2
              ? [
                  {
                    id: 'rehat_sesi_1',
                    name: 'Rehat Sesi 1 (Tahap 1)',
                    classIds: tahap1Ids,
                    rehatSlotIndex: slot1Idx,
                    startTime: s1Start,
                    endTime: s1End,
                    durationMinutes: dur,
                  },
                  {
                    id: 'rehat_sesi_2',
                    name: 'Rehat Sesi 2 (Tahap 2)',
                    classIds: tahap2Ids,
                    rehatSlotIndex: slot2Idx,
                    startTime: s2Start,
                    endTime: s2End,
                    durationMinutes: dur,
                  },
                ]
              : [
                  {
                    id: 'rehat_sesi_1',
                    name: 'Rehat Sesi 1 (Tahun/Ting. 1–2)',
                    classIds: tahap1Ids,
                    rehatSlotIndex: slot1Idx,
                    startTime: s1Start,
                    endTime: s1End,
                    durationMinutes: dur,
                  },
                  {
                    id: 'rehat_sesi_2',
                    name: 'Rehat Sesi 2 (Tahun/Ting. 3–4)',
                    classIds: tahapMidIds,
                    rehatSlotIndex: slot2Idx,
                    startTime: s2Start,
                    endTime: s2End,
                    durationMinutes: dur,
                  },
                  {
                    id: 'rehat_sesi_3',
                    name: 'Rehat Sesi 3 (Tahun/Ting. 5–6)',
                    classIds: tahap2Ids,
                    rehatSlotIndex: slot3Idx,
                    startTime: s3Start,
                    endTime: s3End,
                    durationMinutes: dur,
                  },
                ];

          setSpecialRecessDraft((prev) => ({
            ...prev,
            groups: nextGroups,
          }));
        };

        const toggleClassInGroup = (groupId: string, classId: string) => {
          setSpecialRecessDraft((prev) => ({
            ...prev,
            groups: prev.groups.map((g) => {
              if (g.id !== groupId) return g;
              const exists = g.classIds.includes(classId);
              return {
                ...g,
                classIds: exists
                  ? g.classIds.filter((id) => id !== classId)
                  : [...g.classIds, classId],
              };
            }),
          }));
        };

        const updateGroupField = (
          groupId: string,
          patch: Partial<SpecialRecessGroup>
        ) => {
          setSpecialRecessDraft((prev) => ({
            ...prev,
            groups: prev.groups.map((g) => {
              if (g.id !== groupId) return g;
              const updated = { ...g, ...patch };
              if (updated.startTime && updated.endTime) {
                const diff =
                  parseTimeToMinutes(updated.endTime) -
                  parseTimeToMinutes(updated.startTime);
                if (diff >= 5) {
                  updated.durationMinutes = diff;
                }
              }
              return updated;
            }),
          }));
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="special-recess-title"
          >
            <div className="no-glass bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="special-recess-title"
                      className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
                    >
                      Tetapan Rehat Khas (Mengikut Kelas / Kumpulan)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sesuai untuk sekolah yang mempunyai 2 atau 3 sesi waktu rehat berbeza.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSpecialRecessModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                  aria-label="Tutup tetapan rehat khas"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
                {/* Enable Switch */}
                <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      Aktifkan Tetapan Rehat Khas Mengikut Kelas / Sesi
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Apabila diaktifkan, kelas yang ditanda dalam sesuatu kumpulan akan menggunakan slot dan masa rehat khas masing-masing semasa janaan jadual, paparan jadual kelas, jadual induk &amp; cetakan PDF.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={specialRecessDraft.enabled}
                    onChange={(e) =>
                      setSpecialRecessDraft((prev) => ({
                        ...prev,
                        enabled: e.target.checked,
                      }))
                    }
                    className="mt-1 h-5 w-5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                  />
                </label>

                {specialRecessDraft.enabled && (
                  <div className="space-y-4">
                    {/* Quick Action Bar for 2/3 sessions */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => applyPresetSessions(2)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 hover:bg-amber-100"
                        >
                          Praset 2 Sesi Rehat
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetSessions(3)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 hover:bg-amber-100"
                        >
                          Praset 3 Sesi Rehat
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const nextNum = specialRecessDraft.groups.length + 1;
                          const nextSlotIdx = Math.min(
                            maxSlotOptions - 1,
                            3 + nextNum
                          );
                          const refStart =
                            kssrTimes[nextSlotIdx]?.start ?? '10:30';
                          const dur = settings.recessDurationMinutes || 20;
                          const refEnd = formatMinutesToHHMM(
                            parseTimeToMinutes(refStart) + dur
                          );
                          setSpecialRecessDraft((prev) => ({
                            ...prev,
                            groups: [
                              ...prev.groups,
                              {
                                id: `rehat_sesi_${Date.now().toString(36)}`,
                                name: `Rehat Sesi ${nextNum}`,
                                classIds: [],
                                rehatSlotIndex: nextSlotIdx,
                                startTime: refStart,
                                endTime: refEnd,
                                durationMinutes: dur,
                              },
                            ],
                          }));
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Sesi Rehat
                      </button>
                    </div>

                    {/* Group Cards */}
                    <div className="space-y-3">
                      {specialRecessDraft.groups.map((grp, gIdx) => {
                        const durDisplay =
                          grp.startTime && grp.endTime
                            ? Math.max(
                                5,
                                parseTimeToMinutes(grp.endTime) -
                                  parseTimeToMinutes(grp.startTime)
                              )
                            : grp.durationMinutes ?? 20;

                        return (
                          <div
                            key={grp.id}
                            className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/30 dark:bg-amber-950/20 p-3.5 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                                <span className="w-6 h-6 rounded-md bg-amber-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                  {gIdx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={grp.name}
                                  onChange={(e) =>
                                    updateGroupField(grp.id, {
                                      name: e.target.value,
                                    })
                                  }
                                  placeholder={`Rehat Sesi ${gIdx + 1}`}
                                  className="flex-1 px-2.5 py-1.5 text-xs font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                                />
                              </div>

                              {specialRecessDraft.groups.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSpecialRecessDraft((prev) => ({
                                      ...prev,
                                      groups: prev.groups.filter(
                                        (x) => x.id !== grp.id
                                      ),
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Buang
                                </button>
                              )}
                            </div>

                            {/* Slot Position & Recess Clock Time */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                  Kedudukan Slot Rehat
                                </label>
                                <select
                                  value={grp.rehatSlotIndex}
                                  onChange={(e) => {
                                    const nextIdx = Number(e.target.value);
                                    const tplStart =
                                      kssrTimes[nextIdx]?.start ??
                                      grp.startTime ??
                                      '09:30';
                                    const tplEnd = formatMinutesToHHMM(
                                      parseTimeToMinutes(tplStart) +
                                        (grp.durationMinutes ||
                                          settings.recessDurationMinutes ||
                                          20)
                                    );
                                    updateGroupField(grp.id, {
                                      rehatSlotIndex: nextIdx,
                                      startTime: tplStart,
                                      endTime: tplEnd,
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                                >
                                  {Array.from(
                                    { length: maxSlotOptions },
                                    (_, idx) => (
                                      <option key={idx} value={idx}>
                                        Slot {idx + 1}
                                      </option>
                                    )
                                  )}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                  Masa Mula Rehat
                                </label>
                                <input
                                  type="time"
                                  value={grp.startTime ?? '09:30'}
                                  onChange={(e) => {
                                    const newStart = e.target.value;
                                    const newEnd = formatMinutesToHHMM(
                                      parseTimeToMinutes(newStart) +
                                        (grp.durationMinutes ||
                                          settings.recessDurationMinutes ||
                                          20)
                                    );
                                    updateGroupField(grp.id, {
                                      startTime: newStart,
                                      endTime: newEnd,
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                  Masa Tamat Rehat ({durDisplay} min)
                                </label>
                                <input
                                  type="time"
                                  value={grp.endTime ?? '09:50'}
                                  onChange={(e) =>
                                    updateGroupField(grp.id, {
                                      endTime: e.target.value,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                                />
                              </div>
                            </div>

                            {/* Class Checkboxes */}
                            <div>
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                  Pilih Kelas ({grp.classIds.length} dipilih):
                                </span>
                                {sortedClasses.length > 0 && (
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const ids = sortedClasses
                                          .filter((c) => c.levelNumber <= 3)
                                          .map((c) => c.id);
                                        updateGroupField(grp.id, {
                                          classIds: Array.from(
                                            new Set([...grp.classIds, ...ids])
                                          ),
                                        });
                                      }}
                                      className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                      {settings.schoolLevel === 'rendah'
                                        ? 'Tahap 1 (T1–T3)'
                                        : 'Men. Rendah (T1–T3)'}
                                    </button>
                                    <span className="text-slate-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const ids = sortedClasses
                                          .filter((c) => c.levelNumber >= 4)
                                          .map((c) => c.id);
                                        updateGroupField(grp.id, {
                                          classIds: Array.from(
                                            new Set([...grp.classIds, ...ids])
                                          ),
                                        });
                                      }}
                                      className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                      {settings.schoolLevel === 'rendah'
                                        ? 'Tahap 2 (T4–T6)'
                                        : 'Men. Atas (T4–T6)'}
                                    </button>
                                    <span className="text-slate-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateGroupField(grp.id, {
                                          classIds: [],
                                        })
                                      }
                                      className="font-semibold text-slate-500 hover:text-red-600"
                                    >
                                      Kosongkan
                                    </button>
                                  </div>
                                )}
                              </div>

                              {sortedClasses.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5">
                                  Tiada kelas berdaftar lagi. Sila daftar kelas di menu Daftar Kelas terlebih dahulu.
                                </p>
                              ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                                  {sortedClasses.map((cls) => {
                                    const checked = grp.classIds.includes(
                                      cls.id
                                    );
                                    const otherSessionLabels = specialRecessDraft.groups
                                      .map((other, oIdx) =>
                                        other.id !== grp.id &&
                                        other.classIds.includes(cls.id)
                                          ? `S${oIdx + 1}`
                                          : null
                                      )
                                      .filter((lbl): lbl is string => Boolean(lbl));
                                    return (
                                      <label
                                        key={cls.id}
                                        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                          checked
                                            ? 'bg-white dark:bg-slate-900 border-amber-500 text-amber-950 dark:text-amber-200 font-bold shadow-2xs'
                                            : 'bg-white/75 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white'
                                        }`}
                                      >
                                        <span className="flex items-center gap-1.5 min-w-0">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() =>
                                              toggleClassInGroup(grp.id, cls.id)
                                            }
                                            className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                                          />
                                          <span className="truncate">
                                            {cls.name}
                                          </span>
                                        </span>
                                        <span className="text-[9px] font-semibold text-slate-400 shrink-0">
                                          {otherSessionLabels.length > 0
                                            ? otherSessionLabels.join(',')
                                            : cls.defaultCurriculum}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSpecialRecessModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      ...settings,
                      specialRecess: specialRecessDraft,
                    });
                    setSpecialRecessModalOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan Tetapan Rehat Khas
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Tetapan Aktiviti Khas (Manual, Slot Masa, Kelas & Guru Pilihan) */}
      {specialActivityModalOpen && (() => {
        const sortedClasses = [...classes].sort(
          (a, b) => a.levelNumber - b.levelNumber || a.name.localeCompare(b.name)
        );
        const sortedTeachers = [...teachers].sort((a, b) =>
          a.name.localeCompare(b.name)
        );
        const maxSlotOptions = Math.max(
          settings.kp27Slots.length,
          settings.kssrKssmSlots.length,
          8
        );

        const updateActivityField = (
          itemId: string,
          patch: Partial<SpecialActivityItem>
        ) => {
          setSpecialActivityDraft((prev) => ({
            ...prev,
            items: prev.items.map((item) => {
              if (item.id !== itemId) return item;
              const updated = { ...item, ...patch };
              if (updated.startTime && updated.endTime) {
                const diff =
                  parseTimeToMinutes(updated.endTime) -
                  parseTimeToMinutes(updated.startTime);
                if (diff >= 5) {
                  updated.durationMinutes = diff;
                }
              }
              return updated;
            }),
          }));
        };

        const toggleClassInActivity = (itemId: string, classId: string) => {
          setSpecialActivityDraft((prev) => ({
            ...prev,
            items: prev.items.map((item) => {
              if (item.id !== itemId) return item;
              const exists = item.classIds.includes(classId);
              return {
                ...item,
                classIds: exists
                  ? item.classIds.filter((id) => id !== classId)
                  : [...item.classIds, classId],
              };
            }),
          }));
        };

        const toggleDayInActivity = (itemId: string, dayIdx: number) => {
          setSpecialActivityDraft((prev) => ({
            ...prev,
            items: prev.items.map((item) => {
              if (item.id !== itemId) return item;
              const exists = item.dayIndices.includes(dayIdx);
              const nextDays = exists
                ? item.dayIndices.filter((d) => d !== dayIdx)
                : [...item.dayIndices, dayIdx].sort((a, b) => a - b);
              return {
                ...item,
                dayIndices: nextDays,
              };
            }),
          }));
        };

        const toggleTeacherInActivity = (itemId: string, teacherId: string) => {
          setSpecialActivityDraft((prev) => ({
            ...prev,
            items: prev.items.map((item) => {
              if (item.id !== itemId) return item;
              const current = item.teacherIds ?? [];
              const exists = current.includes(teacherId);
              return {
                ...item,
                teacherIds: exists
                  ? current.filter((id) => id !== teacherId)
                  : [...current, teacherId],
              };
            }),
          }));
        };

        const addBlankActivity = () => {
          const refStart = kssrTimes[0]?.start ?? settings.startTime ?? '07:30';
          const refDur =
            kssrTimes[0]?.durationMinutes ?? settings.periodDurationMinutes ?? 30;
          const refEnd =
            kssrTimes[0]?.end ??
            formatMinutesToHHMM(parseTimeToMinutes(refStart) + refDur);
          setSpecialActivityDraft((prev) => ({
            ...prev,
            items: [
              ...prev.items,
              {
                id: `akt_${Date.now().toString(36)}_${prev.items.length + 1}`,
                name: '',
                shortCode: '',
                classIds: [],
                dayIndices: [],
                slotIndex: 0,
                startTime: refStart,
                endTime: refEnd,
                durationMinutes: refDur,
                teacherIds: [],
                teacherMode: 'co_teaching',
              },
            ],
          }));
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="special-activity-title"
          >
            <div className="no-glass bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-100 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="special-activity-title"
                      className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
                    >
                      Tetapan Aktiviti Khas (Manual Mengikut Kelas &amp; Guru)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Isikan aktiviti secara manual, pilih slot masa, hari, kelas dan guru terlibat (jika ada). Maklumat direkodkan terus ke Jadual Induk, Jadual Kelas &amp; Jadual Individu Guru.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSpecialActivityModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                  aria-label="Tutup tetapan aktiviti khas"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
                {/* Enable Switch */}
                <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      Aktifkan Tetapan Aktiviti Khas
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Apabila diaktifkan, aktiviti khas yang mempunyai nama atau singkatan dan kelas bertanda akan dipaparkan secara automatik di Jadual Induk, Jadual Kelas, Jadual Individu Guru (jika guru dipilih) serta cetakan PDF.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={specialActivityDraft.enabled}
                    onChange={(e) =>
                      setSpecialActivityDraft((prev) => ({
                        ...prev,
                        enabled: e.target.checked,
                      }))
                    }
                    className="mt-1 h-5 w-5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 shrink-0"
                  />
                </label>

                {specialActivityDraft.enabled && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Senarai Aktiviti Khas ({specialActivityDraft.items.length})
                      </span>
                      <button
                        type="button"
                        onClick={addBlankActivity}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 rounded-lg hover:bg-cyan-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Aktiviti Khas
                      </button>
                    </div>

                    {specialActivityDraft.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Tiada aktiviti khas lagi. Klik &ldquo;Tambah Aktiviti Khas&rdquo; untuk mula mengisi.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        {specialActivityDraft.items.map((item, idx) => {
                          const durDisplay =
                            item.startTime && item.endTime
                              ? Math.max(
                                  5,
                                  parseTimeToMinutes(item.endTime) -
                                    parseTimeToMinutes(item.startTime)
                                )
                              : item.durationMinutes ?? 30;
                          const selectedTeachers = item.teacherIds ?? [];

                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/30 dark:bg-cyan-950/20 p-3.5 space-y-3"
                            >
                              {/* Activity Name & Short Code Header */}
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex items-start gap-2 flex-1 min-w-[220px]">
                                  <span className="mt-1 w-6 h-6 rounded-md bg-cyan-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                                    <div className="sm:col-span-2">
                                      <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                                        Nama Aktiviti
                                      </label>
                                      <input
                                        type="text"
                                        value={item.name}
                                        onChange={(e) =>
                                          updateActivityField(item.id, {
                                            name: e.target.value,
                                          })
                                        }
                                        placeholder="Contoh: Bacaan Yasin / Solat Zohor / Sukaneka"
                                        className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                                        Singkatan (Di Jadual)
                                      </label>
                                      <input
                                        type="text"
                                        value={item.shortCode}
                                        onChange={(e) =>
                                          updateActivityField(item.id, {
                                            shortCode: e.target.value,
                                          })
                                        }
                                        maxLength={12}
                                        placeholder="Contoh: BY"
                                        className="w-full px-2.5 py-1.5 text-xs font-bold uppercase border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                                      />
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setSpecialActivityDraft((prev) => ({
                                      ...prev,
                                      items: prev.items.filter(
                                        (x) => x.id !== item.id
                                      ),
                                    }))
                                  }
                                  className="mt-4 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Buang
                                </button>
                              </div>

                              {/* Slot Position & Clock Time */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Kedudukan Slot Masa
                                  </label>
                                  <select
                                    value={item.slotIndex}
                                    onChange={(e) => {
                                      const nextIdx = Number(e.target.value);
                                      const tplSlot =
                                        kssrTimes[nextIdx] ?? kp27Times[nextIdx];
                                      const tplStart =
                                        tplSlot?.start ??
                                        item.startTime ??
                                        '07:30';
                                      const dur =
                                        tplSlot?.durationMinutes ??
                                        item.durationMinutes ??
                                        30;
                                      const tplEnd =
                                        tplSlot?.end ??
                                        formatMinutesToHHMM(
                                          parseTimeToMinutes(tplStart) + dur
                                        );
                                      updateActivityField(item.id, {
                                        slotIndex: nextIdx,
                                        startTime: tplStart,
                                        endTime: tplEnd,
                                        durationMinutes: dur,
                                      });
                                    }}
                                    className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                                  >
                                    {Array.from(
                                      { length: maxSlotOptions },
                                      (_, sIdx) => (
                                        <option key={sIdx} value={sIdx}>
                                          Slot {sIdx + 1}
                                          {kssrTimes[sIdx]
                                            ? ` (${kssrTimes[sIdx].start}–${kssrTimes[sIdx].end})`
                                            : ''}
                                        </option>
                                      )
                                    )}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Masa Mula
                                  </label>
                                  <input
                                    type="time"
                                    value={item.startTime ?? '07:30'}
                                    onChange={(e) => {
                                      const newStart = e.target.value;
                                      const newEnd = formatMinutesToHHMM(
                                        parseTimeToMinutes(newStart) +
                                          (item.durationMinutes || 30)
                                      );
                                      updateActivityField(item.id, {
                                        startTime: newStart,
                                        endTime: newEnd,
                                      });
                                    }}
                                    className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Masa Tamat ({durDisplay} min)
                                  </label>
                                  <input
                                    type="time"
                                    value={item.endTime ?? '08:00'}
                                    onChange={(e) =>
                                      updateActivityField(item.id, {
                                        endTime: e.target.value,
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                                  />
                                </div>
                              </div>

                              {/* Days Involved */}
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                    Hari Terlibat:
                                  </span>
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                    {item.dayIndices.length === 0
                                      ? 'Semua hari persekolahan'
                                      : item.dayIndices
                                          .map((d) => days[d] ?? '')
                                          .filter(Boolean)
                                          .join(', ')}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActivityField(item.id, {
                                        dayIndices: [],
                                      })
                                    }
                                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                                      item.dayIndices.length === 0
                                        ? 'bg-cyan-600 border-cyan-600 text-white'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                                    }`}
                                  >
                                    Semua Hari
                                  </button>
                                  {days.map((dName, dIdx) => {
                                    const active = item.dayIndices.includes(dIdx);
                                    return (
                                      <button
                                        key={dIdx}
                                        type="button"
                                        onClick={() =>
                                          toggleDayInActivity(item.id, dIdx)
                                        }
                                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                                          active
                                            ? 'bg-cyan-600 border-cyan-600 text-white'
                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                                        }`}
                                      >
                                        {dName}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Class Checkboxes */}
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                    Pilih Kelas ({item.classIds.length} dipilih):
                                  </span>
                                  {sortedClasses.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const ids = sortedClasses
                                            .filter((c) => c.levelNumber <= 3)
                                            .map((c) => c.id);
                                          updateActivityField(item.id, {
                                            classIds: Array.from(
                                              new Set([...item.classIds, ...ids])
                                            ),
                                          });
                                        }}
                                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                      >
                                        {settings.schoolLevel === 'rendah'
                                          ? 'Tahap 1 (T1–T3)'
                                          : 'Men. Rendah (T1–T3)'}
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const ids = sortedClasses
                                            .filter((c) => c.levelNumber >= 4)
                                            .map((c) => c.id);
                                          updateActivityField(item.id, {
                                            classIds: Array.from(
                                              new Set([...item.classIds, ...ids])
                                            ),
                                          });
                                        }}
                                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                      >
                                        {settings.schoolLevel === 'rendah'
                                          ? 'Tahap 2 (T4–T6)'
                                          : 'Men. Atas (T4–T6)'}
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateActivityField(item.id, {
                                            classIds: sortedClasses.map(
                                              (c) => c.id
                                            ),
                                          })
                                        }
                                        className="font-semibold text-cyan-700 dark:text-cyan-400 hover:underline"
                                      >
                                        Semua Kelas
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateActivityField(item.id, {
                                            classIds: [],
                                          })
                                        }
                                        className="font-semibold text-slate-500 hover:text-red-600"
                                      >
                                        Kosongkan
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {sortedClasses.length === 0 ? (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5">
                                    Tiada kelas berdaftar lagi. Sila daftar kelas di menu Daftar Kelas terlebih dahulu.
                                  </p>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                                    {sortedClasses.map((cls) => {
                                      const checked = item.classIds.includes(
                                        cls.id
                                      );
                                      const otherActivityLabels = specialActivityDraft.items
                                        .map((other, oIdx) =>
                                          other.id !== item.id &&
                                          other.classIds.includes(cls.id)
                                            ? `A${oIdx + 1}`
                                            : null
                                        )
                                        .filter((lbl): lbl is string =>
                                          Boolean(lbl)
                                        );
                                      return (
                                        <label
                                          key={cls.id}
                                          className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                            checked
                                              ? 'bg-white dark:bg-slate-900 border-cyan-500 text-cyan-950 dark:text-cyan-200 font-bold shadow-2xs'
                                              : 'bg-white/75 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white'
                                          }`}
                                        >
                                          <span className="flex items-center gap-1.5 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() =>
                                                toggleClassInActivity(
                                                  item.id,
                                                  cls.id
                                                )
                                              }
                                              className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 shrink-0"
                                            />
                                            <span className="truncate">
                                              {cls.name}
                                            </span>
                                          </span>
                                          <span className="text-[9px] font-semibold text-slate-400 shrink-0">
                                            {otherActivityLabels.length > 0
                                              ? otherActivityLabels.join(',')
                                              : cls.defaultCurriculum}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Optional Teacher Tagging */}
                              <div className="pt-2 border-t border-cyan-200/70 dark:border-cyan-800/70">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                    <Users className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                                    Guru Terlibat — Pilihan ({selectedTeachers.length} dipilih)
                                  </span>
                                  {selectedTeachers.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActivityField(item.id, {
                                          teacherIds: [],
                                        })
                                      }
                                      className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                                    >
                                      Kosongkan
                                    </button>
                                  )}
                                </div>

                                {selectedTeachers.length >= 2 && (
                                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActivityField(item.id, {
                                          teacherMode: 'co_teaching',
                                        })
                                      }
                                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                                        (item.teacherMode ?? 'co_teaching') ===
                                        'co_teaching'
                                          ? 'bg-cyan-600 border-cyan-600 text-white'
                                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      Serentak (Co-Teach)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActivityField(item.id, {
                                          teacherMode: 'agihan',
                                        })
                                      }
                                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                                        item.teacherMode === 'agihan'
                                          ? 'bg-cyan-600 border-cyan-600 text-white'
                                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      Agihan (1 guru / hari)
                                    </button>
                                  </div>
                                )}

                                {sortedTeachers.length === 0 ? (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Tiada guru berdaftar lagi. Aktiviti tetap boleh disimpan tanpa guru terlibat.
                                  </p>
                                ) : (
                                  <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 pr-1">
                                    {sortedTeachers.map((teacher) => {
                                      const checked = selectedTeachers.includes(
                                        teacher.id
                                      );
                                      return (
                                        <label
                                          key={teacher.id}
                                          className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                            checked
                                              ? 'bg-white dark:bg-slate-900 border-cyan-500 text-cyan-950 dark:text-cyan-200 font-semibold shadow-2xs'
                                              : 'bg-white/75 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white'
                                          }`}
                                        >
                                          <span className="flex items-center gap-1.5 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() =>
                                                toggleTeacherInActivity(
                                                  item.id,
                                                  teacher.id
                                                )
                                              }
                                              className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 shrink-0"
                                            />
                                            <span
                                              className="w-2.5 h-2.5 rounded-full shrink-0"
                                              style={{
                                                backgroundColor:
                                                  teacher.avatarColor,
                                              }}
                                            />
                                            <span className="truncate">
                                              {teacher.name}
                                            </span>
                                          </span>
                                          <span className="text-[10px] font-mono-tabular font-semibold text-slate-400 shrink-0">
                                            {teacher.code}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSpecialActivityModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      ...settings,
                      specialActivities: specialActivityDraft,
                    });
                    setSpecialActivityModalOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-lg hover:bg-cyan-700"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan Tetapan Aktiviti Khas
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
