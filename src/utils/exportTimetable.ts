import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  DailyAttendanceRecord,
  ReliefAssignment,
  ScheduleTrack,
  SchoolClass,
  SchoolSettings,
  Subject,
  SubjectMapping,
  Teacher,
  TimetableSlot,
} from '../types/timetable';
import {
  computeTrackPeriodTimes,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
  PeriodTimeInfo,
} from './timeSlots';
import {
  expandMappingToPeriods,
  getEffectiveMultiTeacherMode,
} from './scheduler';

interface ExportContext {
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  mappings: SubjectMapping[];
  timetable: TimetableSlot[];
}

function getSchoolHeaderText(settings: SchoolSettings): string {
  const levelLabel =
    settings.schoolLevel === 'rendah' ? 'SEKOLAH RENDAH' : 'SEKOLAH MENENGAH';
  return settings.schoolName.trim()
    ? `${settings.schoolName.trim().toUpperCase()} (${levelLabel})`
    : `JADUAL WAKTU ${levelLabel}`;
}

interface SlotCellMeta {
  type: 'empty' | 'rehat' | 'early' | 'slot';
  subjectText: string;
  teacherText: string;
  slotKind?: string;
  isCoTeach?: boolean;
  coT1?: string;
  coT2?: string;
  locked?: boolean;
}

interface TeacherCellMeta {
  type: 'empty' | 'rehat' | 'slot';
  classText: string;
  subjectText: string;
  partnerText?: string;
  slotKind?: string;
  isCoTeach?: boolean;
}

function getHeaderFillForKind(
  kind: string,
  defaultColor: [number, number, number]
): [number, number, number] {
  if (kind === 'rehat') return [245, 158, 11];
  if (kind === 'pembentukan_karakter') return [55, 48, 163];
  if (kind === 'literasi') return [3, 105, 161];
  if (kind === 'numerasi') return [109, 40, 217];
  if (kind === 'kokurikulum') return [4, 120, 87];
  if (kind === 'perhimpunan') return [15, 118, 110];
  return defaultColor;
}

function getCellTintForKind(
  kind?: string
): [number, number, number] | null {
  if (kind === 'rehat') return [254, 243, 199];
  if (kind === 'early') return [241, 245, 249];
  if (kind === 'perhimpunan') return [240, 253, 250];
  if (kind === 'pembentukan_karakter') return [238, 242, 255];
  if (kind === 'literasi') return [240, 249, 255];
  if (kind === 'numerasi') return [245, 243, 255];
  if (kind === 'kokurikulum') return [236, 253, 245];
  return null;
}

function buildSlotCellMeta(
  slot: TimetableSlot | undefined,
  kind: string,
  subjectMap: Map<string, Subject>,
  teacherMap: Map<string, Teacher>
): SlotCellMeta {
  if (kind === 'rehat') {
    return { type: 'rehat', subjectText: 'REHAT', teacherText: '' };
  }
  if (!slot) {
    return { type: 'empty', subjectText: '', teacherText: '' };
  }
  if (slot.slotKind === 'perhimpunan') {
    return {
      type: 'slot',
      subjectText: 'PER',
      teacherText: '',
      slotKind: 'perhimpunan',
      locked: slot.locked,
    };
  }

  const subj = slot.subjectId ? subjectMap.get(slot.subjectId) : undefined;
  const fallbackLabel =
    slot.customLabel ||
    (slot.slotKind === 'pembentukan_karakter'
      ? 'P. Karakter'
      : slot.slotKind === 'literasi'
      ? 'Literasi'
      : slot.slotKind === 'numerasi'
      ? 'Numerasi'
      : slot.slotKind === 'kokurikulum'
      ? 'Kokurikulum'
      : 'SUB');
  const subjectText = subj?.code || subj?.name || fallbackLabel;

  const tCodes = slot.teacherIds
    .map(
      (tid) =>
        teacherMap.get(tid)?.code ||
        teacherMap.get(tid)?.name.split(' ')[0] ||
        ''
    )
    .filter(Boolean);

  const isCoTeach = Boolean(slot.isCoTeaching) && tCodes.length >= 2;
  return {
    type: 'slot',
    subjectText,
    teacherText: tCodes.join('/'),
    slotKind: slot.slotKind,
    isCoTeach,
    coT1: isCoTeach ? tCodes[0] : undefined,
    coT2: isCoTeach ? tCodes.slice(1).join('/') : undefined,
    locked: slot.locked,
  };
}

