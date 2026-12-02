import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDeadlineToGoogleCalendarWithDeps, type CalendarSyncDeps } from './googleCalendar.ts';

function sampleDeadline(overrides: Partial<Parameters<typeof syncDeadlineToGoogleCalendarWithDeps>[0]['deadline']> = {}) {
  return {
    id: 'dl_test_123',
    titleUrdu: 'ٹریفک چالان کی آخری تاریخ',
    titleEnglish: 'Traffic Challan Due Date',
    issuerName: 'Islamabad Traffic Police',
    dueDateIso: '2026-12-20',
    amountPkr: 2000,
    leadDays: 3,
    calendarEventId: null,
    calendarEventLink: null,
    ...overrides,
  };
}

test('syncDeadlineToGoogleCalendarWithDeps short-circuits when calendarEventId already exists', async () => {
  let fetchCalled = false;
  const deps: CalendarSyncDeps = {
    getToken: async () => 'tok',
    clearToken: () => {},
    fetchImpl: async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    },
  };

  const res = await syncDeadlineToGoogleCalendarWithDeps(
    {
      deadline: sampleDeadline({
        calendarEventId: 'evt_existing',
        calendarEventLink: 'https://calendar.google.com/event?eid=1',
      }),
    },
    deps
  );

  assert.equal(fetchCalled, false);
  assert.equal(res.eventId, 'evt_existing');
  assert.equal(res.htmlLink, 'https://calendar.google.com/event?eid=1');
});

test('syncDeadlineToGoogleCalendarWithDeps reuses existing event with matching samajhDeadlineId instead of creating duplicate', async () => {
  let postCalled = false;
  const deps: CalendarSyncDeps = {
    getToken: async () => 'tok',
    clearToken: () => {},
    fetchImpl: async (_url, init) => {
      if (init?.method === 'POST') {
        postCalled = true;
      }
      return new Response(
        JSON.stringify({
          items: [
            { id: 'evt_found', htmlLink: 'https://calendar.google.com/event?eid=found', status: 'confirmed' },
          ],
        }),
        { status: 200 }
      );
    },
  };

  const res = await syncDeadlineToGoogleCalendarWithDeps({ deadline: sampleDeadline() }, deps);
  assert.equal(postCalled, false);
  assert.equal(res.eventId, 'evt_found');
});

test('syncDeadlineToGoogleCalendarWithDeps deduplicates concurrent in-flight syncs and creates one event', async () => {
  let postCalls = 0;
  const deps: CalendarSyncDeps = {
    getToken: async () => 'tok',
    clearToken: () => {},
    fetchImpl: async (_url, init) => {
      if (init?.method === 'GET') {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      postCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return new Response(
        JSON.stringify({ id: 'evt_created', htmlLink: 'https://calendar.google.com/event?eid=new' }),
        { status: 200 }
      );
    },
  };

  const dl = sampleDeadline({ id: 'dl_concurrent_1' });
  const [r1, r2] = await Promise.all([
    syncDeadlineToGoogleCalendarWithDeps({ deadline: dl }, deps),
    syncDeadlineToGoogleCalendarWithDeps({ deadline: dl }, deps),
  ]);

  assert.equal(postCalls, 1);
  assert.equal(r1.eventId, 'evt_created');
  assert.equal(r2.eventId, 'evt_created');
});
