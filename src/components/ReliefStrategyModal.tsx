import React from 'react';
import {
  ReliefDistributionMode,
  ReliefStrategySettings,
} from '../types/timetable';
import { Check, SlidersHorizontal, Sparkles, X } from 'lucide-react';

interface ReliefStrategyModalProps {
  open: boolean;
  strategy: ReliefStrategySettings;
  hasAbsentTeachers: boolean;
  onChangeStrategy: (next: ReliefStrategySettings) => void;
  onApplyAndRegenerate: () => void;
  onClose: () => void;
}

const DISTRIBUTION_OPTIONS: {
  id: ReliefDistributionMode;
  title: string;
  description: string;
}[] = [
  {
    id: 'split_one',
    title: 'Pecahan 1 Waktu (1 Waktu Dahulu & 1 Waktu Lain - Disyorkan)',
    description:
      'Utamakan guru yang belum mendapat relief hari ini (1 waktu dahulu), kemudian pecahkan slot lain kepada guru berbeza.',
  },
  {
    id: 'balanced_lightest',
    title: 'Agihan Seimbang Rata (Pecahkan Mengikut Beban Ringan)',
    description:
      'Susun agihan mengikut beban PdP harian + relief terkumpul paling ringan secara seimbang rata.',
  },
  {
    id: 'keep_same_double',
    title: 'Kekalkan Guru Sama (Untuk Slot Berkembar)',
    description:
      'Jika guru tidak hadir mempunyai slot berkembar bagi kelas dan subjek yang sama, kekalkan guru ganti yang sama apabila sesuai.',
  },
];

const DAILY_CAP_OPTIONS: (1 | 2 | 3)[] = [1, 2, 3];

export const ReliefStrategyModal: React.FC<ReliefStrategyModalProps> = ({
  open,
  strategy,
  hasAbsentTeachers,
  onChangeStrategy,
  onApplyAndRegenerate,
  onClose,
}) => {
  if (!open) return null;

  const setDistributionMode = (mode: ReliefDistributionMode) => {
    onChangeStrategy({
      ...strategy,
      distributionMode: mode,
    });
  };

  const toggleDailyCap = (cap: 1 | 2 | 3) => {
    onChangeStrategy({
      ...strategy,
      maxDailyReliefPerTeacher:
        strategy.maxDailyReliefPerTeacher === cap ? null : cap,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relief-strategy-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 no-glass rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="relief-strategy-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Strategi Agihan Relief
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tetapkan kaedah agihan, had maksimum harian, dan syarat keutamaan guru ganti.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-6">
          {/* 1. Strategi Agihan Relief (Checkbox style) */}
          <section className="space-y-2.5">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Strategi Agihan Relief
            </div>
            <div className="space-y-2">
              {DISTRIBUTION_OPTIONS.map((opt) => {
                const checked = strategy.distributionMode === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors min-h-[44px] ${
                      checked
                        ? 'bg-blue-50/80 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600'
                        : 'bg-slate-50/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setDistributionMode(opt.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                        checked
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {opt.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>

          {/* 2. Had Maksimum Relief Harian Guru (Checkbox 1, 2, 3) */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Had Maksimum Relief Harian Guru
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                {strategy.maxDailyReliefPerTeacher
                  ? `Aktif: Maks ${strategy.maxDailyReliefPerTeacher} slot / hari`
                  : 'Tiada had harian'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {DAILY_CAP_OPTIONS.map((num) => {
                const checked = strategy.maxDailyReliefPerTeacher === num;
                return (
                  <label
                    key={num}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors min-h-[44px] select-none ${
                      checked
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDailyCap(num)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        checked
                          ? 'bg-white border-white text-blue-700'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className="text-sm font-bold font-mono-tabular">
                      {num}
                    </span>
                  </label>
                );
              })}

              <label
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border cursor-pointer transition-colors min-h-[44px] select-none ${
                  strategy.maxDailyReliefPerTeacher === null
                    ? 'bg-slate-800 dark:bg-slate-200 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={strategy.maxDailyReliefPerTeacher === null}
                  onChange={() =>
                    onChangeStrategy({
                      ...strategy,
                      maxDailyReliefPerTeacher: null,
                    })
                  }
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                    strategy.maxDailyReliefPerTeacher === null
                      ? 'bg-white dark:bg-slate-900 border-white dark:border-slate-900 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {strategy.maxDailyReliefPerTeacher === null && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </span>
                <span className="text-xs font-semibold whitespace-nowrap">
                  Tiada
                </span>
              </label>
            </div>
          </section>

          {/* 3. Syarat Perlindungan Beban Guru (Checkboxes) */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Syarat Perlindungan Beban Guru
            </div>
            <div className="space-y-2">
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors min-h-[44px] ${
                  strategy.avoidThreeConsecutivePeriods
                    ? 'bg-emerald-50/75 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                    : 'bg-slate-50/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={strategy.avoidThreeConsecutivePeriods}
                  onChange={(e) =>
                    onChangeStrategy({
                      ...strategy,
                      avoidThreeConsecutivePeriods: e.target.checked,
                    })
                  }
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                    strategy.avoidThreeConsecutivePeriods
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {strategy.avoidThreeConsecutivePeriods && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Elakkan guru yang 3 masa berkembar
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Elakkan guru yang sudah mempunyai 3 waktu berturut-turut tanpa rehat atau akan menjadi 3 masa berkembar jika diberi relief ini.
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors min-h-[44px] ${
                  strategy.avoidOverSevenPeriodsPerDay
                    ? 'bg-emerald-50/75 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                    : 'bg-slate-50/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={strategy.avoidOverSevenPeriodsPerDay}
                  onChange={(e) =>
                    onChangeStrategy({
                      ...strategy,
                      avoidOverSevenPeriodsPerDay: e.target.checked,
                    })
                  }
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                    strategy.avoidOverSevenPeriodsPerDay
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {strategy.avoidOverSevenPeriodsPerDay && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Elakkan guru yang lebih 7 masa sehari
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Elakkan memberi relief kepada guru apabila jumlah masa PdP dan relief hariannya melebihi 7 waktu sehari.
                  </div>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            Simpan & Tutup
          </button>
          {hasAbsentTeachers && (
            <button
              type="button"
              onClick={() => {
                onApplyAndRegenerate();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Guna & Jana Relief Auto
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
