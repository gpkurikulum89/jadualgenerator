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
  buildKokurikulumSlotKeySet,
  buildTeacherDisplayColumns,
  computeClassPeriodTimes,
  computeTrackPeriodTimes,
  getDayNames,
  getDefaultKokurikulumDayIndex,
  getMaxSlotsForDay,
  getTrackForCurriculum,
  PeriodTimeInfo,
} from './timeSlots';
import {
  expandMappingToPeriods,
  getConsumedStandaloneMappingIds,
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
  rehatTimeText?: string;
  slotKind?: string;
  isCoTeach?: boolean;
  coT1?: string;
  coT2?: string;
  coTeachers?: string[];
  isMergedSubject?: boolean;
  mergedSubjectText?: string;
  mergedTeacherText?: string;
  locked?: boolean;
}

export function getClassTeacherDisplayName(
  cls: SchoolClass,
  teachers: Teacher[]
): string {
  if (cls.classTeacherName?.trim()) {
    return cls.classTeacherName.trim();
  }
  if (cls.classTeacherId) {
    const t = teachers.find((x) => x.id === cls.classTeacherId);
    if (t) return t.name;
  }
  return '';
}

function formatTimeNoLeadingZero(hhmm: string): string {
  return hhmm.replace(/^0(\d):/, '$1:');
}

function drawSchoolLogoSafe(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  size: number
): void {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
  try {
    const format = dataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
    doc.addImage(dataUrl, format, x, y, size, size);
  } catch {
    // Ignore invalid image data gracefully
  }
}

function drawVerticalRehat(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, w, h, 'F');
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.25);
  doc.rect(x, y, w, h, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  const textW = doc.getTextWidth('REHAT');
  const centerX = x + w / 2 + 1.3;
  const startY = y + h / 2 + textW / 2;
  doc.text('REHAT', centerX, startY, { angle: 90 });
}

