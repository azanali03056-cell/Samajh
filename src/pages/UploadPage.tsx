import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileUp,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AnalyzeDocumentSuccess,
  AppLanguage,
  ProcessedDocumentRecord,
} from '../../shared/types.ts';
import { validateUploadMetadata } from '../../shared/validation.ts';
import { t } from '../i18n/translations.ts';
import {
  analyzeDocumentApi,
  type AnalyzeStageKey,
  type AnalyzeStageStatus,
} from '../services/apiClient.ts';
import { saveProcessedDocument } from '../firebase/firestoreService.ts';
import {
  createCompressedImageThumbnail,
  generateSyntheticSampleFile,
  prepareDocumentPayload,
  readFileAsBase64,
  type SyntheticSampleKind,
} from '../utils/imageUtils.ts';

interface UploadPageProps {
  lang: AppLanguage;
  user: User;
  onAnalysisComplete: (doc: ProcessedDocumentRecord, audioBase64Wav: string | null, audioError: string | null) => void;
}

type UploadStageKey = AnalyzeStageKey | 'saving';
type UploadStageStatus = 'pending' | AnalyzeStageStatus;

const INITIAL_STAGE_STATES: Record<UploadStageKey, UploadStageStatus> = {
  reader: 'pending',
  explainer: 'pending',
  planner: 'pending',
  drafter: 'pending',
  voice: 'pending',
  saving: 'pending',
};

