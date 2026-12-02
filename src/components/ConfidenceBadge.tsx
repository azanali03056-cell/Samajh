import { AlertTriangle, CheckCircle2, Eye, HelpCircle, Info } from 'lucide-react';
import type { AppLanguage, BoundingBox, ConfidenceLevel } from '../../shared/types.ts';
import { CONFIDENCE_LABELS, t } from '../i18n/translations.ts';

export interface InspectSnippetTarget {
  label: string;
  evidence: string | null;
  boundingBox: BoundingBox | null;
  confidence: ConfidenceLevel;
}

interface ConfidenceBadgeProps {
  confidence: ConfidenceLevel;
  lang: AppLanguage;
  fieldLabel: string;
  evidence?: string | null;
  boundingBox?: BoundingBox | null;
  onInspectOriginal?: (target: InspectSnippetTarget) => void;
}

export function ConfidenceBadge({
  confidence,
  lang,
  fieldLabel,
  evidence = null,
  boundingBox = null,
  onInspectOriginal,
}: ConfidenceBadgeProps) {
  const copy = t(lang);
  const labelText = CONFIDENCE_LABELS[confidence][lang];

  const visual = {
    high: {
      textColor: 'text-[#15803D]',
      Icon: CheckCircle2,
    },
    medium: {
      textColor: 'text-[#B45309]',
      Icon: Info,
    },
    low: {
      textColor: 'text-[#B91C1C]',
      Icon: AlertTriangle,
    },
    missing: {
      textColor: 'text-[#64748B]',
      Icon: HelpCircle,
    },
  }[confidence];

  const Icon = visual.Icon;
  const showInspectButton =
    Boolean(onInspectOriginal) && (confidence === 'low' || Boolean(boundingBox));

  return (
    <div className="inline-flex flex-wrap items-center gap-3">
      <span
        className={`inline-flex items-center gap-1.5 text-sm font-semibold ${visual.textColor}`}
        data-confidence={confidence}
      >
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{labelText}</span>
      </span>

      {showInspectButton && onInspectOriginal && (
        <button
          type="button"
          onClick={() =>
            onInspectOriginal({
              label: fieldLabel,
              evidence,
              boundingBox,
              confidence,
            })
          }
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
            confidence === 'low'
              ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]'
              : 'border-[#CBD5E1] bg-white text-[#1E2E26] hover:bg-[#F3F7F4]'
          }`}
          aria-label={`${copy.inspectOriginal}: ${fieldLabel}`}
        >
          <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{copy.inspectOriginal}</span>
        </button>
      )}
    </div>
  );
}
