import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDaysUntilDeadline,
  hasUncertainty,
  isSupportedCategory,
  isValidIsoDate,
  isValidSafeHttpsUrl,
  sanitizeBoundingBox,
  sanitizeDraftReaderPayload,
  shouldTriggerBrowserAlert,
  sortDeadlinesByDate,
  validateUploadMetadata,
  verifyMagicBytes,
} from './validation.ts';
import type { DeadlineReminderRecord, ReaderOutput } from './types.ts';

test('verifyMagicBytes validates JPEG, PNG, WEBP, and PDF accurately', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0, 0, 0, 0]);
  const spoofed = new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 0, 0, 0, 0, 0, 0]);

  assert.equal(verifyMagicBytes(jpeg, 'image/jpeg'), true);
  assert.equal(verifyMagicBytes(png, 'image/png'), true);
  assert.equal(verifyMagicBytes(webp, 'image/webp'), true);
  assert.equal(verifyMagicBytes(pdf, 'application/pdf'), true);
  assert.equal(verifyMagicBytes(spoofed, 'image/png'), false);
  assert.equal(verifyMagicBytes(jpeg, 'application/pdf'), false);
});

test('validateUploadMetadata rejects oversized, unsupported, or spoofed files', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(
    validateUploadMetadata({ fileName: 'challan.png', mimeType: 'image/png', sizeBytes: 1024, bytes: png }).valid,
    true
  );

  const badMime = validateUploadMetadata({
    fileName: 'script.exe',
    mimeType: 'application/x-msdownload',
    sizeBytes: 500,
  });
  assert.equal(badMime.valid, false);

  const tooBig = validateUploadMetadata({
    fileName: 'huge.png',
    mimeType: 'image/png',
    sizeBytes: 10 * 1024 * 1024,
  });
  assert.equal(tooBig.valid, false);

  const spoofed = validateUploadMetadata({
    fileName: 'fake.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 500,
    bytes: png,
  });
  assert.equal(spoofed.valid, false);
});

test('isSupportedCategory allows strictly the 4 Pakistani official document categories', () => {
  assert.equal(isSupportedCategory('traffic_challan'), true);
  assert.equal(isSupportedCategory('bank_notice'), true);
  assert.equal(isSupportedCategory('school_fee'), true);
  assert.equal(isSupportedCategory('government_tax'), true);
  assert.equal(isSupportedCategory('unsupported'), false);
});

test('sanitizeBoundingBox clamps coordinates safely to 0-1000', () => {
  assert.deepEqual(
    sanitizeBoundingBox({ ymin: -20, xmin: 120.6, ymax: 400.4, xmax: 1200 }),
    { ymin: 0, xmin: 121, ymax: 400, xmax: 1000 }
  );
  assert.equal(sanitizeBoundingBox(null), null);
});

test('hasUncertainty flags low confidence or missing critical fields', () => {
  const clearReader: ReaderOutput = {
    isReadable: true,
    blurOrReadabilityIssue: null,
    blurOrReadabilityIssueUrdu: null,
    category: 'traffic_challan',
    unsupportedReason: null,
    unsupportedReasonUrdu: null,
    issuer: { value: 'ITP Islamabad', confidence: 'high', evidence: 'ITP', boundingBox: null },
    referenceNumbers: [],
    amounts: [{ label: 'Fine', amount: 2000, currency: 'PKR', rawText: 'Rs. 2000', confidence: 'high', evidence: 'Rs. 2000', boundingBox: null }],
    dates: [{ label: 'Due Date', isoDate: '2026-12-15', rawText: '15 Dec 2026', isDeadline: true, confidence: 'high', evidence: '15 Dec 2026', boundingBox: null }],
    requiredActions: [],
    itemsToBring: [],
    contactDetails: { officeName: null, phone: null, address: null, evidence: null, confidence: 'missing', boundingBox: null },
    replyRequired: { required: false, reason: 'Payment only', evidence: null },
    missingOrUnclearFields: [],
    consequencesStated: [],
  };
  assert.equal(hasUncertainty(clearReader), false);

  const uncertainReader: ReaderOutput = {
    ...clearReader,
    dates: [{ label: 'Due Date', isoDate: null, rawText: 'unclear', isDeadline: true, confidence: 'low', evidence: 'smudged date', boundingBox: null }],
  };
  assert.equal(hasUncertainty(uncertainReader), true);
});

test('deadline date validation, sorting, and browser notification thresholds work properly', () => {
  assert.equal(isValidIsoDate('2026-12-15'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('15/12/2026'), false);

  const now = new Date('2026-12-01T10:00:00Z');
  assert.equal(getDaysUntilDeadline('2026-12-04', now), 3);

  const makeDeadline = (id: string, dueDateIso: string, status: 'pending' | 'completed', leadDays = 3): DeadlineReminderRecord => ({
    id,
    ownerId: 'u1',
    documentId: 'd1',
    documentCategory: 'traffic_challan',
    issuerName: 'City Traffic Police',
    titleUrdu: 'چالان ادا کریں',
    titleEnglish: 'Pay challan',
    dueDateIso,
    rawDateText: dueDateIso,
    amountPkr: 1500,
    status,
    browserNotifyEnabled: true,
    leadDays,
    calendarEventId: null,
    calendarEventLink: null,
  });

  const dLate = makeDeadline('1', '2026-12-20', 'pending', 3);
  const dSoon = makeDeadline('2', '2026-12-03', 'pending', 3);
  const dDone = makeDeadline('3', '2026-12-02', 'completed', 3);

  const sorted = sortDeadlinesByDate([dLate, dDone, dSoon]);
  assert.deepEqual(sorted.map((d) => d.id), ['2', '1', '3']);

  assert.equal(shouldTriggerBrowserAlert(dSoon, now), true);
  assert.equal(shouldTriggerBrowserAlert(dLate, now), false);
  assert.equal(shouldTriggerBrowserAlert(dDone, now), false);
});

test('isValidSafeHttpsUrl rejects javascript: and http: schemes', () => {
  assert.equal(isValidSafeHttpsUrl('https://calendar.google.com/event?eid=123'), true);
  assert.equal(isValidSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidSafeHttpsUrl('http://example.com'), false);
});

test('sanitizeDraftReaderPayload rejects unsupported categories and bounds oversized arrays/strings', () => {
  assert.equal(sanitizeDraftReaderPayload(null).valid, false);
  assert.equal(sanitizeDraftReaderPayload({ category: 'unsupported' }).valid, false);
  assert.equal(sanitizeDraftReaderPayload({ category: 'arbitrary_category' }).valid, false);

  const ok = sanitizeDraftReaderPayload({
    category: 'bank_notice',
    issuer: { value: 'A'.repeat(600), confidence: 'high' },
    referenceNumbers: Array.from({ length: 40 }, (_, i) => ({ label: 'Ref', value: String(i) })),
    dates: [{ label: 'Reply By', isoDate: 'bad-date', rawText: 'soon', isDeadline: true, confidence: 'low', evidence: 'soon' }],
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.reader.issuer.value?.length, 300);
    assert.equal(ok.reader.referenceNumbers.length, 30);
    assert.equal(ok.reader.dates[0].isoDate, null);
  }
});
