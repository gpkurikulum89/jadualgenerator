import React from 'react';
import { AlertTriangle, Lock, RotateCcw } from 'lucide-react';

export interface ConfirmPromptConfig {
  title: string;
  description: string;
  warningText?: string;
  variant: 'confirm_undo' | 'confirm_reset' | 'warning_only';
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
}

interface ConfirmPromptModalProps {
  prompt: ConfirmPromptConfig | null;
  onClose: () => void;
}

export const ConfirmPromptModal: React.FC<ConfirmPromptModalProps> = ({
  prompt,
  onClose,
}) => {
  if (!prompt) return null;

  const isWarningOnly = prompt.variant === 'warning_only';
  const isUndo = prompt.variant === 'confirm_undo';

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-prompt-title"
    >
      <div className="glass-card w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isWarningOnly
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                : isUndo
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
            }`}
          >
            {isWarningOnly ? (
              <Lock className="w-5 h-5" />
            ) : isUndo ? (
              <RotateCcw className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h2
              id="confirm-prompt-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {prompt.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {prompt.description}
            </p>
          </div>
        </div>

        {prompt.warningText && (
          <div className="px-6 py-3 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/70 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
            <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">
              {prompt.warningText}
            </span>
          </div>
        )}

        <div className="px-6 py-4 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-800/60">
          {isWarningOnly ? (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors"
            >
              {prompt.confirmLabel ?? 'Faham'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                {prompt.cancelLabel ?? 'Tidak'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = prompt.onConfirm;
                  onClose();
                  fn?.();
                }}
                className={`px-5 py-2 text-xs font-semibold text-white rounded-lg transition-colors shadow-xs ${
                  isUndo
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {prompt.confirmLabel ?? 'Ya'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
