import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FileEdit,
  Loader2,
  MapPin,
  PackageCheck,
  Phone,
  Save,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppLanguage,
  ChecklistStep,
  DeadlineReminderRecord,
  ProcessedDocumentRecord,
} from '../../shared/types.ts';
import { CATEGORY_LABELS, t } from '../i18n/translations.ts';
import { generateReplyDraftApi } from '../services/apiClient.ts';
import {
  updateDocumentChecklist,
  updateDocumentReplyDraft,
} from '../firebase/firestoreService.ts';
import { ConfidenceBadge, type InspectSnippetTarget } from '../components/ConfidenceBadge.tsx';
import { DocumentOriginalInspector } from '../components/DocumentOriginalInspector.tsx';
import { RemindersModule } from '../components/RemindersModule.tsx';
import { UrduAudioPlayer } from '../components/UrduAudioPlayer.tsx';

interface ExplanationPageProps {
  lang: AppLanguage;
  user: User;
  documentRecord: ProcessedDocumentRecord;
  initialAudioBase64: string | null;
  initialAudioError: string | null;
  savedDeadlines: DeadlineReminderRecord[];
  onBack: () => void;
}

export function ExplanationPage({
  lang,
  user,
  documentRecord,
  initialAudioBase64,
  initialAudioError,
  savedDeadlines,
  onBack,
}: ExplanationPageProps) {
  const copy = t(lang);
  const BackIcon = lang === 'ur' ? ArrowRight : ArrowLeft;

  const [docState, setDocState] = useState<ProcessedDocumentRecord>(documentRecord);
  const [activeSnippet, setActiveSnippet] = useState<InspectSnippetTarget | null>(null);
  const [draftText, setDraftText] = useState(documentRecord.urduReplyDraft?.urduDraft ?? '');
  const [draftSummary, setDraftSummary] = useState(
    documentRecord.urduReplyDraft?.englishSummary ?? ''
  );
  const [isDrafting, setIsDrafting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [copied, setCopied] = useState(false);
  const [draftFeedback, setDraftFeedback] = useState<string | null>(null);

  const handleInspectOriginal = (target: InspectSnippetTarget) => {
    setActiveSnippet(target);
    const el = document.getElementById('original-document-inspector');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleToggleChecklist = async (
    listType: 'explicit' | 'suggested',
    stepId: string
  ) => {
    const toggle = (items: ChecklistStep[]) =>
      items.map((item) =>
        item.id === stepId ? { ...item, completed: !item.completed } : item
      );

    const nextExplicit =
      listType === 'explicit' ? toggle(docState.explicitSteps) : docState.explicitSteps;
    const nextSuggested =
      listType === 'suggested' ? toggle(docState.suggestedSteps) : docState.suggestedSteps;

    setDocState((prev) => ({
      ...prev,
      explicitSteps: nextExplicit,
      suggestedSteps: nextSuggested,
    }));

    try {
      await updateDocumentChecklist(user.uid, docState.id, nextExplicit, nextSuggested);
    } catch (err) {
      console.error('Failed to persist checklist toggle:', err);
    }
  };

  const handleGenerateDraft = async () => {
    setIsDrafting(true);
    setDraftFeedback(null);
    try {
      const generated = await generateReplyDraftApi({
        reader: {
          category: docState.category,
          issuer: docState.issuer,
          referenceNumbers: docState.referenceNumbers,
          amounts: docState.amounts,
          dates: docState.dates,
          contactDetails: docState.contactDetails,
          replyRequired: docState.replyRequired,
        },
      });
      setDraftText(generated.urduDraft);
      setDraftSummary(generated.englishSummary);
      setDocState((prev) => ({ ...prev, urduReplyDraft: generated }));
      await updateDocumentReplyDraft(user.uid, docState.id, generated);
    } catch (err) {
      setDraftFeedback(
        err instanceof Error ? err.message : 'Could not generate reply draft.'
      );
    } finally {
      setIsDrafting(false);
    }
  };

  const handleSaveEditedDraft = async () => {
    if (!draftText.trim()) return;
    setIsSavingDraft(true);
    setDraftFeedback(null);
    try {
      const updated = {
        urduDraft: draftText,
        englishSummary: draftSummary || 'User-edited Urdu reply draft',
        placeholdersUsed: docState.urduReplyDraft?.placeholdersUsed ?? [],
      };
      await updateDocumentReplyDraft(user.uid, docState.id, updated);
      setDocState((prev) => ({ ...prev, urduReplyDraft: updated }));
      setDraftFeedback(
        lang === 'ur' ? 'جوابی مسودہ محفوظ ہو گیا۔' : 'Reply draft saved.'
      );
    } catch (err) {
      setDraftFeedback(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!draftText) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setDraftFeedback(
        lang === 'ur'
          ? 'کلپ بورڈ تک رسائی دستیاب نہیں، براہ کرم متن خود منتخب کر کے کاپی کریں۔'
          : 'Clipboard copy unavailable; please select and copy the text manually.'
      );
    }
  };

  const primaryAmount =
    docState.amounts.find((a) => typeof a.amount === 'number')?.amount ?? null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header & Back */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE5E0] bg-white text-[#1E2E26] font-semibold hover:bg-[#F3F7F4]"
        >
          <BackIcon className="w-5 h-5" aria-hidden="true" />
          <span>{copy.navDocuments}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-sm text-[#475569]">
          <span className="font-bold text-[#0F6248]">
            {CATEGORY_LABELS[docState.category][lang]}
          </span>
          <span aria-hidden="true">·</span>
          <span dir="ltr">{docState.fileName}</span>
        </div>
      </div>

      {/* Headline & Audio Player */}
      <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111C17] leading-relaxed">
            {lang === 'ur' ? docState.urduHeadline : docState.englishHeadline}
          </h1>
          {docState.issuer.value && (
            <p className="text-base text-[#3E4F46]">
              {copy.issuerLabel}: <span className="font-bold">{docState.issuer.value}</span>
            </p>
          )}
        </div>

        <UrduAudioPlayer
          lang={lang}
          ttsScriptUrdu={docState.ttsScriptUrdu || docState.urduExplanation}
          initialAudioBase64={initialAudioBase64}
          initialAudioError={initialAudioError}
        />

        {/* Uncertainty Alert */}
        {(docState.uncertaintyNoteUrdu || docState.missingOrUnclearFields.length > 0) && (
          <div
            role="note"
            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-5 space-y-2 text-[#92400E]"
          >
            <div className="flex items-center gap-2.5 font-bold text-lg">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'ur'
                  ? 'کچھ معلومات غیر واضح یا نامکمل ہیں'
                  : 'Some details were unclear or missing'}
              </span>
            </div>
            <p className="text-base font-semibold">
              {lang === 'ur'
                ? docState.uncertaintyNoteUrdu ||
                  'اس بارے میں مزید تصدیق کے لیے متعلقہ دفتر سے رابطہ کریں۔'
                : docState.uncertaintyNoteEnglish ||
                  'Please contact the relevant office for further confirmation regarding unclear details.'}
            </p>
            {docState.missingOrUnclearFields.length > 0 && (
              <p className="text-sm">
                {lang === 'ur' ? 'غیر واضح حصے: ' : 'Unclear fields: '}
                {docState.missingOrUnclearFields.join(' · ')}
              </p>
            )}
          </div>
        )}

        {/* Plain Urdu/English Explanation */}
        <div className="space-y-3 pt-2">
          <h2 className="text-xl font-bold text-[#111C17]">{copy.explanationTitle}</h2>
          <p className="text-lg text-[#1E2E26] leading-loose whitespace-pre-line">
            {lang === 'ur' ? docState.urduExplanation : docState.englishExplanation}
          </p>
        </div>

        {docState.consequencesStated.length > 0 && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-1.5 text-[#991B1B]">
            <h3 className="text-base font-bold">
              {lang === 'ur'
                ? 'دستاویز میں درج نتائج / تنبیہ'
                : 'Consequences Explicitly Stated in Notice'}
            </h3>
            <ul className="list-disc ps-5 space-y-1 text-base">
              {docState.consequencesStated.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Main Split: Extracted Fields + Original Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Key Extracted Fields with Confidence Badges */}
          <section className="bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-6">
            <h2 className="text-xl font-bold text-[#111C17] border-b border-[#EDF2EF] pb-3">
              {lang === 'ur' ? 'نکالی گئی اہم معلومات اور اعتماد' : 'Extracted Details & Confidence'}
            </h2>

            {/* Issuer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EDF2EF]">
              <div>
                <p className="text-sm text-[#475569]">{copy.issuerLabel}</p>
                <p className="text-lg font-bold text-[#111C17]">
                  {docState.issuer.value || (lang === 'ur' ? 'واضح نہیں' : 'Not clearly visible')}
                </p>
              </div>
              <ConfidenceBadge
                confidence={docState.issuer.confidence}
                lang={lang}
                fieldLabel={copy.issuerLabel}
                evidence={docState.issuer.evidence}
                boundingBox={docState.issuer.boundingBox}
                onInspectOriginal={handleInspectOriginal}
              />
            </div>

            {/* Amounts */}
            <div className="space-y-3 pb-4 border-b border-[#EDF2EF]">
              <h3 className="text-base font-bold text-[#3E4F46]">{copy.amountsTitle}</h3>
              {docState.amounts.length === 0 ? (
                <p className="text-base text-[#64748B]">
                  {lang === 'ur' ? 'کوئی رقم درج نہیں ملی۔' : 'No explicit amount found.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {docState.amounts.map((amt, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FAF9] border border-[#E2E8E5] p-3.5"
                    >
                      <div>
                        <p className="text-sm text-[#475569]">{amt.label}</p>
                        <p className="text-lg font-bold font-mono-tabular text-[#111C17]" dir="ltr">
                          {amt.amount !== null
                            ? `${amt.currency} ${amt.amount.toLocaleString('en-PK')}`
                            : amt.rawText}
                        </p>
                      </div>
                      <ConfidenceBadge
                        confidence={amt.confidence}
                        lang={lang}
                        fieldLabel={amt.label}
                        evidence={amt.evidence}
                        boundingBox={amt.boundingBox}
                        onInspectOriginal={handleInspectOriginal}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Dates */}
            <div className="space-y-3 pb-4 border-b border-[#EDF2EF]">
              <h3 className="text-base font-bold text-[#3E4F46]">{copy.datesTitle}</h3>
              {docState.dates.length === 0 ? (
                <p className="text-base text-[#64748B]">
                  {lang === 'ur' ? 'کوئی تاریخ واضح نہیں ملی۔' : 'No clear dates found.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {docState.dates.map((dt, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FAF9] border border-[#E2E8E5] p-3.5"
                    >
                      <div>
                        <p className="text-sm text-[#475569]">
                          {dt.label}
                          {dt.isDeadline
                            ? lang === 'ur'
                              ? ' · آخری تاریخ'
                              : ' · Deadline'
                            : ''}
                        </p>
                        <p className="text-lg font-bold font-mono-tabular text-[#111C17]" dir="ltr">
                          {dt.isoDate ? `${dt.isoDate} (${dt.rawText})` : dt.rawText}
                        </p>
                      </div>
                      <ConfidenceBadge
                        confidence={dt.confidence}
                        lang={lang}
                        fieldLabel={dt.label}
                        evidence={dt.evidence}
                        boundingBox={dt.boundingBox}
                        onInspectOriginal={handleInspectOriginal}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Reference Numbers */}
            {docState.referenceNumbers.length > 0 && (
              <div className="space-y-3 pb-4 border-b border-[#EDF2EF]">
                <h3 className="text-base font-bold text-[#3E4F46]">{copy.referencesTitle}</h3>
                <div className="space-y-2.5">
                  {docState.referenceNumbers.map((refItem, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FAF9] border border-[#E2E8E5] p-3.5"
                    >
                      <div>
                        <p className="text-sm text-[#475569]">{refItem.label}</p>
                        <p className="text-base font-bold font-mono-tabular text-[#111C17]" dir="ltr">
                          {refItem.value}
                        </p>
                      </div>
                      <ConfidenceBadge
                        confidence={refItem.confidence}
                        lang={lang}
                        fieldLabel={refItem.label}
                        evidence={refItem.evidence}
                        boundingBox={refItem.boundingBox}
                        onInspectOriginal={handleInspectOriginal}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Contact Details */}
            {(docState.contactDetails.officeName ||
              docState.contactDetails.phone ||
              docState.contactDetails.address) && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#3E4F46]">{copy.contactDetailsTitle}</h3>
                  <ConfidenceBadge
                    confidence={docState.contactDetails.confidence}
                    lang={lang}
                    fieldLabel={copy.contactDetailsTitle}
                    evidence={docState.contactDetails.evidence}
                    boundingBox={docState.contactDetails.boundingBox}
                    onInspectOriginal={handleInspectOriginal}
                  />
                </div>
                <div className="text-base text-[#1E2E26] space-y-1">
                  {docState.contactDetails.officeName && (
                    <p className="font-semibold">{docState.contactDetails.officeName}</p>
                  )}
                  {docState.contactDetails.address && (
                    <p className="flex items-center gap-2 text-sm text-[#475569]">
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{docState.contactDetails.address}</span>
                    </p>
                  )}
                  {docState.contactDetails.phone && (
                    <p className="flex items-center gap-2 text-sm font-mono-tabular text-[#0F6248]" dir="ltr">
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{docState.contactDetails.phone}</span>
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Action Checklist */}
          <section className="bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-5">
            <h2 className="text-xl font-bold text-[#111C17] border-b border-[#EDF2EF] pb-3">
              {copy.checklistTitle}
            </h2>

            {docState.explicitSteps.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm font-bold text-[#0F6248]">{copy.explicitStepsLabel}</p>
                <div className="space-y-2.5">
                  {docState.explicitSteps.map((step) => (
                    <label
                      key={step.id}
                      className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E2E8E5] bg-[#F8FAF9] cursor-pointer hover:bg-[#F0F7F4]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(step.completed)}
                        onChange={() => void handleToggleChecklist('explicit', step.id)}
                        className="w-5 h-5 mt-1 accent-[#0F6248] shrink-0"
                      />
                      <div className="space-y-1">
                        <p
                          className={`text-base font-semibold ${
                            step.completed ? 'line-through text-[#64748B]' : 'text-[#111C17]'
                          }`}
                        >
                          {lang === 'ur' ? step.titleUrdu : step.titleEnglish}
                        </p>
                        {step.evidence && (
                          <p className="text-xs text-[#475569] font-mono-tabular" dir="ltr">
                            {step.evidence}
                          </p>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {docState.suggestedSteps.length > 0 && (
              <div className="space-y-3 pt-2">
                <p className="text-sm font-bold text-[#475569]">{copy.suggestedStepsLabel}</p>
                <div className="space-y-2.5">
                  {docState.suggestedSteps.map((step) => (
                    <label
                      key={step.id}
                      className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E2E8E5] bg-white cursor-pointer hover:bg-[#F8FAF9]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(step.completed)}
                        onChange={() => void handleToggleChecklist('suggested', step.id)}
                        className="w-5 h-5 mt-1 accent-[#0F6248] shrink-0"
                      />
                      <p
                        className={`text-base ${
                          step.completed ? 'line-through text-[#64748B]' : 'text-[#3E4F46]'
                        }`}
                      >
                        {lang === 'ur' ? step.titleUrdu : step.titleEnglish}
                      </p>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {docState.itemsToBring.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#EDF2EF]">
                <div className="flex items-center gap-2 text-[#111C17]">
                  <PackageCheck className="w-5 h-5 text-[#0F6248]" aria-hidden="true" />
                  <h3 className="text-base font-bold">{copy.itemsToBringTitle}</h3>
                </div>
                <ul className="list-disc ps-5 space-y-1.5 text-base text-[#1E2E26]">
                  {docState.itemsToBring.map((item, i) => (
                    <li key={i}>
                      <span className="font-semibold">
                        {lang === 'ur' ? item.labelUrdu : item.labelEnglish}
                      </span>{' '}
                      <span className="text-xs text-[#64748B] font-mono-tabular" dir="ltr">
                        ({item.evidence})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Reminders Module */}
          <RemindersModule
            lang={lang}
            uid={user.uid}
            documentId={docState.id}
            documentCategory={docState.category}
            issuerName={docState.issuer.value || docState.fileName}
            dates={docState.dates}
            primaryAmountPkr={primaryAmount}
            savedDeadlines={savedDeadlines}
          />

          {/* Urdu Reply Draft */}
          <section className="bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EF] pb-3">
              <div className="flex items-center gap-2.5">
                <FileEdit className="w-5 h-5 text-[#0F6248]" aria-hidden="true" />
                <h2 className="text-xl font-bold text-[#111C17]">{copy.replyDraftTitle}</h2>
              </div>

              {!draftText && (
                <button
                  type="button"
                  onClick={handleGenerateDraft}
                  disabled={isDrafting}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {isDrafting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{copy.draftReplyButton}</span>
                </button>
              )}
            </div>

            {!draftText ? (
              <p className="text-base text-[#475569]">
                {docState.replyRequired.required
                  ? docState.replyRequired.reason
                  : lang === 'ur'
                  ? 'اس دستاویز میں تحریری جواب لازمی نہیں، لیکن اگر آپ چاہیں تو اوپر بٹن سے شائستہ اردو جواب تیار کر سکتے ہیں۔'
                  : 'No written reply is required by this notice, though you can generate an editable Urdu draft if needed.'}
              </p>
            ) : (
              <div className="space-y-4">
                <p className="text-sm font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
                  {copy.draftWarning}
                </p>

                {lang === 'en' && draftSummary && (
                  <p className="text-sm text-[#3E4F46]">{draftSummary}</p>
                )}

                <textarea
                  dir="rtl"
                  rows={8}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  aria-label={copy.replyDraftTitle}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF9] p-4 text-lg text-[#111C17] leading-loose focus:bg-white"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveEditedDraft}
                    disabled={isSavingDraft}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white font-semibold disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>{isSavingDraft ? '...' : copy.saveDraftChanges}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#1E2E26] font-semibold hover:bg-[#F3F7F4]"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{copied ? copy.copiedDraft : copy.copyDraft}</span>
                  </button>
                </div>

                {draftFeedback && (
                  <p className="text-sm font-semibold text-[#0F6248]">{draftFeedback}</p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Column: Original Document Inspector + Agent History */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-6">
          <DocumentOriginalInspector
            lang={lang}
            imageUrl={docState.thumbnailDataUrl}
            fileName={docState.fileName}
            mimeType={docState.mimeType}
            activeSnippet={activeSnippet}
            onClearSnippet={() => setActiveSnippet(null)}
          />

          {docState.agentTrace.length > 0 && (
            <section className="bg-white border border-[#DCE5E0] rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-[#111C17] border-b border-[#EDF2EF] pb-2">
                {copy.agentHistoryTitle}
              </h3>
              <ol className="space-y-2.5 text-sm">
                {docState.agentTrace.map((step, i) => (
                  <li key={`${step.agent}_${i}`} className="flex items-start justify-between gap-3">
                    <span className="text-[#3E4F46]">
                      {lang === 'ur' ? step.summaryUrdu : step.summaryEnglish}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#64748B] shrink-0" dir="ltr">
                      {step.status}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
