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
  buildKokurikulumSlotKeySet,
  buildTeacherDisplayColumns,
  computeClassPeriodTimes,
  getDayNames,
} from '../utils/timeSlots';
import { CutePanelIcon, CuteSubjectIcon } from './CuteIcons';
import {
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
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
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const clashSlotIds = new Set(clashes.map((c) => c.slotId));
  const kokoSlotKeys = buildKokurikulumSlotKeySet(timetable);

  const selectedTeacher =
    teachers.find((t) => t.id === selectedTeacherId) ?? null;
  const teacherSlots = timetable.filter((s) =>
    s.teacherIds.includes(selectedTeacherId)
  );
  const teacherColumns = selectedTeacher
    ? buildTeacherDisplayColumns({
        settings,
        teacherSlots,
        subjectMap,
        classMap,
      })
    : [];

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
              Papar jadual mingguan peribadi setiap guru termasuk waktu REHAT, slot berkembar Pembentukan Karakter dan slot terkunci.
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
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                Pilih Guru:
              </label>
              <select
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                className="flex-1 sm:flex-initial min-w-0 max-w-full px-3.5 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                    {teacherColumns.some(
                      (c) =>
                        c.isTwin ||
                        (c.isRehat && Boolean(c.rehatSecondaryLabel))
                    ) ? (
                      <>
                        <tr className="bg-teal-700 text-white">
                          <th
                            rowSpan={2}
                            className="px-2.5 py-2 text-left font-bold border-r border-teal-600 w-20 min-w-[80px] align-middle sticky left-0 bg-teal-700 z-10"
                          >
                            Hari / Slot
                          </th>
                          {(() => {
                            const cells: React.ReactNode[] = [];
                            for (let i = 0; i < teacherColumns.length; i++) {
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
                                    className="px-1.5 py-1 text-center font-bold border-r border-b border-teal-500 align-middle"
                                  >
                                    <div className="text-[11px]">
                                      Slot {col.periodNumber}
                                    </div>
                                  </th>
                                );
                                i++;
                              } else if (col.isRehat && col.rehatSecondaryLabel) {
                                cells.push(
                                  <th
                                    key={`${col.key}_top`}
                                    className="px-1.5 py-1 text-center font-bold bg-amber-500 border-r border-b border-amber-400 w-[92px] min-w-[92px] align-middle"
                                  >
                                    <div className="text-[10.5px] leading-tight">
                                      KP27
                                    </div>
                                    <div className="text-[9.5px] font-mono-tabular font-normal whitespace-nowrap text-amber-50">
                                      {col.rehatKp27Start ?? col.start}-
                                      {col.rehatKp27End ?? col.end}
                                    </div>
                                  </th>
                                );
                              } else if (col.isRehat) {
                                cells.push(
                                  <th
                                    key={col.key}
                                    rowSpan={2}
                                    className="px-1.5 py-2 text-center font-bold bg-amber-500 border-r border-amber-400 w-[92px] min-w-[92px] align-middle"
                                  >
                                    <div className="text-[10.5px] leading-tight">
                                      REHAT (KP27)
                                    </div>
                                    <div className="text-[9.5px] font-mono-tabular font-normal whitespace-nowrap text-amber-50">
                                      {col.rehatKp27Start ?? col.start}-
                                      {col.rehatKp27End ?? col.end}
                                    </div>
                                  </th>
                                );
                              } else {
                                cells.push(
                                  <th
                                    key={col.key}
                                    rowSpan={2}
                                    className="px-1.5 py-2 text-center font-bold border-r border-teal-600 min-w-[78px] align-middle"
                                  >
                                    <div className="text-[11px]">
                                      Slot {col.periodNumber}
                                    </div>
                                    <div className="text-[9.5px] font-mono-tabular font-normal whitespace-nowrap text-teal-100">
                                      {col.start}-{col.end}
                                    </div>
                                  </th>
                                );
                              }
                            }
                            return cells;
                          })()}
                        </tr>
                        <tr className="bg-teal-700 text-white">
                          {teacherColumns
                            .filter(
                              (col) =>
                                col.isTwin ||
                                (col.isRehat && Boolean(col.rehatSecondaryLabel))
                            )
                            .map((col) =>
                              col.isRehat ? (
                                <th
                                  key={`${col.key}_bottom`}
                                  className="px-1.5 py-1 text-center font-bold bg-amber-600 border-r border-amber-400 w-[92px] min-w-[92px] align-middle"
                                >
                                  <div className="text-[10.5px] leading-tight">
                                    {col.rehatSecondaryLabel}
                                  </div>
                                  <div className="text-[9.5px] font-mono-tabular font-normal whitespace-nowrap text-amber-50">
                                    {col.rehatSecondaryStart ?? col.start}-
                                    {col.rehatSecondaryEnd ?? col.end}
                                  </div>
                                </th>
                              ) : (
                                <th
                                  key={`${col.key}_time`}
                                  className={`px-1.5 py-1 text-center font-mono-tabular font-normal text-[9.5px] whitespace-nowrap border-r min-w-[74px] ${
                                    col.subKind === 'pk'
                                      ? 'bg-indigo-700 border-indigo-500 text-indigo-100'
                                      : 'bg-teal-700 border-teal-600 text-teal-100'
                                  }`}
                                >
                                  {col.start}-{col.end}
                                </th>
                              )
                            )}
                        </tr>
                      </>
                    ) : (
                      <tr className="bg-teal-700 text-white">
                        <th className="px-2.5 py-2 text-left font-bold border-r border-teal-600 w-20 min-w-[80px] sticky left-0 bg-teal-700 z-10">
                          Hari / Slot
                        </th>
                        {teacherColumns.map((col) => (
                          <th
                            key={col.key}
                            className={`px-1.5 py-2 text-center font-bold border-r ${
                              col.isRehat
                                ? 'bg-amber-500 border-amber-400 w-[92px] min-w-[92px]'
                                : 'border-teal-600 min-w-[78px]'
                            }`}
                          >
                            <div className="text-[11px]">
                              {col.isRehat
                                ? 'REHAT (KP27)'
                                : `Slot ${col.periodNumber}`}
                            </div>
                            <div
                              className={`text-[9.5px] font-mono-tabular font-normal whitespace-nowrap ${
                                col.isRehat ? 'text-amber-50' : 'text-teal-100'
                              }`}
                            >
                              {col.isRehat
                                ? `${col.rehatKp27Start ?? col.start}-${col.rehatKp27End ?? col.end}`
                                : `${col.start}-${col.end}`}
                            </div>
                          </th>
                        ))}
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {days.map((dayName, dayIndex) => (
                      <tr key={dayName} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="px-2.5 py-2 font-bold text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-800 sticky left-0 z-10">
                          {dayName}
                        </td>
                        {teacherColumns.map((col) => {
                          if (col.isRehat) {
                            return (
                              <td
                                key={col.key}
                                className="bg-amber-50 dark:bg-amber-950/40 border-r border-slate-200 dark:border-slate-800 text-center text-[10px] font-bold text-amber-800 dark:text-amber-300 align-middle"
                              >
                                REHAT
                              </td>
                            );
                          }

                          const matchingSlots = teacherSlots.filter(
                            (s) =>
                              s.dayIndex === dayIndex &&
                              s.periodIndex === col.periodIndex &&
                              col.matchesSlot(s)
                          );
                          const nonKokoSlots = matchingSlots.filter(
                            (s) => s.slotKind !== 'kokurikulum'
                          );
                          const hasTaggedKoko = matchingSlots.some(
                            (s) => s.slotKind === 'kokurikulum'
                          );
                          const hasKokoAtCell =
                            col.subKind !== 'pk' &&
                            (hasTaggedKoko ||
                              kokoSlotKeys.has(`${dayIndex}_${col.periodIndex}`));
                          const isKokoOnly =
                            nonKokoSlots.length === 0 && hasKokoAtCell;
                          const hasKokoSlash =
                            nonKokoSlots.length > 0 && hasKokoAtCell;

                          const hasMultiClash = nonKokoSlots.length > 1;
                          const slot = nonKokoSlots[0];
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

                          const isPk = slot?.slotKind === 'pembentukan_karakter';
                          const isLit = slot?.slotKind === 'literasi';
                          const isNum = slot?.slotKind === 'numerasi';
                          const isLain = slot?.slotKind === 'lain_lain';
                          const clsPeriod =
                            cls && settings.specialRecess?.enabled
                              ? computeClassPeriodTimes(settings, cls).find(
                                  (cp) => cp.periodIndex === col.periodIndex
                                )
                              : undefined;
                          const hasCustomClassTime = Boolean(
                            clsPeriod &&
                              (clsPeriod.start !== col.start ||
                                clsPeriod.end !== col.end)
                          );

                          return (
                            <td
                              key={col.key}
                              className={`p-1 border-r border-slate-200 dark:border-slate-800 align-middle ${
                                isClash
                                  ? 'bg-red-50 dark:bg-red-950/60'
                                  : isKokoOnly
                                  ? 'bg-emerald-50/75 dark:bg-emerald-950/40'
                                  : isPk
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                                  : isLit
                                  ? 'bg-sky-50/70 dark:bg-sky-950/40'
                                  : isNum
                                  ? 'bg-violet-50/70 dark:bg-violet-950/40'
                                  : isLain
                                  ? 'bg-cyan-50/70 dark:bg-cyan-950/40'
                                  : ''
                              }`}
                            >
                              {hasKokoSlash && slot && cls ? (
                                <div
                                  className="relative h-14 rounded-md overflow-hidden border border-teal-300/90 dark:border-teal-700"
                                  title={`${displaySubjText} (${cls.name}${
                                    hasCustomClassTime && clsPeriod
                                      ? ` · ${clsPeriod.start}-${clsPeriod.end}`
                                      : ''
                                  }) / Kokurikulum (KOKU)`}
                                >
                                  <svg
                                    viewBox="0 0 100 100"
                                    preserveAspectRatio="none"
                                    className="absolute inset-0 w-full h-full pointer-events-none"
                                    aria-hidden="true"
                                  >
                                    <polygon
                                      points="0,0 100,0 0,100"
                                      fill="#F0FDFA"
                                    />
                                    <polygon
                                      points="100,0 100,100 0,100"
                                      fill="#DCFCE7"
                                    />
                                    <line
                                      x1="0"
                                      y1="100"
                                      x2="100"
                                      y2="0"
                                      stroke="#0D9488"
                                      strokeWidth="2"
                                      vectorEffect="non-scaling-stroke"
                                    />
                                  </svg>
                                  {(slot.locked || isClash) && (
                                    <div className="flex items-center gap-0.5 absolute top-0.5 right-0.5 z-20">
                                      {slot.locked && (
                                        <Lock className="w-2.5 h-2.5 text-amber-600" />
                                      )}
                                      {isClash && (
                                        <AlertTriangle className="w-3 h-3 text-red-600" />
                                      )}
                                    </div>
                                  )}
                                  <div className="relative z-10 h-full flex flex-col justify-between px-1.5 py-1 leading-tight">
                                    <div className="text-left max-w-[82%] text-slate-900">
                                      <div className="flex items-center gap-0.5">
                                        {subj && (
                                          <CuteSubjectIcon
                                            iconKey={subj.iconKey}
                                            color={
                                              isClash ? '#DC2626' : subj.color
                                            }
                                            size={10}
                                          />
                                        )}
                                        <span className="font-extrabold text-xs leading-none truncate">
                                          {displaySubjText}
                                        </span>
                                      </div>
                                      <div className="text-[9px] font-bold text-slate-600 leading-none mt-0.5 truncate">
                                        {cls.name}
                                      </div>
                                    </div>
                                    <div className="text-right max-w-[75%] self-end text-emerald-950">
                                      <span className="font-extrabold text-xs leading-none uppercase">
                                        KOKU
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ) : slot && cls ? (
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
                                  {hasCustomClassTime && clsPeriod && (
                                    <div className="text-[8.5px] font-mono-tabular text-amber-700 dark:text-amber-300 leading-none">
                                      {clsPeriod.start}-{clsPeriod.end}
                                    </div>
                                  )}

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
                                          : subj?.name ||
                                            slot.customActivityName ||
                                            slot.customLabel ||
                                            undefined
                                      }
                                    >
                                      {displaySubjText}
                                    </span>
                                  </div>

                                  {hasMultiClash && (
                                    <div className="text-[9.5px] font-bold text-red-700 dark:text-red-300">
                                      Bertembung {nonKokoSlots.length} kelas!
                                    </div>
                                  )}
                                </div>
                              ) : isKokoOnly ? (
                                <div
                                  className="h-9 flex items-center justify-center"
                                  title="Kokurikulum"
                                >
                                  <span className="font-extrabold text-sm tracking-tight uppercase text-emerald-900 dark:text-emerald-200">
                                    KOKU
                                  </span>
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
