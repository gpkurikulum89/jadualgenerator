import React, { useEffect, useMemo, useState } from 'react';
import {
  DailyAttendanceRecord,
  ReliefAssignment,
  ScheduleTrack,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import {
  buildKokurikulumSlotKeySet,
  buildTeacherDisplayColumns,
  computeClassPeriodTimes,
  computeTrackPeriodTimes,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
} from '../utils/timeSlots';
import {
  formatDateDDMMYYYY,
  getClassTeacherDisplayName,
} from '../utils/exportTimetable';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';

export type PdfPreviewRequest =
  | { mode: 'class'; classId: string | 'ALL' }
  | { mode: 'teacher'; teacherId: string | 'ALL' }
  | { mode: 'master' }
  | {
      mode: 'relief';
      date: string;
      dayName: string;
      attendance?: DailyAttendanceRecord;
      assignments: ReliefAssignment[];
    };

interface PdfPreviewModalProps {
  request: PdfPreviewRequest | null;
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  onUpdateSettings: (next: SchoolSettings) => void;
  onUpdateClass: (cls: SchoolClass) => void;
  onDownloadPDF: (
    effectiveDate: string,
    schoolYear: string,
    options?: { excludedPeriodsByClass?: Record<string, number[]> }
  ) => void;
  onClose: () => void;
}

function formatCompactTime(hhmm: string): string {
  return hhmm.replace(/^0(\d):/, '$1:');
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  request,
  settings,
  teachers,
  classes,
  subjects,
  timetable,
  onUpdateSettings,
  onUpdateClass,
  onDownloadPDF,
  onClose,
}) => {
  const [effectiveDate, setEffectiveDate] = useState(
    settings.effectiveDate ?? ''
  );
  const [schoolYear, setSchoolYear] = useState(
    settings.schoolYear?.trim() || String(new Date().getFullYear())
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [slotFilterOpen, setSlotFilterOpen] = useState(false);
  const [filterClassId, setFilterClassId] = useState<string>('');
  const [excludedPeriodsByClass, setExcludedPeriodsByClass] = useState<
    Record<string, number[]>
  >({});

  useEffect(() => {
    if (request) {
      setEffectiveDate(settings.effectiveDate ?? '');
      setSchoolYear(
        settings.schoolYear?.trim() || String(new Date().getFullYear())
      );
      setPageIndex(0);
      setSlotFilterOpen(false);
      setExcludedPeriodsByClass({});
      if (request.mode === 'class') {
        const firstId =
          request.classId === 'ALL'
            ? classes[0]?.id ?? ''
            : request.classId;
        setFilterClassId(firstId);
      } else {
        setFilterClassId('');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const days = getDayNames(settings.dayPattern);
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );
  const teacherMap = useMemo(
    () => new Map(teachers.map((t) => [t.id, t])),
    [teachers]
  );
  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const pages = useMemo(() => {
    if (!request) return [];
    if (request.mode === 'class') {
      const list =
        request.classId === 'ALL'
          ? classes
          : classes.filter((c) => c.id === request.classId);
      return list.map((cls) => ({
        key: cls.id,
        label: `Kelas: ${cls.name}`,
        cls,
      }));
    }
    if (request.mode === 'teacher') {
      const list =
        request.teacherId === 'ALL'
          ? teachers
          : teachers.filter((t) => t.id === request.teacherId);
      return list.map((teacher) => ({
        key: teacher.id,
        label: `Guru: ${teacher.name}`,
        teacher,
      }));
    }
    if (request.mode === 'relief') {
      const chunks: {
        key: string;
        label: string;
        date: string;
        dayName: string;
        slips: ReliefAssignment[];
      }[] = [];
      for (let i = 0; i < request.assignments.length; i += 12) {
        const slice = request.assignments.slice(i, i + 12);
        chunks.push({
          key: `relief_p_${i}`,
          label: `Halaman ${Math.floor(i / 12) + 1} (Slip ${i + 1}${slice.length > 1 ? `-${i + slice.length}` : ''})`,
          date: request.date,
          dayName: request.dayName,
          slips: slice,
        });
      }
      return chunks;
    }
    const masterPages: {
      key: string;
      label: string;
      track: ScheduleTrack;
      title: string;
      classes: SchoolClass[];
      dayIndex: number;
      dayName: string;
    }[] = [];
    const tracks: {
      track: ScheduleTrack;
      title: string;
      classes: SchoolClass[];
    }[] = [
      {
        track: 'KP27',
        title: 'JADUAL INDUK ALIRAN KP27',
        classes: classes.filter((c) => c.defaultCurriculum === 'KP27'),
      },
      {
        track: 'KSSR_KSSM',
        title: 'JADUAL INDUK ALIRAN KSSR / KSSM',
        classes: classes.filter((c) => c.defaultCurriculum !== 'KP27'),
      },
    ];
    tracks
      .filter((t) => t.classes.length > 0)
      .forEach((group) => {
        days.forEach((dayName, dayIndex) => {
          masterPages.push({
            key: `${group.track}_${dayIndex}`,
            label: `${group.track === 'KP27' ? 'KP27' : 'KSSR/KSSM'} · ${dayName}`,
            track: group.track,
            title: group.title,
            classes: group.classes,
            dayIndex,
            dayName,
          });
        });
      });
    return masterPages;
  }, [request, classes, teachers, days]);

  if (!request) return null;

  const safePageIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const currentPage = pages[safePageIndex];

  const handleEffectiveDateChange = (val: string) => {
    setEffectiveDate(val);
    onUpdateSettings({ ...settings, effectiveDate: val });
  };

  const handleSchoolYearChange = (val: string) => {
    setSchoolYear(val);
    onUpdateSettings({ ...settings, schoolYear: val });
  };

  const schoolNameUpper = settings.schoolName.trim().toUpperCase();
  const displayEffective = effectiveDate.trim()
    ? effectiveDate.trim().toUpperCase()
    : '-';

  const totalExcludedSlotCount = Object.values(excludedPeriodsByClass).reduce(
    (sum, arr) => sum + arr.length,
    0
  );

  const previewClassesForFilter =
    request.mode === 'class'
      ? request.classId === 'ALL'
        ? classes
        : classes.filter((c) => c.id === request.classId)
      : [];

  const activeFilterClass =
    previewClassesForFilter.find((c) => c.id === filterClassId) ??
    (currentPage && 'cls' in currentPage
      ? currentPage.cls
      : previewClassesForFilter[0] ?? null);

  const activeFilterAllPeriods = activeFilterClass
    ? computeClassPeriodTimes(settings, activeFilterClass)
    : [];
  const activeFilterExcludedSet = new Set(
    activeFilterClass ? excludedPeriodsByClass[activeFilterClass.id] ?? [] : []
  );

  const toggleExcludedPeriod = (classId: string, periodIndex: number, totalPeriods: number) => {
    setExcludedPeriodsByClass((prev) => {
      const current = prev[classId] ?? [];
      if (current.includes(periodIndex)) {
        const nextArr = current.filter((i) => i !== periodIndex);
        if (nextArr.length === 0) {
          const copy = { ...prev };
          delete copy[classId];
          return copy;
        }
        return { ...prev, [classId]: nextArr };
      }
      // Keep at least 1 slot column visible
      if (current.length >= Math.max(0, totalPeriods - 1)) {
        return prev;
      }
      return {
        ...prev,
        [classId]: [...current, periodIndex].sort((a, b) => a - b),
      };
    });
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Pratonton Cetakan PDF"
    >
      <div className="no-glass bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-300 dark:border-slate-700 shadow-2xl w-full max-w-[1160px] max-h-[94dvh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Pratonton Cetakan PDF (
                {request.mode === 'class'
                  ? 'Jadual Kelas'
                  : request.mode === 'teacher'
                  ? 'Jadual Guru'
                  : request.mode === 'relief'
                  ? 'Slip Guru Ganti (e-Relief)'
                  : 'Jadual Induk'}
                )
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {request.mode === 'relief'
                  ? 'Semak susun atur slip jadual guru ganti sebelum memuat turun PDF.'
                  : 'Semak susun atur dan ubah tarikh berkuatkuasa sebelum memuat turun PDF.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            {request.mode === 'class' && previewClassesForFilter.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (
                    !slotFilterOpen &&
                    currentPage &&
                    'cls' in currentPage
                  ) {
                    setFilterClassId(currentPage.cls.id);
                  }
                  setSlotFilterOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  slotFilterOpen || totalExcludedSlotCount > 0
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-700 hover:bg-rose-100'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Buang Slot
                {totalExcludedSlotCount > 0
                  ? ` (${totalExcludedSlotCount})`
                  : ''}
              </button>
            )}
            <button
              type="button"
              disabled={pages.length === 0}
              onClick={() =>
                onDownloadPDF(effectiveDate, schoolYear, {
                  excludedPeriodsByClass:
                    request.mode === 'class' && totalExcludedSlotCount > 0
                      ? excludedPeriodsByClass
                      : undefined,
                })
              }
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40 shadow-xs transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Muat Turun PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              Tutup
            </button>
          </div>
        </div>

        {/* Editable Effective Date & Page Controls */}
        <div className="bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          {request.mode === 'relief' ? (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-700 dark:text-slate-300 font-medium">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Tarikh: {formatDateDDMMYYYY(request.date)} ({request.dayName})
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {request.assignments.length} slip guru ganti (maks. 12 slip / A4)
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full xl:w-auto">
              <label className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 w-full sm:w-auto">
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Tarikh Berkuatkuasa:
                </span>
                <input
                  type="text"
                  value={effectiveDate}
                  onChange={(e) => handleEffectiveDateChange(e.target.value)}
                  placeholder="Contoh: ISNIN 8 JUN 2026"
                  className="flex-1 sm:flex-initial w-full sm:w-52 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Tahun:</span>
                <input
                  type="text"
                  value={schoolYear}
                  onChange={(e) => handleSchoolYearChange(e.target.value)}
                  placeholder="2026"
                  className="w-20 px-2.5 py-1.5 text-xs font-mono-tabular font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              {request.mode === 'class' &&
                currentPage &&
                'cls' in currentPage && (
                  <label className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 w-full sm:w-auto">
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Guru Kelas ({currentPage.cls.name}):
                    </span>
                    <input
                      type="text"
                      value={
                        currentPage.cls.classTeacherName !== undefined
                          ? currentPage.cls.classTeacherName
                          : getClassTeacherDisplayName(currentPage.cls, teachers)
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateClass({
                          ...currentPage.cls,
                          classTeacherName: val,
                          classTeacherId: val.trim()
                            ? currentPage.cls.classTeacherId
                            : undefined,
                        });
                      }}
                      placeholder="Nama penuh guru kelas..."
                      className="flex-1 sm:flex-initial w-full sm:w-56 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                )}
            </div>
          )}

          {pages.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePageIndex === 0}
                onClick={() => {
                  const nextIdx = Math.max(0, safePageIndex - 1);
                  setPageIndex(nextIdx);
                  const nextPage = pages[nextIdx];
                  if (request.mode === 'class' && nextPage && 'cls' in nextPage) {
                    setFilterClassId(nextPage.cls.id);
                  }
                }}
                className="p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 disabled:opacity-40"
                title="Halaman Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={safePageIndex}
                onChange={(e) => {
                  const nextIdx = Number(e.target.value);
                  setPageIndex(nextIdx);
                  const nextPage = pages[nextIdx];
                  if (request.mode === 'class' && nextPage && 'cls' in nextPage) {
                    setFilterClassId(nextPage.cls.id);
                  }
                }}
                className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-[200px] sm:max-w-[220px]"
              >
                {pages.map((p, idx) => (
                  <option key={p.key} value={idx}>
                    {idx + 1}/{pages.length} · {p.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={safePageIndex >= pages.length - 1}
                onClick={() => {
                  const nextIdx = Math.min(pages.length - 1, safePageIndex + 1);
                  setPageIndex(nextIdx);
                  const nextPage = pages[nextIdx];
                  if (request.mode === 'class' && nextPage && 'cls' in nextPage) {
                    setFilterClassId(nextPage.cls.id);
                  }
                }}
                className="p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 disabled:opacity-40"
                title="Halaman Seterusnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Per-Class Unwanted Slot Removal Panel (mode === 'class') */}
        {request.mode === 'class' && slotFilterOpen && activeFilterClass && (
          <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 space-y-2.5 shrink-0 max-h-[38dvh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span className="shrink-0">Filter Kelas:</span>
                  <select
                    value={activeFilterClass.id}
                    onChange={(e) => {
                      const nextCid = e.target.value;
                      setFilterClassId(nextCid);
                      const matchingIdx = pages.findIndex(
                        (p) => 'cls' in p && p.cls.id === nextCid
                      );
                      if (matchingIdx >= 0) {
                        setPageIndex(matchingIdx);
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {previewClassesForFilter.map((c) => {
                      const cnt = (excludedPeriodsByClass[c.id] ?? []).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.defaultCurriculum})
                          {cnt > 0 ? ` — ${cnt} slot dibuang` : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tandakan kotak slot yang ingin <strong>dibuang</strong> daripada PDF bagi kelas ini (sekurang-kurangnya 1 slot dikekalkan).
                </span>
              </div>

              <div className="flex items-center gap-2">
                {activeFilterExcludedSet.size > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExcludedPeriodsByClass((prev) => {
                        const copy = { ...prev };
                        delete copy[activeFilterClass.id];
                        return copy;
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Set Semula Kelas Ini
                  </button>
                )}
                {Object.keys(excludedPeriodsByClass).length > 1 && (
                  <button
                    type="button"
                    onClick={() => setExcludedPeriodsByClass({})}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md hover:bg-rose-100 whitespace-nowrap"
                  >
                    Set Semula Semua
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5">
              {activeFilterAllPeriods.map((p) => {
                const isExcluded = activeFilterExcludedSet.has(p.periodIndex);
                const isLastRemaining =
                  !isExcluded &&
                  activeFilterExcludedSet.size >=
                    Math.max(0, activeFilterAllPeriods.length - 1);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors select-none ${
                      isLastRemaining
                        ? 'opacity-45 cursor-not-allowed bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                        : isExcluded
                        ? 'cursor-pointer bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
                        : 'cursor-pointer bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isExcluded}
                      disabled={isLastRemaining}
                      onChange={() =>
                        toggleExcludedPeriod(
                          activeFilterClass.id,
                          p.periodIndex,
                          activeFilterAllPeriods.length
                        )
                      }
                      className="rounded border-slate-300 text-rose-600 focus:ring-rose-600 shrink-0"
                    />
                    <div className="min-w-0 leading-tight">
                      <div
                        className={`font-bold text-[11px] truncate ${
                          isExcluded ? 'line-through' : ''
                        }`}
                      >
                        {p.kind === 'rehat'
                          ? 'REHAT (R)'
                          : `Slot ${p.periodNumber}`}
                      </div>
                      <div className="text-[9.5px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
                        {formatCompactTime(p.start)}-{formatCompactTime(p.end)}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {activeFilterExcludedSet.size > 0 && (
              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                {activeFilterExcludedSet.size} daripada{' '}
                {activeFilterAllPeriods.length} slot dibuang untuk kelas{' '}
                {activeFilterClass.name}. Pratonton & muat turun PDF dikemas kini serta-merta.
              </p>
            )}
          </div>
        )}

        {/* Paper Preview Area */}
        <div className="flex-1 overflow-auto p-2.5 sm:p-6">
          {!currentPage ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Tiada data jadual untuk dipratonton.
            </div>
          ) : request.mode === 'class' && 'cls' in currentPage ? (
            (() => {
              const cls = currentPage.cls;
              const track = getTrackForCurriculum(cls.defaultCurriculum);
              const allPeriods = computeClassPeriodTimes(settings, cls);
              const excludedSet = new Set(
                excludedPeriodsByClass[cls.id] ?? []
              );
              const filteredPeriods = allPeriods.filter(
                (p) => !excludedSet.has(p.periodIndex)
              );
              const periods =
                filteredPeriods.length > 0 ? filteredPeriods : allPeriods;
              const classTeacher = getClassTeacherDisplayName(cls, teachers);

              return (
                <div className="print-paper bg-white text-black mx-auto max-w-[1040px] p-4 sm:p-8 shadow-lg border border-slate-300 rounded-xs">
                  {/* Header matching Image 3 */}
                  <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2 sm:mb-1 sm:min-h-[76px]">
                    <div className="flex flex-col items-start sm:min-w-[140px]">
                      {settings.schoolLogoDataUrl && (
                        <img
                          src={settings.schoolLogoDataUrl}
                          alt="Logo Sekolah"
                          className="w-12 h-12 sm:w-16 sm:h-16 object-contain mb-1"
                        />
                      )}
                      {schoolNameUpper && (
                        <div className="text-[10px] font-bold tracking-tight uppercase">
                          {schoolNameUpper}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 text-center sm:pt-1">
                      <div className="text-base sm:text-xl font-extrabold tracking-wide uppercase">
                        JADUAL WAKTU PERSEKOLAHAN {schoolYear || '2026'}
                      </div>
                      <div className="text-sm sm:text-lg font-extrabold uppercase mt-0.5">
                        {cls.name}
                      </div>
                    </div>

                    <div className="sm:min-w-[180px] flex flex-col items-start sm:items-end justify-end sm:self-end pb-0.5">
                      <div className="text-[11px] font-semibold uppercase sm:text-right">
                        GURU KELAS :{' '}
                        {classTeacher ? classTeacher.toUpperCase() : '-'}
                      </div>
                    </div>
                  </div>

                  {/* Table matching Image 3 */}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse border-2 border-black text-center table-fixed">
                      <thead>
                        <tr>
                          <th className="border border-black w-20 py-1 bg-white" />
                          {periods.map((p) => (
                            <th
                              key={p.id}
                              className={`border border-black py-1 px-0.5 bg-white overflow-hidden align-middle ${
                                p.kind === 'rehat' ? 'w-[52px]' : ''
                              }`}
                            >
                              <div className="text-xs font-extrabold leading-tight">
                                {p.kind === 'rehat' ? 'R' : p.periodNumber}
                              </div>
                              {p.kind === 'rehat' ? (
                                <div className="text-[8px] font-bold leading-[1.15] mt-0.5">
                                  <div>{formatCompactTime(p.start)} -</div>
                                  <div>{formatCompactTime(p.end)}</div>
                                </div>
                              ) : (
                                <div className="text-[8.5px] font-bold leading-tight mt-0.5 whitespace-nowrap tracking-tight">
                                  {formatCompactTime(p.start)}-
                                  {formatCompactTime(p.end)}
                                </div>
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {days.map((dayName, dayIndex) => {
                          const dayLimit = getMaxSlotsForDay(
                            settings,
                            track,
                            dayIndex
                          );
                          return (
                            <tr key={dayName} className="h-[68px]">
                              <td className="border border-black font-extrabold text-xs uppercase bg-white">
                                {dayName}
                              </td>
                              {periods.map((p) => {
                                if (p.kind === 'rehat') {
                                  if (dayIndex !== 0) return null;
                                  return (
                                    <td
                                      key={p.id}
                                      rowSpan={days.length}
                                      className="border border-black bg-white align-middle"
                                    >
                                      <div className="flex items-center justify-center h-full">
                                        <span className="font-extrabold text-sm tracking-widest uppercase [writing-mode:vertical-rl] rotate-180">
                                          REHAT
                                        </span>
                                      </div>
                                    </td>
                                  );
                                }

                                if (p.periodIndex >= dayLimit) {
                                  return (
                                    <td
                                      key={p.id}
                                      className="border border-black bg-white"
                                    />
                                  );
                                }

                                const slot = timetable.find(
                                  (s) =>
                                    s.classId === cls.id &&
                                    s.dayIndex === dayIndex &&
                                    s.periodIndex === p.periodIndex
                                );
                                if (!slot) {
                                  return (
                                    <td
                                      key={p.id}
                                      className="border border-black bg-white"
                                    />
                                  );
                                }

                                const subj = slot.subjectId
                                  ? subjectMap.get(slot.subjectId)
                                  : undefined;
                                const mergedSubj = slot.mergedSubjectId
                                  ? subjectMap.get(slot.mergedSubjectId)
                                  : undefined;
                                const subjCode =
                                  slot.slotKind === 'perhimpunan'
                                    ? 'PER'
                                    : slot.slotKind === 'rehat'
                                    ? 'REHAT'
                                    : subj?.code ||
                                      subj?.name ||
                                      slot.customLabel ||
                                      '';
                                const mapTeacherCodes = (ids: string[]) =>
                                  ids
                                    .map(
                                      (tid) =>
                                        teacherMap.get(tid)?.code ||
                                        teacherMap.get(tid)?.name.split(' ')[0] ||
                                        ''
                                    )
                                    .filter(Boolean)
                                    .join(' / ');

                                if (mergedSubj) {
                                  const primaryIds =
                                    slot.primaryTeacherIds ??
                                    slot.teacherIds.filter(
                                      (id) => !slot.mergedTeacherIds?.includes(id)
                                    );
                                  const mergedIds = slot.mergedTeacherIds ?? [];
                                  const pTCodes = mapTeacherCodes(primaryIds);
                                  const mTCodes = mapTeacherCodes(mergedIds);
                                  const mergedCode =
                                    mergedSubj.code || mergedSubj.name;

                                  return (
                                    <td
                                      key={p.id}
                                      className="border border-black bg-white p-0 relative align-middle h-[68px]"
                                    >
                                      <svg
                                        viewBox="0 0 100 100"
                                        preserveAspectRatio="none"
                                        className="absolute inset-0 w-full h-full pointer-events-none"
                                        aria-hidden="true"
                                      >
                                        <line
                                          x1="0"
                                          y1="100"
                                          x2="100"
                                          y2="0"
                                          stroke="#000000"
                                          strokeWidth="1.2"
                                          vectorEffect="non-scaling-stroke"
                                        />
                                      </svg>
                                      <div className="relative z-10 h-full flex flex-col justify-between p-1">
                                        <div className="text-left max-w-[78%]">
                                          <div className="font-extrabold text-[11px] uppercase leading-tight truncate">
                                            {subjCode}
                                          </div>
                                          {pTCodes && (
                                            <div
                                              className={`text-[8px] font-medium uppercase ${
                                                primaryIds.length > 2
                                                  ? 'leading-tight break-words'
                                                  : 'leading-none truncate'
                                              }`}
                                            >
                                              {pTCodes}
                                            </div>
                                          )}
                                        </div>
                                        <div className="text-right max-w-[78%] self-end">
                                          <div className="font-extrabold text-[11px] uppercase leading-tight truncate">
                                            {mergedCode}
                                          </div>
                                          {mTCodes && (
                                            <div
                                              className={`text-[8px] font-medium uppercase ${
                                                mergedIds.length > 2
                                                  ? 'leading-tight break-words'
                                                  : 'leading-none truncate'
                                              }`}
                                            >
                                              {mTCodes}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                  );
                                }

                                const tCodes = mapTeacherCodes(slot.teacherIds);
                                const isMultiCoTeach = slot.teacherIds.length > 2;

                                return (
                                  <td
                                    key={p.id}
                                    className="border border-black bg-white p-1 relative align-middle"
                                  >
                                    <div className="h-full flex flex-col items-center justify-center">
                                      <span className="font-extrabold text-sm uppercase leading-tight">
                                        {subjCode}
                                      </span>
                                      {tCodes &&
                                        slot.slotKind !== 'perhimpunan' &&
                                        slot.slotKind !== 'rehat' &&
                                        isMultiCoTeach && (
                                          <div className="mt-0.5 text-[7.5px] font-semibold uppercase leading-tight text-center break-words w-full px-0.5">
                                            {tCodes}
                                          </div>
                                        )}
                                    </div>
                                    {tCodes &&
                                      slot.slotKind !== 'perhimpunan' &&
                                      slot.slotKind !== 'rehat' &&
                                      !isMultiCoTeach && (
                                        <div className="absolute bottom-0.5 left-1 text-[8.5px] font-medium uppercase leading-none truncate max-w-[92%]">
                                          {tCodes}
                                        </div>
                                      )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Footer without aSc footnote */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-medium px-2">
                    <div>BERKUATKUASA : {displayEffective}</div>
                    <div className="sm:pr-24 md:pr-44">DISAHKAN OLEH :</div>
                  </div>
                </div>
              );
            })()
          ) : request.mode === 'teacher' && 'teacher' in currentPage ? (
            (() => {
              const teacher = currentPage.teacher;
              const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
              const kssrPeriods = computeTrackPeriodTimes(
                settings,
                'KSSR_KSSM'
              );
              const teacherSlots = timetable.filter((s) =>
                s.teacherIds.includes(teacher.id)
              );
              const kokoSlotKeys = buildKokurikulumSlotKeySet(timetable);
              const teacherColumns = buildTeacherDisplayColumns({
                settings,
                teacherSlots,
                subjectMap,
                classMap,
                kp27Periods,
                kssrPeriods,
              });

              const hasSplitHeader = teacherColumns.some(
                (c) =>
                  c.isTwin || (c.isRehat && Boolean(c.rehatSecondaryLabel))
              );

              return (
                <div className="print-paper bg-white text-black mx-auto max-w-[1040px] p-4 sm:p-8 shadow-lg border border-slate-300 rounded-xs">
                  {/* Header matching Image 2 */}
                  <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2 sm:mb-1 sm:min-h-[76px]">
                    <div className="flex flex-col items-start sm:min-w-[140px]">
                      {settings.schoolLogoDataUrl && (
                        <img
                          src={settings.schoolLogoDataUrl}
                          alt="Logo Sekolah"
                          className="w-12 h-12 sm:w-16 sm:h-16 object-contain mb-1"
                        />
                      )}
                      {schoolNameUpper && (
                        <div className="text-[10px] font-bold tracking-tight uppercase">
                          {schoolNameUpper}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 text-center sm:pt-1">
                      <div className="text-base sm:text-xl font-extrabold tracking-wide uppercase">
                        JADUAL WAKTU GURU PERSEKOLAHAN {schoolYear || '2026'}
                      </div>
                      <div className="text-sm sm:text-lg font-medium uppercase mt-0.5">
                        {teacher.name}
                      </div>
                    </div>

                    <div className="hidden sm:block sm:min-w-[140px]" />
                  </div>

                  {/* Table matching Image 2 */}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse border-2 border-black text-center table-fixed">
                      <colgroup>
                        <col className="w-20" />
                        {teacherColumns.map((col) => (
                          <col
                            key={col.key}
                            className={col.isRehat ? 'w-[66px]' : undefined}
                          />
                        ))}
                      </colgroup>
                      <thead>
                        {hasSplitHeader ? (
                          <>
                            <tr>
                              <th
                                rowSpan={2}
                                className="border border-black w-20 py-1 bg-white"
                              />
                              {(() => {
                                const cells: React.ReactNode[] = [];
                                for (
                                  let i = 0;
                                  i < teacherColumns.length;
                                  i++
                                ) {
                                  const col = teacherColumns[i];
                                  const nextCol = teacherColumns[i + 1];
                                  if (
                                    col.isTwin &&
                                    col.subKind === 'pk' &&
                                    nextCol?.isTwin &&
                                    nextCol.subKind === 'pdp' &&
                                    nextCol.periodIndex === col.periodIndex
                                  ) {
                                    cells.push(
                                      <th
                                        key={`${col.periodIndex}_twin_top`}
                                        colSpan={2}
                                        className="border border-black py-0.5 px-0.5 bg-white align-middle"
                                      >
                                        <div className="text-xs font-extrabold leading-tight">
                                          {col.periodNumber}
                                        </div>
                                      </th>
                                    );
                                    i++;
                                  } else if (
                                    col.isRehat &&
                                    col.rehatSecondaryLabel
                                  ) {
                                    cells.push(
                                      <th
                                        key={`${col.key}_top`}
                                        className="border border-black py-0.5 px-0.5 bg-white overflow-hidden align-middle"
                                      >
                                        <div className="text-[8.5px] font-extrabold leading-tight">
                                          KP27
                                        </div>
                                        <div className="text-[7.5px] font-bold leading-tight whitespace-nowrap tracking-tight">
                                          {formatCompactTime(
                                            col.rehatKp27Start ?? col.start
                                          )}
                                          -
                                          {formatCompactTime(
                                            col.rehatKp27End ?? col.end
                                          )}
                                        </div>
                                      </th>
                                    );
                                  } else if (col.isRehat) {
                                    cells.push(
                                      <th
                                        key={col.key}
                                        rowSpan={2}
                                        className="border border-black py-1 px-0.5 bg-white overflow-hidden align-middle"
                                      >
                                        <div className="text-[9.5px] font-extrabold leading-tight">
                                          KP27
                                        </div>
                                        <div className="text-[8px] font-bold leading-tight mt-0.5 whitespace-nowrap tracking-tight">
                                          {formatCompactTime(
                                            col.rehatKp27Start ?? col.start
                                          )}
                                          -
                                          {formatCompactTime(
                                            col.rehatKp27End ?? col.end
                                          )}
                                        </div>
                                      </th>
                                    );
                                  } else {
                                    cells.push(
                                      <th
                                        key={col.key}
                                        rowSpan={2}
                                        className="border border-black py-1 px-0.5 bg-white overflow-hidden align-middle"
                                      >
                                        <div className="text-xs font-extrabold leading-tight">
                                          {col.periodNumber}
                                        </div>
                                        <div className="text-[8px] font-bold leading-tight mt-0.5 whitespace-nowrap tracking-tight">
                                          {formatCompactTime(col.start)}-
                                          {formatCompactTime(col.end)}
                                        </div>
                                      </th>
                                    );
                                  }
                                }
                                return cells;
                              })()}
                            </tr>
                            <tr>
                              {teacherColumns
                                .filter(
                                  (col) =>
                                    col.isTwin ||
                                    (col.isRehat &&
                                      Boolean(col.rehatSecondaryLabel))
                                )
                                .map((col) =>
                                  col.isRehat ? (
                                    <th
                                      key={`${col.key}_bottom`}
                                      className="border border-black py-0.5 px-0.5 bg-white overflow-hidden align-middle"
                                    >
                                      <div className="text-[8.5px] font-extrabold leading-tight">
                                        {col.rehatSecondaryLabel}
                                      </div>
                                      <div className="text-[7.5px] font-bold leading-tight whitespace-nowrap tracking-tight">
                                        {formatCompactTime(
                                          col.rehatSecondaryStart ?? col.start
                                        )}
                                        -
                                        {formatCompactTime(
                                          col.rehatSecondaryEnd ?? col.end
                                        )}
                                      </div>
                                    </th>
                                  ) : (
                                    <th
                                      key={`${col.key}_time`}
                                      className="border border-black py-0.5 px-0.5 bg-white overflow-hidden align-middle"
                                    >
                                      <div className="text-[7.5px] font-bold leading-tight whitespace-nowrap tracking-tight">
                                        {formatCompactTime(col.start)}-
                                        {formatCompactTime(col.end)}
                                      </div>
                                    </th>
                                  )
                                )}
                            </tr>
                          </>
                        ) : (
                          <tr>
                            <th className="border border-black w-20 py-1 bg-white" />
                            {teacherColumns.map((col) => (
                              <th
                                key={col.key}
                                className="border border-black py-1 px-0.5 bg-white overflow-hidden align-middle"
                              >
                                <div className="text-xs font-extrabold leading-tight">
                                  {col.isRehat ? 'KP27' : col.periodNumber}
                                </div>
                                <div className="text-[8px] font-bold leading-tight mt-0.5 whitespace-nowrap tracking-tight">
                                  {col.isRehat
                                    ? `${formatCompactTime(col.rehatKp27Start ?? col.start)}-${formatCompactTime(col.rehatKp27End ?? col.end)}`
                                    : `${formatCompactTime(col.start)}-${formatCompactTime(col.end)}`}
                                </div>
                              </th>
                            ))}
                          </tr>
                        )}
                      </thead>
                      <tbody>
                        {days.map((dayName, dayIndex) => (
                          <tr key={dayName} className="h-[68px]">
                            <td className="border border-black font-extrabold text-xs uppercase bg-white">
                              {dayName}
                            </td>
                            {teacherColumns.map((col) => {
                              if (col.isRehat) {
                                if (dayIndex !== 0) return null;
                                return (
                                  <td
                                    key={col.key}
                                    rowSpan={days.length}
                                    className="border border-black bg-white align-middle"
                                  >
                                    <div className="flex items-center justify-center h-full">
                                      <span className="font-extrabold text-sm tracking-widest uppercase [writing-mode:vertical-rl] rotate-180">
                                        REHAT
                                      </span>
                                    </div>
                                  </td>
                                );
                              }

                              const matching = teacherSlots.filter(
                                (s) =>
                                  s.dayIndex === dayIndex &&
                                  s.periodIndex === col.periodIndex &&
                                  col.matchesSlot(s)
                              );
                              const nonKokoMatching = matching.filter(
                                (s) => s.slotKind !== 'kokurikulum'
                              );
                              const hasTaggedKoko = matching.some(
                                (s) => s.slotKind === 'kokurikulum'
                              );
                              const hasKokoAtCell =
                                col.subKind !== 'pk' &&
                                (hasTaggedKoko ||
                                  kokoSlotKeys.has(
                                    `${dayIndex}_${col.periodIndex}`
                                  ));

                              if (nonKokoMatching.length === 0) {
                                if (hasKokoAtCell) {
                                  return (
                                    <td
                                      key={col.key}
                                      className="border border-black bg-white p-1 relative align-middle"
                                    >
                                      <div className="h-full flex items-center justify-center">
                                        <span className="font-bold text-xs sm:text-sm uppercase leading-tight">
                                          KOKU
                                        </span>
                                      </div>
                                    </td>
                                  );
                                }
                                return (
                                  <td
                                    key={col.key}
                                    className="border border-black bg-white"
                                  />
                                );
                              }

                              const slot = nonKokoMatching[0];
                              const cls = classMap.get(slot.classId);
                              const primarySubj = slot.subjectId
                                ? subjectMap.get(slot.subjectId)
                                : undefined;
                              const mergedSubj = slot.mergedSubjectId
                                ? subjectMap.get(slot.mergedSubjectId)
                                : undefined;
                              const isMergedSlot = Boolean(mergedSubj);
                              const isMergedRole = Boolean(
                                isMergedSlot &&
                                  slot.mergedTeacherIds?.includes(teacher.id)
                              );
                              const isPrimaryRole = isMergedSlot
                                ? slot.primaryTeacherIds
                                  ? slot.primaryTeacherIds.includes(teacher.id)
                                  : !isMergedRole
                                : true;
                              const activeSubj =
                                isMergedSlot && isMergedRole && !isPrimaryRole
                                  ? mergedSubj
                                  : primarySubj;
                              const subjCode = isMergedSlot
                                ? isPrimaryRole && isMergedRole
                                  ? `${primarySubj?.code || primarySubj?.name || 'SUB1'}/${mergedSubj?.code || mergedSubj?.name || 'SUB2'}`
                                  : activeSubj?.code ||
                                    activeSubj?.name ||
                                    slot.customLabel ||
                                    ''
                                : slot.slotKind === 'perhimpunan'
                                ? 'PER'
                                : primarySubj?.code ||
                                  primarySubj?.name ||
                                  slot.customLabel ||
                                  '';
                              const classLabel =
                                nonKokoMatching.length > 1
                                  ? nonKokoMatching
                                      .map(
                                        (m) =>
                                          classMap.get(m.classId)?.name ?? ''
                                      )
                                      .join('/')
                                  : cls?.name ?? '';

                              if (hasKokoAtCell) {
                                return (
                                  <td
                                    key={col.key}
                                    className="border border-black bg-white p-0 relative align-middle h-[68px]"
                                  >
                                    <svg
                                      viewBox="0 0 100 100"
                                      preserveAspectRatio="none"
                                      className="absolute inset-0 w-full h-full pointer-events-none"
                                      aria-hidden="true"
                                    >
                                      <line
                                        x1="0"
                                        y1="100"
                                        x2="100"
                                        y2="0"
                                        stroke="#000000"
                                        strokeWidth="1.2"
                                        vectorEffect="non-scaling-stroke"
                                      />
                                    </svg>
                                    <div className="relative z-10 h-full flex flex-col justify-between p-1">
                                      <div className="text-left max-w-[78%]">
                                        <div className="font-extrabold text-[11px] uppercase leading-tight truncate">
                                          {subjCode}
                                        </div>
                                        {classLabel &&
                                          slot.slotKind !== 'perhimpunan' && (
                                            <div className="text-[8.5px] font-bold uppercase leading-none truncate">
                                              {classLabel}
                                            </div>
                                          )}
                                      </div>
                                      <div className="text-right max-w-[75%] self-end">
                                        <div className="font-extrabold text-[11px] uppercase leading-tight">
                                          KOKU
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={col.key}
                                  className="border border-black bg-white p-1 relative align-middle"
                                >
                                  <div className="h-full flex items-center justify-center pb-2">
                                    <span className="font-bold text-xs sm:text-sm uppercase leading-tight">
                                      {subjCode}
                                    </span>
                                  </div>
                                  {classLabel &&
                                    slot.slotKind !== 'perhimpunan' && (
                                      <div className="absolute bottom-0.5 right-1 text-[10px] font-extrabold uppercase leading-none truncate max-w-[90%]">
                                        {classLabel}
                                      </div>
                                    )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Footer without aSc footnote */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-medium px-2">
                    <div>BERKUATKUASA : {displayEffective}</div>
                    <div className="sm:pr-24 md:pr-44">DISAHKAN OLEH :</div>
                  </div>
                </div>
              );
            })()
          ) : 'track' in currentPage ? (
            (() => {
              const periods = computeTrackPeriodTimes(
                settings,
                currentPage.track
              );
              const defaultKokoDay = getDefaultKokurikulumDayIndex(
                settings.dayPattern
              );
              const dayLimit = getMaxSlotsForDay(
                settings,
                currentPage.track,
                currentPage.dayIndex
              );
              const classPeriodsMap = new Map(
                currentPage.classes.map((c) => [
                  c.id,
                  computeClassPeriodTimes(settings, c),
                ])
              );
              const hasSpecialRecessInGroup = Boolean(
                settings.specialRecess?.enabled &&
                  currentPage.classes.some((c) =>
                    settings.specialRecess?.groups.some((g) =>
                      g.classIds.includes(c.id)
                    )
                  )
              );

              return (
                <div className="print-paper bg-white text-slate-900 mx-auto max-w-[1060px] p-6 shadow-lg border border-slate-300 rounded-xs">
                  <div className="flex items-center gap-3 mb-4">
                    {settings.schoolLogoDataUrl && (
                      <img
                        src={settings.schoolLogoDataUrl}
                        alt="Logo Sekolah"
                        className="w-12 h-12 object-contain shrink-0"
                      />
                    )}
                    <div>
                      <div className="text-sm font-extrabold uppercase">
                        {schoolNameUpper || 'JADUAL WAKTU SEKOLAH'} —{' '}
                        {currentPage.title}
                      </div>
                      <div className="text-xs text-slate-600">
                        Hari: {currentPage.dayName} · Tahun:{' '}
                        {schoolYear || '2026'}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-300 text-xs text-center">
                      <thead>
                        <tr
                          className={
                            currentPage.track === 'KP27'
                              ? 'bg-indigo-700 text-white'
                              : 'bg-blue-700 text-white'
                          }
                        >
                          <th className="border border-slate-300 px-2 py-1.5 text-left w-28">
                            Kelas
                          </th>
                          {periods.map((p) => {
                            const dayRule =
                              p.lockedSubjectByDay?.[currentPage.dayIndex] ??
                              p.lockedSubjectByDay?.[-1];
                            const hasExplicit = Boolean(
                              p.lockedSubjectByDay &&
                                Object.keys(p.lockedSubjectByDay).length > 0
                            );
                            const allGroupRehat = hasSpecialRecessInGroup
                              ? currentPage.classes.every(
                                  (c) =>
                                    classPeriodsMap.get(c.id)?.[p.periodIndex]
                                      ?.kind === 'rehat'
                                )
                              : p.kind === 'rehat';
                            const kind =
                              allGroupRehat
                                ? 'rehat'
                                : dayRule
                                ? dayRule.kind
                                : hasExplicit
                                ? 'pdp'
                                : p.kind === 'perhimpunan'
                                ? currentPage.dayIndex === 0
                                  ? 'perhimpunan'
                                  : 'pdp'
                                : p.kind === 'kokurikulum'
                                ? currentPage.dayIndex === defaultKokoDay
                                  ? 'kokurikulum'
                                  : 'pdp'
                                : p.kind === 'rehat'
                                ? 'pdp'
                                : p.kind;
                            const hdrCls =
                              kind === 'rehat'
                                ? 'bg-amber-500'
                                : kind === 'pembentukan_karakter'
                                ? 'bg-indigo-800'
                                : kind === 'literasi'
                                ? 'bg-sky-700'
                                : kind === 'numerasi'
                                ? 'bg-violet-700'
                                : kind === 'kokurikulum'
                                ? 'bg-emerald-700'
                                : kind === 'lain_lain'
                                ? 'bg-cyan-700'
                                : kind === 'perhimpunan'
                                ? 'bg-teal-700'
                                : '';
                            return (
                              <th
                                key={p.id}
                                className={`border border-slate-300 px-1 py-1.5 ${hdrCls}`}
                              >
                                <div className="text-[11px] font-bold">
                                  {kind === 'rehat'
                                    ? 'REHAT'
                                    : `Slot ${p.periodNumber}`}
                                </div>
                                <div className="text-[9px] font-normal opacity-90">
                                  {p.start}-{p.end}
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {currentPage.classes.map((cls) => {
                          const clsPeriods =
                            classPeriodsMap.get(cls.id) ?? periods;
                          return (
                          <tr key={cls.id}>
                            <td className="border border-slate-300 px-2 py-2 text-left font-bold bg-slate-50">
                              <div>{cls.name}</div>
                              <div className="text-[9.5px] font-normal text-slate-500">
                                {cls.defaultCurriculum}
                              </div>
                            </td>
                            {periods.map((p) => {
                              const clsP = clsPeriods[p.periodIndex] ?? p;
                              if (clsP.periodIndex >= dayLimit) {
                                return (
                                  <td
                                    key={p.id}
                                    className="border border-slate-300 bg-slate-100 text-[9px] text-slate-400"
                                  >
                                    Pulang Awal
                                  </td>
                                );
                              }
                              if (clsP.kind === 'rehat') {
                                return (
                                  <td
                                    key={p.id}
                                    className="border border-slate-300 bg-amber-50 text-[10px] font-bold text-amber-800 px-0.5"
                                  >
                                    <div>REHAT</div>
                                    {hasSpecialRecessInGroup && (
                                      <div className="text-[8px] font-normal text-amber-700 whitespace-nowrap">
                                        {clsP.start}-{clsP.end}
                                      </div>
                                    )}
                                  </td>
                                );
                              }
                              const slot = timetable.find(
                                (s) =>
                                  s.classId === cls.id &&
                                  s.dayIndex === currentPage.dayIndex &&
                                  s.periodIndex === p.periodIndex
                              );
                              if (!slot) {
                                return (
                                  <td
                                    key={p.id}
                                    className="border border-slate-300 bg-white"
                                  />
                                );
                              }
                              if (slot.slotKind === 'rehat') {
                                return (
                                  <td
                                    key={p.id}
                                    className="border border-slate-300 bg-amber-50 text-[10px] font-bold text-amber-800 px-0.5"
                                  >
                                    <div>REHAT</div>
                                  </td>
                                );
                              }
                              const subj = slot.subjectId
                                ? subjectMap.get(slot.subjectId)
                                : undefined;
                              const mergedSubj = slot.mergedSubjectId
                                ? subjectMap.get(slot.mergedSubjectId)
                                : undefined;
                              const code =
                                slot.slotKind === 'perhimpunan'
                                  ? 'PER'
                                  : subj?.code ||
                                    subj?.name ||
                                    slot.customLabel ||
                                    'SUB';
                              const mapTeacherCodes = (ids: string[]) =>
                                ids
                                  .map(
                                    (tid) =>
                                      teacherMap.get(tid)?.code ||
                                      teacherMap.get(tid)?.name.split(' ')[0] ||
                                      ''
                                  )
                                  .filter(Boolean)
                                  .join('/');

                              if (mergedSubj) {
                                const primaryIds =
                                  slot.primaryTeacherIds ??
                                  slot.teacherIds.filter(
                                    (id) => !slot.mergedTeacherIds?.includes(id)
                                  );
                                const mergedIds = slot.mergedTeacherIds ?? [];
                                const pTCodes = mapTeacherCodes(primaryIds);
                                const mTCodes = mapTeacherCodes(mergedIds);
                                return (
                                  <td
                                    key={p.id}
                                    className="border border-slate-300 p-0.5 align-middle"
                                  >
                                    <div className="relative h-10 rounded overflow-hidden border border-indigo-200">
                                      <svg
                                        viewBox="0 0 100 100"
                                        preserveAspectRatio="none"
                                        className="absolute inset-0 w-full h-full pointer-events-none"
                                        aria-hidden="true"
                                      >
                                        <polygon
                                          points="0,0 100,0 0,100"
                                          fill="#E0F2FE"
                                        />
                                        <polygon
                                          points="100,0 100,100 0,100"
                                          fill="#EDE9FE"
                                        />
                                        <line
                                          x1="0"
                                          y1="100"
                                          x2="100"
                                          y2="0"
                                          stroke="#6366F1"
                                          strokeWidth="1.8"
                                          vectorEffect="non-scaling-stroke"
                                        />
                                      </svg>
                                      <div className="relative z-10 h-full flex flex-col justify-between px-1 py-0.5 leading-none">
                                        <div className="text-left max-w-[82%] text-sky-950">
                                          <div className="font-extrabold text-[9.5px] truncate">
                                            {code}
                                          </div>
                                          <div
                                            className={`text-[7.5px] text-sky-900 ${
                                              primaryIds.length > 2
                                                ? 'leading-tight break-words'
                                                : 'truncate'
                                            }`}
                                          >
                                            {pTCodes || '-'}
                                          </div>
                                        </div>
                                        <div className="text-right max-w-[82%] self-end text-indigo-950">
                                          <div className="font-extrabold text-[9.5px] truncate">
                                            {mergedSubj.code || mergedSubj.name}
                                          </div>
                                          <div
                                            className={`text-[7.5px] text-indigo-900 ${
                                              mergedIds.length > 2
                                                ? 'leading-tight break-words'
                                                : 'truncate'
                                            }`}
                                          >
                                            {mTCodes || '-'}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                );
                              }

                              const tCodes = mapTeacherCodes(slot.teacherIds);
                              return (
                                <td
                                  key={p.id}
                                  className="border border-slate-300 p-1"
                                >
                                  <div className="font-extrabold text-xs">
                                    {code}
                                  </div>
                                  {tCodes && (
                                    <div
                                      className={`text-slate-600 ${
                                        slot.teacherIds.length > 2
                                          ? 'text-[8px] leading-tight break-words'
                                          : 'text-[9px]'
                                      }`}
                                    >
                                      {tCodes}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {effectiveDate.trim() && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-medium px-1">
                      <div>BERKUATKUASA : {displayEffective}</div>
                      <div className="sm:pr-24 md:pr-44">DISAHKAN OLEH :</div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : request.mode === 'relief' && 'slips' in currentPage ? (
            <div className="print-paper bg-white text-black mx-auto max-w-[1040px] min-h-[710px] p-4 sm:p-5 shadow-lg border border-slate-300 rounded-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-start">
                {currentPage.slips.map((slip) => {
                  const matchingSlot = timetable.find(
                    (s) => s.id === slip.slotId
                  );
                  const cls = classMap.get(slip.classId);
                  const subj = subjectMap.get(slip.subjectId);
                  const absTeacher = teacherMap.get(slip.absentTeacherId);
                  const relTeacher = slip.reliefTeacherId
                    ? teacherMap.get(slip.reliefTeacherId)
                    : null;
                  const formattedDate = formatDateDDMMYYYY(currentPage.date);
                  const compactTime = slip.timeLabel.replace(/\s*-\s*/g, '-');
                  const subjDisplay =
                    subj?.name ||
                    subj?.code ||
                    matchingSlot?.customActivityName ||
                    matchingSlot?.customLabel ||
                    'AKTIVITI';

                  return (
                    <div
                      key={slip.id}
                      className="border-[1.5px] border-black rounded-lg px-2.5 py-2 bg-white text-black min-h-[212px] flex flex-col"
                    >
                      {/* Header: optional school logo + optional school name + slip title */}
                      <div className="flex items-center gap-1.5 min-h-[30px] pb-1.5 border-b-[1.5px] border-black">
                        {settings.schoolLogoDataUrl && (
                          <img
                            src={settings.schoolLogoDataUrl}
                            alt="Logo Sekolah"
                            className="w-7 h-7 object-contain shrink-0"
                          />
                        )}
                        <div className="flex-1 text-center min-w-0">
                          {schoolNameUpper && (
                            <div className="text-[10px] font-extrabold uppercase tracking-tight leading-tight truncate">
                              {schoolNameUpper}
                            </div>
                          )}
                          <div className="text-[7.5px] font-bold uppercase tracking-tight leading-tight mt-0.5">
                            SLIP JADUAL GURU GANTI (RELIEF)
                          </div>
                        </div>
                      </div>

                      {/* Metadata Grid */}
                      <div className="py-1.5 space-y-0.5 text-[8.5px] leading-snug">
                        <div className="grid grid-cols-2 gap-1">
                          <div className="truncate">
                            <span className="text-slate-700">Tarikh: </span>
                            <span className="font-extrabold font-mono-tabular">
                              {formattedDate}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-700">Hari: </span>
                            <span className="font-extrabold uppercase">
                              {currentPage.dayName}
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <div className="col-span-7 truncate">
                            <span className="text-slate-700">Slot &amp; Masa: </span>
                            <span className="font-extrabold font-mono-tabular">
                              Slot {slip.periodIndex + 1} ({compactTime})
                            </span>
                          </div>
                          <div className="col-span-5 truncate">
                            <span className="text-slate-700">Kelas: </span>
                            <span className="font-extrabold uppercase">
                              {cls?.name ?? 'KELAS'}
                            </span>
                          </div>
                        </div>
                        <div className="line-clamp-2">
                          <span className="text-slate-700">Mata Pelajaran: </span>
                          <span className="font-extrabold uppercase">
                            {subjDisplay}
                          </span>
                        </div>
                      </div>

                      {/* Absent & Replacement Teachers */}
                      <div className="pt-1 border-t border-slate-300 space-y-1.5">
                        <div className="text-[8.5px] leading-snug line-clamp-2">
                          <span className="text-slate-700">
                            Guru Asal (Tidak Hadir):{' '}
                          </span>
                          <span className="font-extrabold uppercase">
                            {absTeacher?.name ?? 'GURU'}
                          </span>
                        </div>

                        <div className="bg-slate-50 border border-slate-300 rounded px-2 py-1.5">
                          <div className="text-[6.8px] font-bold uppercase tracking-wide text-slate-600 leading-none">
                            GURU PENGGANTI (RELIEF):
                          </div>
                          <div className="text-[9.5px] font-extrabold uppercase text-black leading-tight mt-0.5 line-clamp-2">
                            {relTeacher ? relTeacher.name : 'TIADA GURU LAPANG'}
                          </div>
                        </div>
                      </div>

                      {/* Blank Catatan Aktiviti */}
                      <div className="mt-auto pt-1.5 border-t border-slate-300 min-h-[26px]">
                        <div className="text-[8px] font-bold text-slate-800">
                          Catatan Aktiviti:
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