function drawSlotCellInPDF(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  meta: SlotCellMeta
): void {
  if (meta.type === 'early') {
    doc.setFillColor(241, 245, 249);
    doc.rect(x, y, w, h, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, y, w, h, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text('Pulang Awal', x + w / 2, y + h / 2 + 1, { align: 'center' });
    return;
  }

  if (meta.type === 'rehat') {
    doc.setFillColor(254, 243, 199);
    doc.rect(x, y, w, h, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, y, w, h, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(146, 64, 14);
    doc.text('REHAT', x + w / 2, y + h / 2 + 1, { align: 'center' });
    return;
  }

  if (meta.type === 'empty') {
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, w, h, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, y, w, h, 'S');
    return;
  }

  const tint = getCellTintForKind(meta.slotKind);
  if (tint) {
    doc.setFillColor(tint[0], tint[1], tint[2]);
  } else {
    doc.setFillColor(255, 255, 255);
  }
  doc.rect(x, y, w, h, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(x, y, w, h, 'S');

  const centerX = x + w / 2;

  if (meta.slotKind === 'perhimpunan' || !meta.teacherText) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(meta.subjectText, centerX, y + h / 2 + 1.2, {
      align: 'center',
      maxWidth: w - 2,
    });
    return;
  }

  if (meta.isCoTeach && meta.coT1 && meta.coT2) {
    // Centered larger bold subject on top half
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text(meta.subjectText, centerX, y + 4.3, {
      align: 'center',
      maxWidth: w - 2,
    });

    // Mini diagonal co-teach box matching system UI
    const boxX = x + 1.2;
    const boxY = y + 5.5;
    const boxW = Math.max(4, w - 2.4);
    const boxH = Math.max(5.5, h - 6.7);

    doc.setFillColor(224, 242, 254); // light sky top-left
    doc.triangle(boxX, boxY, boxX + boxW, boxY, boxX, boxY + boxH, 'F');
    doc.setFillColor(237, 233, 254); // light violet bottom-right
    doc.triangle(
      boxX + boxW,
      boxY,
      boxX + boxW,
      boxY + boxH,
      boxX,
      boxY + boxH,
      'F'
    );
    doc.setDrawColor(99, 102, 241);
    doc.line(boxX, boxY + boxH, boxX + boxW, boxY);
    doc.setDrawColor(199, 210, 254);
    doc.rect(boxX, boxY, boxW, boxH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(23, 37, 84);
    doc.text(meta.coT1, boxX + 1, boxY + 2.5, { maxWidth: boxW - 2 });
    doc.setTextColor(49, 46, 129);
    doc.text(meta.coT2, boxX + boxW - 1, boxY + boxH - 1, {
      align: 'right',
      maxWidth: boxW - 2,
    });
    return;
  }

  // Standard centered enlarged subject code + centered teacher code below
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(meta.subjectText, centerX, y + h / 2 - 0.3, {
    align: 'center',
    maxWidth: w - 2,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(71, 85, 105);
  doc.text(meta.teacherText, centerX, y + h / 2 + 3.4, {
    align: 'center',
    maxWidth: w - 2,
  });
}

function buildCompactPeriodWidths(
  periods: PeriodTimeInfo[],
  firstColWidth: number,
  totalWidth = 277
): Record<number, { cellWidth: number }> {
  const remaining = totalWidth - firstColWidth;
  const rehatCount = periods.filter((p) => p.kind === 'rehat').length;
  const rehatW = Math.min(13, Math.max(10, remaining / Math.max(1, periods.length * 1.45)));
  const regularCount = Math.max(1, periods.length - rehatCount);
  const regularW = (remaining - rehatCount * rehatW) / regularCount;

  const styles: Record<number, { cellWidth: number }> = {};
  periods.forEach((p, idx) => {
    styles[idx + 1] = {
      cellWidth: p.kind === 'rehat' ? rehatW : regularW,
    };
  });
  return styles;
}

function formatSlotTextForGrid(
  slot: TimetableSlot | undefined,
  kind: string,
  subjectMap: Map<string, Subject>,
  teacherMap: Map<string, Teacher>
): string {
  if (kind === 'rehat') return 'REHAT';
  if (!slot) {
    if (kind === 'perhimpunan') return 'PER';
    if (kind === 'pembentukan_karakter') return 'P. Karakter';
    if (kind === 'literasi') return 'Literasi';
    if (kind === 'numerasi') return 'Numerasi';
    if (kind === 'kokurikulum') return 'Kokurikulum';
    return '-';
  }

  if (slot.slotKind === 'perhimpunan') {
    return 'PER';
  }

  const subj = slot.subjectId ? subjectMap.get(slot.subjectId) : undefined;
  const fallbackLabel =
    slot.customLabel ||
    (slot.slotKind === 'pembentukan_karakter'
      ? 'P. Karakter'
      : slot.slotKind === 'literasi'
      ? 'Literasi'
      : slot.slotKind === 'numerasi'
      ? 'Numerasi'
      : slot.slotKind === 'kokurikulum'
      ? 'Kokurikulum'
      : 'SUB');

  const tCodes = slot.teacherIds
    .map(
      (tid) =>
        teacherMap.get(tid)?.code ||
        teacherMap.get(tid)?.name.split(' ')[0] ||
        ''
    )
    .filter(Boolean)
    .join('/');
  return `${subj?.code || subj?.name || fallbackLabel}${
    tCodes ? ` (${tCodes})` : ''
  }`;
}

export function exportMasterTimetablePDF(ctx: ExportContext): void {
  const { settings, teachers, classes, subjects, timetable } = ctx;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const days = getDayNames(settings.dayPattern);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const defaultKokoDay = getDefaultKokurikulumDayIndex(settings.dayPattern);

  const allTracks: { track: ScheduleTrack; title: string; classes: SchoolClass[] }[] = [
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
  const tracks = allTracks.filter((g) => g.classes.length > 0);

  let isFirstPage = true;

  tracks.forEach((group) => {
    const periods = computeTrackPeriodTimes(settings, group.track);
    const defaultHeaderRgb: [number, number, number] =
      group.track === 'KP27' ? [67, 56, 202] : [29, 78, 216];
    const firstColW = 24;
    const periodColStyles = buildCompactPeriodWidths(periods, firstColW, 277);

    days.forEach((dayName, dayIndex) => {
      if (!isFirstPage) doc.addPage();
      isFirstPage = false;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`${getSchoolHeaderText(settings)} — ${group.title}`, 10, 12);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Hari: ${dayName}  |  Jumlah Kelas: ${group.classes.length}`,
        10,
        17.5
      );

      const headerKinds = periods.map((p) => {
        const dayRule =
          p.lockedSubjectByDay?.[dayIndex] ?? p.lockedSubjectByDay?.[-1];
        const hasExplicitLocks = Boolean(
          p.lockedSubjectByDay && Object.keys(p.lockedSubjectByDay).length > 0
        );
        return p.kind === 'rehat'
          ? 'rehat'
          : dayRule
          ? dayRule.kind
          : hasExplicitLocks
          ? 'pdp'
          : p.kind === 'perhimpunan'
          ? dayIndex === 0
            ? 'perhimpunan'
            : 'pdp'
          : p.kind === 'kokurikulum'
          ? dayIndex === defaultKokoDay
            ? 'kokurikulum'
            : 'pdp'
          : p.kind;
      });

      const headRow = [
        'Kelas / Aliran',
        ...periods.map((p, idx) =>
          headerKinds[idx] === 'rehat'
            ? `REHAT\n${p.start}-${p.end}`
            : `Slot ${p.periodNumber}\n${p.start}-${p.end}`
        ),
      ];

      const dayLimit = getMaxSlotsForDay(settings, group.track, dayIndex);
      const cellMeta: SlotCellMeta[][] = [];
      const bodyRows = group.classes.map((cls) => {
        const rowMeta: SlotCellMeta[] = [];
        const row: string[] = [`${cls.name}\n${cls.defaultCurriculum}`];
        for (const p of periods) {
          if (p.periodIndex >= dayLimit) {
            rowMeta.push({ type: 'early', subjectText: '', teacherText: '' });
            row.push('');
            continue;
          }
          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === p.periodIndex
          );
          rowMeta.push(
            buildSlotCellMeta(slot, p.kind, subjectMap, teacherMap)
          );
          row.push('');
        }
        cellMeta.push(rowMeta);
        return row;
      });

      autoTable(doc, {
        startY: 21,
        margin: { left: 10, right: 10 },
        head: [headRow],
        body: bodyRows,
        theme: 'grid',
        styles: {
          fontSize: 6.8,
          cellPadding: 1.2,
          halign: 'center',
          valign: 'middle',
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          minCellHeight: 12.5,
        },
        headStyles: {
          fillColor: defaultHeaderRgb,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 6.8,
          minCellHeight: 10,
        },
        columnStyles: {
          0: {
            halign: 'left',
            fontStyle: 'bold',
            cellWidth: firstColW,
            fillColor: [248, 250, 252],
            textColor: [15, 23, 42],
          },
          ...periodColStyles,
        },
        didParseCell: (data) => {
          if (data.section === 'head' && data.column.index >= 1) {
            const k = headerKinds[data.column.index - 1];
            data.cell.styles.fillColor = getHeaderFillForKind(
              k,
              defaultHeaderRgb
            );
          }
          if (data.section === 'body' && data.column.index >= 1) {
            data.cell.text = [''];
          }
        },
        didDrawCell: (data) => {
          if (data.section === 'body' && data.column.index >= 1) {
            const meta = cellMeta[data.row.index]?.[data.column.index - 1];
            if (meta) {
              drawSlotCellInPDF(
                doc,
                data.cell.x,
                data.cell.y,
                data.cell.width,
                data.cell.height,
                meta
              );
            }
          }
        },
      });
    });
  });

  doc.save('Jadual_Induk_Sekolah.pdf');
}

export function exportClassTimetablePDF(
  ctx: ExportContext,
  selectedClassId: string | 'ALL'
): void {
  const { settings, teachers, classes, subjects, timetable } = ctx;
  const targetClasses =
    selectedClassId === 'ALL'
      ? classes
      : classes.filter((c) => c.id === selectedClassId);
  if (targetClasses.length === 0) return;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const days = getDayNames(settings.dayPattern);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  targetClasses.forEach((cls, idx) => {
    if (idx > 0) doc.addPage();
    const track = getTrackForCurriculum(cls.defaultCurriculum);
    const periods = computeTrackPeriodTimes(settings, track);
    const defaultHeaderRgb: [number, number, number] =
      track === 'KP27' ? [67, 56, 202] : [29, 78, 216];
    const firstColW = 22;
    const periodColStyles = buildCompactPeriodWidths(periods, firstColW, 277);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(getSchoolHeaderText(settings), 10, 12);

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Jadual Kelas: ${cls.name}  |  Aliran: ${cls.defaultCurriculum}`,
      10,
      17.5
    );

    const headerKinds = periods.map((p) => {
      const allDayKind = p.lockedSubjectByDay?.[-1]?.kind;
      const hasSpecificOnly =
        Boolean(
          p.lockedSubjectByDay && Object.keys(p.lockedSubjectByDay).length > 0
        ) && !allDayKind;
      return p.kind === 'rehat'
        ? 'rehat'
        : allDayKind
        ? allDayKind
        : hasSpecificOnly
        ? 'pdp'
        : p.kind === 'pembentukan_karakter' ||
          p.kind === 'literasi' ||
          p.kind === 'numerasi'
        ? p.kind
        : 'pdp';
    });

    const headRow = [
      'Hari / Slot',
      ...periods.map((p, i) =>
        headerKinds[i] === 'rehat'
          ? `REHAT\n${p.start}-${p.end}`
          : `Slot ${p.periodNumber}\n${p.start}-${p.end}`
      ),
    ];

    const cellMeta: SlotCellMeta[][] = [];
    const bodyRows = days.map((dayName, dayIndex) => {
      const dayLimit = getMaxSlotsForDay(settings, track, dayIndex);
      const rowMeta: SlotCellMeta[] = [];
      const row: string[] = [dayName];
      for (const p of periods) {
        if (p.periodIndex >= dayLimit) {
          rowMeta.push({ type: 'early', subjectText: '', teacherText: '' });
          row.push('');
          continue;
        }
        const slot = timetable.find(
          (s) =>
            s.classId === cls.id &&
            s.dayIndex === dayIndex &&
            s.periodIndex === p.periodIndex
        );
        rowMeta.push(buildSlotCellMeta(slot, p.kind, subjectMap, teacherMap));
        row.push('');
      }
      cellMeta.push(rowMeta);
      return row;
    });

    autoTable(doc, {
      startY: 21,
      margin: { left: 10, right: 10 },
      head: [headRow],
      body: bodyRows,
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 1.2,
        halign: 'center',
        valign: 'middle',
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        minCellHeight: 14,
      },
      headStyles: {
        fillColor: defaultHeaderRgb,
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 6.8,
        minCellHeight: 10,
      },
      columnStyles: {
        0: {
          halign: 'left',
          fontStyle: 'bold',
          cellWidth: firstColW,
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
        },
        ...periodColStyles,
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 1) {
          const k = headerKinds[data.column.index - 1];
          data.cell.styles.fillColor = getHeaderFillForKind(
            k,
            defaultHeaderRgb
          );
        }
        if (data.section === 'body' && data.column.index >= 1) {
          data.cell.text = [''];
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index >= 1) {
          const meta = cellMeta[data.row.index]?.[data.column.index - 1];
          if (meta) {
            drawSlotCellInPDF(
              doc,
              data.cell.x,
              data.cell.y,
              data.cell.width,
              data.cell.height,
              meta
            );
          }
        }
      },
    });
  });

  const filename =
    selectedClassId === 'ALL'
      ? 'Jadual_Semua_Kelas.pdf'
      : `Jadual_Kelas_${targetClasses[0].name.replace(/\s+/g, '_')}.pdf`;
  doc.save(filename);
}

export function exportTeacherTimetablePDF(
  ctx: ExportContext,
  selectedTeacherId: string | 'ALL'
): void {
  const { settings, teachers, classes, subjects, timetable } = ctx;
  const targetTeachers =
    selectedTeacherId === 'ALL'
      ? teachers
      : teachers.filter((t) => t.id === selectedTeacherId);
  if (targetTeachers.length === 0) return;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const days = getDayNames(settings.dayPattern);
  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  targetTeachers.forEach((teacher, idx) => {
    if (idx > 0) doc.addPage();

    const teacherSlots = timetable.filter((s) => s.teacherIds.includes(teacher.id));
    const maxSlots = Math.max(kp27Periods.length, kssrPeriods.length);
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
    const headerPeriods = Array.from({ length: maxSlots }, (_, i) => {
      return (
        primaryPeriods[i] ??
        kssrPeriods[i] ??
        kp27Periods[i]
      );
    }).filter((p): p is PeriodTimeInfo => Boolean(p));

    const firstColW = 22;
    const slotColStyles = buildCompactPeriodWidths(headerPeriods, firstColW, 277);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(getSchoolHeaderText(settings), 10, 12);

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Jadual Individu Guru: ${teacher.name} (${teacher.code})  |  Jumlah Masa: ${teacherSlots.length} / ${teacher.maxPeriodsPerWeek} waktu`,
      10,
      17.5
    );

    const headRow = [
      'Hari / Slot',
      ...Array.from({ length: maxSlots }, (_, i) => {
        const pInfo = primaryPeriods[i] ?? kssrPeriods[i] ?? kp27Periods[i];
        const lbl = pInfo?.label ?? '';
        const title = pInfo?.kind === 'rehat' ? 'REHAT' : `Slot ${i + 1}`;
        return lbl ? `${title}\n${lbl}` : title;
      }),
    ];

    const cellMeta: TeacherCellMeta[][] = [];
    const bodyRows = days.map((dayName, dayIndex) => {
      const rowMeta: TeacherCellMeta[] = [];
      const row: string[] = [dayName];
      for (let pIdx = 0; pIdx < maxSlots; pIdx++) {
        const matching = teacherSlots.filter(
          (s) => s.dayIndex === dayIndex && s.periodIndex === pIdx
        );
        const isRehatSlot =
          matching.length === 0 &&
          (primaryPeriods[pIdx]?.kind === 'rehat' ||
            kssrPeriods[pIdx]?.kind === 'rehat' ||
            kp27Periods[pIdx]?.kind === 'rehat');

        if (isRehatSlot) {
          rowMeta.push({
            type: 'rehat',
            classText: '',
            subjectText: 'REHAT',
          });
          row.push('');
        } else if (matching.length === 0) {
          rowMeta.push({
            type: 'empty',
            classText: '',
            subjectText: '',
          });
          row.push('');
        } else {
          const slot = matching[0];
          const cls = classMap.get(slot.classId);
          const subj = subjectMap.get(slot.subjectId);
          const partners = slot.teacherIds
            .filter((id) => id !== teacher.id)
            .map(
              (id) =>
                teacherMap.get(id)?.code ||
                teacherMap.get(id)?.name.split(' ')[0] ||
                ''
            )
            .filter(Boolean);
          rowMeta.push({
            type: 'slot',
            classText:
              matching.length > 1
                ? matching
                    .map((m) => classMap.get(m.classId)?.name ?? 'Kelas')
                    .join(' / ')
                : cls?.name ?? 'Kelas',
            subjectText:
              subj?.code ||
              subj?.name ||
              (slot.slotKind === 'perhimpunan' ? 'PER' : slot.customLabel || ''),
            partnerText: partners.length > 0 ? `+${partners.join('/')}` : undefined,
            slotKind: slot.slotKind,
            isCoTeach: Boolean(slot.isCoTeaching),
          });
          row.push('');
        }
      }
      cellMeta.push(rowMeta);
      return row;
    });

    autoTable(doc, {
      startY: 21,
      margin: { left: 10, right: 10 },
      head: [headRow],
      body: bodyRows,
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 1.2,
        halign: 'center',
        valign: 'middle',
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        minCellHeight: 14,
      },
      headStyles: {
        fillColor: [15, 118, 110],
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 6.8,
        minCellHeight: 10,
      },
      columnStyles: {
        0: {
          halign: 'left',
          fontStyle: 'bold',
          cellWidth: firstColW,
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
        },
        ...slotColStyles,
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 1) {
          const pInfo =
            primaryPeriods[data.column.index - 1] ??
            kssrPeriods[data.column.index - 1] ??
            kp27Periods[data.column.index - 1];
          if (pInfo?.kind === 'rehat') {
            data.cell.styles.fillColor = getHeaderFillForKind(
              'rehat',
              [15, 118, 110]
            );
          }
        }
        if (data.section === 'body' && data.column.index >= 1) {
          data.cell.text = [''];
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index >= 1) {
          const meta = cellMeta[data.row.index]?.[data.column.index - 1];
          if (!meta) return;
          const { x, y, width: w, height: h } = data.cell;
          const centerX = x + w / 2;

          if (meta.type === 'rehat') {
            doc.setFillColor(254, 243, 199);
            doc.rect(x, y, w, h, 'F');
            doc.setDrawColor(203, 213, 225);
            doc.rect(x, y, w, h, 'S');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6.5);
            doc.setTextColor(146, 64, 14);
            doc.text('REHAT', centerX, y + h / 2 + 1, { align: 'center' });
            return;
          }

          if (meta.type === 'empty') {
            doc.setFillColor(255, 255, 255);
            doc.rect(x, y, w, h, 'F');
            doc.setDrawColor(203, 213, 225);
            doc.rect(x, y, w, h, 'S');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(203, 213, 225);
            doc.text('-', centerX, y + h / 2 + 1, { align: 'center' });
            return;
          }

          const tint = getCellTintForKind(meta.slotKind);
          if (tint) {
            doc.setFillColor(tint[0], tint[1], tint[2]);
          } else {
            doc.setFillColor(255, 255, 255);
          }
          doc.rect(x, y, w, h, 'F');
          doc.setDrawColor(203, 213, 225);
          doc.rect(x, y, w, h, 'S');

          // Class name above, larger centered subject below (no time)
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.5);
          doc.setTextColor(71, 85, 105);
          doc.text(meta.classText, centerX, y + h / 2 - 1.8, {
            align: 'center',
            maxWidth: w - 2,
          });

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          doc.text(
            meta.subjectText,
            centerX,
            meta.partnerText ? y + h / 2 + 1.8 : y + h / 2 + 2.8,
            {
              align: 'center',
              maxWidth: w - 2,
            }
          );

          if (meta.partnerText) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.8);
            doc.setTextColor(67, 56, 202);
            doc.text(meta.partnerText, centerX, y + h - 1.5, {
              align: 'center',
              maxWidth: w - 2,
            });
          }
        }
      },
    });
  });

  const filename =
    selectedTeacherId === 'ALL'
      ? 'Jadual_Semua_Guru.pdf'
      : `Jadual_Guru_${targetTeachers[0].name.replace(/\s+/g, '_')}.pdf`;
  doc.save(filename);
}

export function exportTimetableExcel(ctx: ExportContext): void {
  const { settings, teachers, classes, subjects, mappings, timetable } = ctx;
  const wb = XLSX.utils.book_new();
  const days = getDayNames(settings.dayPattern);
  const kp27Periods = computeTrackPeriodTimes(settings, 'KP27');
  const kssrPeriods = computeTrackPeriodTimes(settings, 'KSSR_KSSM');
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));

  // Sheet 1A: Jadual Induk KP27 (if any KP27 classes)
  const kp27Classes = classes.filter((c) => c.defaultCurriculum === 'KP27');
  if (kp27Classes.length > 0) {
    const rows: (string | number)[][] = [
      [getSchoolHeaderText(settings)],
      ['JADUAL INDUK ALIRAN KP27'],
      [],
      [
        'Hari',
        'Kelas',
        'Aliran',
        ...kp27Periods.map((p) => `S${p.periodNumber} (${p.start}-${p.end}) [${p.slotLabel}]`),
      ],
    ];
    days.forEach((dayName, dayIndex) => {
      const dayLimit = getMaxSlotsForDay(settings, 'KP27', dayIndex);
      kp27Classes.forEach((cls) => {
        const row: (string | number)[] = [dayName, cls.name, cls.defaultCurriculum];
        kp27Periods.forEach((p) => {
          if (p.periodIndex >= dayLimit) {
            row.push('PULANG AWAL');
            return;
          }
          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === p.periodIndex
          );
          row.push(
            formatSlotTextForGrid(slot, p.kind, subjectMap, teacherMap).replace(
              /\n/g,
              ' '
            )
          );
        });
        rows.push(row);
      });
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet(rows),
      'Jadual Induk KP27'
    );
  }

  // Sheet 1B: Jadual Induk KSSR/KSSM
  const kssrClasses = classes.filter((c) => c.defaultCurriculum !== 'KP27');
  if (kssrClasses.length > 0) {
    const rows: (string | number)[][] = [
      [getSchoolHeaderText(settings)],
      ['JADUAL INDUK ALIRAN KSSR / KSSM'],
      [],
      [
        'Hari',
        'Kelas',
        'Aliran',
        ...kssrPeriods.map((p) => `S${p.periodNumber} (${p.start}-${p.end}) [${p.slotLabel}]`),
      ],
    ];
    days.forEach((dayName, dayIndex) => {
      const dayLimit = getMaxSlotsForDay(settings, 'KSSR_KSSM', dayIndex);
      kssrClasses.forEach((cls) => {
        const row: (string | number)[] = [dayName, cls.name, cls.defaultCurriculum];
        kssrPeriods.forEach((p) => {
          if (p.periodIndex >= dayLimit) {
            row.push('PULANG AWAL');
            return;
          }
          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === p.periodIndex
          );
          row.push(
            formatSlotTextForGrid(slot, p.kind, subjectMap, teacherMap).replace(
              /\n/g,
              ' '
            )
          );
        });
        rows.push(row);
      });
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet(rows),
      'Jadual Induk KSSR-KSSM'
    );
  }

  // Sheet 2: Jadual Kelas
  const classRows: (string | number)[][] = [
    [getSchoolHeaderText(settings)],
    ['JADUAL WAKTU MENGIKUT KELAS'],
    [],
  ];

  classes.forEach((cls) => {
    const track = getTrackForCurriculum(cls.defaultCurriculum);
    const periods = track === 'KP27' ? kp27Periods : kssrPeriods;
    classRows.push([`KELAS: ${cls.name} (${cls.defaultCurriculum})`]);
    classRows.push([
      'Hari',
      ...periods.map((p) => `S${p.periodNumber} (${p.start}-${p.end})`),
    ]);
    days.forEach((dayName, dayIndex) => {
      const dayLimit = getMaxSlotsForDay(settings, track, dayIndex);
      const row: (string | number)[] = [dayName];
      periods.forEach((p) => {
        if (p.periodIndex >= dayLimit) {
          row.push('PULANG AWAL');
          return;
        }
        const slot = timetable.find(
          (s) =>
            s.classId === cls.id &&
            s.dayIndex === dayIndex &&
            s.periodIndex === p.periodIndex
        );
        row.push(
          formatSlotTextForGrid(slot, p.kind, subjectMap, teacherMap).replace(
            /\n/g,
            ' '
          )
        );
      });
      classRows.push(row);
    });
    classRows.push([]);
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(classRows),
    'Jadual Kelas'
  );

  // Sheet 3: Jadual Guru
  const teacherRows: (string | number)[][] = [
    [getSchoolHeaderText(settings)],
    ['JADUAL WAKTU INDIVIDU GURU'],
    [],
  ];
  const maxSlots = Math.max(kp27Periods.length, kssrPeriods.length);

  teachers.forEach((teacher) => {
    const tSlots = timetable.filter((s) => s.teacherIds.includes(teacher.id));
    teacherRows.push([
      `GURU: ${teacher.name} (${teacher.code})`,
      `Jumlah Masa: ${tSlots.length} / ${teacher.maxPeriodsPerWeek}`,
    ]);
    teacherRows.push([
      'Hari',
      ...Array.from({ length: maxSlots }, (_, i) => `Slot ${i + 1}`),
    ]);
    days.forEach((dayName, dayIndex) => {
      const row: (string | number)[] = [dayName];
      for (let pIdx = 0; pIdx < maxSlots; pIdx++) {
        const matching = tSlots.filter(
          (s) => s.dayIndex === dayIndex && s.periodIndex === pIdx
        );
        if (
          matching.length === 0 &&
          (kssrPeriods[pIdx]?.kind === 'rehat' ||
            kp27Periods[pIdx]?.kind === 'rehat')
        ) {
          row.push('REHAT');
          continue;
        }
        row.push(
          matching
            .map((slot) => {
              const cls = classMap.get(slot.classId);
              const subj = subjectMap.get(slot.subjectId);
              return `${cls?.name || ''} - ${
                subj?.code ||
                subj?.name ||
                (slot.slotKind === 'perhimpunan' ? 'PER' : slot.customLabel || '')
              }`;
            })
            .join(' | ')
        );
      }
      teacherRows.push(row);
    });
    teacherRows.push([]);
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(teacherRows),
    'Jadual Guru'
  );

  // Sheet 4: Pemetaan Jadual
  const mappingRows: (string | number)[][] = [
    ['PEMETAAN JADUAL & ALIRAN KURIKULUM'],
    [
      'Subjek',
      'Kelas',
      'Kurikulum',
      'Mod Pengajaran',
      'Guru & Masa Mengajar',
      'Jumlah Masa Kelas',
    ],
  ];

  mappings.forEach((m) => {
    const subjObj = subjectMap.get(m.subjectId);
    const subj = subjObj?.name ?? '';
    const cls = classMap.get(m.classId)?.name ?? '';
    const expanded = expandMappingToPeriods(m, subjObj);
    const hasMulti =
      m.teacherAssignments.filter((a) => a.teacherId && a.periodsPerWeek > 0)
        .length >= 2;
    const modeLabel = !hasMulti
      ? 'Tunggal'
      : getEffectiveMultiTeacherMode(m, subjObj) === 'agihan'
      ? 'Agihan Guru'
      : 'Co-Teaching';
    const tList = m.teacherAssignments
      .map(
        (a) =>
          `${teacherMap.get(a.teacherId)?.name ?? ''} (${a.periodsPerWeek} masa)`
      )
      .join(' | ');
    mappingRows.push([
      subj,
      cls,
      m.curriculum,
      modeLabel,
      tList,
      expanded.length,
    ]);
  });

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(mappingRows),
    'Pemetaan Jadual'
  );

  XLSX.writeFile(wb, 'Jadual_Waktu_Sekolah.xlsx');
}

export function exportReliefPDF(params: {
  date: string;
  dayName: string;
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  attendance?: DailyAttendanceRecord;
  assignments: ReliefAssignment[];
}): void {
  const {
    date,
    dayName,
    settings,
    teachers,
    classes,
    subjects,
    attendance,
    assignments,
  } = params;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`${getSchoolHeaderText(settings)} — REKOD e-RELIEF GURU`, 14, 14);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Tarikh: ${date} (${dayName})  |  Jumlah Guru Tidak Hadir: ${
      Object.keys(attendance?.absentTeachers ?? {}).length
    }  |  Jumlah Slot Relief: ${assignments.length}`,
    14,
    21
  );

  const headRow = [
    'SLOT / MASA',
    'KELAS',
    'ALIRAN',
    'SUBJEK',
    'GURU TIDAK HADIR (SEBAB)',
    'GURU RELIEF',
    'CATATAN',
  ];

  const bodyRows = assignments.map((a) => {
    const cls = classMap.get(a.classId);
    const subj = subjectMap.get(a.subjectId);
    const absTeacher = teacherMap.get(a.absentTeacherId);
    const relTeacher = a.reliefTeacherId
      ? teacherMap.get(a.reliefTeacherId)
      : null;
    const reason = attendance?.absentTeachers?.[a.absentTeacherId]?.reason || '-';

    return [
      `S${a.periodIndex + 1} (${a.timeLabel})`,
      cls?.name ?? 'Kelas',
      a.curriculum,
      subj?.name ?? 'Subjek',
      `${absTeacher?.name ?? 'Guru'} (${reason})`,
      relTeacher ? `${relTeacher.name} (${relTeacher.code})` : 'TIADA GURU LAPANG',
      a.note ?? '-',
    ];
  });

  autoTable(doc, {
    startY: 26,
    head: [headRow],
    body: bodyRows,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      valign: 'middle',
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: 255,
      fontStyle: 'bold',
    },
  });

  doc.save(`e-Relief_${date}.pdf`);
}

export function exportReliefExcel(params: {
  date: string;
  dayName: string;
  settings: SchoolSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  attendance?: DailyAttendanceRecord;
  assignments: ReliefAssignment[];
}): void {
  const {
    date,
    dayName,
    settings,
    teachers,
    classes,
    subjects,
    attendance,
    assignments,
  } = params;

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const rows: (string | number)[][] = [
    [getSchoolHeaderText(settings)],
    [`REKOD e-RELIEF HARIAN: ${date} (${dayName})`],
    [],
    [
      'Slot',
      'Masa',
      'Kelas',
      'Aliran',
      'Subjek',
      'Guru Tidak Hadir',
      'Sebab',
      'Guru Relief',
      'Catatan',
    ],
  ];

  assignments.forEach((a) => {
    const cls = classMap.get(a.classId);
    const subj = subjectMap.get(a.subjectId);
    const absTeacher = teacherMap.get(a.absentTeacherId);
    const relTeacher = a.reliefTeacherId
      ? teacherMap.get(a.reliefTeacherId)
      : null;
    const reason = attendance?.absentTeachers?.[a.absentTeacherId]?.reason || '-';

    rows.push([
      `Slot ${a.periodIndex + 1}`,
      a.timeLabel,
      cls?.name ?? '',
      a.curriculum,
      subj?.name ?? '',
      absTeacher?.name ?? '',
      reason,
      relTeacher ? `${relTeacher.name} (${relTeacher.code})` : 'Tiada guru lapang',
      a.note ?? '',
    ]);
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'e-Relief');
  XLSX.writeFile(wb, `e-Relief_${date}.xlsx`);
}
