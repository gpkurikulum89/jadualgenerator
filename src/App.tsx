/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  DailyAttendanceRecord,
  ReliefAssignment,
  SchoolClass,
  SchoolSettings,
  SidebarTabId,
  Subject,
  SubjectMapping,
  Teacher,
  TimetableSlot,
} from './types/timetable';
import {
  clearStoredState,
  loadStateFromStorage,
  saveStateToStorage,
} from './utils/storage';
import { detectAllClashes, generateSmartTimetable } from './utils/scheduler';
import {
  exportClassTimetablePDF,
  exportMasterTimetablePDF,
  exportReliefExcel,
  exportReliefPDF,
  exportTeacherTimetablePDF,
  exportTimetableExcel,
} from './utils/exportTimetable';
import { CuteSchoolMascotIcon } from './components/CuteIcons';
import { LeftSidebar } from './components/LeftSidebar';
import { SchoolSettingsPanel } from './components/SchoolSettingsPanel';
import { TeachersPanel } from './components/TeachersPanel';
import { ClassesPanel } from './components/ClassesPanel';
import { SubjectsPanel } from './components/SubjectsPanel';
import { MappingPanel } from './components/MappingPanel';
import { MasterTimetableView } from './components/MasterTimetableView';
import { ClassTimetableView } from './components/ClassTimetableView';
import { TeacherTimetableView } from './components/TeacherTimetableView';
import { EReliefPanel } from './components/EReliefPanel';
import { Sparkles, CheckCircle2, AlertCircle, X } from 'lucide-react';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadStateFromStorage());
  const [activeTab, setActiveTab] = useState<SidebarTabId>('tetapan');
  const [timetableHistory, setTimetableHistory] = useState<TimetableSlot[][]>(
    []
  );
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  useEffect(() => {
    saveStateToStorage(state);
  }, [state]);

  const clashes = useMemo(
    () =>
      detectAllClashes(
        state.timetable,
        state.teachers,
        state.classes,
        state.settings
      ),
    [state.timetable, state.teachers, state.classes, state.settings]
  );

  // Settings handlers
  const handleUpdateSettings = (next: SchoolSettings) => {
    setState((prev) => ({ ...prev, settings: next }));
  };

  // Teacher handlers
  const handleAddTeacher = (teacher: Omit<Teacher, 'id'>) => {
    const created: Teacher = { ...teacher, id: makeId('t') };
    setState((prev) => ({
      ...prev,
      teachers: [...prev.teachers, created],
    }));
  };

  const handleUpdateTeacher = (updated: Teacher) => {
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (t.id === updated.id ? updated : t)),
    }));
  };

  const handleDeleteTeacher = (id: string) => {
    setState((prev) => {
      const nextMappings = prev.mappings
        .map((m) => ({
          ...m,
          teacherAssignments: m.teacherAssignments.filter(
            (ta) => ta.teacherId !== id
          ),
        }))
        .filter((m) => m.teacherAssignments.length > 0);

      const nextTimetable = prev.timetable
        .map((s) => ({
          ...s,
          teacherIds: s.teacherIds.filter((tid) => tid !== id),
          isCoTeaching:
            s.teacherIds.filter((tid) => tid !== id).length >= 2,
        }))
        .filter(
          (s) =>
            s.teacherIds.length > 0 ||
            s.slotKind === 'perhimpunan' ||
            s.slotKind === 'pembentukan_karakter' ||
            s.slotKind === 'kokurikulum' ||
            s.slotKind === 'literasi' ||
            s.slotKind === 'numerasi'
        );

      return {
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== id),
        mappings: nextMappings,
        timetable: nextTimetable,
      };
    });
  };

  // Class handlers
  const handleAddClasses = (newClasses: Omit<SchoolClass, 'id'>[]) => {
    const created = newClasses.map((c) => ({ ...c, id: makeId('c') }));
    setState((prev) => ({
      ...prev,
      classes: [...prev.classes, ...created],
    }));
  };

  const handleUpdateClass = (updated: SchoolClass) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteClass = (id: string) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== id),
      mappings: prev.mappings.filter((m) => m.classId !== id),
      timetable: prev.timetable.filter((s) => s.classId !== id),
    }));
  };

  // Subject handlers
  const handleAddSubjectRows = (rows: Omit<Subject, 'id'>[]) => {
    const created = rows.map((r) => ({ ...r, id: makeId('s') }));
    setState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, ...created],
    }));
  };

  const handleUpdateSubject = (updated: Subject) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteSubject = (id: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
      mappings: prev.mappings.filter((m) => m.subjectId !== id),
      timetable: prev.timetable.filter((s) => s.subjectId !== id),
    }));
  };

  // Mapping handlers
  const handleAddMapping = (mapping: Omit<SubjectMapping, 'id'>) => {
    const created: SubjectMapping = { ...mapping, id: makeId('m') };
    setState((prev) => ({
      ...prev,
      mappings: [...prev.mappings, created],
    }));
  };

  const handleUpdateMapping = (updated: SubjectMapping) => {
    setState((prev) => ({
      ...prev,
      mappings: prev.mappings.map((m) => (m.id === updated.id ? updated : m)),
    }));
  };

  const handleDeleteMapping = (id: string) => {
    setState((prev) => ({
      ...prev,
      mappings: prev.mappings.filter((m) => m.id !== id),
    }));
  };

  const handleCopyMappingsToClasses = (
    sourceClassId: string,
    targetClassIds: string[],
    replaceExisting: boolean
  ) => {
    setState((prev) => {
      const sourceMappings = prev.mappings.filter(
        (m) => m.classId === sourceClassId
      );
      if (sourceMappings.length === 0) return prev;

      const targetSet = new Set(targetClassIds);
      const classMap = new Map(prev.classes.map((c) => [c.id, c]));

      const baseMappings = replaceExisting
        ? prev.mappings.filter((m) => !targetSet.has(m.classId))
        : [...prev.mappings];

      const copied: SubjectMapping[] = [];
      for (const targetId of targetClassIds) {
        const targetClass = classMap.get(targetId);
        for (const src of sourceMappings) {
          copied.push({
            ...src,
            id: makeId('m'),
            classId: targetId,
            curriculum: targetClass?.defaultCurriculum ?? src.curriculum,
            teacherAssignments: src.teacherAssignments.map((ta) => ({ ...ta })),
          });
        }
      }

      return {
        ...prev,
        mappings: [...baseMappings, ...copied],
      };
    });

    setBannerNotice({
      type: 'success',
      text: `Pemetaan berjaya disalin ke ${targetClassIds.length} kelas berdaftar.`,
    });
  };

  // Smart Generation (preserves locked slots & skips pre-locked Perhimpunan/Subject slots!)
  const handleGenerateTimetable = () => {
    if (
      state.teachers.length === 0 ||
      state.classes.length === 0 ||
      state.subjects.filter((s) => s.name.trim()).length === 0 ||
      state.mappings.length === 0
    ) {
      setBannerNotice({
        type: 'warning',
        text: 'Sila lengkapkan Daftar Guru, Daftar Kelas, Daftar Subjek dan Pemetaan Jadual sebelum menjana jadual.',
      });
      if (state.mappings.length === 0) {
        setActiveTab(
          state.teachers.length === 0
            ? 'guru'
            : state.classes.length === 0
            ? 'kelas'
            : state.subjects.length === 0
            ? 'subjek'
            : 'pemetaan'
        );
      }
      return;
    }

    const { timetable, report } = generateSmartTimetable({
      settings: state.settings,
      teachers: state.teachers,
      classes: state.classes,
      subjects: state.subjects,
      mappings: state.mappings,
      existingTimetable: state.timetable,
    });

    setTimetableHistory([]);
    setState((prev) => ({
      ...prev,
      timetable,
      lastReport: report,
    }));
    setActiveTab('jadual-induk');

    if (report.unplacedItems.length > 0) {
      setBannerNotice({
        type: 'warning',
        text: `Jadual dijana (${report.placedPeriods}/${report.requestedPeriods} waktu PdP). Sila semak ${report.unplacedItems.length} item yang memerlukan pelarasan beban guru/kelas.`,
      });
    } else {
      setBannerNotice({
        type: 'success',
        text: `Jadual KP27 & KSSR/KSSM berjaya dijana (${report.placedPeriods} waktu PdP, ${report.lockedPreservedCount} slot dikunci dikekalkan) dengan sifar pertembungan!`,
      });
    }
  };

  // Drag & Drop slot move / swap in Jadual Induk
  const handleMoveOrSwapSlot = (
    movingSlotId: string,
    targetDay: number,
    targetPeriod: number
  ) => {
    setState((prev) => {
      const moving = prev.timetable.find((s) => s.id === movingSlotId);
      if (!moving) return prev;

      setTimetableHistory((hist) => [...hist.slice(-19), prev.timetable]);

      const occupant = prev.timetable.find(
        (s) =>
          s.classId === moving.classId &&
          s.dayIndex === targetDay &&
          s.periodIndex === targetPeriod
      );

      const nextTimetable = prev.timetable.map((s) => {
        if (s.id === moving.id) {
          return { ...s, dayIndex: targetDay, periodIndex: targetPeriod };
        }
        if (occupant && s.id === occupant.id) {
          return {
            ...s,
            dayIndex: moving.dayIndex,
            periodIndex: moving.periodIndex,
          };
        }
        return s;
      });

      return { ...prev, timetable: nextTimetable };
    });
  };

  // Manual slot lock / edit / Perhimpunan in Jadual Induk or Jadual Kelas (auto-syncs to TeacherTimetableView!)
  const handleSaveManualSlot = (slot: TimetableSlot) => {
    setState((prev) => {
      setTimetableHistory((hist) => [...hist.slice(-19), prev.timetable]);
      const withoutTargetCell = prev.timetable.filter(
        (s) =>
          !(
            s.id === slot.id ||
            (s.classId === slot.classId &&
              s.dayIndex === slot.dayIndex &&
              s.periodIndex === slot.periodIndex)
          )
      );
      return {
        ...prev,
        timetable: [...withoutTargetCell, slot],
      };
    });
  };

  const handleClearManualSlot = (slotId: string) => {
    setState((prev) => {
      setTimetableHistory((hist) => [...hist.slice(-19), prev.timetable]);
      return {
        ...prev,
        timetable: prev.timetable.filter((s) => s.id !== slotId),
      };
    });
  };

  const handleToggleLockSlot = (slotId: string) => {
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.map((s) =>
        s.id === slotId ? { ...s, locked: !s.locked } : s
      ),
    }));
  };

  const handleUndoLastMove = () => {
    if (timetableHistory.length === 0) return;
    const previous = timetableHistory[timetableHistory.length - 1];
    setTimetableHistory((hist) => hist.slice(0, -1));
    setState((prev) => ({ ...prev, timetable: previous }));
  };

  const handleResetGeneratedTimetable = () => {
    setState((prev) => {
      if (prev.timetable.length > 0) {
        setTimetableHistory((hist) => [...hist.slice(-19), prev.timetable]);
      }
      return {
        ...prev,
        timetable: [],
        lastReport: null,
      };
    });
    setBannerNotice({
      type: 'success',
      text: 'Janaan jadual telah direset. Semua data guru, kelas, subjek dan pemetaan dikekalkan.',
    });
  };

  // e-Relief handlers
  const handleUpdateAttendance = (
    date: string,
    record: DailyAttendanceRecord
  ) => {
    setState((prev) => ({
      ...prev,
      attendanceByDate: {
        ...prev.attendanceByDate,
        [date]: record,
      },
    }));
  };

  const handleSaveReliefForDate = (
    date: string,
    assignments: ReliefAssignment[]
  ) => {
    setState((prev) => ({
      ...prev,
      reliefByDate: {
        ...prev.reliefByDate,
        [date]: assignments,
      },
    }));
  };

  // Backup / Reset
  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SusunWaktu_Sandaran.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<AppState>;
        if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
          setImportMessage('Fail sandaran JSON tidak sah.');
          return;
        }
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            ...parsed.settings,
          },
          teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
          classes: Array.isArray(parsed.classes) ? parsed.classes : [],
          subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
          mappings: Array.isArray(parsed.mappings) ? parsed.mappings : [],
          timetable: Array.isArray(parsed.timetable) ? parsed.timetable : [],
          lastReport: parsed.lastReport ?? null,
          attendanceByDate: parsed.attendanceByDate ?? {},
          reliefByDate: parsed.reliefByDate ?? {},
        }));
        setImportMessage('Data sandaran berjaya dimuatkan!');
      } catch {
        setImportMessage('Ralat membaca fail JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetAll = () => {
    const empty = clearStoredState();
    setState(empty);
    setTimetableHistory([]);
    setBannerNotice({
      type: 'success',
      text: 'Semua data telah dipadam daripada storan tempatan.',
    });
  };

  const exportCtx = {
    settings: state.settings,
    teachers: state.teachers,
    classes: state.classes,
    subjects: state.subjects,
    mappings: state.mappings,
    timetable: state.timetable,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: 3 zones (Wordmark | Concise Nav Links | 1 Primary CTA) */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveTab('tetapan')}
          className="group flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
        >
          <CuteSchoolMascotIcon className="w-8 h-8" />
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900">
            JadualGenerator
          </span>
        </button>

        <nav
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          aria-label="Navigasi utama"
        >
          {(
            [
              { id: 'pemetaan', label: 'Pemetaan' },
              { id: 'jadual-induk', label: 'Jadual Induk' },
              { id: 'jadual-kelas', label: 'Jadual Kelas' },
              { id: 'jadual-guru', label: 'Jadual Guru' },
              { id: 'e-relief', label: 'e-Relief' },
            ] as { id: SidebarTabId; label: string }[]
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === nav.id
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleGenerateTimetable}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Sparkles className="w-4 h-4" />
            Jana Jadual Automatik
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row">
        <LeftSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          schoolLevel={state.settings.schoolLevel}
          counts={{
            teachers: state.teachers.length,
            classes: state.classes.length,
            subjects: state.subjects.filter((s) => s.name.trim()).length,
            mappings: state.mappings.length,
            slots: state.timetable.length,
            clashes: clashes.length,
          }}
        />

        <main className="flex-1 min-w-0 p-5 sm:p-6 lg:p-8 max-w-[1440px]">
          {bannerNotice && (
            <div
              className={`no-print mb-5 px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-sm ${
                bannerNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {bannerNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span className="font-medium">{bannerNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="p-1 rounded hover:bg-black/5 shrink-0"
                aria-label="Tutup notis"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'tetapan' && (
            <SchoolSettingsPanel
              settings={state.settings}
              subjects={state.subjects}
              teachers={state.teachers}
              classes={state.classes}
              onUpdateSettings={handleUpdateSettings}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetAll={handleResetAll}
              importMessage={importMessage}
            />
          )}

          {activeTab === 'guru' && (
            <TeachersPanel
              teachers={state.teachers}
              mappings={state.mappings}
              onAddTeacher={handleAddTeacher}
              onUpdateTeacher={handleUpdateTeacher}
              onDeleteTeacher={handleDeleteTeacher}
            />
          )}

          {activeTab === 'kelas' && (
            <ClassesPanel
              schoolLevel={state.settings.schoolLevel}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              onAddClasses={handleAddClasses}
              onUpdateClass={handleUpdateClass}
              onDeleteClass={handleDeleteClass}
            />
          )}

          {activeTab === 'subjek' && (
            <SubjectsPanel
              subjects={state.subjects}
              onAddSubjectRows={handleAddSubjectRows}
              onUpdateSubject={handleUpdateSubject}
              onDeleteSubject={handleDeleteSubject}
            />
          )}

          {activeTab === 'pemetaan' && (
            <MappingPanel
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              onAddMapping={handleAddMapping}
              onUpdateMapping={handleUpdateMapping}
              onDeleteMapping={handleDeleteMapping}
              onCopyMappingsToClasses={handleCopyMappingsToClasses}
            />
          )}

          {activeTab === 'jadual-induk' && (
            <MasterTimetableView
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              timetable={state.timetable}
              clashes={clashes}
              lastReport={state.lastReport}
              onMoveOrSwapSlot={handleMoveOrSwapSlot}
              onSaveManualSlot={handleSaveManualSlot}
              onClearManualSlot={handleClearManualSlot}
              onToggleLockSlot={handleToggleLockSlot}
              onUndoLastMove={handleUndoLastMove}
              canUndo={timetableHistory.length > 0}
              onGenerate={handleGenerateTimetable}
              onResetTimetable={handleResetGeneratedTimetable}
              onExportPDF={() => exportMasterTimetablePDF(exportCtx)}
              onExportExcel={() => exportTimetableExcel(exportCtx)}
            />
          )}

          {activeTab === 'jadual-kelas' && (
            <ClassTimetableView
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              mappings={state.mappings}
              timetable={state.timetable}
              clashes={clashes}
              onMoveOrSwapSlot={handleMoveOrSwapSlot}
              onSaveManualSlot={handleSaveManualSlot}
              onClearManualSlot={handleClearManualSlot}
              onToggleLockSlot={handleToggleLockSlot}
              onUndoLastMove={handleUndoLastMove}
              canUndo={timetableHistory.length > 0}
              onExportClassPDF={(cid) => exportClassTimetablePDF(exportCtx, cid)}
              onExportExcel={() => exportTimetableExcel(exportCtx)}
            />
          )}

          {activeTab === 'jadual-guru' && (
            <TeacherTimetableView
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              timetable={state.timetable}
              clashes={clashes}
              onExportTeacherPDF={(tid) =>
                exportTeacherTimetablePDF(exportCtx, tid)
              }
              onExportExcel={() => exportTimetableExcel(exportCtx)}
            />
          )}

          {activeTab === 'e-relief' && (
            <EReliefPanel
              settings={state.settings}
              teachers={state.teachers}
              classes={state.classes}
              subjects={state.subjects}
              timetable={state.timetable}
              attendanceByDate={state.attendanceByDate}
              reliefByDate={state.reliefByDate}
              onUpdateAttendance={handleUpdateAttendance}
              onSaveReliefForDate={handleSaveReliefForDate}
              onExportReliefPDF={(date, dayName, attendance, assignments) =>
                exportReliefPDF({
                  date,
                  dayName,
                  settings: state.settings,
                  teachers: state.teachers,
                  classes: state.classes,
                  subjects: state.subjects,
                  attendance,
                  assignments,
                })
              }
              onExportReliefExcel={(date, dayName, attendance, assignments) =>
                exportReliefExcel({
                  date,
                  dayName,
                  settings: state.settings,
                  teachers: state.teachers,
                  classes: state.classes,
                  subjects: state.subjects,
                  attendance,
                  assignments,
                })
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}
