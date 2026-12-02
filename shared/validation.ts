import type {
  BoundingBox,
  ConfidenceLevel,
  DeadlineReminderRecord,
  DocumentCategory,
  ReaderOutput,
  SupportedCategory,
} from './types.ts';

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_THUMBNAIL_DATA_URL_LENGTH = 350_000;
export const MAX_FILE_NAME_LENGTH = 200;
export const MAX_SHORT_TEXT_LENGTH = 500;
export const MAX_LONG_TEXT_LENGTH = 15_000;
export const MAX_ARRAY_ITEMS = 30;
export const ID_PATTERN = '^[a-zA-Z0-9_\\-]+$';

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const SUPPORTED_CATEGORIES: readonly SupportedCategory[] = [
  'traffic_challan',
  'bank_notice',
  'school_fee',
  'government_tax',
];

export const MANDATORY_UNCERTAINTY_URDU =
  'اس بارے میں مزید تصدیق کے لیے متعلقہ دفتر سے رابطہ کریں۔';

export const MANDATORY_UNCERTAINTY_ENGLISH =
  'Please contact the relevant office for further confirmation regarding unclear details.';

export function isSupportedCategory(category: DocumentCategory): category is SupportedCategory {
  return (SUPPORTED_CATEGORIES as readonly string[]).includes(category);
}

export function isAllowedMimeType(mimeType: string): mimeType is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType);
}

/**
 * Verifies actual file magic bytes so spoofed MIME types or corrupt files are rejected.
 */
export function verifyMagicBytes(bytes: Uint8Array, mimeType: AllowedMimeType): boolean {
  if (bytes.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mimeType === 'image/webp') {
    // RIFF....WEBP
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  if (mimeType === 'application/pdf') {
    // %PDF-
    return (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    );
  }

  return false;
}

export function validateUploadMetadata(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  bytes?: Uint8Array;
}): { valid: true } | { valid: false; code: string; messageUrdu: string; messageEnglish: string } {
  if (!input.fileName || input.fileName.trim().length === 0) {
    return {
      valid: false,
      code: 'EMPTY_FILENAME',
      messageUrdu: 'فائل کا نام درست نہیں ہے۔',
      messageEnglish: 'Invalid file name.',
    };
  }

  if (!isAllowedMimeType(input.mimeType)) {
    return {
      valid: false,
      code: 'UNSUPPORTED_FORMAT',
      messageUrdu: 'صرف تصویر (JPG, PNG, WEBP) یا PDF فائل اپ لوڈ کریں۔',
      messageEnglish: 'Only JPG, PNG, WEBP images or PDF files are supported.',
    };
  }

  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      code: 'INVALID_SIZE',
      messageUrdu: 'فائل خالی نہیں ہونی چاہیے اور اس کا سائز 8 MB سے کم ہونا چاہیے۔',
      messageEnglish: 'File must not be empty and must be under 8 MB.',
    };
  }

  if (input.bytes && !verifyMagicBytes(input.bytes, input.mimeType)) {
    return {
      valid: false,
      code: 'INVALID_FILE_CONTENT',
      messageUrdu: 'فائل خراب ہے یا اس کی اصل قسم منتخب فارمیٹ سے مختلف ہے۔',
      messageEnglish: 'File content is corrupted or does not match the declared file type.',
    };
  }

  return { valid: true };
}

export function sanitizeBoundingBox(box: BoundingBox | null | undefined): BoundingBox | null {
  if (!box) return null;
  const { ymin, xmin, ymax, xmax } = box;
  if (
    !Number.isFinite(ymin) ||
    !Number.isFinite(xmin) ||
    !Number.isFinite(ymax) ||
    !Number.isFinite(xmax)
  ) {
    return null;
  }
  const clampedYmin = Math.max(0, Math.min(1000, Math.round(ymin)));
  const clampedXmin = Math.max(0, Math.min(1000, Math.round(xmin)));
  const clampedYmax = Math.max(clampedYmin + 1, Math.min(1000, Math.round(ymax)));
  const clampedXmax = Math.max(clampedXmin + 1, Math.min(1000, Math.round(xmax)));
  if (clampedYmin >= 1000 || clampedXmin >= 1000) return null;
  return {
    ymin: clampedYmin,
    xmin: clampedXmin,
    ymax: clampedYmax,
    xmax: clampedXmax,
  };
}

export function hasUncertainty(reader: ReaderOutput): boolean {
  if (reader.missingOrUnclearFields.length > 0) return true;
  if (reader.issuer.confidence === 'low' || reader.issuer.confidence === 'missing') return true;
  if (reader.amounts.some((a) => a.confidence === 'low' || a.amount === null)) return true;
  if (reader.dates.some((d) => d.confidence === 'low' || d.isoDate === null)) return true;
  if (reader.referenceNumbers.some((r) => r.confidence === 'low')) return true;
  return false;
}

export function normalizeConfidence(val: string | undefined | null): ConfidenceLevel {
  if (val === 'high' || val === 'medium' || val === 'low' || val === 'missing') {
    return val;
  }
  return 'low';
}

export function isValidIsoDate(dateStr: string | null | undefined): dateStr is string {
  if (!dateStr || typeof dateStr !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().startsWith(dateStr);
}

export function sortDeadlinesByDate(
  deadlines: DeadlineReminderRecord[]
): DeadlineReminderRecord[] {
  return [...deadlines].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'pending' ? -1 : 1;
    }
    return a.dueDateIso.localeCompare(b.dueDateIso);
  });
}

