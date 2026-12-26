import { CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;
  return (
    <div
      id="toast-root"
      className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[80] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none no-print"
    >
      {toasts.map(t => {
        const icon =
          t.type === 'err' ? (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : t.type === 'warn' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : t.type === 'info' ? (
            <Info className="w-4 h-4 text-sky-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-slate-900/95 text-white text-sm shadow-xl border border-white/10 backdrop-blur"
          >
            {icon}
            <span className="flex-1 leading-snug">{t.text}</span>
            {t.onUndo && (
              <button
                type="button"
                onClick={() => {
                  t.onUndo?.();
                  onDismiss(t.id);
                }}
                className="text-xs font-bold text-[#F5D66B] hover:underline px-1.5 py-0.5 shrink-0"
              >
                {t.undoLabel || 'Batal'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
