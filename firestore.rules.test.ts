import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Security Rules Structural & Dirty-Dozen Invariant Verification
 * Verifies that firestore.rules enforces all 8 Pillars and rejects every Dirty Dozen vector.
 */
const rulesPath = fs.existsSync('firestore.rules') ? 'firestore.rules' : 'DRAFT_firestore.rules';
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('Global Safety Net default-deny catch-all is present', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1 & #2: Verified authenticated user check is enforced', () => {
  assert.match(rulesText, /request\.auth != null/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
});

test('Dirty Dozen #3: Cross-tenant ownership & uid matching enforced', () => {
  assert.match(rulesText, /request\.auth\.uid == userId/);
  assert.match(rulesText, /data\.ownerId == request\.auth\.uid/);
  assert.match(rulesText, /existing\(\)\.ownerId == request\.auth\.uid/);
});

test('Dirty Dozen #4 & #5: Strict hasAll and hasOnly key whitelists exist for all entities', () => {
  assert.match(rulesText, /function isValidUserProfile/);
  assert.match(rulesText, /function isValidProcessedDocument/);
  assert.match(rulesText, /function isValidDeadlineReminder/);
  const hasAllCount = (rulesText.match(/data\.keys\(\)\.hasAll\(/g) || []).length;
  const hasOnlyCount = (rulesText.match(/data\.keys\(\)\.hasOnly\(/g) || []).length;
  assert.equal(hasAllCount, 3);
  assert.equal(hasOnlyCount, 3);
});

test('Dirty Dozen #6: Category whitelist restricts to 4 supported document types', () => {
  assert.match(
    rulesText,
    /'traffic_challan',\s*'bank_notice',\s*'school_fee',\s*'government_tax'/
  );
});

test('Dirty Dozen #7: ID poisoning guard is applied on path variables', () => {
  assert.match(rulesText, /isValidId\(docId\)/);
  assert.match(rulesText, /isValidId\(deadlineId\)/);
  assert.match(rulesText, /isValidId\(userId\)/);
});

test('Dirty Dozen #8 & #9: String sizes and array lengths are strictly bounded', () => {
  assert.match(rulesText, /isValidOptionalString\(data,\s*'thumbnailDataUrl',\s*350000\)/);
  assert.match(rulesText, /isValidObjectList\(data\.amounts,\s*30\)/);
  assert.match(rulesText, /isValidObjectList\(data\.dates,\s*30\)/);
});

test('Dirty Dozen #10 & #11: Immutability and request.time server timestamp checks enforced', () => {
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
});

test('Dirty Dozen #12: Orphaned deadlines blocked via exists() and get() parent checks', () => {
  assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/documents\/\$\(incoming\(\)\.documentId\)\)/);
  assert.match(rulesText, /get\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/documents\/\$\(incoming\(\)\.documentId\)\)\.data\.ownerId == request\.auth\.uid/);
});

test('Secure List Queries: allow list evaluates resource.data.ownerId directly without get()', () => {
  const listMatches = rulesText.match(/allow list:[^;]+;/g) || [];
  assert.equal(listMatches.length, 3); // users (false), documents, deadlines
  assert.ok(listMatches.some((m) => m.includes('resource.data.ownerId == request.auth.uid')));
});

test('Nested map validators and HTTPS-only calendarEventLink enforcement exist', () => {
  assert.match(rulesText, /function isValidIssuerMap/);
  assert.match(rulesText, /function isValidContactDetailsMap/);
  assert.match(rulesText, /function isValidReplyRequiredMap/);
  assert.match(rulesText, /function isValidUrduReplyDraft/);
  assert.match(rulesText, /function isValidOptionalHttpsUrl/);
  assert.match(rulesText, /existing\(\)\.calendarEventId == null/);
});
