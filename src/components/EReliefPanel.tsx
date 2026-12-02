import React, { useMemo, useState } from 'react';
import {
  DailyAttendanceRecord,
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
  getDayIndexForDate,
  getDayNames,
  getTrackForCurriculum,
} from '../utils/timeSlots';
import {
  DEFAULT_RELIEF_STRATEGY,
  evaluateReliefCandidate,
  generateDailyRelief,
  getSlotClockInterval,
} from '../utils/scheduler';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import { ReliefStrategyModal } from './ReliefStrategyModal';
import { ReliefMasterScheduleModal } from './ReliefMasterScheduleModal';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Printer,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  UserX,
  X,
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
  onUpdateReliefStrategy: (strategy: ReliefStrategySettings) => void;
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
  onUpdateReliefStrategy,
  onExportReliefPDF,
  onExportReliefExcel,
}) => {
  const todayStr = formatDateLocal(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [strategyModalOpen, setStrategyModalOpen] = useState(false);
  const [masterModalOpen, setMasterModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  const activeStrategy = settings.reliefStrategy ?? DEFAULT_RELIEF_STRATEGY;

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

  const handleGenerateRelief = (overrideStrategy?: ReliefStrategySettings) => {
    const generated = generateDailyRelief({
      date: selectedDate,
      dayIndex: effectiveDayIndex,
      absentTeacherIds,
      settings,
      teachers,
      classes,
      timetable,
      existingReliefByDate: reliefByDate,
      strategy: overrideStrategy ?? activeStrategy,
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

  const strategySummaryParts = [
    activeStrategy.distributionMode === 'split_one'
      ? 'Pecahan 1 Waktu'
      : activeStrategy.distributionMode === 'balanced_lightest'
      ? 'Agihan Seimbang Rata'
      : 'Kekalkan Guru Sama',
    activeStrategy.maxDailyReliefPerTeacher
      ? `Had ${activeStrategy.maxDailyReliefPerTeacher}/hari`
      : 'Tiada had harian',
  ];
  if (activeStrategy.avoidThreeConsecutivePeriods) {
    strategySummaryParts.push('Elak 3 berkembar');
  }
  if (activeStrategy.avoidOverSevenPeriodsPerDay) {
    strategySummaryParts.push('Elak >7 masa');
  }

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
            onClick={() => setGuideModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Panduan e-Relief Guru
          </button>
          <button
            type="button"
            disabled={timetable.length === 0}
            onClick={() => setMasterModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            Papar Matriks Guru
          </button>
          <button
            type="button"
            onClick={() => setStrategyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Strategi Agihan Relief
          </button>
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
            <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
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
                  onClick={() => handleGenerateRelief()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Jana Relief Auto
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="truncate">
                  Strategi: {strategySummaryParts.join(' · ')}
                </span>
                <button
                  type="button"
                  onClick={() => setStrategyModalOpen(true)}
                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline whitespace-nowrap shrink-0"
                >
                  Ubah Strategi
                </button>
              </div>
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
                                {(() => {
                                  const targetSlot = timetable.find(
                                    (s) => s.id === rel.slotId
                                  );
                                  const targetIv = targetSlot
                                    ? getSlotClockInterval(
                                        targetSlot,
                                        classMap,
                                        kp27Periods,
                                        kssrPeriods,
                                        settings
                                      )
                                    : null;
                                  const evaluatedList = teachers
                                    .filter(
                                      (t) =>
                                        !currentAttendance.absentTeachers[t.id]
                                    )
                                    .map((t) => ({
                                      teacher: t,
                                      ev: targetIv
                                        ? evaluateReliefCandidate({
                                            teacherId: t.id,
                                            dayIndex: effectiveDayIndex,
                                            targetInterval: targetIv,
                                            absentTeacherIds,
                                            settings,
                                            classes,
                                            timetable,
                                            currentDayReliefs: currentReliefs,
                                            strategy: activeStrategy,
                                            excludeAssignmentId: rel.id,
                                            targetSlot,
                                            absentTeacherId: rel.absentTeacherId,
                                          })
                                        : null,
                                    }))
                                    .sort((a, b) => {
                                      const aCo = a.ev?.isCoTeachingPartner ? 1 : 0;
                                      const bCo = b.ev?.isCoTeachingPartner ? 1 : 0;
                                      if (aCo !== bCo) return bCo - aCo;
                                      const aSuit = a.ev?.isSuitable ? 1 : 0;
                                      const bSuit = b.ev?.isSuitable ? 1 : 0;
                                      return bSuit - aSuit;
                                    });

                                  return evaluatedList.map(({ teacher: t, ev }) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} ({t.code}){' '}
                                      {ev ? `[${ev.statusTag}]` : ''}
                                    </option>
                                  ));
                                })()}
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

      <ReliefStrategyModal
        open={strategyModalOpen}
        strategy={activeStrategy}
        hasAbsentTeachers={absentTeacherIds.length > 0}
        onChangeStrategy={onUpdateReliefStrategy}
        onApplyAndRegenerate={() => handleGenerateRelief(activeStrategy)}
        onClose={() => setStrategyModalOpen(false)}
      />

      <ReliefMasterScheduleModal
        open={masterModalOpen}
        selectedDate={selectedDate}
        effectiveDayIndex={effectiveDayIndex}
        settings={settings}
        teachers={teachers}
        classes={classes}
        subjects={subjects}
        timetable={timetable}
        absentTeacherIds={absentTeacherIds}
        currentReliefs={currentReliefs}
        strategy={activeStrategy}
        onAssignReliefTeacher={handleManualReliefTeacherChange}
        onClose={() => setMasterModalOpen(false)}
      />

      {guideModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="e-relief-guide-title"
          onClick={() => setGuideModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 no-glass rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="e-relief-guide-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    Panduan e-Relief Guru
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Langkah ringkas pengurusan guru ganti harian.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-3 text-sm text-slate-700 dark:text-slate-200">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 font-mono-tabular">
                  1
                </span>
                <p className="text-xs sm:text-sm leading-relaxed">
                  Klik <strong>Hadir</strong> untuk tukar status kehadiran guru dan tentukan sebab tidak hadir guru.
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 font-mono-tabular">
                  2
                </span>
                <p className="text-xs sm:text-sm leading-relaxed">
                  Klik <strong>Jana Relief Auto</strong>.
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 font-mono-tabular">
                  3
                </span>
                <p className="text-xs sm:text-sm leading-relaxed">
                  Klik <strong>Papar Matriks Guru</strong> untuk lihat semula kekosongan dan ubah tetapan relief. Perubahan di Matriks Guru akan mengubah tetapan di Jadual e-Relief.
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 font-mono-tabular">
                  4
                </span>
                <p className="text-xs sm:text-sm leading-relaxed">
                  Klik <strong>Eksport PDF</strong> / <strong>Eksport Excel</strong> jika telah berpuas hati.
                </p>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex justify-end">
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
              >
                Faham &amp; Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
