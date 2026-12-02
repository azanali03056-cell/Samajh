export type SupportedCategory =
  | 'traffic_challan'
  | 'bank_notice'
  | 'school_fee'
  | 'government_tax';

export type DocumentCategory = SupportedCategory | 'unsupported';

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'missing';

export type AppLanguage = 'ur' | 'en';

export interface BoundingBox {
  ymin: number; // 0-1000 normalized
  xmin: number; // 0-1000 normalized
  ymax: number; // 0-1000 normalized
  xmax: number; // 0-1000 normalized
}

export interface ExtractedTextField {
  value: string | null;
  confidence: ConfidenceLevel;
  evidence: string | null;
  boundingBox: BoundingBox | null;
}

export interface ExtractedReferenceNumber {
  label: string;
  value: string;
  confidence: Exclude<ConfidenceLevel, 'missing'>;
  evidence: string;
  boundingBox: BoundingBox | null;
}

export interface ExtractedAmount {
  label: string;
  amount: number | null;
  currency: string;
  rawText: string;
  confidence: Exclude<ConfidenceLevel, 'missing'>;
  evidence: string;
  boundingBox: BoundingBox | null;
}

export interface ExtractedDate {
  label: string;
  isoDate: string | null; // YYYY-MM-DD when unambiguous
  rawText: string;
  isDeadline: boolean;
  confidence: Exclude<ConfidenceLevel, 'missing'>;
  evidence: string;
  boundingBox: BoundingBox | null;
}

export interface ExtractedActionItem {
  action: string;
  evidence: string;
  confidence: Exclude<ConfidenceLevel, 'missing'>;
  boundingBox: BoundingBox | null;
}

export interface ExtractedBringItem {
  item: string;
  evidence: string;
  boundingBox: BoundingBox | null;
}

export interface ContactDetails {
  officeName: string | null;
  phone: string | null;
  address: string | null;
  evidence: string | null;
  confidence: ConfidenceLevel;
  boundingBox: BoundingBox | null;
}

export interface ReplyRequirement {
  required: boolean;
  reason: string;
  evidence: string | null;
}

export interface ReaderOutput {
  isReadable: boolean;
  blurOrReadabilityIssue: string | null;
  blurOrReadabilityIssueUrdu: string | null;
  category: DocumentCategory;
  unsupportedReason: string | null;
  unsupportedReasonUrdu: string | null;
  issuer: ExtractedTextField;
  referenceNumbers: ExtractedReferenceNumber[];
  amounts: ExtractedAmount[];
  dates: ExtractedDate[];
  requiredActions: ExtractedActionItem[];
  itemsToBring: ExtractedBringItem[];
  contactDetails: ContactDetails;
  replyRequired: ReplyRequirement;
  missingOrUnclearFields: string[];
  consequencesStated: string[];
}

export interface ExplainerOutput {
  urduHeadline: string;
  urduExplanation: string;
  englishHeadline: string;
  englishExplanation: string;
  uncertaintyNoteUrdu: string | null;
  uncertaintyNoteEnglish: string | null;
  ttsScriptUrdu: string;
}

export interface ChecklistStep {
  id: string;
  titleUrdu: string;
  titleEnglish: string;
  sourceType: 'explicit' | 'suggested';
  evidence: string | null;
  completed?: boolean;
}

export interface ProposedReminder {
  shouldSuggest: boolean;
  titleUrdu: string;
  titleEnglish: string;
  dueDateIso: string | null;
  rawDateText: string | null;
  amountPkr: number | null;
  confidence: ConfidenceLevel;
}

export interface PlannerOutput {
  explicitSteps: ChecklistStep[];
  suggestedSteps: ChecklistStep[];
  itemsToBring: {
    labelUrdu: string;
    labelEnglish: string;
    evidence: string;
  }[];
  proposedReminders: ProposedReminder[];
}

export interface DrafterOutput {
  urduDraft: string;
  englishSummary: string;
  placeholdersUsed: string[];
}

export interface AgentTraceStep {
  agent: 'reader' | 'explainer' | 'planner' | 'drafter' | 'voice';
  status: 'completed' | 'skipped' | 'stopped' | 'failed';
  summaryUrdu: string;
  summaryEnglish: string;
  durationMs: number;
}

export interface AnalyzeDocumentSuccess {
  ok: true;
  reader: ReaderOutput;
  explainer: ExplainerOutput;
  planner: PlannerOutput;
  drafter: DrafterOutput | null;
  audioBase64Wav: string | null;
  audioError: string | null;
  trace: AgentTraceStep[];
}

export interface AnalyzeDocumentRejected {
  ok: false;
  reasonCode: 'UNREADABLE_BLURRY' | 'UNSUPPORTED_CATEGORY' | 'VALIDATION_ERROR' | 'UPSTREAM_ERROR';
  messageUrdu: string;
  messageEnglish: string;
  reader?: ReaderOutput;
  trace: AgentTraceStep[];
}

export type AnalyzeDocumentResponse = AnalyzeDocumentSuccess | AnalyzeDocumentRejected;

export interface ProcessedDocumentRecord {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  thumbnailDataUrl: string | null;
  category: SupportedCategory;
  issuer: ExtractedTextField;
  referenceNumbers: ExtractedReferenceNumber[];
  amounts: ExtractedAmount[];
  dates: ExtractedDate[];
  contactDetails: ContactDetails;
  replyRequired: ReplyRequirement;
  missingOrUnclearFields: string[];
  consequencesStated: string[];
  urduHeadline: string;
  urduExplanation: string;
  englishHeadline: string;
  englishExplanation: string;
  uncertaintyNoteUrdu: string | null;
  uncertaintyNoteEnglish: string | null;
  ttsScriptUrdu: string;
  explicitSteps: ChecklistStep[];
  suggestedSteps: ChecklistStep[];
  itemsToBring: {
    labelUrdu: string;
    labelEnglish: string;
    evidence: string;
  }[];
  urduReplyDraft: DrafterOutput | null;
  agentTrace: AgentTraceStep[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeadlineReminderRecord {
  id: string;
  ownerId: string;
  documentId: string;
  documentCategory: SupportedCategory;
  issuerName: string;
  titleUrdu: string;
  titleEnglish: string;
  dueDateIso: string;
  rawDateText: string;
  amountPkr: number | null;
  status: 'pending' | 'completed';
  browserNotifyEnabled: boolean;
  leadDays: number; // 1, 3, or 7 days before deadline
  calendarEventId: string | null;
  calendarEventLink: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: AppLanguage;
  createdAt?: unknown;
  updatedAt?: unknown;
}
