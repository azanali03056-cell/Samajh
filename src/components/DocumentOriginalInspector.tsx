import { FileText, SearchCheck, X } from 'lucide-react';
import type { AppLanguage } from '../../shared/types.ts';
import { t } from '../i18n/translations.ts';
import type { InspectSnippetTarget } from './ConfidenceBadge.tsx';

interface DocumentOriginalInspectorProps {
  lang: AppLanguage;
  imageUrl: string | null;
  fileName: string;
  mimeType: string;
  activeSnippet: InspectSnippetTarget | null;
  onClearSnippet?: () => void;
}

export function DocumentOriginalInspector({
  lang,
  imageUrl,
  fileName,
  mimeType,
  activeSnippet,
  onClearSnippet,
}: DocumentOriginalInspectorProps) {
  const copy = t(lang);

  const box = activeSnippet?.boundingBox;
  const overlayStyle = box
    ? {
        top: `${box.ymin / 10}%`,
        left: `${box.xmin / 10}%`,
        height: `${Math.max(3, (box.ymax - box.ymin) / 10)}%`,
        width: `${Math.max(4, (box.xmax - box.xmin) / 10)}%`,
      }
    : null;

  return (
    <section
      aria-label={copy.originalDocumentTitle}
      className="bg-white border border-[#DCE5E0] rounded-2xl p-5 space-y-4"
      id="original-document-inspector"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EF] pb-3">
        <div className="flex items-center gap-2.5">
          <SearchCheck className="w-5 h-5 text-[#0F6248] shrink-0" aria-hidden="true" />
          <h3 className="text-lg font-bold text-[#111C17]">{copy.originalDocumentTitle}</h3>
        </div>
        {activeSnippet && onClearSnippet && (
          <button
            type="button"
            onClick={onClearSnippet}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 text-sm font-medium text-[#3E4F46] hover:text-[#111C17] border border-[#DCE5E0] rounded-lg"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>{copy.closeInspector}</span>
          </button>
        )}
      </div>

      {activeSnippet && (
        <div
          className={`rounded-xl p-4 border ${
            activeSnippet.confidence === 'low'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
              : 'bg-[#F0F7F4] border-[#C6DFD4] text-[#0F4D39]'
          }`}
        >
          <p className="text-sm font-bold mb-1">
            {activeSnippet.label} — {copy.evidenceLabel}
          </p>
          <p className="text-base font-mono-tabular" dir="ltr">
            {activeSnippet.evidence ||
              (lang === 'ur'
                ? 'دستاویز میں متعلقہ حصہ ہائی لائٹ کر دیا گیا ہے۔'
                : 'Highlighted region shown on the original document.')}
          </p>
          {!box && (
            <p className="text-xs mt-1.5 opacity-85">
              {lang === 'ur'
                ? 'نوٹ: اس حصے کا درست باکس دستیاب نہیں، براہ کرم اوپر دیے گئے اقتباس سے اصل کاغذ پر تصدیق کریں۔'
                : 'Note: Exact coordinate box was not returned for this snippet; verify against the quoted text above.'}
            </p>
          )}
        </div>
      )}

      {imageUrl ? (
        <div className="relative w-full overflow-hidden rounded-xl border border-[#DCE5E0] bg-[#F8FAF9]">
          <img
            src={imageUrl}
            alt={fileName}
            referrerPolicy="no-referrer"
            className="w-full h-auto block object-contain max-h-[620px] mx-auto"
          />
          {overlayStyle && (
            <div
              data-testid="snippet-highlight-overlay"
              style={overlayStyle}
              className="absolute pointer-events-none rounded-md border-[3px] border-[#DC2626] bg-[#FACC15]/25 shadow-[0_0_0_9999px_rgba(15,23,42,0.28)] transition-all duration-200"
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 p-8 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAF9] text-center">
          <FileText className="w-10 h-10 text-[#64748B]" aria-hidden="true" />
          <p className="text-base font-semibold text-[#1E2E26]">{fileName}</p>
          <p className="text-sm text-[#475569]">
            {mimeType === 'application/pdf'
              ? lang === 'ur'
                ? 'PDF دستاویز کے لیے اوپر دکھایا گیا اصل متن (حوالہ) دیکھیں۔'
                : 'For PDF uploads, verify against the quoted document evidence text above.'
              : lang === 'ur'
              ? 'اس دستاویز کی محفوظ تصویر دستیاب نہیں، حوالہ اوپر ملاحظہ کریں۔'
              : 'Preview image unavailable; refer to the extracted evidence snippet above.'}
          </p>
        </div>
      )}
    </section>
  );
}
