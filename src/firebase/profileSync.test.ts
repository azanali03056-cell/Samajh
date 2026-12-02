import test from 'node:test';
import assert from 'node:assert/strict';
import { createUserProfileUpserter, normalizeUserProfileInput } from './profileSync.ts';

test('normalizeUserProfileInput trims whitespace and falls back cleanly on blank displayName', () => {
  const normalized = normalizeUserProfileInput(
    { uid: 'uid_123', displayName: '   ', email: '  user@example.com  ' },
    'ur'
  );
  assert.equal(normalized.displayName, 'Samajh User');
  assert.equal(normalized.email, 'user@example.com');
  assert.equal(normalized.preferredLanguage, 'ur');
});

test('concurrent upsert calls for same uid and language execute only a single create write', async () => {
  let existsOnStore = false;
  let existsCalls = 0;
  let createCalls = 0;
  let updateCalls = 0;

  const { upsert } = createUserProfileUpserter({
    exists: async () => {
      existsCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return existsOnStore;
    },
    create: async () => {
      createCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      existsOnStore = true;
    },
    update: async () => {
      updateCalls += 1;
    },
  });

  const user = { uid: 'uid_abc', displayName: 'Azan Ali', email: 'azan@example.com' };
  await Promise.all([upsert(user, 'ur'), upsert(user, 'ur')]);

  assert.equal(existsCalls, 1);
  assert.equal(createCalls, 1);
  assert.equal(updateCalls, 0);
});

test('sequential language change waits for in-flight create and then runs update', async () => {
  let existsOnStore = false;
  let createCalls = 0;
  let updateCalls = 0;
  let lastLang = '';

  const { upsert, waitForPending } = createUserProfileUpserter({
    exists: async () => existsOnStore,
    create: async (_uid, data) => {
      createCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      existsOnStore = true;
      lastLang = data.preferredLanguage;
    },
    update: async (_uid, data) => {
      updateCalls += 1;
      lastLang = data.preferredLanguage;
    },
  });

  const user = { uid: 'uid_seq', displayName: 'Test User', email: 'test@example.com' };
  const p1 = upsert(user, 'ur');
  const p2 = upsert(user, 'en');
  await Promise.all([p1, p2]);
  await waitForPending('uid_seq');

  assert.equal(createCalls, 1);
  assert.equal(updateCalls, 1);
  assert.equal(lastLang, 'en');
});

test('falls back to update when create hits permission-denied due to stale cache or another tab', async () => {
  let serverHasDoc = true;
  let updateCalls = 0;

  const { upsert } = createUserProfileUpserter({
    exists: async () => false, // stale local read
    existsFromServer: async () => serverHasDoc,
    create: async () => {
      throw new Error('Missing or insufficient permissions.');
    },
    update: async () => {
      updateCalls += 1;
    },
  });

  await upsert({ uid: 'uid_tab', displayName: 'Azan', email: 'azan@example.com' }, 'ur');
  assert.equal(updateCalls, 1);
  assert.equal(serverHasDoc, true);
});
