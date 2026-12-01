import React, { useMemo, useState } from 'react';
import {
  DailyAttendanceRecord,
  ReliefAssignment,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import {
  computeTrackPeriodTimes,
  getDayIndexForDate,
  getDayNames,
  getTrackForCurriculum,
  intervalsOverlap,
} from '../utils/timeSlots';
import { generateDailyRelief, getSlotClockInterval } from '../utils/scheduler';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Printer,
  Sparkles,
  UserCheck,
  UserX,
} from 'lucide-react';

interface EReliefPanelProps {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  attendanceByDate: Record<string, DailyAttendanceRecord>;
  reliefByDate: Record<string, ReliefAssignment[]>;
  onUpdateAttendance: (date: string, record: DailyAttendanceRecord) => void;
  onSaveReliefForDate: (date: string, assignments: ReliefAssignment[]) => void;
  onExportReliefPDF: (
    date: string,
    dayName: string,
    attendance: DailyAttendanceRecord | undefined,
    assignments: ReliefAssignment[]
  ) => void;
  onExportReliefExcel: (
    date: string,
    dayName: string,
    attendance: DailyAttendanceRecord | undefined,
    assignments: ReliefAssignment[]
  ) => void;
}

const ABSENCE_REASONS = [
  'Cuti Sakit',
  'Kursus / Bengkel',
  'Mesyuarat Luar',
  'CRK / Cuti Rehat',
  'Urusan Rasmi',
  'Lain-lain',
];

function formatDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const EReliefPanel: React.FC<EReliefPanelProps> = ({
  settings,
  teachers,
  classes,
  subjects,
  timetable,
  attendanceByDate,
  reliefByDate,
  onUpdateAttendance,
  onSaveReliefForDate,
  onExportReliefPDF,
  onExportReliefExcel,
}) => {
  const todayStr = formatDateLocal(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const days = getDayNames(settings.dayPattern);
  const detectedDayIndex = getDayIndexForDate(selectedDate, settings.dayPattern);
  const currentAttendance = attendanceByDate[selectedDate] ?? {
    date: selectedDate,
    absentTeachers: {},
  };

  const effectiveDayIndex =
    currentAttendance.dayIndexOverride !== undefined
      ? currentAttendance.dayIndexOverride
      : detectedDayIndex ?? 0;

  const isWeekendAuto = detectedDayIndex === null;

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const kp27Periods = useMemo(
    () => computeTrackPeriodTimes(settings, 'KP27'),
    [settings]
  );
  const kssrPeriods = useMemo(
    () => computeTrackPeriodTimes(settings, 'KSSR_KSSM'),
    [settings]
  );

  // Upcoming 5 school days quick-select pills (for advance relief planning)
  const upcomingSchoolDates = useMemo(() => {
    const list: { dateStr: string; label: string; dayName: string }[] = [];
    const base = new Date();
    for (let offset = 0; offset < 10 && list.length < 5; offset++) {
      const d = new Date(base);
      d.setDate(base.getDate() + offset);
      const dStr = formatDateLocal(d);
      const dIdx = getDayIndexForDate(dStr, settings.dayPattern);
      if (dIdx !== null) {
        list.push({
          dateStr: dStr,
          label:
            offset === 0
              ? 'Hari Ini'
              : offset === 1
              ? 'Esok'
              : `${d.getDate()}/${d.getMonth() + 1}`,
          dayName: days[dIdx],
        });
      }
    }
    return list;
  }, [settings.dayPattern, days]);

  const absentTeacherIds = Object.keys(currentAttendance.absentTeachers);
  const presentCount = Math.max(0, teachers.length - absentTeacherIds.length);
  const currentReliefs = reliefByDate[selectedDate] ?? [];

  // Count how many slots each teacher teaches on effectiveDayIndex
  const getTeacherDayClassesCount = (teacherId: string) =>
    timetable.filter(
      (s) =>
        s.dayIndex === effectiveDayIndex &&
        (s.slotKind ?? 'pdp') !== 'perhimpunan' &&
        s.teacherIds.includes(teacherId)
    ).length;

  const toggleTeacherAttendance = (teacherId: string) => {
    const nextAbsent = { ...currentAttendance.absentTeachers };
    if (nextAbsent[teacherId]) {
      delete nextAbsent[teacherId];
    } else {
      nextAbsent[teacherId] = { reason: ABSENCE_REASONS[0] };
    }
    onUpdateAttendance(selectedDate, {
      ...currentAttendance,
      date: selectedDate,
      absentTeachers: nextAbsent,
    });
  };

  const updateAbsenceReason = (teacherId: string, reason: string) => {
    onUpdateAttendance(selectedDate, {
      ...currentAttendance,
      date: selectedDate,
      absentTeachers: {
        ...currentAttendance.absentTeachers,
        [teacherId]: { reason },
      },
    });
  };

  const handleGenerateRelief = () => {
    const generated = generateDailyRelief({
      date: selectedDate,
      dayIndex: effectiveDayIndex,
      absentTeacherIds,
      settings,
      teachers,
      classes,
      timetable,
      existingReliefByDate: reliefByDate,
    });
    onSaveReliefForDate(selectedDate, generated);
  };

  const handleManualReliefTeacherChange = (
    assignmentId: string,
    newTeacherId: string
  ) => {
    const updated = currentReliefs.map((r) =>
      r.id === assignmentId
        ? { ...r, reliefTeacherId: newTeacherId || null }
        : r
    );
    onSaveReliefForDate(selectedDate, updated);
  };

  // Helper to check if a candidate teacher is free during a relief slot's clock interval
  const isTeacherBusyInTimetableAt = (
    teacherId: string,
    slotId: string
  ): boolean => {
    const targetSlot = timetable.find((s) => s.id === slotId);
    if (!targetSlot) return false;
    const targetIv = getSlotClockInterval(
      targetSlot,
      classMap,
      kp27Periods,
      kssrPeriods,
      settings
    );
    if (!targetIv) return false;

    return timetable.some((s) => {
      if (s.dayIndex !== effectiveDayIndex) return false;
      if (!s.teacherIds.includes(teacherId)) return false;
      const iv = getSlotClockInterval(
        s,
        classMap,
        kp27Periods,
        kssrPeriods,
        settings
      );
      if (!iv) return false;
      return intervalsOverlap(
        iv.startMinutes,
        iv.endMinutes,
        targetIv.startMinutes,
        targetIv.endMinutes
      );
    });
  };

  const savedDatesList = Object.keys(reliefByDate)
    .filter((d) => (reliefByDate[d]?.length ?? 0) > 0)
    .sort();

  const affectedSlotsEstimate = timetable.filter(
    (s) =>
      s.dayIndex === effectiveDayIndex &&
      (s.slotKind ?? 'pdp') !== 'perhimpunan' &&
      s.teacherIds.some((tid) => absentTeacherIds.includes(tid))
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="e-relief" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              e-Relief & Kehadiran Harian Guru
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Rekod kehadiran guru harian atau untuk hari-hari berikutnya, dan jana guru ganti (relief) secara automatik tanpa pertembungan masa.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={currentReliefs.length === 0}
            onClick={() =>
              onExportReliefPDF(
                selectedDate,
                days[effectiveDayIndex] ?? '',
                currentAttendance,
                currentReliefs
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            Eksport PDF
          </button>
          <button
            type="button"
            disabled={currentReliefs.length === 0}
            onClick={() =>
              onExportReliefExcel(
                selectedDate,
                days[effectiveDayIndex] ?? '',
                currentAttendance,
                currentReliefs
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Eksport Excel
          </button>
          <button
            type="button"
            disabled={currentReliefs.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Date Selection & Advance Planning Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tarikh Relief:
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 text-sm font-mono-tabular border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Hari Jadual:
              </label>
              <select
                value={effectiveDayIndex}
                onChange={(e) =>
                  onUpdateAttendance(selectedDate, {
                    ...currentAttendance,
                    date: selectedDate,
                    dayIndexOverride: Number(e.target.value),
                  })
                }
                className="px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                {days.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Janaan Awal:</span>
            {upcomingSchoolDates.map((item) => (
              <button
                key={item.dateStr}
                type="button"
                onClick={() => setSelectedDate(item.dateStr)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  selectedDate === item.dateStr
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.label} ({item.dayName.slice(0, 3)})
              </button>
            ))}
          </div>
        </div>

        {isWeekendAuto && (
          <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
            Tarikh dipilih jatuh pada hujung minggu. Anda masih boleh memilih hari jadual di atas untuk menyediakan pelan e-Relief lebih awal.
          </p>
        )}

        {savedDatesList.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Tarikh Relief Tersimpan:
            </span>
            {savedDatesList.map((dStr) => (
              <button
                key={dStr}
                type="button"
                onClick={() => setSelectedDate(dStr)}
                className={`px-2 py-0.5 rounded font-mono-tabular border ${
                  selectedDate === dStr
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                {dStr} ({reliefByDate[dStr].length})
              </button>
            ))}
          </div>
        )}
      </div>

      {teachers.length === 0 || timetable.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
            <CutePanelIcon kind="e-relief" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Jadual waktu belum dijana lagi
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Sila daftar guru, kelas, subjek, lengkapkan pemetaan dan klik{' '}
            <strong>Jana Jadual Automatik</strong> sebelum menguruskan e-Relief harian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Daily Teacher Attendance */}
          <div className="no-print xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Kehadiran Guru ({selectedDate})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  Hadir: {presentCount} · Tidak Hadir: {absentTeacherIds.length} · Slot Terjejas: {affectedSlotsEstimate}
                </p>
              </div>
              <button
                type="button"
                disabled={absentTeacherIds.length === 0}
                onClick={handleGenerateRelief}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Jana Relief Auto
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {teachers.map((t) => {
                const absentEntry = currentAttendance.absentTeachers[t.id];
                const isAbsent = Boolean(absentEntry);
                const dayLoad = getTeacherDayClassesCount(t.id);

                return (
                  <div
                    key={t.id}
                    className={`p-3 transition-colors ${
                      isAbsent ? 'bg-red-50/50 dark:bg-red-950/30' : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-lg text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: t.avatarColor }}
                        >
                          {t.code.slice(0, 2)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {t.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            {t.code} · {dayLoad} waktu pada {days[effectiveDayIndex]}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleTeacherAttendance(t.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                          isAbsent
                            ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {isAbsent ? (
                          <>
                            <UserX className="w-3.5 h-3.5" />
                            Tidak Hadir
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            Hadir
                          </>
                        )}
                      </button>
                    </div>

                    {isAbsent && (
                      <div className="mt-2 pl-9 flex items-center gap-2">
                        <label className="text-[11px] font-semibold text-red-800 dark:text-red-300 shrink-0">
                          Sebab:
                        </label>
                        <select
                          value={absentEntry.reason}
                          onChange={(e) =>
                            updateAbsenceReason(t.id, e.target.value)
                          }
                          className="flex-1 px-2.5 py-1 text-xs bg-white border border-red-200 dark:border-red-800 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                        >
                          {ABSENCE_REASONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Generated Relief Schedule (Printable) */}
          <div className="print-area xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Jadual e-Relief: {selectedDate} ({days[effectiveDayIndex]})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {settings.schoolName ? `${settings.schoolName} · ` : ''}
                  Disusun mengikut kekosongan masa sebenar serta keadilan beban guru.
                </p>
              </div>
              {currentReliefs.length > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  {currentReliefs.filter((r) => r.reliefTeacherId).length} /{' '}
                  {currentReliefs.length} slot diisi
                </span>
              )}
            </div>

            {currentReliefs.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Tiada jadual relief dijana untuk tarikh {selectedDate}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Tandakan guru yang <strong>Tidak Hadir</strong> di sebelah kiri, kemudian klik <strong>Jana Relief Auto</strong> untuk menyusun guru ganti secara automatik.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-amber-700 text-white font-bold">
                    <tr>
                      <th className="px-3 py-3">Slot & Masa</th>
                      <th className="px-3 py-3">Kelas</th>
                      <th className="px-3 py-3">Subjek</th>
                      <th className="px-3 py-3">Guru Tidak Hadir</th>
                      <th className="px-3 py-3 min-w-[200px]">Guru Relief</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {currentReliefs.map((rel) => {
                      const cls = classMap.get(rel.classId);
                      const subj = subjectMap.get(rel.subjectId);
                      const absT = teacherMap.get(rel.absentTeacherId);
                      const reason =
                        currentAttendance.absentTeachers[rel.absentTeacherId]
                          ?.reason ?? '';
                      const track = getTrackForCurriculum(
                        cls?.defaultCurriculum ?? rel.curriculum
                      );
                      const noRelief = !rel.reliefTeacherId;

                      return (
                        <tr
                          key={rel.id}
                          className={
                            noRelief
                              ? 'bg-red-50/50 dark:bg-red-950/30'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }
                        >
                          <td className="px-3 py-3 font-mono-tabular whitespace-nowrap">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              Slot {rel.periodIndex + 1}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {rel.timeLabel}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {cls?.name ?? 'Kelas'}
                            </div>
                            <div
                              className={`text-[10px] font-semibold ${
                                track === 'KP27'
                                  ? 'text-indigo-700 dark:text-indigo-400'
                                  : 'text-blue-700 dark:text-blue-400'
                              }`}
                            >
                              {rel.curriculum}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            {subj ? (
                              <div className="flex items-center gap-1.5">
                                <CuteSubjectIcon
                                  iconKey={subj.iconKey}
                                  color={subj.color}
                                  size={16}
                                />
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {subj.name}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400">Aktiviti</span>
                            )}
                            {rel.note && (
                              <div className="text-[10px] text-indigo-700 dark:text-indigo-400 font-medium mt-0.5">
                                {rel.note}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-red-800 dark:text-red-300">
                              {absT?.name ?? 'Guru'}
                            </div>
                            {reason && (
                              <div className="text-[11px] text-red-600 dark:text-red-400">
                                {reason}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              {noRelief && (
                                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                              )}
                              <select
                                value={rel.reliefTeacherId ?? ''}
                                onChange={(e) =>
                                  handleManualReliefTeacherChange(
                                    rel.id,
                                    e.target.value
                                  )
                                }
                                className={`w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                                  noRelief
                                    ? 'bg-red-50 border-red-300 text-red-800'
                                    : 'bg-white border-slate-300 text-slate-900'
                                }`}
                              >
                                <option value="">-- Tiada Guru Lapang --</option>
                                {teachers
                                  .filter((t) => !currentAttendance.absentTeachers[t.id])
                                  .map((t) => {
                                    const busy = isTeacherBusyInTimetableAt(
                                      t.id,
                                      rel.slotId
                                    );
                                    return (
                                      <option key={t.id} value={t.id}>
                                        {t.name} ({t.code}){' '}
                                        {busy ? '[Ada Kelas]' : '[Lapang]'}
                                      </option>
                                    );
                                  })}
                              </select>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
