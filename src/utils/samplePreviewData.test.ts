import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_DEMO_DOCUMENTS, LANDING_SAMPLE_DOCUMENT } from './samplePreviewData.ts';

const ENGLISH_PROSE_PATTERN = /\b(the|and|with|before|submit|notice|please|payment|due date|challan|branch|receipt|available)\b/i;

test('SAMPLE_DEMO_DOCUMENTS covers all four supported categories with bilingual content', () => {
  const categories = SAMPLE_DEMO_DOCUMENTS.map((d) => d.category);
  assert.deepEqual(categories, ['traffic_challan', 'bank_notice', 'school_fee', 'government_tax']);

  for (const doc of SAMPLE_DEMO_DOCUMENTS) {
    assert.ok(doc.headline.ur.length > 10);
    assert.ok(doc.headline.en.length > 10);
    assert.ok(doc.explanation.ur.length > 30);
    assert.ok(doc.explanation.en.length > 30);
    assert.ok(doc.ttsScriptUrdu.length > 20);
    assert.ok(doc.explicitSteps.length >= 1);
    assert.ok(doc.dates.length >= 1);
    assert.match(doc.dates[0].isoDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(doc.itemsToBring.length >= 1);
  }
});

test('Urdu demo fields do not leak English prose sentences', () => {
  for (const doc of SAMPLE_DEMO_DOCUMENTS) {
    const urduStrings: string[] = [
      doc.selectorTitle.ur,
      doc.issuer.value.ur,
      doc.issuer.evidence.ur,
      doc.headline.ur,
      doc.explanation.ur,
      doc.replyRequired.reason.ur,
      ...doc.referenceNumbers.map((r) => `${r.label.ur} ${r.evidence.ur}`),
      ...doc.amounts.map((a) => `${a.label.ur} ${a.formattedAmount.ur} ${a.evidence.ur}`),
      ...doc.dates.map((d) => `${d.label.ur} ${d.rawText.ur} ${d.description.ur} ${d.evidence.ur}`),
      ...doc.explicitSteps.map((s) => `${s.title.ur} ${s.evidence?.ur || ''}`),
      ...doc.suggestedSteps.map((s) => s.title.ur),
      ...doc.itemsToBring.map((i) => `${i.label.ur} ${i.evidence.ur}`),
      ...doc.consequencesStated.map((c) => c.ur),
      ...doc.missingOrUnclearFields.map((m) => m.ur),
    ];

    if (doc.uncertaintyNote) {
      urduStrings.push(doc.uncertaintyNote.ur);
    }
    if (doc.replyDraft) {
      urduStrings.push(doc.replyDraft.summary.ur);
      urduStrings.push(doc.replyDraft.urduDraft);
    }

    for (const str of urduStrings) {
      assert.equal(
        ENGLISH_PROSE_PATTERN.test(str),
        false,
        `Unexpected English prose found in Urdu string for ${doc.id}: "${str}"`
      );
    }
  }
});

test('Reply-required samples include editable Urdu reply drafts and non-reply samples do not', () => {
  const bank = SAMPLE_DEMO_DOCUMENTS.find((d) => d.category === 'bank_notice');
  const tax = SAMPLE_DEMO_DOCUMENTS.find((d) => d.category === 'government_tax');
  const traffic = SAMPLE_DEMO_DOCUMENTS.find((d) => d.category === 'traffic_challan');
  const school = SAMPLE_DEMO_DOCUMENTS.find((d) => d.category === 'school_fee');

  assert.equal(bank?.replyRequired.required, true);
  assert.ok(bank?.replyDraft?.urduDraft.includes('بخدمت'));
  assert.equal(tax?.replyRequired.required, true);
  assert.ok(tax?.replyDraft?.urduDraft.includes('بخدمت'));

  assert.equal(traffic?.replyRequired.required, false);
  assert.equal(traffic?.replyDraft, null);
  assert.equal(school?.replyRequired.required, false);
  assert.equal(school?.replyDraft, null);
});

test('Legacy LANDING_SAMPLE_DOCUMENT export remains valid', () => {
  assert.equal(LANDING_SAMPLE_DOCUMENT.category, 'traffic_challan');
  assert.ok(LANDING_SAMPLE_DOCUMENT.thumbnailDataUrl?.startsWith('data:image/svg+xml'));
});
