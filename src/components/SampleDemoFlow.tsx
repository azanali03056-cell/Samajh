import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  Mail,
  RotateCcw,
} from 'lucide-react';
import type { AppLanguage } from '../../shared/types.ts';
import { CATEGORY_LABELS, t } from '../i18n/translations.ts';
import { formatDeadlineCountdown } from '../services/browserNotifications.ts';
import { SAMPLE_DEMO_DOCUMENTS } from '../utils/samplePreviewData.ts';
import { ConfidenceBadge, type InspectSnippetTarget } from './ConfidenceBadge.tsx';
import { DocumentOriginalInspector } from './DocumentOriginalInspector.tsx';
import { UrduAudioPlayer } from './UrduAudioPlayer.tsx';

interface SampleDemoFlowProps {
  lang: AppLanguage;
  isSigningIn: boolean;
  onStartAuth: () => void;
}

type SnippetKey =
  | { kind: 'issuer' }
  | { kind: 'ref'; index: number }
  | { kind: 'amount'; index: number }
  | { kind: 'date'; index: number }
  | { kind: 'contact' };

const DEFAULT_SAMPLE_ID = SAMPLE_DEMO_DOCUMENTS[0].id;

export function SampleDemoFlow({ lang, isSigningIn, onStartAuth }: SampleDemoFlowProps) {
  const copy = t(lang);
  const [selectedSampleId, setSelectedSampleId] = useState<string>(DEFAULT_SAMPLE_ID);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [checkedBySample, setCheckedBySample] = useState<Record<string, Record<string, boolean>>>({});
  const [leadDaysBySample, setLeadDaysBySample] = useState<Record<string, number>>({});
  const [savedReminderBySample, setSavedReminderBySample] = useState<Record<string, boolean>>({});
  const [draftTextBySample, setDraftTextBySample] = useState<Record<string, string>>({});
  const [copiedSampleId, setCopiedSampleId] = useState<string | null>(null);
  const [activeSnippetKey, setActiveSnippetKey] = useState<SnippetKey | null>({
    kind: 'date',
    index: 0,
  });

  const doc = useMemo(
    () => SAMPLE_DEMO_DOCUMENTS.find((item) => item.id === selectedSampleId) || SAMPLE_DEMO_DOCUMENTS[0],
    [selectedSampleId]
  );

  const activeSnippet: InspectSnippetTarget | null = useMemo(() => {
    if (!activeSnippetKey) return null;
    if (activeSnippetKey.kind === 'issuer') {
      return {
        label: copy.issuerLabel,
        evidence: doc.issuer.evidence[lang],
        boundingBox: doc.issuer.boundingBox,
        confidence: doc.issuer.confidence,
      };
    }
    if (activeSnippetKey.kind === 'ref') {
      const refItem = doc.referenceNumbers[activeSnippetKey.index];
      if (!refItem) return null;
      return {
        label: refItem.label[lang],
        evidence: refItem.evidence[lang],
        boundingBox: refItem.boundingBox,
        confidence: refItem.confidence,
      };
    }
    if (activeSnippetKey.kind === 'amount') {
      const amt = doc.amounts[activeSnippetKey.index];
      if (!amt) return null;
      return {
        label: amt.label[lang],
        evidence: amt.evidence[lang],
        boundingBox: amt.boundingBox,
        confidence: amt.confidence,
      };
    }
    if (activeSnippetKey.kind === 'date') {
      const dt = doc.dates[activeSnippetKey.index];
      if (!dt) return null;
      return {
        label: dt.label[lang],
        evidence: dt.evidence[lang],
        boundingBox: dt.boundingBox,
        confidence: dt.confidence,
      };
    }
    if (activeSnippetKey.kind === 'contact') {
      return {
        label: copy.contactDetailsTitle,
        evidence: doc.contactDetails.evidence[lang],
        boundingBox: doc.contactDetails.boundingBox,
        confidence: doc.contactDetails.confidence,
      };
    }
    return null;
  }, [activeSnippetKey, copy.contactDetailsTitle, copy.issuerLabel, doc, lang]);

  const sampleCheckedMap = checkedBySample[doc.id] || {};
  const allSteps = [...doc.explicitSteps, ...doc.suggestedSteps];
  const completedCount = allSteps.filter((step) => Boolean(sampleCheckedMap[step.id])).length;
  const leadDays = leadDaysBySample[doc.id] ?? 3;
  const isReminderSaved = Boolean(savedReminderBySample[doc.id]);
  const currentDraftText =
    draftTextBySample[doc.id] ?? doc.replyDraft?.urduDraft ?? '';

  const primaryDate = doc.dates[0];
  const countdown = primaryDate ? formatDeadlineCountdown(primaryDate.isoDate, lang) : null;

  const PrevIcon = lang === 'ur' ? ArrowRight : ArrowLeft;
  const NextIcon = lang === 'ur' ? ArrowLeft : ArrowRight;

  const handleSelectSample = (sampleId: string) => {
    setSelectedSampleId(sampleId);
    setActiveSnippetKey({ kind: 'date', index: 0 });
    setCopiedSampleId(null);
  };

  const handleToggleStep = (stepId: string) => {
    setCheckedBySample((prev) => {
      const existing = prev[doc.id] || {};
      return {
        ...prev,
        [doc.id]: {
          ...existing,
          [stepId]: !existing[stepId],
        },
      };
    });
  };

  const handleCopyDraft = async () => {
    if (!currentDraftText) return;
    try {
      await navigator.clipboard.writeText(currentDraftText);
      setCopiedSampleId(doc.id);
      setTimeout(() => setCopiedSampleId(null), 2200);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; textarea remains selectable
    }
  };

  const handleRestartDemo = () => {
    setCheckedBySample((prev) => ({ ...prev, [doc.id]: {} }));
    setSavedReminderBySample((prev) => ({ ...prev, [doc.id]: false }));
    setLeadDaysBySample((prev) => ({ ...prev, [doc.id]: 3 }));
    if (doc.replyDraft) {
      setDraftTextBySample((prev) => ({ ...prev, [doc.id]: doc.replyDraft!.urduDraft }));
    }
    setActiveSnippetKey({ kind: 'date', index: 0 });
    setCurrentStep(0);
  };

  return (
    <div className="space-y-6" data-testid="sample-demo-flow">
      {/* Sample Selector */}
      <div className="bg-white border border-[#DCE5E0] rounded-2xl p-4 sm:p-5 space-y-3">
        <p className="text-sm font-bold text-[#3E4F46]">{copy.demoSampleSelectLabel}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SAMPLE_DEMO_DOCUMENTS.map((item) => {
            const isSelected = item.id === doc.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSample(item.id)}
                aria-pressed={isSelected}
                data-sample-id={item.id}
                className={`text-start rounded-xl border p-3.5 transition-colors ${
                  isSelected
                    ? 'border-[#0F6248] bg-[#ECF5F0] text-[#0F4D39]'
                    : 'border-[#DCE5E0] bg-[#F8FAF9] text-[#1E2E26] hover:bg-white'
                }`}
              >
                <p className="text-xs font-bold text-[#0F6248]">
                  {CATEGORY_LABELS[item.category][lang]}
                </p>
                <p className="text-sm font-semibold mt-1 leading-snug">
                  {item.selectorTitle[lang]}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6-Step Stepper Navigation */}
      <div className="bg-white border border-[#DCE5E0] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#0F6248]">
            {copy.demoStepOf} {currentStep + 1} / {copy.demoSteps.length}
          </p>
          <p className="text-sm font-semibold text-[#3E4F46]">
            {CATEGORY_LABELS[doc.category][lang]} — {doc.issuer.value[lang]}
          </p>
        </div>

        <nav
          aria-label={copy.samplePreviewTitle}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2"
        >
          {copy.demoSteps.map((stepLabel, idx) => {
            const isActive = idx === currentStep;
            const isDone = idx < currentStep;
            return (
              <button
                key={stepLabel}
                type="button"
                onClick={() => setCurrentStep(idx)}
                aria-current={isActive ? 'step' : undefined}
                data-demo-step={idx}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold text-start transition-colors ${
                  isActive
                    ? 'border-[#0F6248] bg-[#0F6248] text-white'
                    : isDone
                    ? 'border-[#B6D7C7] bg-[#F0F7F4] text-[#0F4D39]'
                    : 'border-[#DCE5E0] bg-[#F8FAF9] text-[#3E4F46] hover:bg-white'
                }`}
              >
                {stepLabel}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Step 1: Sample Document & Extracted Fields */}
      {currentStep === 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-[#DCE5E0] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="space-y-2 border-b border-[#EDF2EF] pb-4">
              <p className="text-sm font-bold text-[#0F6248]">
                {CATEGORY_LABELS[doc.category][lang]}
              </p>
              <h3 className="text-xl font-bold text-[#111C17] leading-relaxed">
                {doc.headline[lang]}
              </h3>
            </div>

            {/* Issuer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF2EF]">
              <div>
                <p className="text-sm text-[#475569]">{copy.issuerLabel}</p>
                <p className="text-base font-bold text-[#111C17]">{doc.issuer.value[lang]}</p>
              </div>
              <ConfidenceBadge
                confidence={doc.issuer.confidence}
                lang={lang}
                fieldLabel={copy.issuerLabel}
                evidence={doc.issuer.evidence[lang]}
                boundingBox={doc.issuer.boundingBox}
                onInspectOriginal={() => setActiveSnippetKey({ kind: 'issuer' })}
              />
            </div>

            {/* Reference Numbers */}
            {doc.referenceNumbers.map((refItem, idx) => (
              <div
                key={refItem.valueText.en}
                className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF2EF]"
              >
                <div>
                  <p className="text-sm text-[#475569]">{refItem.label[lang]}</p>
                  <p className="text-base font-bold font-mono-tabular text-[#111C17]" dir="ltr">
                    {refItem.valueText[lang]}
                  </p>
                </div>
                <ConfidenceBadge
                  confidence={refItem.confidence}
                  lang={lang}
                  fieldLabel={refItem.label[lang]}
                  evidence={refItem.evidence[lang]}
                  boundingBox={refItem.boundingBox}
                  onInspectOriginal={() => setActiveSnippetKey({ kind: 'ref', index: idx })}
                />
              </div>
            ))}

            {/* Amounts */}
            {doc.amounts.map((amt, idx) => (
              <div
                key={amt.label.en}
                className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF2EF]"
              >
                <div>
                  <p className="text-sm text-[#475569]">{amt.label[lang]}</p>
                  <p className="text-lg font-bold text-[#111C17]">{amt.formattedAmount[lang]}</p>
                </div>
                <ConfidenceBadge
                  confidence={amt.confidence}
                  lang={lang}
                  fieldLabel={amt.label[lang]}
                  evidence={amt.evidence[lang]}
                  boundingBox={amt.boundingBox}
                  onInspectOriginal={() => setActiveSnippetKey({ kind: 'amount', index: idx })}
                />
              </div>
            ))}

            {/* Dates */}
            {doc.dates.map((dt, idx) => (
              <div
                key={dt.isoDate}
                className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF2EF]"
              >
                <div>
                  <p className="text-sm text-[#475569]">{dt.label[lang]}</p>
                  <p
                    className={`text-lg font-bold ${
                      dt.confidence === 'low' ? 'text-[#991B1B]' : 'text-[#111C17]'
                    }`}
                  >
                    {dt.rawText[lang]}
                  </p>
                </div>
                <ConfidenceBadge
                  confidence={dt.confidence}
                  lang={lang}
                  fieldLabel={dt.label[lang]}
                  evidence={dt.evidence[lang]}
                  boundingBox={dt.boundingBox}
                  onInspectOriginal={() => setActiveSnippetKey({ kind: 'date', index: idx })}
                />
              </div>
            ))}

            {/* Contact Details */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-[#475569]">{copy.contactDetailsTitle}</p>
                <p className="text-base font-semibold text-[#111C17]">
                  {doc.contactDetails.officeName[lang]}
                </p>
                <p className="text-sm text-[#3E4F46]" dir="ltr">
                  {doc.contactDetails.phone}
                </p>
              </div>
              <ConfidenceBadge
                confidence={doc.contactDetails.confidence}
                lang={lang}
                fieldLabel={copy.contactDetailsTitle}
                evidence={doc.contactDetails.evidence[lang]}
                boundingBox={doc.contactDetails.boundingBox}
                onInspectOriginal={() => setActiveSnippetKey({ kind: 'contact' })}
              />
            </div>

            {doc.missingOrUnclearFields.length > 0 && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 text-sm text-[#78350F]">
                  <p className="font-bold">
                    {lang === 'ur' ? 'غیر واضح معلومات کی نشاندہی' : 'Unclear Information Flagged'}
                  </p>
                  <ul className="list-disc list-inside space-y-0.5">
                    {doc.missingOrUnclearFields.map((item) => (
                      <li key={item.en}>{item[lang]}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <DocumentOriginalInspector
              lang={lang}
              imageUrl={doc.imageUrl}
              fileName={doc.fileName}
              mimeType="image/png"
              activeSnippet={activeSnippet}
              onClearSnippet={() => setActiveSnippetKey(null)}
            />
          </div>
        </div>
      )}

      {/* Step 2: Urdu Explanation & Audio */}
      {currentStep === 1 && (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#EDF2EF] pb-3">
            <FileText className="w-5 h-5 text-[#0F6248] shrink-0" aria-hidden="true" />
            <h3 className="text-xl font-bold text-[#111C17]">{copy.explanationTitle}</h3>
          </div>

          <h4 className="text-xl sm:text-2xl font-bold text-[#0F4D39] leading-relaxed">
            {doc.headline[lang]}
          </h4>

          <UrduAudioPlayer
            lang={lang}
            ttsScriptUrdu={doc.ttsScriptUrdu}
            initialAudioBase64={null}
            demoMode={true}
          />

          <p className="text-base sm:text-lg text-[#1E2E26] leading-loose whitespace-pre-line">
            {doc.explanation[lang]}
          </p>

          {doc.uncertaintyNote && (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm sm:text-base font-medium text-[#78350F] leading-relaxed">
                {doc.uncertaintyNote[lang]}
              </p>
            </div>
          )}

          {doc.consequencesStated.length > 0 && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-1.5">
              <p className="text-sm font-bold text-[#991B1B]">
                {lang === 'ur' ? 'تاخیر یا عدم تعمیل کے نتائج' : 'Stated Consequences'}
              </p>
              <ul className="list-disc list-inside text-sm sm:text-base text-[#7F1D1D] space-y-1">
                {doc.consequencesStated.map((c) => (
                  <li key={c.en}>{c[lang]}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Action Checklist */}
      {currentStep === 2 && (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EF] pb-4">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-6 h-6 text-[#0F6248] shrink-0" aria-hidden="true" />
              <h3 className="text-xl font-bold text-[#111C17]">{copy.checklistTitle}</h3>
            </div>
            <span className="text-sm font-bold text-[#0F6248]">
              {completedCount} / {allSteps.length} {copy.completedBadge}
            </span>
          </div>

          <div className="space-y-3">
            <h4 className="text-base font-bold text-[#0F6248]">{copy.explicitStepsLabel}</h4>
            {doc.explicitSteps.map((step) => {
              const checked = Boolean(sampleCheckedMap[step.id]);
              return (
                <label
                  key={step.id}
                  className={`flex items-start gap-3.5 rounded-xl border p-4 cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#86EFAC] bg-[#F0FDF4]'
                      : 'border-[#DCE5E0] bg-[#F8FAF9] hover:bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleStep(step.id)}
                    className="mt-1 w-5 h-5 accent-[#0F6248] shrink-0"
                  />
                  <div className="space-y-1">
                    <p
                      className={`text-base font-semibold leading-relaxed ${
                        checked ? 'line-through text-[#475569]' : 'text-[#111C17]'
                      }`}
                    >
                      {step.title[lang]}
                    </p>
                    {step.evidence && (
                      <p className="text-sm text-[#475569]">
                        {copy.evidenceLabel} {step.evidence[lang]}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {doc.suggestedSteps.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="text-base font-bold text-[#3E4F46]">{copy.suggestedStepsLabel}</h4>
              {doc.suggestedSteps.map((step) => {
                const checked = Boolean(sampleCheckedMap[step.id]);
                return (
                  <label
                    key={step.id}
                    className={`flex items-start gap-3.5 rounded-xl border p-4 cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#86EFAC] bg-[#F0FDF4]'
                        : 'border-[#DCE5E0] bg-white hover:bg-[#F8FAF9]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleStep(step.id)}
                      className="mt-1 w-5 h-5 accent-[#0F6248] shrink-0"
                    />
                    <span
                      className={`text-base font-medium leading-relaxed ${
                        checked ? 'line-through text-[#475569]' : 'text-[#1E2E26]'
                      }`}
                    >
                      {step.title[lang]}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {doc.itemsToBring.length > 0 && (
            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-5 space-y-2">
              <h4 className="text-base font-bold text-[#111C17]">{copy.itemsToBringTitle}</h4>
              <ul className="space-y-2">
                {doc.itemsToBring.map((item) => (
                  <li key={item.label.en} className="text-sm sm:text-base text-[#1E2E26]">
                    <span className="font-semibold">• {item.label[lang]}</span>
                    <span className="block text-xs sm:text-sm text-[#475569] mt-0.5">
                      {item.evidence[lang]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Step 4: Deadline & Reminder */}
      {currentStep === 3 && (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2.5 border-b border-[#EDF2EF] pb-4">
            <CalendarClock className="w-6 h-6 text-[#0F6248] shrink-0" aria-hidden="true" />
            <h3 className="text-xl font-bold text-[#111C17]">{copy.datesTitle}</h3>
          </div>

          {primaryDate && (
            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0F6248]">{primaryDate.label[lang]}</p>
                  <p className="text-2xl font-bold text-[#111C17]">{primaryDate.rawText[lang]}</p>
                  <p className="text-sm font-mono-tabular text-[#475569]" dir="ltr">
                    {primaryDate.isoDate}
                  </p>
                </div>

                {countdown && (
                  <span
                    className={`px-3 py-1.5 rounded-lg text-sm font-bold ${
                      countdown.urgency === 'overdue'
                        ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                        : countdown.urgency === 'soon'
                        ? 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
                        : 'bg-[#ECF5F0] text-[#0F4D39] border border-[#B6D7C7]'
                    }`}
                  >
                    {countdown.text}
                  </span>
                )}
              </div>

              <p className="text-base text-[#1E2E26] leading-relaxed">
                {primaryDate.description[lang]}
              </p>

              {primaryDate.confidence === 'low' && (
                <p className="text-sm font-medium text-[#991B1B]">
                  {doc.uncertaintyNote?.[lang]}
                </p>
              )}
            </div>
          )}

          {/* Alert Lead Time Selector */}
          <div className="space-y-3">
            <p className="text-base font-bold text-[#111C17]">
              {lang === 'ur' ? 'کتنے دن پہلے یاددہانی ملے؟' : 'When would you like to be reminded?'}
            </p>
            <div className="flex flex-wrap gap-3">
              {[1, 3, 7].map((days) => {
                const active = leadDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() =>
                      setLeadDaysBySample((prev) => ({ ...prev, [doc.id]: days }))
                    }
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${
                      active
                        ? 'border-[#0F6248] bg-[#0F6248] text-white'
                        : 'border-[#DCE5E0] bg-white text-[#1E2E26] hover:bg-[#F3F7F4]'
                    }`}
                  >
                    {lang === 'ur' ? `${days} دن پہلے` : `${days} day(s) before`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() =>
                setSavedReminderBySample((prev) => ({ ...prev, [doc.id]: true }))
              }
              className={`inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl text-base font-bold transition-colors ${
                isReminderSaved
                  ? 'bg-[#ECF5F0] text-[#0F6248] border border-[#0F6248]'
                  : 'bg-[#0F6248] hover:bg-[#0B4D38] text-white'
              }`}
            >
              {isReminderSaved ? (
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <Bell className="w-5 h-5 shrink-0" aria-hidden="true" />
              )}
              <span>{isReminderSaved ? copy.reminderSaved : copy.demoSaveReminderBtn}</span>
            </button>
          </div>

          {isReminderSaved && (
            <div
              role="status"
              className="rounded-xl border border-[#B6D7C7] bg-[#F0F7F4] p-4 text-sm sm:text-base font-medium text-[#0F4D39]"
            >
              {copy.demoReminderSavedMsg}
            </div>
          )}
        </div>
      )}

      {/* Step 5: Reply Draft (Conditional) */}
      {currentStep === 4 && (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#EDF2EF] pb-4">
            <Mail className="w-6 h-6 text-[#0F6248] shrink-0" aria-hidden="true" />
            <h3 className="text-xl font-bold text-[#111C17]">{copy.replyDraftTitle}</h3>
          </div>

          {doc.replyRequired.required && doc.replyDraft ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#B6D7C7] bg-[#F0F7F4] p-4 space-y-1.5">
                <p className="text-sm font-bold text-[#0F4D39]">
                  {doc.replyRequired.reason[lang]}
                </p>
                <p className="text-sm text-[#1E2E26]">{doc.replyDraft.summary[lang]}</p>
              </div>

              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm font-medium text-[#78350F]">
                {copy.draftWarning}
              </div>

              <label className="block space-y-2">
                <span className="text-sm font-bold text-[#1E2E26]">
                  {lang === 'ur'
                    ? 'آپ نیچے دیے گئے اردو خط میں تبدیلی کر سکتے ہیں:'
                    : 'Editable Urdu Reply Letter:'}
                </span>
                <textarea
                  dir="rtl"
                  rows={12}
                  value={currentDraftText}
                  onChange={(e) =>
                    setDraftTextBySample((prev) => ({
                      ...prev,
                      [doc.id]: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#FCFDFB] p-4 text-base text-[#111C17] leading-loose focus:outline-none focus:border-[#0F6248]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyDraft}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-sm font-bold transition-colors"
                >
                  {copiedSampleId === doc.id ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{copiedSampleId === doc.id ? copy.copiedDraft : copy.copyDraft}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDraftTextBySample((prev) => ({
                      ...prev,
                      [doc.id]: doc.replyDraft!.urduDraft,
                    }))
                  }
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F3F7F4] text-[#1E2E26] text-sm font-semibold transition-colors"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.demoResetDraft}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-6 space-y-4">
              <h4 className="text-lg font-bold text-[#111C17]">{copy.demoNoReplyTitle}</h4>
              <p className="text-base text-[#3E4F46] leading-relaxed">
                {doc.replyRequired.reason[lang]}
              </p>
              <button
                type="button"
                onClick={() => handleSelectSample('sample_bank_notice')}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-sm sm:text-base font-bold transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.demoSwitchToReplySample}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Step 6: Final Summary */}
      {currentStep === 5 && (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-[#EDF2EF] pb-4">
            <p className="text-sm font-bold text-[#0F6248]">
              {CATEGORY_LABELS[doc.category][lang]}
            </p>
            <h3 className="text-2xl font-bold text-[#111C17]">{copy.demoSummaryTitle}</h3>
            <p className="text-base text-[#3E4F46] leading-relaxed">{doc.headline[lang]}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-4 space-y-1">
              <p className="text-sm text-[#475569]">{copy.amountsTitle}</p>
              <p className="text-lg font-bold text-[#111C17]">
                {doc.amounts[0]?.formattedAmount[lang]}
              </p>
            </div>

            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-4 space-y-1">
              <p className="text-sm text-[#475569]">{copy.demoSummaryChecklistLabel}</p>
              <p className="text-lg font-bold text-[#0F6248]">
                {completedCount} / {allSteps.length} {copy.completedBadge}
              </p>
            </div>

            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-4 space-y-1">
              <p className="text-sm text-[#475569]">{copy.demoSummaryDeadlineLabel}</p>
              <p className="text-base font-bold text-[#111C17]">
                {primaryDate ? primaryDate.rawText[lang] : '—'}
              </p>
              <p className="text-sm text-[#3E4F46]">
                {isReminderSaved
                  ? `${copy.reminderSaved} (${lang === 'ur' ? `${leadDays} دن پہلے` : `${leadDays} day(s) before`})`
                  : copy.demoReminderNotSet}
              </p>
            </div>

            <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] p-4 space-y-1">
              <p className="text-sm text-[#475569]">{copy.demoSummaryReplyLabel}</p>
              <p className="text-base font-bold text-[#111C17]">
                {doc.replyRequired.required
                  ? copy.demoReplyPreparedStatus
                  : copy.demoReplyNotNeededStatus}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#EDF2EF]">
            <button
              type="button"
              onClick={handleRestartDemo}
              className="inline-flex items-center gap-2 min-h-[48px] px-5 py-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F3F7F4] text-[#1E2E26] text-base font-bold transition-colors"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{copy.demoRestart}</span>
            </button>

            <button
              type="button"
              onClick={onStartAuth}
              disabled={isSigningIn}
              className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-base font-bold transition-colors disabled:opacity-60"
            >
              <span>{copy.primaryCta}</span>
              <NextIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Previous / Next Footer Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#DCE5E0] rounded-2xl p-4 sm:p-5">
        <button
          type="button"
          onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
          disabled={currentStep === 0}
          className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F3F7F4] text-[#1E2E26] text-base font-bold transition-colors disabled:opacity-40"
        >
          <PrevIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{copy.demoPrevStep}</span>
        </button>

        <span className="text-sm font-semibold text-[#475569]">
          {copy.demoSteps[currentStep]}
        </span>

        <button
          type="button"
          onClick={() =>
            setCurrentStep((prev) => Math.min(copy.demoSteps.length - 1, prev + 1))
          }
          disabled={currentStep === copy.demoSteps.length - 1}
          className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-base font-bold transition-colors disabled:opacity-40"
        >
          <span>{copy.demoNextStep}</span>
          <NextIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
