import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  AnalyzeDocumentSuccess,
  AppLanguage,
  ChecklistStep,
  DeadlineReminderRecord,
  DrafterOutput,
  ProcessedDocumentRecord,
  SupportedCategory,
} from '../../shared/types.ts';
import {
  MAX_ARRAY_ITEMS,
  MAX_FILE_NAME_LENGTH,
  MAX_LONG_TEXT_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  MAX_THUMBNAIL_DATA_URL_LENGTH,
  sortDeadlinesByDate,
  truncateString,
} from '../../shared/validation.ts';
import { db, handleFirestoreError, OperationType } from './client.ts';
import { createUserProfileUpserter } from './profileSync.ts';

const inFlightDeadlineSaves = new Map<string, Promise<string>>();

const profileUpserter = createUserProfileUpserter({
  exists: async (uid) => {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists();
  },
  existsFromServer: async (uid) => {
    const snap = await getDocFromServer(doc(db, 'users', uid));
    return snap.exists();
  },
  create: async (uid, data) => {
    await setDoc(doc(db, 'users', uid), {
      uid: data.uid,
      displayName: data.displayName,
      email: data.email,
      preferredLanguage: data.preferredLanguage,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  },
  update: async (uid, data) => {
    await updateDoc(doc(db, 'users', uid), {
      displayName: data.displayName,
      email: data.email,
      preferredLanguage: data.preferredLanguage,
      updatedAt: serverTimestamp(),
    });
  },
});

function getTimestampMillis(ts: unknown): number {
  if (!ts || typeof ts !== 'object') return 0;
  const candidate = ts as { toMillis?: () => number; seconds?: number };
  if (typeof candidate.toMillis === 'function') return candidate.toMillis();
  if (typeof candidate.seconds === 'number') return candidate.seconds * 1000;
  return 0;
}

function generateSafeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${prefix}_${rand}`;
}

export async function upsertUserProfile(
  user: User,
  preferredLanguage: AppLanguage = 'ur'
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await profileUpserter.upsert(user, preferredLanguage);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeToDocuments(
  uid: string,
  onData: (docs: ProcessedDocumentRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/documents`;
  const q = query(
    collection(db, 'users', uid, 'documents'),
    where('ownerId', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ProcessedDocumentRecord[] = snapshot.docs
        .map((snap) => ({
          id: snap.id,
          ...(snap.data() as Omit<ProcessedDocumentRecord, 'id'>),
        }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToDeadlines(
  uid: string,
  onData: (deadlines: DeadlineReminderRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/deadlines`;
  const q = query(
    collection(db, 'users', uid, 'deadlines'),
    where('ownerId', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DeadlineReminderRecord[] = snapshot.docs.map((snap) => ({
        id: snap.id,
        ...(snap.data() as Omit<DeadlineReminderRecord, 'id'>),
      }));
      onData(sortDeadlinesByDate(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveProcessedDocument(params: {
  uid: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  thumbnailDataUrl: string | null;
  analysis: AnalyzeDocumentSuccess;
}): Promise<string> {
  const docId = generateSafeId('doc');
  const path = `users/${params.uid}/documents/${docId}`;
  const { reader, explainer, planner, drafter, trace } = params.analysis;

  const safeThumb =
    params.thumbnailDataUrl && params.thumbnailDataUrl.length <= MAX_THUMBNAIL_DATA_URL_LENGTH
      ? params.thumbnailDataUrl
      : null;

  const payload = {
    ownerId: params.uid,
    fileName: truncateString(params.fileName, MAX_FILE_NAME_LENGTH),
    mimeType: params.mimeType,
    fileSizeBytes: Math.min(8_388_608, Math.max(1, params.fileSizeBytes)),
    thumbnailDataUrl: safeThumb,
    category: reader.category as SupportedCategory,
    issuer: reader.issuer,
    referenceNumbers: reader.referenceNumbers.slice(0, MAX_ARRAY_ITEMS),
    amounts: reader.amounts.slice(0, MAX_ARRAY_ITEMS),
    dates: reader.dates.slice(0, MAX_ARRAY_ITEMS),
    contactDetails: reader.contactDetails,
    replyRequired: reader.replyRequired,
    missingOrUnclearFields: reader.missingOrUnclearFields.slice(0, MAX_ARRAY_ITEMS),
    consequencesStated: reader.consequencesStated.slice(0, MAX_ARRAY_ITEMS),
    urduHeadline: truncateString(explainer.urduHeadline, MAX_SHORT_TEXT_LENGTH),
    urduExplanation: truncateString(explainer.urduExplanation, MAX_LONG_TEXT_LENGTH),
    englishHeadline: truncateString(explainer.englishHeadline, MAX_SHORT_TEXT_LENGTH),
    englishExplanation: truncateString(explainer.englishExplanation, MAX_LONG_TEXT_LENGTH),
    uncertaintyNoteUrdu: explainer.uncertaintyNoteUrdu
      ? truncateString(explainer.uncertaintyNoteUrdu, 1000)
      : null,
    uncertaintyNoteEnglish: explainer.uncertaintyNoteEnglish
      ? truncateString(explainer.uncertaintyNoteEnglish, 1000)
      : null,
    ttsScriptUrdu: truncateString(explainer.ttsScriptUrdu, MAX_LONG_TEXT_LENGTH),
    explicitSteps: planner.explicitSteps.slice(0, MAX_ARRAY_ITEMS),
    suggestedSteps: planner.suggestedSteps.slice(0, MAX_ARRAY_ITEMS),
    itemsToBring: planner.itemsToBring.slice(0, MAX_ARRAY_ITEMS),
    urduReplyDraft: drafter ?? null,
    agentTrace: trace.slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await profileUpserter.waitForPending(params.uid);
    await setDoc(doc(db, 'users', params.uid, 'documents', docId), payload);
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDocumentReplyDraft(
  uid: string,
  docId: string,
  drafter: DrafterOutput
): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'documents', docId), {
      urduReplyDraft: drafter,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateDocumentChecklist(
  uid: string,
  docId: string,
  explicitSteps: ChecklistStep[],
  suggestedSteps: ChecklistStep[]
): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'documents', docId), {
      explicitSteps: explicitSteps.slice(0, MAX_ARRAY_ITEMS),
      suggestedSteps: suggestedSteps.slice(0, MAX_ARRAY_ITEMS),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDocumentAndDeadlines(uid: string, docId: string): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    const deadlinesQuery = query(
      collection(db, 'users', uid, 'deadlines'),
      where('ownerId', '==', uid)
    );
    const linkedSnap = await getDocs(deadlinesQuery);
    const batch = writeBatch(db);
    linkedSnap.forEach((d) => {
      if ((d.data() as { documentId?: string }).documentId === docId) {
        batch.delete(d.ref);
      }
    });
    batch.delete(doc(db, 'users', uid, 'documents', docId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveConfirmedDeadline(params: {
  uid: string;
  documentId: string;
  documentCategory: SupportedCategory;
  issuerName: string;
  titleUrdu: string;
  titleEnglish: string;
  dueDateIso: string;
  rawDateText: string;
  amountPkr: number | null;
  browserNotifyEnabled: boolean;
  leadDays: number;
}): Promise<string> {
  const dedupeKey = `${params.uid}:${params.documentId}:${params.dueDateIso}`;
  const existingFlight = inFlightDeadlineSaves.get(dedupeKey);
  if (existingFlight) {
    return existingFlight;
  }

  const runSave = async (): Promise<string> => {
    const path = `users/${params.uid}/deadlines`;
    try {
      const existingSnap = await getDocs(
        query(collection(db, 'users', params.uid, 'deadlines'), where('ownerId', '==', params.uid))
      );
      const duplicate = existingSnap.docs.find((snap) => {
        const data = snap.data() as { documentId?: string; dueDateIso?: string };
        return data.documentId === params.documentId && data.dueDateIso === params.dueDateIso;
      });
      if (duplicate) {
        return duplicate.id;
      }

      const deadlineId = generateSafeId('dl');
      await setDoc(doc(db, 'users', params.uid, 'deadlines', deadlineId), {
        ownerId: params.uid,
        documentId: params.documentId,
        documentCategory: params.documentCategory,
        issuerName: truncateString(params.issuerName || 'Official Notice', 300),
        titleUrdu: truncateString(params.titleUrdu, 500),
        titleEnglish: truncateString(params.titleEnglish, 500),
        dueDateIso: params.dueDateIso,
        rawDateText: truncateString(params.rawDateText || params.dueDateIso, 200),
        amountPkr:
          typeof params.amountPkr === 'number' && params.amountPkr >= 0 ? params.amountPkr : null,
        status: 'pending',
        browserNotifyEnabled: Boolean(params.browserNotifyEnabled),
        leadDays: Math.max(0, Math.min(30, Math.round(params.leadDays))),
        calendarEventId: null,
        calendarEventLink: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return deadlineId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const promise = runSave().finally(() => {
    inFlightDeadlineSaves.delete(dedupeKey);
  });
  inFlightDeadlineSaves.set(dedupeKey, promise);
  return promise;
}

export async function markDeadlineCompleted(uid: string, deadlineId: string): Promise<void> {
  const path = `users/${uid}/deadlines/${deadlineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'deadlines', deadlineId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateDeadlineNotifications(
  uid: string,
  deadlineId: string,
  browserNotifyEnabled: boolean,
  leadDays: number
): Promise<void> {
  const path = `users/${uid}/deadlines/${deadlineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'deadlines', deadlineId), {
      browserNotifyEnabled,
      leadDays: Math.max(0, Math.min(30, Math.round(leadDays))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateDeadlineCalendarSync(
  uid: string,
  deadlineId: string,
  calendarEventId: string,
  calendarEventLink: string
): Promise<void> {
  const path = `users/${uid}/deadlines/${deadlineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'deadlines', deadlineId), {
      calendarEventId: truncateString(calendarEventId, 300),
      calendarEventLink: truncateString(calendarEventLink, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDeadline(uid: string, deadlineId: string): Promise<void> {
  const path = `users/${uid}/deadlines/${deadlineId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'deadlines', deadlineId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
