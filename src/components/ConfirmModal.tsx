import { AlertCircle } from 'lucide-react';
import type { AppLanguage } from '../../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface ConfirmModalProps {
  open: boolean;
  lang: AppLanguage;
  title: string;
  body: string;
  details?: string;
  destructive?: boolean;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  lang,
  title,
  body,
  details,
  destructive = false,
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;
  const copy = t(lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-5 shadow-lg">
        <div className="flex items-start gap-3">
          <AlertCircle
            className={`w-7 h-7 shrink-0 mt-0.5 ${destructive ? 'text-[#B91C1C]' : 'text-[#0F6248]'}`}
            aria-hidden="true"
          />
          <div className="space-y-2">
            <h2 id="confirm-modal-title" className="text-xl font-bold text-[#111C17]">
              {title}
            </h2>
            <p className="text-base text-[#3E4F46] leading-relaxed">{body}</p>
            {details && (
              <p className="text-sm text-[#1E2E26] bg-[#F3F7F4] border border-[#DCE5E0] rounded-xl p-3">
                {details}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#CBD5E1] text-[#1E293B] font-semibold hover:bg-[#F8FAF9] transition-colors whitespace-nowrap"
          >
            {copy.cancelBtn}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl text-white font-semibold transition-colors whitespace-nowrap ${
              destructive
                ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                : 'bg-[#0F6248] hover:bg-[#0B4D38]'
            } disabled:opacity-60`}
          >
            {isLoading ? '...' : copy.confirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
