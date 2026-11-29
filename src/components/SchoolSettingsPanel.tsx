import React, { useState } from 'react';
import {
  DailySlotTemplate,
  DayPattern,
  ScheduleTrack,
  SchoolClass,
  SchoolLevel,
  SchoolSettings,
  SlotKind,
  Subject,
  Teacher,
} from '../types/timetable';
import {
  buildDefaultKp27Slots,
  buildDefaultKssrKssmSlots,
  computeTrackPeriodTimes,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
} from '../utils/timeSlots';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface SchoolSettingsPanelProps {
  settings: SchoolSettings;
  subjects: Subject[];
  teachers: Teacher[];
  classes: SchoolClass[];
  onUpdateSettings: (next: SchoolSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetAll: () => void;
  importMessage: string | null;
}

export const SchoolSettingsPanel: React.FC<SchoolSettingsPanelProps> = ({
  settings,
  subjects,
  teachers,
  classes,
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
    | 'pdp'
    | 'pembentukan_karakter'
    | 'kokurikulum'
    | 'literasi'
    | 'numerasi'
  >('perhimpunan');
  const [lockSubjectId, setLockSubjectId] = useState<string>('');
  const [lockTeacherIds, setLockTeacherIds] = useState<string[]>([]);
  const [lockTeacherMode, setLockTeacherMode] = useState<'agihan' | 'co_teaching'>('agihan');
  const [lockClassIds, setLockClassIds] = useState<string[]>([]);

  const days = getDayNames(settings.dayPattern);
  const kp27Times = computeTrackPeriodTimes(settings, 'KP27');
  const kssrTimes = computeTrackPeriodTimes(settings, 'KSSR_KSSM');

  const validSubjects = subjects.filter((s) => s.name.trim() !== '');
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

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
    const safeMin = Math.max(5, Math.min(180, minutes || 5));
    updateTrackSlots(track, (slots) =>
      slots.map((s, i) =>
        i === slotIndex ? { ...s, durationMinutes: safeMin } : s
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
            lockedSubjectByDay: undefined,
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
              teacherIds: s.defaultTeacherIds,
              teacherMode: s.defaultTeacherMode,
              classIds: s.defaultClassIds,
            };
          }
          return {
            ...s,
            kind,
            label: defaultLabel,
            lockedSubjectByDay: currentLocks,
          };
        }

        if (kind === 'pdp') {
          // Remove stale slot-kind locks matching previous special kind if switching back to normal PdP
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

  const openLockModal = (
    track: ScheduleTrack,
    slotIndex: number,
    preferredKind?:
      | 'perhimpunan'
      | 'pdp'
      | 'pembentukan_karakter'
      | 'kokurikulum'
      | 'literasi'
      | 'numerasi',
    preferredDayKey?: number
  ) => {
    const source =
      track === 'KP27' ? settings.kp27Slots : settings.kssrKssmSlots;
    const slot = source[slotIndex];
    const fallbackKind =
      preferredKind ??
      (slot?.kind === 'kokurikulum'
        ? 'kokurikulum'
        : slot?.kind === 'pembentukan_karakter'
        ? 'pembentukan_karakter'
        : slot?.kind === 'literasi'
        ? 'literasi'
        : slot?.kind === 'numerasi'
        ? 'numerasi'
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

    setEditingLockModal({ track, slotIndex });
    setLockDayKey(safeDayKey);
    setLockKind(resolvedKind);
    setLockSubjectId(existing?.subjectId ?? validSubjects[0]?.id ?? '');
    setLockTeacherIds(existing?.teacherIds ?? slot?.defaultTeacherIds ?? []);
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
        // If locking Perhimpunan/Kokurikulum to a specific day (>= 0), clear any conflicting -1 rule of the same kind
        if (
          lockDayKey >= 0 &&
          (lockKind === 'perhimpunan' || lockKind === 'kokurikulum') &&
          currentMap[-1]?.kind === lockKind
        ) {
          delete currentMap[-1];
        }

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
          teacherIds:
            lockKind === 'pdp' ||
            lockKind === 'pembentukan_karakter' ||
            lockKind === 'kokurikulum' ||
            lockKind === 'literasi' ||
            lockKind === 'numerasi'
              ? lockTeacherIds
              : [],
          teacherMode:
            (lockKind === 'pembentukan_karakter' ||
              lockKind === 'kokurikulum' ||
              lockKind === 'literasi' ||
              lockKind === 'numerasi') &&
            lockTeacherIds.length >= 2
              ? lockTeacherMode
              : undefined,
          classIds:
            lockKind === 'kokurikulum' && lockClassIds.length > 0
              ? lockClassIds
              : undefined,
        };
        const syncDefaultTeachers =
          (lockDayKey === -1 &&
            (s.kind === lockKind ||
              (s.kind === 'pembentukan_karakter' &&
                lockKind === 'pembentukan_karakter') ||
              (s.kind === 'literasi' && lockKind === 'literasi') ||
              (s.kind === 'numerasi' && lockKind === 'numerasi') ||
              (s.kind === 'kokurikulum' && lockKind === 'kokurikulum'))) ||
          (s.kind === 'kokurikulum' && lockKind === 'kokurikulum') ||
          (s.kind === 'literasi' && lockKind === 'literasi') ||
          (s.kind === 'numerasi' && lockKind === 'numerasi');
        return {
          ...s,
          lockedSubjectByDay: currentMap,
          defaultTeacherIds: syncDefaultTeachers
            ? lockTeacherIds
            : s.defaultTeacherIds,
          defaultTeacherMode: syncDefaultTeachers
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
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`px-2.5 py-0.5 rounded-md text-xs font-bold text-white ${badgeColor}`}
          >
            {track === 'KP27' ? 'KP27' : 'KSSR / KSSM'}
          </span>
          <h4 className="text-sm font-bold text-slate-900">{title}</h4>
          <span className="text-xs font-mono-tabular text-slate-500">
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
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-3 h-3" />
            Set Lalai
          </button>
          <button
            type="button"
            onClick={() => handleAddSlot(track)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Slot
          </button>
        </div>
      </div>

      {/* Per-Day Slot Limit Bar (untuk hari murid pulang awal) */}
      <div className="px-4 py-2.5 bg-slate-50/60 border-b border-slate-200 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-slate-700 shrink-0">
          Jumlah Slot Mengikut Hari (Pulang Awal):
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
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-700'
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
                  <span className="text-[10px] font-semibold text-amber-700">
                    · Awal ({endAt})
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Horizontal grid matching image_b07112db.png, refined & editable */}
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

            return (
              <div
                key={pt.id}
                className={`w-36 shrink-0 rounded-xl border overflow-hidden flex flex-col ${
                  isRehat
                    ? 'border-amber-300 bg-amber-50/60'
                    : isPK
                    ? 'border-indigo-300 bg-indigo-50/50'
                    : isLit
                    ? 'border-sky-300 bg-sky-50/50'
                    : isNum
                    ? 'border-violet-300 bg-violet-50/50'
                    : isKoko
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : isPerhimpunan
                    ? 'border-teal-300 bg-teal-50/50'
                    : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                {/* Top Slot Number Bar (like blue header in image) */}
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

                {/* Clock Range Row */}
                <div className="px-2.5 py-2 bg-white border-b border-slate-200 text-center">
                  <div className="text-xs font-mono-tabular font-bold text-slate-900">
                    {pt.start} – {pt.end}
                  </div>
                  <div className="mt-1.5 flex items-center justify-center gap-1">
                    <input
                      type="number"
                      min={5}
                      max={180}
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
                      className="w-14 px-1.5 py-0.5 text-center text-xs font-mono-tabular font-semibold border border-slate-300 rounded bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <span className="text-[11px] text-slate-500">min</span>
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
                      className="w-full px-2 py-1 text-[11px] font-semibold border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                    </select>
                  </div>

                  {(isPK || isKoko || isLit || isNum) && (() => {
                    const teacherMap = new Map(teachers.map((t) => [t.id, t]));
                    const taggedIds = pt.defaultTeacherIds ?? [];
                    const taggedCodes = taggedIds
                      .map((id) => teacherMap.get(id)?.code)
                      .filter(Boolean);
                    const effMode =
                      pt.defaultTeacherMode ??
                      (!isKoko && taggedIds.length >= 2 ? 'agihan' : 'co_teaching');
                    const tagKind = isPK
                      ? 'pembentukan_karakter'
                      : isLit
                      ? 'literasi'
                      : isNum
                      ? 'numerasi'
                      : 'kokurikulum';
                    const tagTitle = isPK
                      ? 'Tagging Guru PK:'
                      : isLit
                      ? 'Tagging Guru Literasi:'
                      : isNum
                      ? 'Tagging Guru Numerasi:'
                      : 'Tagging Guru Koko:';
                    return (
                      <div className="space-y-1.5">
                        <div>
                          <div
                            className={`text-[10px] font-semibold mb-1 ${
                              isPK
                                ? 'text-indigo-800'
                                : isLit
                                ? 'text-sky-800'
                                : isNum
                                ? 'text-violet-800'
                                : 'text-emerald-800'
                            }`}
                          >
                            {tagTitle}
                          </div>
                          <button
                            type="button"
                            onClick={() => openLockModal(track, idx, tagKind)}
                            className={`w-full px-2 py-1.5 text-[10px] font-semibold border rounded-md text-left transition-colors ${
                              isPK
                                ? 'border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-900'
                                : isLit
                                ? 'border-sky-200 bg-white hover:bg-sky-50 text-sky-900'
                                : isNum
                                ? 'border-violet-200 bg-white hover:bg-violet-50 text-violet-900'
                                : 'border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-900'
                            }`}
                          >
                            {taggedIds.length === 0 ? (
                              <span className="text-slate-600">
                                + Tag Guru ({isLit ? 'Literasi' : isNum ? 'Numerasi' : isPK ? 'PK' : 'Koko'})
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
                        {isKoko && (
                          <button
                            type="button"
                            onClick={() =>
                              openLockModal(track, idx, 'kokurikulum')
                            }
                            className="w-full px-1.5 py-1 text-[10px] font-semibold text-emerald-800 bg-emerald-100/70 hover:bg-emerald-100 border border-emerald-200 rounded text-center"
                          >
                            {pt.defaultClassIds && pt.defaultClassIds.length > 0
                              ? `${pt.defaultClassIds.length} Kelas Terlibat`
                              : 'Pilih Kelas Terlibat'}
                          </button>
                        )}
                      </div>
                    );
                  })()}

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
                            className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-white border border-slate-200 text-[10px]"
                          >
                            <span className="truncate font-semibold text-slate-800">
                              {dayLabel}:{' '}
                              {rule.kind === 'perhimpunan'
                                ? 'PER'
                                : rule.kind === 'pembentukan_karakter'
                                ? 'P. Karakter'
                                : rule.kind === 'literasi'
                                ? 'Literasi'
                                : rule.kind === 'numerasi'
                                ? 'Numerasi'
                                : rule.kind === 'kokurikulum'
                                ? `Kokurikulum${kokoClassCount}`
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

                  {!isRehat && (
                    <button
                      type="button"
                      onClick={() => openLockModal(track, idx)}
                      className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
                    >
                      <Lock className="w-3 h-3 text-amber-600" />
                      Kunci Hari/Subjek
                    </button>
                  )}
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="tetapan" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Tetapan Sekolah & Slot Masa
            </h2>
            <p className="text-sm text-slate-500">
              Konfigurasi jenis sekolah, hari persekolahan, serta ubah suai terus slot masa KP27 dan KSSR/KSSM.
            </p>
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
              ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-display font-bold text-base shrink-0">
            SR
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">
                Sekolah Rendah
              </span>
              {settings.schoolLevel === 'rendah' && (
                <Check className="w-4 h-4 text-blue-600" />
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Menyokong Tahun 1 hingga Tahun 6 dengan pemisahan jadual aliran KSSR dan KP27.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSchoolLevelChange('menengah')}
          className={`flex items-start gap-4 p-4 rounded-xl border text-left transition-colors ${
            settings.schoolLevel === 'menengah'
              ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-display font-bold text-base shrink-0">
            SM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">
                Sekolah Menengah
              </span>
              {settings.schoolLevel === 'menengah' && (
                <Check className="w-4 h-4 text-blue-600" />
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Menyokong Tingkatan 1 hingga Tingkatan 6 dengan aliran KSSM dan KP27.
            </p>
          </div>
        </button>
      </div>

      {/* Basic School Info */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-1">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nama Sekolah (untuk cetakan PDF & Excel)
          </label>
          <input
            type="text"
            value={settings.schoolName}
            onChange={(e) =>
              onUpdateSettings({ ...settings, schoolName: e.target.value })
            }
            placeholder="Contoh: SK Seri Murni / SMK Taman Jaya"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Hari Persekolahan (Minggu Sekolah)
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg border border-slate-200">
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
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Aktif: {days.join(', ')}
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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

      {/* Interactive Dual-Track Preview & Editor (KP27 vs KSSR/KSSM) */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Pratonton & Ubah Suai Susunan Waktu Harian (KP27 & KSSR/KSSM)
            </h3>
            <p className="text-xs text-slate-500">
              Ubah tempoh masa (minit), jenis slot (PdP / Rehat / Pembentukan Karakter / Literasi / Numerasi / Kokurikulum / Perhimpunan PER), atau kunci subjek terus pada kotak slot di bawah. Janaan jadual akan mematuhi tetapan ini sepenuhnya.
            </p>
          </div>
        </div>

        {renderTrackBuilder(
          'KP27',
          'Jadual KP27 (Pembentukan Karakter & Aliran 2027)',
          'bg-indigo-600',
          'bg-indigo-600',
          kp27Times
        )}

        {renderTrackBuilder(
          'KSSR_KSSM',
          'Jadual KSSR / KSSM',
          'bg-blue-600',
          'bg-blue-600',
          kssrTimes
        )}
      </div>

      {/* LocalStorage Backup & Reset */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Storan Tempatan (Local Storage)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Semua data disimpan automatik dalam pelayar anda. Anda boleh eksport salinan sandaran JSON atau set semula data.
          </p>
          {importMessage && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
              <AlertCircle className="w-3.5 h-3.5" />
              {importMessage}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Sandaran JSON
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Padam Semua Data
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 bg-red-50 border border-red-300 rounded-lg px-2.5 py-1.5">
              <span className="text-xs font-semibold text-red-700">Pasti?</span>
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
                className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Lock Perhimpunan (tanpa guru) or Specific Subject on a Slot */}
      {editingLockModal && modalSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Kunci Slot {modalSlot.slotNumber} ({editingLockModal.track === 'KP27' ? 'KP27' : 'KSSR/KSSM'})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingLockModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                        existing.subjectId ?? validSubjects[0]?.id ?? ''
                      );
                      setLockTeacherIds(existing.teacherIds ?? []);
                      setLockTeacherMode(
                        existing.teacherMode ??
                          (existing.kind === 'pembentukan_karakter' ||
                          existing.kind === 'literasi' ||
                          existing.kind === 'numerasi'
                            ? 'agihan'
                            : 'co_teaching')
                      );
                      setLockClassIds(existing.classIds ?? []);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Kunci Slot
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'perhimpunan'}
                      onChange={() => setLockKind('perhimpunan')}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Kunci Waktu Perhimpunan (PER)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Janaan jadual akan melangkau slot ini tanpa mengikat mana-mana guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'pembentukan_karakter'}
                      onChange={() => setLockKind('pembentukan_karakter')}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Kunci Pembentukan Karakter (Ikut Tagging Guru)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Slot pembentukan karakter murid beserta guru yang ditag (atau ikut Pemetaan kelas).
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'literasi'}
                      onChange={() => setLockKind('literasi')}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Kunci Literasi (Ikut Tagging Guru)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Slot Literasi beserta guru yang ditag. Dimasukkan ke dalam Jadual Individu Guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'numerasi'}
                      onChange={() => setLockKind('numerasi')}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Kunci Numerasi (Ikut Tagging Guru)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Slot Numerasi beserta guru yang ditag. Dimasukkan ke dalam Jadual Individu Guru.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'kokurikulum'}
                      onChange={() => setLockKind('kokurikulum')}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Kunci Kokurikulum
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Slot kokurikulum mingguan beserta guru yang ditag (atau ikut Pemetaan kelas).
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="lockKind"
                      checked={lockKind === 'pdp'}
                      onChange={() => setLockKind('pdp')}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Kunci Subjek Tertentu
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Janaan jadual automatik akan melangkau slot yang dikunci awal dengan subjek ini.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {(lockKind === 'pdp' ||
                lockKind === 'pembentukan_karakter' ||
                lockKind === 'literasi' ||
                lockKind === 'numerasi' ||
                lockKind === 'kokurikulum') && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lockKind === 'pdp'
                        ? 'Pilih Subjek'
                        : 'Subjek Berkaitan (Pilihan)'}
                    </label>
                    {validSubjects.length === 0 ? (
                      <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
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
                          onChange={(e) => setLockSubjectId(e.target.value)}
                          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
                          {validSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {teachers.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-800">
                          Tagging Guru ({lockTeacherIds.length} dipilih)
                        </label>
                        <button
                          type="button"
                          onClick={() => setLockTeacherIds([])}
                          className="text-[11px] font-semibold text-blue-600 hover:underline"
                        >
                          Kosongkan (Ikut Pemetaan)
                        </button>
                      </div>

                      <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                        {teachers.map((t) => {
                          const checked = lockTeacherIds.includes(t.id);
                          return (
                            <label
                              key={t.id}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-white border-blue-400 text-slate-900 font-semibold'
                                  : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white'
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
                          lockKind === 'numerasi' ||
                          lockKind === 'kokurikulum') && (
                          <div className="pt-1 space-y-1.5 border-t border-slate-200">
                            <span className="block text-[11px] font-bold text-slate-700">
                              Susunan Guru Berbilang:
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setLockTeacherMode('agihan')}
                                className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border text-left transition-colors ${
                                  lockTeacherMode === 'agihan'
                                    ? 'bg-teal-600 text-white border-teal-600'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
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
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                Serentak (Co-Teach)
                              </button>
                            </div>
                            <p className="text-[10px] text-slate-600">
                              {lockTeacherMode === 'agihan'
                                ? 'Sistem akan memilih 1 guru secara bergilir & bijak untuk setiap hari tanpa bertembung dengan jadual kelas lain.'
                                : 'Semua guru yang ditanda akan masuk serentak dalam slot ini.'}
                            </p>
                          </div>
                        )}

                      {lockTeacherIds.length === 0 && (
                        <p className="text-[10px] text-slate-500">
                          Kosong bermaksud sistem akan membaca guru daripada Pemetaan Jadual kelas tersebut secara automatik.
                        </p>
                      )}
                    </div>
                  )}

                  {lockKind === 'kokurikulum' && (() => {
                    const trackClasses = classes.filter(
                      (c) =>
                        getTrackForCurriculum(c.defaultCurriculum) ===
                        editingLockModal.track
                    );
                    return (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-900">
                            Kelas Terlibat (Kokurikulum)
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setLockClassIds([])}
                              className={`font-semibold ${
                                lockClassIds.length === 0
                                  ? 'text-emerald-700 underline'
                                  : 'text-slate-600 hover:text-emerald-700'
                              }`}
                            >
                              Semua Kelas
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() =>
                                setLockClassIds(trackClasses.map((c) => c.id))
                              }
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              Pilih Semua
                            </button>
                          </div>
                        </div>

                        {trackClasses.length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            Tiada kelas berdaftar dalam aliran{' '}
                            {editingLockModal.track === 'KP27'
                              ? 'KP27'
                              : 'KSSR/KSSM'}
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
                                      ? 'bg-white border-emerald-400 text-emerald-950 font-semibold'
                                      : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white'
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

                        <p className="text-[11px] text-emerald-800">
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

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingLockModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={lockKind === 'pdp' && !lockSubjectId}
                onClick={() => {
                  saveLockRule();
                  setEditingLockModal(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-300"
              >
                <Lock className="w-3.5 h-3.5" />
                Simpan Kunci Slot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
