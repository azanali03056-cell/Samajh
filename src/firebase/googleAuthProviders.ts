import { GoogleAuthProvider } from 'firebase/auth';

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

/**
 * Base Google Sign-In provider: intentionally requests NO sensitive Google Workspace
 * scopes (such as Calendar) so standard login only asks for basic profile & email
 * and never triggers Google's "sensitive info / unverified app" block on sign-in.
 */
export function createBaseGoogleSignInProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/**
 * Incremental OAuth provider used ONLY when the user explicitly chooses to sync
 * a deadline reminder to Google Calendar.
 */
export function createCalendarSyncProvider(emailHint?: string | null): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope(CALENDAR_SCOPE);
  if (emailHint) {
    provider.setCustomParameters({ login_hint: emailHint });
  }
  return provider;
}
