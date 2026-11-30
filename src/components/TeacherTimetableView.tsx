import React, { useEffect, useState } from 'react';
import {
  ClashInfo,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import {
  computeTrackPeriodTimes,
  getDayNames,
  getTrackForCurriculum,
} from '../utils/timeSlots';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import {
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  Users,
} from 'lucide-react';

interface TeacherTimetableViewProps {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  clashes: ClashInfo[];
  onExportTeacherPDF: (teacherId: string | 'ALL') => void;
  onExportExcel: () => void;
}

export const TeacherTimetableView: React.FC<TeacherTimetableViewProps> = ({
  settings,
  teachers,
  classes,
  subjects,
  timetable,
  clashes,
  onExportTeacherPDF,
  onExportExcel,
}) => {
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    teachers[0]?.id ?? ''
  );

  useEffect(() => {
    if (
      teachers.length > 0 &&
      !teachers.some((t) => t.id === selectedTeacherId)
    ) {
      setSelectedTeacherId(teachers[0].id);
    }
  }, [teachers, selectedTeacherId]);

  const days = getDayNames(settings.dayPattern);
  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');
  const maxSlots = Math.max(kp27Periods.length, kssrPeriods.length);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const clashSlotIds = new Set(clashes.map((c) => c.slotId));

  const selectedTeacher =
    teachers.find((t) => t.id === selectedTeacherId) ?? null;
  const teacherSlots = timetable.filter((s) =>
    s.teacherIds.includes(selectedTeacherId)
  );
  const teacherTracks = new Set(
    teacherSlots.map((s) => {
      const c = classMap.get(s.classId);
      return getTrackForCurriculum(c?.defaultCurriculum ?? s.curriculum);
    })
  );
  const primaryPeriods =
    teacherTracks.size === 1 && teacherTracks.has('KP27')
      ? kp27Periods
      : kssrPeriods.length > 0
      ? kssrPeriods
      : kp27Periods;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <CutePanelIcon kind="jadual-guru" active />
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Jadual Individu Guru
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Papar jadual mingguan peribadi setiap guru termasuk waktu REHAT, slot terkunci dan rakan Co-Teaching.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!selectedTeacher || timetable.length === 0}
            onClick={() => onExportTeacherPDF(selectedTeacherId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            PDF Guru Ini
          </button>
          <button
            type="button"
            disabled={teachers.length === 0 || timetable.length === 0}
            onClick={() => onExportTeacherPDF('ALL')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            PDF Semua Guru
          </button>
          <button
            type="button"
            disabled={timetable.length === 0}
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Eksport Excel
          </button>
          <button
            type="button"
            disabled={!selectedTeacher || timetable.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {teachers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Tiada guru berdaftar
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Daftar guru di panel Daftar Guru dan jana jadual terlebih dahulu.
          </p>
        </div>
      ) : (
        <>
          <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pilih Guru:
              </label>
              <select
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                className="px-3.5 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
            </div>
            {selectedTeacher && (
              <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                Beban Mengajar:{' '}
                <strong
                  className={
                    teacherSlots.length > selectedTeacher.maxPeriodsPerWeek
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-900 dark:text-white'
                  }
                >
                  {teacherSlots.length} / {selectedTeacher.maxPeriodsPerWeek}{' '}
                  waktu
                </strong>
              </div>
            )}
          </div>

          {selectedTeacher && (
            <div className="print-area bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className="w-9 h-9 rounded-xl text-white text-sm font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: selectedTeacher.avatarColor }}
                  >
                    {selectedTeacher.code.slice(0, 2)}
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Jadual Individu: {selectedTeacher.name} (
                      {selectedTeacher.code})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {settings.schoolName ? `${settings.schoolName} · ` : ''}
                      Jumlah Masa Mengajar: {teacherSlots.length} waktu seminggu
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-teal-700 text-white">
                      <th className="px-2.5 py-2 text-left font-bold border-r border-teal-600 w-20 min-w-[80px]">
                        Hari / Slot
                      </th>
                      {Array.from({ length: maxSlots }).map((_, idx) => {
                        const pInfo =
                          primaryPeriods[idx] ??
                          kssrPeriods[idx] ??
                          kp27Periods[idx];
                        const isRehatCol = pInfo?.kind === 'rehat';
                        return (
                          <th
                            key={idx}
                            className={`px-1.5 py-2 text-center font-bold border-r ${
                              isRehatCol
                                ? 'bg-amber-500 border-amber-400 w-[68px] min-w-[68px]'
                                : 'border-teal-600 min-w-[78px]'
                            }`}
                          >
                            <div className="text-[11px]">
                              {isRehatCol ? 'REHAT' : `Slot ${idx + 1}`}
                            </div>
                            <div
                              className={`text-[9.5px] font-mono-tabular font-normal whitespace-nowrap ${
                                isRehatCol ? 'text-amber-50' : 'text-teal-100'
                              }`}
                            >
                              {pInfo ? `${pInfo.start}-${pInfo.end}` : ''}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {days.map((dayName, dayIndex) => (
                      <tr key={dayName} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="px-2.5 py-2 font-bold text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/70 border-r border-slate-200 dark:border-slate-800">
                          {dayName}
                        </td>
                        {Array.from({ length: maxSlots }).map((_, pIdx) => {
                          const matchingSlots = teacherSlots.filter(
                            (s) =>
                              s.dayIndex === dayIndex && s.periodIndex === pIdx
                          );
                          const hasMultiClash = matchingSlots.length > 1;
                          const slot = matchingSlots[0];
                          const primarySubj = slot?.subjectId
                            ? subjectMap.get(slot.subjectId)
                            : undefined;
                          const mergedSubj = slot?.mergedSubjectId
                            ? subjectMap.get(slot.mergedSubjectId)
                            : undefined;
                          const isMergedSlot = Boolean(slot && mergedSubj);
                          const isMergedTeacherRole = Boolean(
                            isMergedSlot &&
                              slot?.mergedTeacherIds?.includes(selectedTeacher.id)
                          );
                          const isPrimaryTeacherRole = isMergedSlot
                            ? slot?.primaryTeacherIds
                              ? slot.primaryTeacherIds.includes(
                                  selectedTeacher.id
                                )
                              : !isMergedTeacherRole
                            : true;

                          const subj =
                            isMergedSlot &&
                            isMergedTeacherRole &&
                            !isPrimaryTeacherRole
                              ? mergedSubj
                              : primarySubj;
                          const displaySubjText = isMergedSlot
                            ? isPrimaryTeacherRole && isMergedTeacherRole
                              ? `${primarySubj?.code || primarySubj?.name || 'SUB 1'}/${mergedSubj?.code || mergedSubj?.name || 'SUB 2'}`
                              : subj?.code ||
                                subj?.name ||
                                slot?.customLabel ||
                                'Aktiviti'
                            : primarySubj
                            ? primarySubj.code || primarySubj.name
                            : slot?.slotKind === 'perhimpunan'
                            ? 'PER'
                            : slot?.customLabel || 'Aktiviti';
                          const cls = slot
                            ? classMap.get(slot.classId)
                            : undefined;
                          const isClash =
                            hasMultiClash ||
                            (slot ? clashSlotIds.has(slot.id) : false);
                          const sameSubjectTeacherIds = slot
                            ? isMergedSlot
                              ? isPrimaryTeacherRole && !isMergedTeacherRole
                                ? slot.primaryTeacherIds ?? []
                                : isMergedTeacherRole && !isPrimaryTeacherRole
                                ? slot.mergedTeacherIds ?? []
                                : []
                              : slot.teacherIds
                            : [];
                          const partners = sameSubjectTeacherIds
                            .filter((id) => id !== selectedTeacher.id)
                            .map(
                              (id) =>
                                teacherMap.get(id)?.code ||
                                teacherMap.get(id)?.name.split(' ')[0] ||
                                ''
                            )
                            .filter(Boolean);
                          const isSameSubjectCoTeach = isMergedSlot
                            ? partners.length > 0
                            : Boolean(slot?.isCoTeaching);
                          const isRehatSlot =
                            matchingSlots.length === 0 &&
                            (primaryPeriods[pIdx]?.kind === 'rehat' ||
                              kssrPeriods[pIdx]?.kind === 'rehat' ||
                              kp27Periods[pIdx]?.kind === 'rehat');

                          if (isRehatSlot) {
                            return (
                              <td
                                key={pIdx}
                                className="bg-amber-50 dark:bg-amber-950/40 border-r border-slate-200 dark:border-slate-800 text-center text-[10px] font-bold text-amber-800 dark:text-amber-300 align-middle"
                              >
                                REHAT
                              </td>
                            );
                          }

                          const isLit = slot?.slotKind === 'literasi';
                          const isNum = slot?.slotKind === 'numerasi';

                          return (
                            <td
                              key={pIdx}
                              className={`p-1 border-r border-slate-200 dark:border-slate-800 align-middle ${
                                isClash
                                  ? 'bg-red-50 dark:bg-red-950/60'
                                  : isSameSubjectCoTeach
                                  ? 'co-teaching-slash-cell'
                                  : isLit
                                  ? 'bg-sky-50/70 dark:bg-sky-950/40'
                                  : isNum
                                  ? 'bg-violet-50/70 dark:bg-violet-950/40'
                                  : ''
                              }`}
                            >
                              {slot && cls ? (
                                <div className="relative rounded-md px-1 py-1 text-center space-y-0.5">
                                  {(slot.locked || isClash) && (
                                    <div className="flex items-center gap-0.5 absolute top-0.5 right-0.5">
                                      {slot.locked && (
                                        <Lock className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                      )}
                                      {isClash && (
                                        <AlertTriangle className="w-3 h-3 text-red-600 dark:text-red-400" />
                                      )}
                                    </div>
                                  )}

                                  <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate px-2">
                                    {cls.name}
                                  </div>

                                  <div className="flex items-center justify-center gap-1">
                                    {subj && (
                                      <CuteSubjectIcon
                                        iconKey={subj.iconKey}
                                        color={
                                          isClash ? '#DC2626' : subj.color
                                        }
                                        size={13}
                                      />
                                    )}
                                    <span
                                      className="truncate font-extrabold text-sm tracking-tight text-slate-900 dark:text-slate-100"
                                      title={
                                        isMergedSlot &&
                                        isPrimaryTeacherRole &&
                                        isMergedTeacherRole
                                          ? `${primarySubj?.name || ''} / ${mergedSubj?.name || ''}`
                                          : subj?.name || slot.customLabel || undefined
                                      }
                                    >
                                      {displaySubjText}
                                    </span>
                                  </div>

                                  {partners.length > 0 && (
                                    <div className="flex items-center justify-center gap-0.5 text-[9.5px] font-bold text-indigo-700 dark:text-indigo-300 font-mono-tabular">
                                      <Users className="w-2.5 h-2.5" />+
                                      {partners.join('/')}
                                    </div>
                                  )}

                                  {hasMultiClash && (
                                    <div className="text-[9.5px] font-bold text-red-700 dark:text-red-300">
                                      Bertembung {matchingSlots.length} kelas!
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="h-9 flex items-center justify-center text-slate-300 dark:text-slate-600">
                                  —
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
            </div>
          )}
        </>
      )}
    </div>
  );
};
