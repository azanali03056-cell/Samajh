import { clearCalendarAccessToken, requestCalendarAccessToken } from '../firebase/client.ts';
import type { DeadlineReminderRecord } from '../../shared/types.ts';
import { isValidIsoDate, isValidSafeHttpsUrl } from '../../shared/validation.ts';

export interface CalendarSyncResult {
  eventId: string;
  htmlLink: string;
}

export interface CalendarSyncDeps {
  getToken: () => Promise<string>;
  clearToken: () => void;
  fetchImpl: typeof fetch;
}

const inFlightCalendarSyncs = new Map<string, Promise<CalendarSyncResult>>();

function addOneDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

const defaultDeps: CalendarSyncDeps = {
  getToken: requestCalendarAccessToken,
  clearToken: clearCalendarAccessToken,
  fetchImpl: fetch,
};

export async function syncDeadlineToGoogleCalendarWithDeps(
  params: {
    deadline: Pick<
      DeadlineReminderRecord,
      | 'id'
      | 'titleUrdu'
      | 'titleEnglish'
      | 'issuerName'
      | 'dueDateIso'
      | 'amountPkr'
      | 'leadDays'
      | 'calendarEventId'
      | 'calendarEventLink'
    >;
  },
  deps: CalendarSyncDeps = defaultDeps
): Promise<CalendarSyncResult> {
  const { deadline } = params;
  if (!isValidIsoDate(deadline.dueDateIso)) {
    throw new Error('A valid YYYY-MM-DD deadline date is required for Google Calendar sync.');
  }

  // Guard 1: Never create a duplicate event if already synced
  if (deadline.calendarEventId) {
    const safeLink =
      deadline.calendarEventLink && isValidSafeHttpsUrl(deadline.calendarEventLink)
        ? deadline.calendarEventLink
        : 'https://calendar.google.com';
    return {
      eventId: deadline.calendarEventId,
      htmlLink: safeLink,
    };
  }

  // Guard 2: Deduplicate concurrent requests for the same deadline
  const existingInFlight = inFlightCalendarSyncs.get(deadline.id);
  if (existingInFlight) {
    return existingInFlight;
  }

  const executeSync = async (): Promise<CalendarSyncResult> => {
    let accessToken = await deps.getToken();

    const authFetch = async (url: string, init: RequestInit): Promise<Response> => {
      let res = await deps.fetchImpl(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (res.status === 401) {
        deps.clearToken();
        accessToken = await deps.getToken();
        res = await deps.fetchImpl(url, {
          ...init,
          headers: {
            ...(init.headers || {}),
            Authorization: `Bearer ${accessToken}`,
          },
        });
      }
      return res;
    };

    // Guard 3: Check if an event with privateExtendedProperty samajhDeadlineId already exists
    const searchUrl = `https://www.googleapis.com/calendar/v3/calendars/primary/events?privateExtendedProperty=${encodeURIComponent(
      `samajhDeadlineId=${deadline.id}`
    )}&maxResults=1`;
    const lookupRes = await authFetch(searchUrl, { method: 'GET' });
    if (lookupRes.ok) {
      const lookupData = (await lookupRes.json()) as {
        items?: Array<{ id?: string; htmlLink?: string; status?: string }>;
      };
      const existingEvent = lookupData.items?.find(
        (ev) => ev.status !== 'cancelled' && Boolean(ev.id) && Boolean(ev.htmlLink)
      );
      if (existingEvent?.id && existingEvent.htmlLink) {
        return {
          eventId: existingEvent.id,
          htmlLink: existingEvent.htmlLink,
        };
      }
    }

    const leadMinutes = Math.max(60, Math.min(30 * 24 * 60, (deadline.leadDays || 1) * 24 * 60));
    const amountLine =
      typeof deadline.amountPkr === 'number'
        ? `Amount: PKR ${deadline.amountPkr.toLocaleString('en-PK')}\n`
        : '';

    const eventBody = {
      summary: `Samajh: ${deadline.titleEnglish} (${deadline.issuerName})`,
      description: `${deadline.titleUrdu}\n\nIssuer: ${deadline.issuerName}\n${amountLine}Added from Samajh Document Action Assistant.`,
      start: {
        date: deadline.dueDateIso,
      },
      end: {
        date: addOneDay(deadline.dueDateIso),
      },
      extendedProperties: {
        private: {
          samajhDeadlineId: deadline.id,
        },
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: leadMinutes },
          { method: 'email', minutes: leadMinutes },
        ],
      },
    };

    const createRes = await authFetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventBody),
      }
    );

    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Google Calendar sync failed (${createRes.status}): ${errText}`);
    }

    const created = (await createRes.json()) as { id?: string; htmlLink?: string };
    if (!created.id || !created.htmlLink) {
      throw new Error('Google Calendar returned an incomplete event response.');
    }

    return {
      eventId: created.id,
      htmlLink: created.htmlLink,
    };
  };

  const promise = executeSync().finally(() => {
    inFlightCalendarSyncs.delete(deadline.id);
  });
  inFlightCalendarSyncs.set(deadline.id, promise);
  return promise;
}

export async function syncDeadlineToGoogleCalendar(params: {
  deadline: Pick<
    DeadlineReminderRecord,
    | 'id'
    | 'titleUrdu'
    | 'titleEnglish'
    | 'issuerName'
    | 'dueDateIso'
    | 'amountPkr'
    | 'leadDays'
    | 'calendarEventId'
    | 'calendarEventLink'
  >;
}): Promise<CalendarSyncResult> {
  return syncDeadlineToGoogleCalendarWithDeps(params, defaultDeps);
}

export function formatCalendarSyncError(err: unknown, lang: 'ur' | 'en'): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('popup-closed-by-user') ||
    msg.includes('cancelled-popup-request') ||
    msg.includes('access_denied')
  ) {
    return lang === 'ur'
      ? 'Google Calendar کی اجازت مکمل نہیں ہوئی۔ آپ کی آخری تاریخ بدستور محفوظ ہے اور براؤزر الرٹس استعمال کیے جا سکتے ہیں۔'
      : 'Google Calendar authorization was not completed. Your deadline remains saved in Samajh and can still use browser alerts.';
  }
  if (msg.includes('popup-blocked')) {
    return lang === 'ur'
      ? 'براؤزر نے پاپ اپ ونڈو روک دی ہے۔ براہ کرم پاپ اپ کی اجازت دے کر دوبارہ کوشش کریں۔'
      : 'Your browser blocked the Google Calendar permission popup. Please allow popups and try again.';
  }
  return lang === 'ur'
    ? 'Google Calendar میں شامل کرنے میں مسئلہ پیش آیا۔ براؤزر الرٹ بدستور دستیاب ہے۔'
    : msg;
}