function drawTemplateFooter(
  doc: jsPDF,
  finalY: number,
  effectiveDate: string
): void {
  const y = Math.min(198, finalY + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  const effText = effectiveDate.trim()
    ? effectiveDate.trim().toUpperCase()
    : '-';
  doc.text(`BERKUATKUASA : ${effText}`, 18, y);
  doc.text('DISAHKAN OLEH :', 125, y);
}

interface TeacherCellMeta {
  type: 'empty' | 'rehat' | 'slot';
  classText: string;
  subjectText: string;
  partnerText?: string;
  slotKind?: string;
  isCoTeach?: boolean;
  hasKokoSlash?: boolean;
  isKokoOnly?: boolean;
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
  if (kind === 'lain_lain') return [14, 116, 144];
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
  if (kind === 'lain_lain') return [236, 254, 255];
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
  if (slot.slotKind === 'rehat') {
    return {
      type: 'rehat',
      subjectText: 'REHAT',
      teacherText: '',
      slotKind: 'rehat',
      locked: slot.locked,
    };
  }

  const subj = slot.subjectId ? subjectMap.get(slot.subjectId) : undefined;
  const mergedSubj = slot.mergedSubjectId
    ? subjectMap.get(slot.mergedSubjectId)
    : undefined;
  const fallbackLabel =
    slot.customLabel ||
    slot.customActivityName ||
    (slot.slotKind === 'pembentukan_karakter'
      ? 'P. Karakter'
      : slot.slotKind === 'literasi'
      ? 'Literasi'
      : slot.slotKind === 'numerasi'
      ? 'Numerasi'
      : slot.slotKind === 'kokurikulum'
      ? 'Kokurikulum'
      : slot.slotKind === 'lain_lain'
      ? 'Lain-lain'
      : 'SUB');
  const subjectText = subj?.code || subj?.name || fallbackLabel;

  const mapCodes = (ids: string[]) =>
    ids
      .map(
        (tid) =>
          teacherMap.get(tid)?.code ||
          teacherMap.get(tid)?.name.split(' ')[0] ||
          ''
      )
      .filter(Boolean);

  if (mergedSubj) {
    const primaryIds =
      slot.primaryTeacherIds ??
      slot.teacherIds.filter((id) => !slot.mergedTeacherIds?.includes(id));
    const mergedIds = slot.mergedTeacherIds ?? [];
    const primaryTCodes = mapCodes(primaryIds);
    const mergedTCodes = mapCodes(mergedIds);
    return {
      type: 'slot',
      subjectText,
      teacherText: primaryTCodes.join('/'),
      slotKind: slot.slotKind,
      isMergedSubject: true,
      mergedSubjectText: mergedSubj.code || mergedSubj.name,
      mergedTeacherText: mergedTCodes.join('/'),
      locked: slot.locked,
    };
  }

  const tCodes = mapCodes(slot.teacherIds);
  const isCoTeach = Boolean(slot.isCoTeaching) && tCodes.length >= 2;
  return {
    type: 'slot',
    subjectText,
    teacherText: tCodes.join('/'),
    slotKind: slot.slotKind,
    isCoTeach,
    coT1: isCoTeach ? tCodes[0] : undefined,
    coT2: isCoTeach ? tCodes.slice(1).join('/') : undefined,
    coTeachers: isCoTeach ? tCodes : undefined,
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
    if (meta.rehatTimeText) {
      doc.text('REHAT', x + w / 2, y + h / 2 - 0.3, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.text(meta.rehatTimeText, x + w / 2, y + h / 2 + 2.8, {
        align: 'center',
        maxWidth: w - 1,
      });
    } else {
      doc.text('REHAT', x + w / 2, y + h / 2 + 1, { align: 'center' });
    }
    return;
  }

  if (meta.type === 'empty') {
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, w, h, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, y, w, h, 'S');
    return;
  }

  if (meta.isMergedSubject && meta.mergedSubjectText) {
    doc.setFillColor(224, 242, 254); // light sky top-left
    doc.triangle(x, y, x + w, y, x, y + h, 'F');
    doc.setFillColor(237, 233, 254); // light violet bottom-right
    doc.triangle(x + w, y, x + w, y + h, x, y + h, 'F');
    doc.setDrawColor(99, 102, 241);
    doc.setLineWidth(0.3);
    doc.line(x, y + h, x + w, y);
    doc.setDrawColor(199, 210, 254);
    doc.setLineWidth(0.2);
    doc.rect(x, y, w, h, 'S');

    // Top-left: Subject 1 + Teacher 1
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(12, 74, 110);
    doc.text(meta.subjectText, x + 1, y + 3.4, { maxWidth: w * 0.72 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(7, 89, 133);
    doc.text(meta.teacherText || '-', x + 1, y + 5.7, { maxWidth: w * 0.65 });

    // Bottom-right: Subject 2 + Teacher 2
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(49, 46, 129);
    doc.text(meta.mergedSubjectText, x + w - 1, y + h - 3.3, {
      align: 'right',
      maxWidth: w * 0.72,
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(67, 56, 202);
    doc.text(meta.mergedTeacherText || '-', x + w - 1, y + h - 1, {
      align: 'right',
      maxWidth: w * 0.65,
    });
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

  if (meta.isCoTeach && meta.coTeachers && meta.coTeachers.length > 2) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(meta.subjectText, centerX, y + 4.1, {
      align: 'center',
      maxWidth: w - 2,
    });

    const boxX = x + 1.1;
    const boxY = y + 5.2;
    const boxW = Math.max(4, w - 2.2);
    const boxH = Math.max(5.5, h - 6.3);

    doc.setFillColor(238, 242, 255);
    doc.rect(boxX, boxY, boxW, boxH, 'F');
    doc.setDrawColor(165, 180, 252);
    doc.rect(boxX, boxY, boxW, boxH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(meta.coTeachers.length > 4 ? 4.6 : 5.1);
    doc.setTextColor(30, 27, 75);
    const wrapped = doc.splitTextToSize(
      meta.coTeachers.join(' / '),
      Math.max(3, boxW - 1.6)
    ) as string[];
    const lineH = meta.coTeachers.length > 4 ? 1.8 : 2.1;
    const totalTextH = wrapped.length * lineH;
    const startTextY = boxY + Math.max(2.1, (boxH - totalTextH) / 2 + 1.5);
    wrapped.slice(0, 3).forEach((line, idx) => {
      doc.text(line, boxX + boxW / 2, startTextY + idx * lineH, {
        align: 'center',
        maxWidth: boxW - 1.4,
      });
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

function buildCompactColumnWidths(
  rehatFlags: boolean[],
  firstColWidth: number,
  totalWidth = 277,
  minRehatWidth = 12.5,
  maxRehatWidth = 14.5
): Record<number, { cellWidth: number }> {
  const remaining = totalWidth - firstColWidth;
  const rehatCount = rehatFlags.filter(Boolean).length;
  const rehatW = Math.min(
    maxRehatWidth,
    Math.max(minRehatWidth, remaining / Math.max(1, rehatFlags.length * 1.3))
  );
  const regularCount = Math.max(1, rehatFlags.length - rehatCount);
  const regularW = (remaining - rehatCount * rehatW) / regularCount;

  const styles: Record<number, { cellWidth: number }> = {};
  rehatFlags.forEach((isRehat, idx) => {
    styles[idx + 1] = {
      cellWidth: isRehat ? rehatW : regularW,
    };
  });
  return styles;
}

function buildCompactPeriodWidths(
  periods: PeriodTimeInfo[],
  firstColWidth: number,
  totalWidth = 277
): Record<number, { cellWidth: number }> {
  return buildCompactColumnWidths(
    periods.map((p) => p.kind === 'rehat'),
    firstColWidth,
    totalWidth
  );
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
    if (kind === 'lain_lain') return 'Lain-lain';
    return '-';
  }

  if (slot.slotKind === 'perhimpunan') {
    return 'PER';
  }
  if (slot.slotKind === 'rehat') {
    return 'REHAT';
  }

  const subj = slot.subjectId ? subjectMap.get(slot.subjectId) : undefined;
  const fallbackLabel =
    slot.customLabel ||
    slot.customActivityName ||
    (slot.slotKind === 'pembentukan_karakter'
      ? 'P. Karakter'
      : slot.slotKind === 'literasi'
      ? 'Literasi'
      : slot.slotKind === 'numerasi'
      ? 'Numerasi'
      : slot.slotKind === 'kokurikulum'
      ? 'Kokurikulum'
      : slot.slotKind === 'lain_lain'
      ? 'Lain-lain'
      : 'SUB');

  const mergedSubj = slot.mergedSubjectId
    ? subjectMap.get(slot.mergedSubjectId)
    : undefined;
  if (mergedSubj) {
    const primaryIds =
      slot.primaryTeacherIds ??
      slot.teacherIds.filter((id) => !slot.mergedTeacherIds?.includes(id));
    const mergedIds = slot.mergedTeacherIds ?? [];
    const pCodes = primaryIds
      .map(
        (tid) =>
          teacherMap.get(tid)?.code ||
          teacherMap.get(tid)?.name.split(' ')[0] ||
          ''
      )
      .filter(Boolean)
      .join('/');
    const mCodes = mergedIds
      .map(
        (tid) =>
          teacherMap.get(tid)?.code ||
          teacherMap.get(tid)?.name.split(' ')[0] ||
          ''
      )
      .filter(Boolean)
      .join('/');
    const pLabel = `${subj?.code || subj?.name || fallbackLabel}${
      pCodes ? ` (${pCodes})` : ''
    }`;
    const mLabel = `${mergedSubj.code || mergedSubj.name}${
      mCodes ? ` (${mCodes})` : ''
    }`;
    return `${pLabel} / ${mLabel}`;
  }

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
    const classPeriodsMap = new Map(
      group.classes.map((cls) => [cls.id, computeClassPeriodTimes(settings, cls)])
    );
    const hasSpecialRecessInGroup = Boolean(
      settings.specialRecess?.enabled &&
        group.classes.some((cls) =>
          settings.specialRecess?.groups.some((g) => g.classIds.includes(cls.id))
        )
    );

    days.forEach((dayName, dayIndex) => {
      if (!isFirstPage) doc.addPage();
      isFirstPage = false;

      const hasLogo = Boolean(settings.schoolLogoDataUrl);
      const textStartX = hasLogo ? 26 : 10;
      if (hasLogo) {
        drawSchoolLogoSafe(doc, settings.schoolLogoDataUrl, 10, 7, 13);
      }

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`${getSchoolHeaderText(settings)} — ${group.title}`, textStartX, 12);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Hari: ${dayName}  |  Jumlah Kelas: ${group.classes.length}`,
        textStartX,
        17.5
      );

      const headerKinds = periods.map((p) => {
        const dayRule =
          p.lockedSubjectByDay?.[dayIndex] ?? p.lockedSubjectByDay?.[-1];
        const hasExplicitLocks = Boolean(
          p.lockedSubjectByDay && Object.keys(p.lockedSubjectByDay).length > 0
        );
        const allGroupRehat = hasSpecialRecessInGroup
          ? group.classes.every(
              (cls) =>
                classPeriodsMap.get(cls.id)?.[p.periodIndex]?.kind === 'rehat'
            )
          : p.kind === 'rehat';
        return allGroupRehat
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
          : p.kind === 'rehat'
          ? 'pdp'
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
        const clsPeriods = classPeriodsMap.get(cls.id) ?? periods;
        for (const p of periods) {
          const clsP = clsPeriods[p.periodIndex] ?? p;
          if (clsP.periodIndex >= dayLimit) {
            rowMeta.push({ type: 'early', subjectText: '', teacherText: '' });
            row.push('');
            continue;
          }
          if (clsP.kind === 'rehat') {
            rowMeta.push({
              type: 'rehat',
              subjectText: 'REHAT',
              teacherText: '',
              rehatTimeText: hasSpecialRecessInGroup
                ? `${clsP.start}-${clsP.end}`
                : undefined,
            });
            row.push('');
            continue;
          }
          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === clsP.periodIndex
          );
          rowMeta.push(
            buildSlotCellMeta(slot, clsP.kind, subjectMap, teacherMap)
          );
          row.push('');
        }
        cellMeta.push(rowMeta);
        return row;
      });

      let finalY = 21;
      autoTable(doc, {
        startY: 22,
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
        didDrawPage: (data) => {
          finalY = data.cursor?.y ?? finalY;
        },
      });

      if (settings.effectiveDate?.trim()) {
        drawTemplateFooter(doc, finalY, settings.effectiveDate);
      }
    });
  });

  doc.save('Jadual_Induk_Sekolah.pdf');
}

export function exportClassTimetablePDF(
  ctx: ExportContext,
  selectedClassId: string | 'ALL',
  excludedPeriodsByClass?: Record<string, number[]>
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
  const schoolYear =
    settings.schoolYear?.trim() || String(new Date().getFullYear());
  const schoolNameText = settings.schoolName.trim().toUpperCase();

  targetClasses.forEach((cls, idx) => {
    if (idx > 0) doc.addPage();
    const track = getTrackForCurriculum(cls.defaultCurriculum);
    const allPeriods = computeClassPeriodTimes(settings, cls);
    const excludedSet = new Set(excludedPeriodsByClass?.[cls.id] ?? []);
    const filteredPeriods = allPeriods.filter(
      (p) => !excludedSet.has(p.periodIndex)
    );
    const periods = filteredPeriods.length > 0 ? filteredPeriods : allPeriods;
    const firstColW = 24;
    const periodColStyles = buildCompactPeriodWidths(periods, firstColW, 277);
    const classTeacher = getClassTeacherDisplayName(cls, teachers);

    // Logo + School Name on top-left
    drawSchoolLogoSafe(doc, settings.schoolLogoDataUrl, 13, 6, 19);
    if (schoolNameText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(0, 0, 0);
      doc.text(schoolNameText, 10, 30.5);
    }

    // Centered Main Title + Class Name (Image 3 template)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(0, 0, 0);
    doc.text(`JADUAL WAKTU PERSEKOLAHAN ${schoolYear}`, 148.5, 14, {
      align: 'center',
    });
    doc.setFontSize(14.5);
    doc.text(cls.name.toUpperCase(), 148.5, 22, { align: 'center' });

    // Right-aligned Guru Kelas above top-right border of grid
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `GURU KELAS : ${classTeacher ? classTeacher.toUpperCase() : '-'}`,
      287,
      30.5,
      { align: 'right' }
    );

    const headRow = [
      '',
      ...periods.map((p) => {
        const startStr = formatTimeNoLeadingZero(p.start);
        const endStr = formatTimeNoLeadingZero(p.end);
        if (p.kind === 'rehat') {
          return `R\n${startStr} -\n${endStr}`;
        }
        return `${p.periodNumber}\n${startStr}-${endStr}`;
      }),
    ];

    const rehatColIndices = new Set(
      periods
        .map((p, i) => (p.kind === 'rehat' ? i : -1))
        .filter((i) => i >= 0)
    );

    const cellMeta: SlotCellMeta[][] = [];
    const bodyRows: (string | { content: string; rowSpan?: number })[][] =
      days.map((dayName, dayIndex) => {
        const dayLimit = getMaxSlotsForDay(settings, track, dayIndex);
        const rowMeta: SlotCellMeta[] = [];
        const row: (string | { content: string; rowSpan?: number })[] = [
          dayName.toUpperCase(),
        ];

        periods.forEach((p, pIdx) => {
          if (rehatColIndices.has(pIdx)) {
            rowMeta.push({
              type: 'rehat',
              subjectText: 'REHAT',
              teacherText: '',
            });
            if (dayIndex === 0) {
              row.push({ content: '', rowSpan: days.length });
            }
            return;
          }

          if (p.periodIndex >= dayLimit) {
            rowMeta.push({ type: 'empty', subjectText: '', teacherText: '' });
            row.push('');
            return;
          }

          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === p.periodIndex
          );
          rowMeta.push(buildSlotCellMeta(slot, p.kind, subjectMap, teacherMap));
          row.push('');
        });

        cellMeta.push(rowMeta);
        return row;
      });

    const startY = 32;
    let finalY = startY;
    autoTable(doc, {
      startY,
      margin: { left: 10, right: 10 },
      head: [headRow],
      body: bodyRows,
      theme: 'grid',
      styles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
        cellPadding: 1,
        minCellHeight: 24,
      },
      headStyles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        fontSize: 6.4,
        cellPadding: { top: 1, bottom: 1, left: 0.4, right: 0.4 },
        minCellHeight: 11.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
      },
      columnStyles: {
        0: {
          halign: 'center',
          valign: 'middle',
          fontStyle: 'bold',
          fontSize: 9.5,
          cellWidth: firstColW,
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
        },
        ...periodColStyles,
      },
      didParseCell: (data) => {
        if (
          data.section === 'head' &&
          data.column.index >= 1 &&
          rehatColIndices.has(data.column.index - 1)
        ) {
          data.cell.styles.fontSize = 5.8;
        }
        if (data.section === 'body' && data.column.index >= 1) {
          data.cell.text = [''];
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index >= 1) {
          const periodIdx = data.column.index - 1;
          const { x, y, width: w, height: h } = data.cell;

          if (rehatColIndices.has(periodIdx)) {
            if (data.row.index === 0) {
              drawVerticalRehat(doc, x, y, w, h);
            }
            return;
          }

          const meta = cellMeta[data.row.index]?.[periodIdx];
          if (!meta) return;

          doc.setFillColor(255, 255, 255);
          doc.rect(x, y, w, h, 'F');
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.25);
          doc.rect(x, y, w, h, 'S');

          if (meta.type === 'rehat') {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(0, 0, 0);
            doc.text('REHAT', x + w / 2, y + h / 2 + 1, {
              align: 'center',
              maxWidth: w - 2,
            });
            return;
          }
          if (meta.type !== 'slot') return;

          if (meta.isMergedSubject && meta.mergedSubjectText) {
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.25);
            doc.line(x, y + h, x + w, y);

            // Top-left: Subjek 1 + Guru 1
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            doc.setTextColor(0, 0, 0);
            doc.text(meta.subjectText.toUpperCase(), x + 1.3, y + 6.2, {
              maxWidth: w * 0.72,
            });
            if (meta.teacherText) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(5.2);
              doc.text(
                meta.teacherText.replace(/\//g, ' / ').toUpperCase(),
                x + 1.3,
                y + 9.8,
                { maxWidth: w * 0.65 }
              );
            }

            // Bottom-right: Subjek 2 + Guru 2
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            doc.text(
              meta.mergedSubjectText.toUpperCase(),
              x + w - 1.3,
              y + h - 5,
              {
                align: 'right',
                maxWidth: w * 0.72,
              }
            );
            if (meta.mergedTeacherText) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(5.2);
              doc.text(
                meta.mergedTeacherText.replace(/\//g, ' / ').toUpperCase(),
                x + w - 1.3,
                y + h - 1.5,
                {
                  align: 'right',
                  maxWidth: w * 0.65,
                }
              );
            }
            return;
          }

          // Teacher abbreviation(s) at bottom-left (wrap cleanly when >2 co-teaching teachers)
          let teacherLines: string[] = [];
          if (meta.teacherText && meta.slotKind !== 'perhimpunan') {
            const teacherDisplay = meta.teacherText.replace(/\//g, ' / ').toUpperCase();
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.2);
            teacherLines = doc.splitTextToSize(
              teacherDisplay,
              Math.max(4, w - 2)
            ) as string[];
          }

          // Subject code centered and bold (Image 3 style)
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10.5);
          doc.setTextColor(0, 0, 0);
          const subjY =
            teacherLines.length > 1 ? y + h / 2 - 1.2 : y + h / 2 + 0.5;
          doc.text(meta.subjectText.toUpperCase(), x + w / 2, subjY, {
            align: 'center',
            maxWidth: w - 2,
          });

          if (teacherLines.length > 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(teacherLines.length > 1 ? 4.8 : 5.5);
            doc.setTextColor(0, 0, 0);
            const shownLines = teacherLines.slice(0, 2);
            const lineStep = 2.0;
            const firstLineY = y + h - 1.4 - (shownLines.length - 1) * lineStep;
            shownLines.forEach((line, idx) => {
              doc.text(line, x + 1, firstLineY + idx * lineStep, {
                maxWidth: w - 2,
              });
            });
          }
        }
      },
      didDrawPage: (data) => {
        finalY = data.cursor?.y ?? finalY;
      },
    });

    // Thick black outer frame matching Image 3
    if (finalY > startY) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.65);
      doc.rect(10, startY, 277, finalY - startY, 'S');
    }

    drawTemplateFooter(doc, finalY, settings.effectiveDate ?? '');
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
  const kokoSlotKeys = buildKokurikulumSlotKeySet(timetable);
  const schoolYear =
    settings.schoolYear?.trim() || String(new Date().getFullYear());
  const schoolNameText = settings.schoolName.trim().toUpperCase();

  targetTeachers.forEach((teacher, idx) => {
    if (idx > 0) doc.addPage();

    const teacherSlots = timetable.filter((s) => s.teacherIds.includes(teacher.id));
    const teacherColumns = buildTeacherDisplayColumns({
      settings,
      teacherSlots,
      subjectMap,
      classMap,
      kp27Periods,
      kssrPeriods,
    });

    const firstColW = 24;
    const slotColStyles = buildCompactColumnWidths(
      teacherColumns.map((c) => c.isRehat),
      firstColW,
      277,
      16.5,
      18.5
    );

    // Logo + School Name on top-left (Image 2 template)
    drawSchoolLogoSafe(doc, settings.schoolLogoDataUrl, 13, 6, 19);
    if (schoolNameText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(0, 0, 0);
      doc.text(schoolNameText, 10, 30.5);
    }

    // Centered Main Title + Teacher Name (Image 2 template)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(0, 0, 0);
    doc.text(`JADUAL WAKTU GURU PERSEKOLAHAN ${schoolYear}`, 148.5, 14, {
      align: 'center',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(14);
    doc.text(teacher.name.toUpperCase(), 148.5, 22.5, { align: 'center' });

    const hasSplitHeader = teacherColumns.some(
      (c) => c.isTwin || (c.isRehat && Boolean(c.rehatSecondaryLabel))
    );

    type HeadCellDef =
      | string
      | {
          content: string;
          rowSpan?: number;
          colSpan?: number;
          styles?: {
            fontSize?: number;
            cellPadding?: { top: number; bottom: number; left: number; right: number };
          };
        };

    const headRows: HeadCellDef[][] = (() => {
      if (!hasSplitHeader) {
        return [
          [
            '',
            ...teacherColumns.map((col) => {
              if (col.isRehat) {
                const kpStart = formatTimeNoLeadingZero(
                  col.rehatKp27Start ?? col.start
                );
                const kpEnd = formatTimeNoLeadingZero(
                  col.rehatKp27End ?? col.end
                );
                return `KP27\n${kpStart}-${kpEnd}`;
              }
              const startStr = formatTimeNoLeadingZero(col.start);
              const endStr = formatTimeNoLeadingZero(col.end);
              return `${col.periodNumber}\n${startStr}-${endStr}`;
            }),
          ],
        ];
      }

      const row1: HeadCellDef[] = [{ content: '', rowSpan: 2 }];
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
          row1.push({
            content: `${col.periodNumber}`,
            colSpan: 2,
            styles: {
              fontSize: 7.2,
              cellPadding: { top: 0.6, bottom: 0.6, left: 0.2, right: 0.2 },
            },
          });
          i++;
        } else if (col.isRehat && col.rehatSecondaryLabel) {
          const kpStart = formatTimeNoLeadingZero(
            col.rehatKp27Start ?? col.start
          );
          const kpEnd = formatTimeNoLeadingZero(col.rehatKp27End ?? col.end);
          row1.push({
            content: `KP27\n${kpStart}-${kpEnd}`,
            styles: {
              fontSize: 5.3,
              cellPadding: { top: 0.5, bottom: 0.5, left: 0.2, right: 0.2 },
            },
          });
        } else if (col.isRehat) {
          const kpStart = formatTimeNoLeadingZero(
            col.rehatKp27Start ?? col.start
          );
          const kpEnd = formatTimeNoLeadingZero(col.rehatKp27End ?? col.end);
          row1.push({
            content: `KP27\n${kpStart}-${kpEnd}`,
            rowSpan: 2,
          });
        } else {
          const startStr = formatTimeNoLeadingZero(col.start);
          const endStr = formatTimeNoLeadingZero(col.end);
          row1.push({
            content: `${col.periodNumber}\n${startStr}-${endStr}`,
            rowSpan: 2,
          });
        }
      }

      const row2: HeadCellDef[] = teacherColumns
        .filter(
          (col) =>
            col.isTwin || (col.isRehat && Boolean(col.rehatSecondaryLabel))
        )
        .map((col) => {
          if (col.isRehat) {
            const secStart = formatTimeNoLeadingZero(
              col.rehatSecondaryStart ?? col.start
            );
            const secEnd = formatTimeNoLeadingZero(
              col.rehatSecondaryEnd ?? col.end
            );
            return {
              content: `${col.rehatSecondaryLabel}\n${secStart}-${secEnd}`,
              styles: {
                fontSize: 5.3,
                cellPadding: { top: 0.5, bottom: 0.5, left: 0.2, right: 0.2 },
              },
            };
          }
          return {
            content: `${formatTimeNoLeadingZero(col.start)}-${formatTimeNoLeadingZero(col.end)}`,
            styles: {
              fontSize: 5.5,
              cellPadding: { top: 0.6, bottom: 0.6, left: 0.2, right: 0.2 },
            },
          };
        });

      return [row1, row2];
    })();

    const cellMeta: TeacherCellMeta[][] = [];
    const bodyRows: (string | { content: string; rowSpan?: number })[][] =
      days.map((dayName, dayIndex) => {
        const rowMeta: TeacherCellMeta[] = [];
        const row: (string | { content: string; rowSpan?: number })[] = [
          dayName.toUpperCase(),
        ];
        teacherColumns.forEach((col) => {
          if (col.isRehat) {
            rowMeta.push({
              type: 'rehat',
              classText: '',
              subjectText: 'REHAT',
            });
            if (dayIndex === 0) {
              row.push({ content: '', rowSpan: days.length });
            }
            return;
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
              kokoSlotKeys.has(`${dayIndex}_${col.periodIndex}`));

          if (nonKokoMatching.length === 0) {
            if (hasKokoAtCell) {
              rowMeta.push({
                type: 'slot',
                classText: '',
                subjectText: 'KOKU',
                slotKind: 'kokurikulum',
                isKokoOnly: true,
              });
            } else {
              rowMeta.push({
                type: 'empty',
                classText: '',
                subjectText: '',
              });
            }
            row.push('');
          } else {
            const slot = nonKokoMatching[0];
            const cls = classMap.get(slot.classId);
            const primarySubj = subjectMap.get(slot.subjectId);
            const mergedSubj = slot.mergedSubjectId
              ? subjectMap.get(slot.mergedSubjectId)
              : undefined;
            const isMergedSlot = Boolean(mergedSubj);
            const isMergedRole = Boolean(
              isMergedSlot && slot.mergedTeacherIds?.includes(teacher.id)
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
            const subjectText = isMergedSlot
              ? isPrimaryRole && isMergedRole
                ? `${primarySubj?.code || primarySubj?.name || 'SUB1'}/${mergedSubj?.code || mergedSubj?.name || 'SUB2'}`
                : activeSubj?.code || activeSubj?.name || slot.customLabel || ''
              : primarySubj?.code ||
                primarySubj?.name ||
                (slot.slotKind === 'perhimpunan' ? 'PER' : slot.customLabel || '');

            rowMeta.push({
              type: 'slot',
              classText:
                nonKokoMatching.length > 1
                  ? nonKokoMatching
                      .map((m) => classMap.get(m.classId)?.name ?? 'Kelas')
                      .join(' / ')
                  : cls?.name ?? 'Kelas',
              subjectText,
              slotKind: slot.slotKind,
              isCoTeach: false,
              hasKokoSlash: hasKokoAtCell,
            });
            row.push('');
          }
        });
        cellMeta.push(rowMeta);
        return row;
      });

    const startY = 32;
    let finalY = startY;
    autoTable(doc, {
      startY,
      margin: { left: 10, right: 10 },
      head: headRows,
      body: bodyRows,
      theme: 'grid',
      styles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
        cellPadding: 1,
        minCellHeight: 24,
      },
      headStyles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        fontSize: 6.2,
        cellPadding: { top: 0.8, bottom: 0.8, left: 0.3, right: 0.3 },
        minCellHeight: hasSplitHeader ? 6.2 : 11.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
      },
      columnStyles: {
        0: {
          halign: 'center',
          valign: 'middle',
          fontStyle: 'bold',
          fontSize: 9.5,
          cellWidth: firstColW,
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
        },
        ...slotColStyles,
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index >= 1) {
          data.cell.text = [''];
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index >= 1) {
          const colIdx = data.column.index - 1;
          const col = teacherColumns[colIdx];
          const { x, y, width: w, height: h } = data.cell;

          if (col?.isRehat) {
            if (data.row.index === 0) {
              drawVerticalRehat(doc, x, y, w, h);
            }
            return;
          }

          const meta = cellMeta[data.row.index]?.[colIdx];
          if (!meta) return;

          doc.setFillColor(255, 255, 255);
          doc.rect(x, y, w, h, 'F');
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.25);
          doc.rect(x, y, w, h, 'S');

          if (meta.type !== 'slot') return;

          if (meta.isKokoOnly) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8);
            doc.setTextColor(0, 0, 0);
            doc.text('KOKU', x + w / 2, y + h / 2 + 1, {
              align: 'center',
              maxWidth: w - 2,
            });
            return;
          }

          if (meta.hasKokoSlash) {
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.25);
            doc.line(x, y + h, x + w, y);

            // Top-left: Subject + Class
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            doc.setTextColor(0, 0, 0);
            doc.text(meta.subjectText.toUpperCase(), x + 1.3, y + 6.2, {
              maxWidth: w * 0.74,
            });
            if (meta.classText && meta.slotKind !== 'perhimpunan') {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6);
              doc.text(meta.classText.toUpperCase(), x + 1.3, y + 9.8, {
                maxWidth: w * 0.68,
              });
            }

            // Bottom-right: KOKU
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.text('KOKU', x + w - 1.3, y + h - 2.4, {
              align: 'right',
              maxWidth: w * 0.68,
            });
            return;
          }

          // Subject code centered (Image 2 template)
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(0, 0, 0);
          doc.text(meta.subjectText.toUpperCase(), x + w / 2, y + h / 2 - 1, {
            align: 'center',
            maxWidth: w - 2,
          });

          // Class name bottom-right bold (Image 2 template)
          if (meta.classText && meta.slotKind !== 'perhimpunan') {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(0, 0, 0);
            doc.text(meta.classText.toUpperCase(), x + w - 1.2, y + h - 1.8, {
              align: 'right',
              maxWidth: w - 2.4,
            });
          }

          // Co-teaching partner bottom-left if any
          if (meta.partnerText) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.5);
            doc.setTextColor(60, 60, 60);
            doc.text(meta.partnerText, x + 1, y + h - 1.8, {
              maxWidth: w / 2,
            });
          }
        }
      },
      didDrawPage: (data) => {
        finalY = data.cursor?.y ?? finalY;
      },
    });

    // Thick black outer frame matching Image 2
    if (finalY > startY) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.65);
      doc.rect(10, startY, 277, finalY - startY, 'S');
    }

    drawTemplateFooter(doc, finalY, settings.effectiveDate ?? '');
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
        const clsPeriods = computeClassPeriodTimes(settings, cls);
        const row: (string | number)[] = [dayName, cls.name, cls.defaultCurriculum];
        kp27Periods.forEach((p) => {
          const clsP = clsPeriods[p.periodIndex] ?? p;
          if (clsP.periodIndex >= dayLimit) {
            row.push('PULANG AWAL');
            return;
          }
          if (clsP.kind === 'rehat') {
            row.push(
              settings.specialRecess?.enabled
                ? `REHAT (${clsP.start}-${clsP.end})`
                : 'REHAT'
            );
            return;
          }
          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === clsP.periodIndex
          );
          row.push(
            formatSlotTextForGrid(slot, clsP.kind, subjectMap, teacherMap).replace(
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
        const clsPeriods = computeClassPeriodTimes(settings, cls);
        const row: (string | number)[] = [dayName, cls.name, cls.defaultCurriculum];
        kssrPeriods.forEach((p) => {
          const clsP = clsPeriods[p.periodIndex] ?? p;
          if (clsP.periodIndex >= dayLimit) {
            row.push('PULANG AWAL');
            return;
          }
          if (clsP.kind === 'rehat') {
            row.push(
              settings.specialRecess?.enabled
                ? `REHAT (${clsP.start}-${clsP.end})`
                : 'REHAT'
            );
            return;
          }
          const slot = timetable.find(
            (s) =>
              s.classId === cls.id &&
              s.dayIndex === dayIndex &&
              s.periodIndex === clsP.periodIndex
          );
          row.push(
            formatSlotTextForGrid(slot, clsP.kind, subjectMap, teacherMap).replace(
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
    const periods = computeClassPeriodTimes(settings, cls);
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
  const kokoSlotKeysForExcel = buildKokurikulumSlotKeySet(timetable);
  teachers.forEach((teacher) => {
    const tSlots = timetable.filter((s) => s.teacherIds.includes(teacher.id));
    const tCols = buildTeacherDisplayColumns({
      settings,
      teacherSlots: tSlots,
      subjectMap,
      classMap,
      kp27Periods,
      kssrPeriods,
    });
    teacherRows.push([
      `GURU: ${teacher.name} (${teacher.code})`,
      `Jumlah Masa: ${tSlots.length} / ${teacher.maxPeriodsPerWeek}`,
    ]);
    teacherRows.push([
      'Hari',
      ...tCols.map((col) =>
        col.isRehat
          ? col.rehatSecondaryLabel
            ? `REHAT (KP27: ${col.rehatKp27Start ?? col.start}-${col.rehatKp27End ?? col.end} / ${col.rehatSecondaryLabel}: ${col.rehatSecondaryStart ?? col.start}-${col.rehatSecondaryEnd ?? col.end})`
            : `REHAT (KP27: ${col.rehatKp27Start ?? col.start}-${col.rehatKp27End ?? col.end})`
          : `Slot ${col.periodNumber} (${col.start}-${col.end})`
      ),
    ]);
    days.forEach((dayName, dayIndex) => {
      const row: (string | number)[] = [dayName];
      tCols.forEach((col) => {
        if (col.isRehat) {
          row.push('REHAT');
          return;
        }
        const matching = tSlots.filter(
          (s) =>
            s.dayIndex === dayIndex &&
            s.periodIndex === col.periodIndex &&
            col.matchesSlot(s)
        );
        const nonKoko = matching.filter((s) => s.slotKind !== 'kokurikulum');
        const hasKokoAtCell =
          col.subKind !== 'pk' &&
          (matching.some((s) => s.slotKind === 'kokurikulum') ||
            kokoSlotKeysForExcel.has(`${dayIndex}_${col.periodIndex}`));

        if (nonKoko.length === 0) {
          row.push(hasKokoAtCell ? 'KOKU' : '');
          return;
        }

        const subjClassText = nonKoko
          .map((slot) => {
            const cls = classMap.get(slot.classId);
            const primarySubj = subjectMap.get(slot.subjectId);
            const mergedSubj = slot.mergedSubjectId
              ? subjectMap.get(slot.mergedSubjectId)
              : undefined;
            const isMergedSlot = Boolean(mergedSubj);
            const isMergedRole = Boolean(
              isMergedSlot && slot.mergedTeacherIds?.includes(teacher.id)
            );
            const isPrimaryRole = isMergedSlot
              ? slot.primaryTeacherIds
                ? slot.primaryTeacherIds.includes(teacher.id)
                : !isMergedRole
              : true;
            const subjLabel = isMergedSlot
              ? isPrimaryRole && isMergedRole
                ? `${primarySubj?.code || primarySubj?.name || 'SUB1'}/${mergedSubj?.code || mergedSubj?.name || 'SUB2'}`
                : (isMergedRole ? mergedSubj : primarySubj)?.code ||
                  (isMergedRole ? mergedSubj : primarySubj)?.name ||
                  slot.customLabel ||
                  ''
              : primarySubj?.code ||
                primarySubj?.name ||
                (slot.slotKind === 'perhimpunan'
                  ? 'PER'
                  : slot.customLabel || '');
            return `${cls?.name || ''} - ${subjLabel}`;
          })
          .join(' | ');
        row.push(hasKokoAtCell ? `${subjClassText} / KOKU` : subjClassText);
      });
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

  const consumedMappingIds = getConsumedStandaloneMappingIds(mappings);

  mappings.forEach((m) => {
    const isConsumed = consumedMappingIds.has(m.id);
    const subjObj = subjectMap.get(m.subjectId);
    const mergedObj =
      m.isMergedSubject && m.mergedSubjectId
        ? subjectMap.get(m.mergedSubjectId)
        : undefined;
    const subj = mergedObj
      ? `${subjObj?.name ?? ''} / ${mergedObj.name}`
      : subjObj?.name ?? '';
    const cls = classMap.get(m.classId)?.name ?? '';
    const expanded = isConsumed ? [] : expandMappingToPeriods(m, subjObj);
    const hasMulti =
      m.teacherAssignments.filter((a) => a.teacherId && a.periodsPerWeek > 0)
        .length >= 2;
    const modeLabel = isConsumed
      ? 'Digabung (Merge)'
      : mergedObj
      ? 'Merge Subjek'
      : !hasMulti
      ? 'Tunggal'
      : getEffectiveMultiTeacherMode(m, subjObj) === 'agihan'
      ? 'Agihan Guru'
      : 'Co-Teaching';
    const primaryTList = m.teacherAssignments
      .map(
        (a) =>
          `${teacherMap.get(a.teacherId)?.name ?? ''} (${a.periodsPerWeek} masa)`
      )
      .join(' | ');
    const mergedTList = mergedObj
      ? (m.mergedTeacherAssignments ?? [])
          .map(
            (a) =>
              `${teacherMap.get(a.teacherId)?.name ?? ''} (${a.periodsPerWeek} masa)`
          )
          .join(' | ')
      : '';
    const tList = mergedObj
      ? `${subjObj?.code || 'S1'}: ${primaryTList} || ${mergedObj.code || 'S2'}: ${mergedTList}`
      : primaryTList;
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

export function formatDateDDMMYYYY(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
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
    assignments,
  } = params;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const schoolNameUpper = settings.schoolName.trim().toUpperCase();
  const hasLogo = Boolean(
    settings.schoolLogoDataUrl &&
      settings.schoolLogoDataUrl.startsWith('data:image/')
  );
  const formattedDate = formatDateDDMMYYYY(date);

  // A4 Landscape: 297mm x 210mm -> 4 columns x 3 rows = 12 compact palm-sized slips per page
  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 8;
  const marginY = 8;
  const gapX = 4;
  const gapY = 4;
  const cols = 4;
  const rows = 3;
  const perPage = cols * rows;
  const cardWidth = (pageWidth - marginX * 2 - gapX * (cols - 1)) / cols; // 67.25mm
  const cardHeight = (pageHeight - marginY * 2 - gapY * (rows - 1)) / rows; // 62mm
  const padX = 2.5;
  const innerW = cardWidth - padX * 2; // 62.25mm

  const drawLabelValueInline = (
    x: number,
    y: number,
    label: string,
    value: string,
    maxWidth: number,
    maxLines = 1
  ): number => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, x, y);
    const labelW = doc.getTextWidth(label);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(0, 0, 0);
    const availW = Math.max(10, maxWidth - labelW - 1);
    const lines = doc.splitTextToSize(value, availW) as string[];
    const clamped = lines.slice(0, maxLines);
    if (lines.length > maxLines && clamped.length > 0) {
      const lastIdx = clamped.length - 1;
      clamped[lastIdx] = clamped[lastIdx].slice(0, -1).trimEnd() + '…';
    }
    doc.text(clamped, x + labelW + 1, y, { lineHeightFactor: 1.18 });
    return clamped.length;
  };

  assignments.forEach((a, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage('a4', 'landscape');
    }
    const posInPage = idx % perPage;
    const col = posInPage % cols;
    const row = Math.floor(posInPage / cols);
    const cardX = marginX + col * (cardWidth + gapX);
    const cardY = marginY + row * (cardHeight + gapY);

    const cls = classMap.get(a.classId);
    const subj = subjectMap.get(a.subjectId);
    const absTeacher = teacherMap.get(a.absentTeacherId);
    const relTeacher = a.reliefTeacherId
      ? teacherMap.get(a.reliefTeacherId)
      : null;

    const classText = (cls?.name ?? 'KELAS').toUpperCase();
    const subjectText = (
      subj?.name ||
      subj?.code ||
      'AKTIVITI'
    ).toUpperCase();
    const absentNameText = (absTeacher?.name ?? 'GURU').toUpperCase();
    const reliefNameText = relTeacher
      ? relTeacher.name.toUpperCase()
      : 'TIADA GURU LAPANG';
    const compactTime = a.timeLabel.replace(/\s*-\s*/g, '-');

    // Outer compact rounded border card
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.45);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 2.2, 2.2, 'FD');

    // Header: optional school logo on left + optional school name & slip title
    if (hasLogo) {
      drawSchoolLogoSafe(
        doc,
        settings.schoolLogoDataUrl,
        cardX + padX,
        cardY + 1.8,
        7.4
      );
    }

    const headerCenterX = hasLogo
      ? cardX + padX + 8.5 + (innerW - 8.5) / 2
      : cardX + cardWidth / 2;
    const headerMaxW = hasLogo ? innerW - 9 : innerW;

    if (schoolNameUpper) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(0, 0, 0);
      doc.text(schoolNameUpper, headerCenterX, cardY + 5, {
        align: 'center',
        maxWidth: headerMaxW,
      });
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.3);
    doc.setTextColor(0, 0, 0);
    doc.text(
      'SLIP JADUAL GURU GANTI (RELIEF)',
      headerCenterX,
      schoolNameUpper ? cardY + 8.4 : cardY + 6.4,
      { align: 'center', maxWidth: headerMaxW }
    );

    // Header divider line
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.line(cardX + padX, cardY + 10.6, cardX + cardWidth - padX, cardY + 10.6);

    // Metadata rows
    let cursorY = cardY + 13.8;
    const leftX = cardX + padX;
    const rightCol1 = cardX + 37.5;
    drawLabelValueInline(leftX, cursorY, 'Tarikh:', formattedDate, 34);
    drawLabelValueInline(
      rightCol1,
      cursorY,
      'Hari:',
      dayName.toUpperCase(),
      cardX + cardWidth - padX - rightCol1
    );

    cursorY += 3.6;
    const rightCol2 = cardX + 41.5;
    drawLabelValueInline(
      leftX,
      cursorY,
      'Slot & Masa:',
      `Slot ${a.periodIndex + 1} (${compactTime})`,
      38
    );
    drawLabelValueInline(
      rightCol2,
      cursorY,
      'Kelas:',
      classText,
      cardX + cardWidth - padX - rightCol2
    );

    cursorY += 3.6;
    const subjLines = drawLabelValueInline(
      leftX,
      cursorY,
      'Mata Pelajaran:',
      subjectText,
      innerW,
      2
    );
    if (subjLines > 1) cursorY += 2.3;

    // Thin gray divider
    cursorY += 2.0;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(leftX, cursorY, cardX + cardWidth - padX, cursorY);

    // Absent teacher line
    cursorY += 3.1;
    const absLines = drawLabelValueInline(
      leftX,
      cursorY,
      'Guru Asal (Tidak Hadir):',
      absentNameText,
      innerW,
      2
    );
    if (absLines > 1) cursorY += 2.3;

    // Highlighted replacement teacher box
    const boxX = leftX;
    const boxY = cursorY + 1.5;
    const boxW = innerW;
    const boxH = 10.2;
    doc.setFillColor(244, 247, 251);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(boxX, boxY, boxW, boxH, 1.4, 1.4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.7);
    doc.setTextColor(51, 65, 85);
    doc.text('GURU PENGGANTI (RELIEF):', boxX + 2, boxY + 3.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(0, 0, 0);
    const relLines = doc.splitTextToSize(reliefNameText, boxW - 4) as string[];
    doc.text(relLines.slice(0, 2), boxX + 2, boxY + 7.2, {
      lineHeightFactor: 1.1,
    });

    // Bottom thin divider & blank Catatan Aktiviti
    const catatanDividerY = Math.min(cardY + cardHeight - 9.5, boxY + boxH + 1.8);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(leftX, catatanDividerY, cardX + cardWidth - padX, catatanDividerY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.3);
    doc.setTextColor(30, 41, 59);
    doc.text('Catatan Aktiviti:', leftX, catatanDividerY + 3.1);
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
