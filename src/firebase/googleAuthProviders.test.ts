import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALENDAR_SCOPE,
  createBaseGoogleSignInProvider,
  createCalendarSyncProvider,
} from './googleAuthProviders.ts';

test('createBaseGoogleSignInProvider does not attach sensitive Google Workspace scopes', () => {
  const provider = createBaseGoogleSignInProvider() as unknown as {
    getScopes?: () => string[];
    scopes?: string[];
  };
  const scopes =
    typeof provider.getScopes === 'function'
      ? provider.getScopes()
      : Array.isArray(provider.scopes)
      ? provider.scopes
      : [];
  assert.equal(scopes.includes(CALENDAR_SCOPE), false);
  for (const s of scopes) {
    assert.equal(s.startsWith('https://www.googleapis.com/auth/'), false);
  }
});

test('createCalendarSyncProvider attaches CALENDAR_SCOPE and preserves login_hint', () => {
  const provider = createCalendarSyncProvider('user@example.com') as unknown as {
    getScopes?: () => string[];
    scopes?: string[];
    getCustomParameters?: () => Record<string, string>;
  };
  const scopes =
    typeof provider.getScopes === 'function'
      ? provider.getScopes()
      : Array.isArray(provider.scopes)
      ? provider.scopes
      : [];
  assert.equal(scopes.includes(CALENDAR_SCOPE), true);
  if (typeof provider.getCustomParameters === 'function') {
    assert.equal(provider.getCustomParameters().login_hint, 'user@example.com');
  }
});