export function getDaysUntilDeadline(dueDateIso: string, now: Date = new Date()): number | null {
  if (!isValidIsoDate(dueDateIso)) return null;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const [y, m, d] = dueDateIso.split('-').map(Number);
  const dueUtc = Date.UTC(y, m - 1, d);
  return Math.round((dueUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function shouldTriggerBrowserAlert(
  deadline: DeadlineReminderRecord,
  now: Date = new Date()
): boolean {
  if (deadline.status === 'completed' || !deadline.browserNotifyEnabled) return false;
  const daysLeft = getDaysUntilDeadline(deadline.dueDateIso, now);
  if (daysLeft === null) return false;
  return daysLeft <= deadline.leadDays;
}

export function truncateString(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return value.slice(0, maxLen - 1) + '…';
}

export function isValidSafeHttpsUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeDraftReaderPayload(raw: unknown): {
  valid: true;
  reader: Pick<
    ReaderOutput,
    'category' | 'issuer' | 'referenceNumbers' | 'amounts' | 'dates' | 'contactDetails' | 'replyRequired'
  >;
} | {
  valid: false;
  messageUrdu: string;
  messageEnglish: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      messageUrdu: 'جوابی مسودے کے لیے دستاویز کی تفصیلات درکار ہیں۔',
      messageEnglish: 'Document details are required to generate a reply draft.',
    };
  }

  const obj = raw as Record<string, unknown>;
  const category = typeof obj.category === 'string' ? (obj.category as DocumentCategory) : 'unsupported';
  if (!isSupportedCategory(category)) {
    return {
      valid: false,
      messageUrdu: 'صرف معاونت یافتہ چار سرکاری و بینک دستاویزات کے لیے جوابی مسودہ بن سکتا ہے۔',
      messageEnglish: 'Reply drafts are only supported for the four official document categories.',
    };
  }

  const strOrNull = (val: unknown, maxLen: number): string | null =>
    typeof val === 'string' && val.trim().length > 0 ? truncateString(val.trim(), maxLen) : null;

  const issuerRaw = (obj.issuer && typeof obj.issuer === 'object' ? obj.issuer : {}) as Record<string, unknown>;
  const contactRaw = (
    obj.contactDetails && typeof obj.contactDetails === 'object' ? obj.contactDetails : {}
  ) as Record<string, unknown>;
  const replyRaw = (
    obj.replyRequired && typeof obj.replyRequired === 'object' ? obj.replyRequired : {}
  ) as Record<string, unknown>;

  const refNums = Array.isArray(obj.referenceNumbers)
    ? obj.referenceNumbers.slice(0, MAX_ARRAY_ITEMS).map((item) => {
        const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          label: truncateString(String(r.label ?? 'Reference'), 120),
          value: truncateString(String(r.value ?? ''), 120),
          confidence: (normalizeConfidence(typeof r.confidence === 'string' ? r.confidence : null) === 'missing'
            ? 'low'
            : normalizeConfidence(typeof r.confidence === 'string' ? r.confidence : null)) as 'high' | 'medium' | 'low',
          evidence: truncateString(String(r.evidence ?? ''), 300),
          boundingBox: null,
        };
      })
    : [];

  const amounts = Array.isArray(obj.amounts)
    ? obj.amounts.slice(0, MAX_ARRAY_ITEMS).map((item) => {
        const a = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          label: truncateString(String(a.label ?? 'Amount'), 120),
          amount: typeof a.amount === 'number' && Number.isFinite(a.amount) && a.amount >= 0 ? a.amount : null,
          currency: truncateString(String(a.currency ?? 'PKR'), 20),
          rawText: truncateString(String(a.rawText ?? ''), 120),
          confidence: (normalizeConfidence(typeof a.confidence === 'string' ? a.confidence : null) === 'missing'
            ? 'low'
            : normalizeConfidence(typeof a.confidence === 'string' ? a.confidence : null)) as 'high' | 'medium' | 'low',
          evidence: truncateString(String(a.evidence ?? ''), 300),
          boundingBox: null,
        };
      })
    : [];

  const dates = Array.isArray(obj.dates)
    ? obj.dates.slice(0, MAX_ARRAY_ITEMS).map((item) => {
        const d = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const iso = typeof d.isoDate === 'string' && isValidIsoDate(d.isoDate) ? d.isoDate : null;
        return {
          label: truncateString(String(d.label ?? 'Date'), 120),
          isoDate: iso,
          rawText: truncateString(String(d.rawText ?? ''), 120),
          isDeadline: Boolean(d.isDeadline),
          confidence: (normalizeConfidence(typeof d.confidence === 'string' ? d.confidence : null) === 'missing'
            ? 'low'
            : normalizeConfidence(typeof d.confidence === 'string' ? d.confidence : null)) as 'high' | 'medium' | 'low',
          evidence: truncateString(String(d.evidence ?? ''), 300),
          boundingBox: null,
        };
      })
    : [];

  return {
    valid: true,
    reader: {
      category,
      issuer: {
        value: strOrNull(issuerRaw.value, 300),
        confidence: normalizeConfidence(typeof issuerRaw.confidence === 'string' ? issuerRaw.confidence : null),
        evidence: strOrNull(issuerRaw.evidence, 300),
        boundingBox: null,
      },
      referenceNumbers: refNums,
      amounts,
      dates,
      contactDetails: {
        officeName: strOrNull(contactRaw.officeName, 200),
        phone: strOrNull(contactRaw.phone, 80),
        address: strOrNull(contactRaw.address, 300),
        evidence: strOrNull(contactRaw.evidence, 300),
        confidence: normalizeConfidence(typeof contactRaw.confidence === 'string' ? contactRaw.confidence : null),
        boundingBox: null,
      },
      replyRequired: {
        required: Boolean(replyRaw.required ?? true),
        reason: truncateString(String(replyRaw.reason ?? 'User requested reply'), 500),
        evidence: strOrNull(replyRaw.evidence, 300),
      },
    },
  };
}

