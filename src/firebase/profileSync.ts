import type { AppLanguage } from '../../shared/types.ts';
import { truncateString } from '../../shared/validation.ts';

export interface ProfileUserInput {
  uid: string;
  displayName: string | null;
  email: string | null;
}

export interface NormalizedUserProfileWrite {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: AppLanguage;
}

export interface ProfileStoreOps {
  exists: (uid: string) => Promise<boolean>;
  existsFromServer?: (uid: string) => Promise<boolean>;
  create: (uid: string, data: NormalizedUserProfileWrite) => Promise<void>;
  update: (
    uid: string,
    data: Pick<NormalizedUserProfileWrite, 'displayName' | 'email' | 'preferredLanguage'>
  ) => Promise<void>;
}

export function normalizeUserProfileInput(
  user: ProfileUserInput,
  preferredLanguage: AppLanguage
): NormalizedUserProfileWrite {
  const cleanUid = (user.uid ?? '').trim();
  const cleanDisplayName = truncateString(
    (user.displayName ?? '').trim() || 'Samajh User',
    200
  );
  const cleanEmail = truncateString((user.email ?? '').trim(), 320);

  if (!cleanUid) {
    throw new Error('Cannot sync user profile without a valid user ID.');
  }
  if (cleanEmail.length < 3) {
    throw new Error('Cannot sync user profile without a verified email address.');
  }

  return {
    uid: cleanUid,
    displayName: cleanDisplayName,
    email: cleanEmail,
    preferredLanguage,
  };
}

function isRetryableCreateRaceError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '').toLowerCase();
  const message = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    code.includes('permission-denied') ||
    code.includes('already-exists') ||
    message.includes('missing or insufficient permissions') ||
    message.includes('already exists')
  );
}

interface FlightEntry {
  lang: AppLanguage;
  promise: Promise<void>;
}

/**
 * Creates a single-flight, per-UID serialized user profile upserter.
 * Concurrent calls for the same UID and language share one Firestore read+write
 * so simultaneous auth listeners and sign-in handlers never race two setDoc() calls.
 */
export function createUserProfileUpserter(ops: ProfileStoreOps) {
  const inFlight = new Map<string, FlightEntry>();

  const runWrite = async (
    user: ProfileUserInput,
    preferredLanguage: AppLanguage
  ): Promise<void> => {
    const normalized = normalizeUserProfileInput(user, preferredLanguage);
    const docExists = await ops.exists(normalized.uid);

    if (!docExists) {
      try {
        await ops.create(normalized.uid, normalized);
        return;
      } catch (err) {
        // Handle multi-tab or stale-cache race where the doc was created just before setDoc landed
        if (isRetryableCreateRaceError(err)) {
          const checkServer = ops.existsFromServer ?? ops.exists;
          const existsNow = await checkServer(normalized.uid).catch(() => false);
          if (existsNow) {
            await ops.update(normalized.uid, {
              displayName: normalized.displayName,
              email: normalized.email,
              preferredLanguage: normalized.preferredLanguage,
            });
            return;
          }
        }
        throw err;
      }
    }

    await ops.update(normalized.uid, {
      displayName: normalized.displayName,
      email: normalized.email,
      preferredLanguage: normalized.preferredLanguage,
    });
  };

  const upsert = (user: ProfileUserInput, preferredLanguage: AppLanguage = 'ur'): Promise<void> => {
    const uid = (user.uid ?? '').trim();
    const existingFlight = inFlight.get(uid);

    if (existingFlight && existingFlight.lang === preferredLanguage) {
      return existingFlight.promise;
    }

    const previousPromise = existingFlight ? existingFlight.promise.catch(() => undefined) : Promise.resolve();
    const nextPromise = previousPromise
      .then(() => runWrite(user, preferredLanguage))
      .finally(() => {
        if (inFlight.get(uid)?.promise === nextPromise) {
          inFlight.delete(uid);
        }
      });

    inFlight.set(uid, { lang: preferredLanguage, promise: nextPromise });
    return nextPromise;
  };

  const waitForPending = async (uid: string): Promise<void> => {
    const entry = inFlight.get(uid);
    if (entry) {
      await entry.promise.catch(() => undefined);
    }
  };

  return { upsert, waitForPending };
}