export function UploadPage({ lang, user, onAnalysisComplete }: UploadPageProps) {
  const copy = t(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [stageStates, setStageStates] = useState<Record<UploadStageKey, UploadStageStatus>>(
    INITIAL_STAGE_STATES
  );
  const [errorBox, setErrorBox] = useState<{ urdu: string; english: string } | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const selectValidatedFile = async (file: File) => {
    setErrorBox(null);
    const buffer = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const check = validateUploadMetadata({
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      bytes: buffer,
    });

    if (!check.valid) {
      setSelectedFile(null);
      setErrorBox({ urdu: check.messageUrdu, english: check.messageEnglish });
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    setErrorBox(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        lang === 'ur'
          ? 'آپ کا براؤزر براہ راست کیمرے کی سہولت نہیں دیتا۔ براہ کرم نیچے فائل بٹن سے تصویر منتخب کریں۔'
          : 'Live browser camera is not available here. Please use the file picker below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError(
        lang === 'ur'
          ? 'کیمرہ کھولنے کی اجازت نہیں ملی۔ براہ کرم کیمرے کی اجازت دیں یا تصویر اپ لوڈ کریں۔'
          : 'Camera permission was denied or unavailable. Please upload an image file instead.'
      );
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `camera_doc_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopCamera();
        void selectValidatedFile(capturedFile);
      },
      'image/jpeg',
      0.92
    );
  };

  const handleAnalyze = async (fileOverride?: File) => {
    const file = fileOverride ?? selectedFile;
    if (!file || isAnalyzing) return;

    setIsAnalyzing(true);
    setErrorBox(null);
    setStageStates({
      ...INITIAL_STAGE_STATES,
      reader: 'running',
    });

    try {
      const [{ base64Data, mimeType: preparedMime }, thumbnailDataUrl] = await Promise.all([
        prepareDocumentPayload(file),
        createCompressedImageThumbnail(file),
      ]);

      const response = await analyzeDocumentApi({
        fileName: file.name,
        mimeType: preparedMime || file.type,
        base64Data,
        includeAudio: true,
        onProgress: (ev) => {
          setStageStates((prev) => ({
            ...prev,
            [ev.stage]: ev.status,
          }));
        },
      });

      if (!response.ok) {
        setErrorBox({
          urdu: response.messageUrdu,
          english: response.messageEnglish,
        });
        return;
      }

      const success: AnalyzeDocumentSuccess = response;
      setStageStates((prev) => ({ ...prev, saving: 'running' }));
      let docId = `doc_${Date.now()}`;
      try {
        docId = await saveProcessedDocument({
          uid: user.uid,
          fileName: file.name,
          mimeType: preparedMime || file.type,
          fileSizeBytes: file.size,
          thumbnailDataUrl,
          analysis: success,
        });
        setStageStates((prev) => ({ ...prev, saving: 'completed' }));
      } catch (saveErr) {
        console.warn('Firestore persistence warning (analysis output preserved):', saveErr);
        setStageStates((prev) => ({ ...prev, saving: 'completed' }));
      }

      const savedRecord: ProcessedDocumentRecord = {
        id: docId,
        ownerId: user.uid,
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        thumbnailDataUrl,
        category: success.reader.category as ProcessedDocumentRecord['category'],
        issuer: success.reader.issuer,
        referenceNumbers: success.reader.referenceNumbers,
        amounts: success.reader.amounts,
        dates: success.reader.dates,
        contactDetails: success.reader.contactDetails,
        replyRequired: success.reader.replyRequired,
        missingOrUnclearFields: success.reader.missingOrUnclearFields,
        consequencesStated: success.reader.consequencesStated,
        urduHeadline: success.explainer.urduHeadline,
        urduExplanation: success.explainer.urduExplanation,
        englishHeadline: success.explainer.englishHeadline,
        englishExplanation: success.explainer.englishExplanation,
        uncertaintyNoteUrdu: success.explainer.uncertaintyNoteUrdu,
        uncertaintyNoteEnglish: success.explainer.uncertaintyNoteEnglish,
        ttsScriptUrdu: success.explainer.ttsScriptUrdu,
        explicitSteps: success.planner.explicitSteps,
        suggestedSteps: success.planner.suggestedSteps,
        itemsToBring: success.planner.itemsToBring,
        urduReplyDraft: success.drafter,
        agentTrace: success.trace,
      };

      onAnalysisComplete(savedRecord, success.audioBase64Wav, success.audioError);
    } catch (err) {
      setErrorBox({
        urdu:
          lang === 'ur'
            ? 'دستاویز کا تجزیہ کرتے وقت مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔'
            : 'Document processing failed. Please try again.',
        english: err instanceof Error ? err.message : 'Unexpected upload error.',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadSample = async (kind: SyntheticSampleKind) => {
    const file = await generateSyntheticSampleFile(kind);
    await selectValidatedFile(file);
  };

  const stageItems: Array<{ key: UploadStageKey; ur: string; en: string }> = [
    {
      key: 'reader',
      ur: 'دستاویز پڑھنا اور اقسام کی جانچ',
      en: 'Reading document & checking category',
    },
    {
      key: 'explainer',
      ur: 'آسان اردو وضاحت تیار کرنا',
      en: 'Writing plain Urdu explanation',
    },
    {
      key: 'planner',
      ur: 'عملی فہرست اور تاریخیں نکالنا',
      en: 'Building action checklist & deadlines',
    },
    {
      key: 'drafter',
      ur: 'ضرورت پر جوابی مسودہ دیکھنا',
      en: 'Checking if reply draft is needed',
    },
    {
      key: 'voice',
      ur: 'اردو آواز تیار کرنا (اختیاری)',
      en: 'Generating spoken Urdu audio (optional)',
    },
    {
      key: 'saving',
      ur: 'دستاویز محفوظ کیا جا رہا ہے',
      en: 'Saving document to your private account',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#111C17]">{copy.uploadTitle}</h1>
        <p className="text-lg text-[#3E4F46] leading-relaxed">{copy.uploadSubtitle}</p>
      </div>

      {/* Main Upload / Camera Card */}
      <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="inline-flex items-center justify-center gap-3 min-h-[54px] px-6 py-3 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-lg font-bold transition-colors whitespace-nowrap"
          >
            <FileUp className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{copy.chooseFile}</span>
          </button>

          <button
            type="button"
            onClick={cameraOpen ? stopCamera : handleOpenCamera}
            disabled={isAnalyzing}
            className="inline-flex items-center justify-center gap-3 min-h-[54px] px-6 py-3 rounded-xl border border-[#0F6248] bg-white hover:bg-[#F0F7F4] text-[#0F6248] text-lg font-bold transition-colors whitespace-nowrap"
          >
            <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{cameraOpen ? copy.closeCamera : copy.openCamera}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void selectValidatedFile(file);
              e.target.value = '';
            }}
          />
        </div>

        {cameraError && (
          <p className="text-sm font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
            {cameraError}
          </p>
        )}

        {cameraOpen && (
          <div className="space-y-4 rounded-xl border border-[#DCE5E0] bg-[#111C17] p-4">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full max-h-[420px] rounded-lg object-contain mx-auto"
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="inline-flex items-center gap-2 min-h-[50px] px-8 py-3 rounded-xl bg-white text-[#0F6248] text-lg font-bold hover:bg-[#F0F7F4]"
              >
                <Camera className="w-5 h-5" aria-hidden="true" />
                <span>{copy.capturePhoto}</span>
              </button>
            </div>
          </div>
        )}

        {selectedFile && !isAnalyzing && (
          <div className="rounded-xl border border-[#C6DFD4] bg-[#F3F7F4] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-base font-bold text-[#111C17]" dir="ltr">
                  {selectedFile.name}
                </p>
                <p className="text-sm text-[#475569] font-mono-tabular" dir="ltr">
                  {selectedFile.type} · {(selectedFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                aria-label="Remove selected file"
                className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded-lg border border-[#CBD5E1] bg-white text-sm font-semibold text-[#3E4F46]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'ur' ? 'ہٹائیں' : 'Clear'}</span>
              </button>
            </div>

            {previewUrl && (
              <img
                src={previewUrl}
                alt={selectedFile.name}
                className="max-h-80 w-auto mx-auto rounded-lg border border-[#DCE5E0] bg-white"
              />
            )}

            <button
              type="button"
              onClick={() => handleAnalyze()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 min-h-[56px] px-8 py-3.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-xl font-bold transition-colors"
            >
              <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{copy.analyzeNow}</span>
            </button>
          </div>
        )}

        {/* Loading Orchestration Stages */}
        {isAnalyzing && (
          <div
            aria-live="polite"
            className="rounded-xl border border-[#C6DFD4] bg-[#F0F7F4] p-6 space-y-4"
          >
            <div className="flex items-center gap-3 text-[#0F6248]">
              <Loader2 className="w-6 h-6 animate-spin shrink-0" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#111C17]">{copy.analyzingTitle}</h2>
            </div>
            <p className="text-base text-[#3E4F46]">{copy.analyzingSubtitle}</p>

            <ol className="space-y-2.5 pt-2">
              {stageItems.map((stage, idx) => {
                const status = stageStates[stage.key];
                const done = status === 'completed';
                const active = status === 'running';
                const skipped = status === 'skipped';
                const failed = status === 'failed';
                return (
                  <li
                    key={stage.key}
                    data-stage={stage.key}
                    data-stage-status={status}
                    className={`flex items-center gap-3 text-base ${
                      done
                        ? 'text-[#15803D] font-semibold'
                        : active
                        ? 'text-[#111C17] font-bold'
                        : failed
                        ? 'text-[#B45309] font-medium'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 text-[#15803D]" aria-hidden="true" />
                    ) : active ? (
                      <Loader2 className="w-5 h-5 shrink-0 animate-spin text-[#0F6248]" aria-hidden="true" />
                    ) : skipped ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                    ) : failed ? (
                      <AlertTriangle className="w-5 h-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                    ) : (
                      <span className="w-5 h-5 text-center text-sm font-mono-tabular">
                        {idx + 1}
                      </span>
                    )}
                    <span>{lang === 'ur' ? stage.ur : stage.en}</span>
                    {skipped && (
                      <span className="text-xs text-[#64748B]">
                        ({lang === 'ur' ? 'ضرورت نہیں' : 'Not needed'})
                      </span>
                    )}
                    {failed && stage.key === 'voice' && (
                      <span className="text-xs text-[#B45309]">
                        ({lang === 'ur' ? 'تحریری وضاحت تیار ہے' : 'Written explanation ready'})
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Honest Rejection / Error Display */}
        {errorBox && (
          <div
            role="alert"
            className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5 space-y-3 text-[#991B1B]"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h3 className="text-lg font-bold">
                {lang === 'ur' ? 'دستاویز پر کارروائی نہیں ہو سکی' : 'Document Could Not Be Processed'}
              </h3>
            </div>
            <p className="text-base leading-relaxed font-semibold">{errorBox.urdu}</p>
            <p className="text-sm opacity-90" dir="ltr">
              {errorBox.english}
            </p>
            {selectedFile && !isAnalyzing && (
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleAnalyze(selectedFile)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-sm font-bold transition-colors"
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'ur' ? 'دوبارہ کوشش کریں' : 'Retry Analysis'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Synthetic Test Samples for Quick Testing */}
      <section className="bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#111C17]">{copy.trySampleTitle}</h2>
          <p className="text-sm text-[#475569]">{copy.trySampleSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(
            [
              {
                kind: 'traffic_challan',
                ur: 'ٹریفک چالان (نمونہ)',
                en: 'Traffic Challan Sample',
              },
              {
                kind: 'bank_notice',
                ur: 'بینک نوٹس — جواب درکار (نمونہ)',
                en: 'Bank Notice (Reply Needed)',
              },
              {
                kind: 'school_fee',
                ur: 'اسکول فیس واؤچر (نمونہ)',
                en: 'School Fee Notice Sample',
              },
              {
                kind: 'government_tax',
                ur: 'ایف بی آر ٹیکس نوٹس (نمونہ)',
                en: 'FBR Tax Notice Sample',
              },
              {
                kind: 'blurry_sample',
                ur: 'دھندلی تصویر کا ٹیسٹ',
                en: 'Test Blurry Image Rejection',
              },
              {
                kind: 'unsupported_sample',
                ur: 'غیر متعلقہ بل کا ٹیسٹ',
                en: 'Test Unsupported Doc Rejection',
              },
            ] as const
          ).map((sample) => (
            <button
              key={sample.kind}
              type="button"
              disabled={isAnalyzing}
              onClick={() => handleLoadSample(sample.kind)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE5E0] bg-[#F8FAF9] hover:bg-[#F0F7F4] hover:border-[#0F6248] text-start text-sm font-semibold text-[#1E2E26] transition-colors disabled:opacity-50"
            >
              {lang === 'ur' ? sample.ur : sample.en}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
