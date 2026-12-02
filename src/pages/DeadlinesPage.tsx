import { useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppLanguage,
  DeadlineReminderRecord,
  ProcessedDocumentRecord,
} from '../../shared/types.ts';
import { isValidSafeHttpsUrl, sortDeadlinesByDate } from '../../shared/validation.ts';
import { CATEGORY_LABELS, t } from '../i18n/translations.ts';
import {
  deleteDeadline,
  markDeadlineCompleted,
  updateDeadlineCalendarSync,
  updateDeadlineNotifications,
} from '../firebase/firestoreService.ts';
import {
  formatDeadlineCountdown,
  getBrowserNotificationState,
  requestBrowserNotificationPermission,
  sendImmediateNotification,
} from '../services/browserNotifications.ts';
import { formatCalendarSyncError, syncDeadlineToGoogleCalendar } from '../services/googleCalendar.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';

interface DeadlinesPageProps {
  lang: AppLanguage;
  user: User;
  deadlines: DeadlineReminderRecord[];
  documents: ProcessedDocumentRecord[];
  loading: boolean;
  onOpenDocument: (doc: ProcessedDocumentRecord) => void;
}

export function DeadlinesPage({
  lang,
  user,
  deadlines,
  documents,
  loading,
  onOpenDocument,
}: DeadlinesPageProps) {
  const copy = t(lang);
  const [notifState, setNotifState] = useState(getBrowserNotificationState());
  const [calendarTarget, setCalendarTarget] = useState<DeadlineReminderRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeadlineReminderRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const sorted = sortDeadlinesByDate(deadlines);

  const handleTestNotification = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotifState(perm);
    if (perm !== 'granted') {
      setFeedback({
        type: 'err',
        msg:
          lang === 'ur'
            ? 'براؤزر الرٹس کے لیے براہ کرم نوٹیفکیشن کی اجازت دیں۔'
            : 'Please allow browser notifications to receive deadline alerts.',
      });
      return;
    }

    const ok = sendImmediateNotification(
      lang === 'ur' ? 'سمجھ یاددہانی ٹیسٹ' : 'Samajh Deadline Alert Test',
      lang === 'ur'
        ? 'آپ کی آخری تاریخوں کے براؤزر الرٹس فعال ہیں۔'
        : 'Browser deadline alerts are active on this device.'
    );
    setFeedback({
      type: ok ? 'ok' : 'err',
      msg: ok
        ? lang === 'ur'
          ? 'ٹیسٹ الرٹ بھیج دیا گیا۔'
          : 'Test browser notification sent.'
        : 'Browser blocked notification display.',
    });
  };

  const handleMarkCompleted = async (dl: DeadlineReminderRecord) => {
    setBusyId(dl.id);
    setFeedback(null);
    try {
      await markDeadlineCompleted(user.uid, dl.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Could not update deadline.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBrowser = async (dl: DeadlineReminderRecord) => {
    setBusyId(dl.id);
    setFeedback(null);
    try {
      const next = !dl.browserNotifyEnabled;
      if (next) {
        const perm = await requestBrowserNotificationPermission();
        setNotifState(perm);
        if (perm !== 'granted') {
          setFeedback({
            type: 'err',
            msg:
              lang === 'ur'
                ? 'براؤزر نوٹیفکیشن کی اجازت دستیاب نہیں ہے۔'
                : 'Browser notification permission is not granted.',
          });
          return;
        }
      }
      await updateDeadlineNotifications(user.uid, dl.id, next, dl.leadDays);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to update alert preference.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCalendarSync = async () => {
    if (!calendarTarget) return;
    setBusyId(calendarTarget.id);
    setFeedback(null);
    try {
      const res = await syncDeadlineToGoogleCalendar({ deadline: calendarTarget });
      await updateDeadlineCalendarSync(user.uid, calendarTarget.id, res.eventId, res.htmlLink);
      setCalendarTarget(null);
      setFeedback({
        type: 'ok',
        msg:
          lang === 'ur'
            ? 'آخری تاریخ Google Calendar میں محفوظ ہو گئی۔'
            : 'Synced successfully to Google Calendar.',
      });
    } catch (err) {
      setCalendarTarget(null);
      setFeedback({
        type: 'err',
        msg: formatCalendarSyncError(err, lang),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setFeedback(null);
    try {
      await deleteDeadline(user.uid, deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to delete reminder.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111C17]">{copy.upcomingDeadlines}</h1>
          <p className="text-base text-[#475569]">
            {lang === 'ur'
              ? 'صرف آپ کی تصدیق شدہ آخری تاریخیں یہاں محفوظ ہیں۔'
              : 'Only deadlines you confirmed are saved here.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleTestNotification}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl border border-[#0F6248] bg-white text-[#0F6248] font-semibold hover:bg-[#F0F7F4] whitespace-nowrap"
        >
          <BellRing className="w-4 h-4" aria-hidden="true" />
          <span>
            {notifState === 'granted' ? copy.testNotification : copy.enableBrowserAlerts}
          </span>
        </button>
      </div>

      {feedback && (
        <p
          className={`text-sm font-medium rounded-xl p-3 border ${
            feedback.type === 'ok'
              ? 'bg-[#F0F7F4] border-[#C6DFD4] text-[#0F4D39]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {feedback.msg}
        </p>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#DCE5E0] animate-pulse" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-10 text-center">
          <p className="text-lg text-[#475569]">{copy.noDeadlinesYet}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {sorted.map((dl) => {
            const linkedDoc = documents.find((d) => d.id === dl.documentId);
            const countdown = formatDeadlineCountdown(dl.dueDateIso, lang);
            const isCompleted = dl.status === 'completed';

            return (
              <article
                key={dl.id}
                className={`border rounded-2xl p-5 sm:p-6 space-y-4 ${
                  isCompleted
                    ? 'bg-[#F8FAF9] border-[#E2E8E5] opacity-85'
                    : 'bg-white border-[#DCE5E0]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-[#475569]">
                      <span className="font-bold text-[#0F6248]">
                        {CATEGORY_LABELS[dl.documentCategory][lang]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{dl.issuerName}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-bold ${
                          isCompleted
                            ? 'text-[#15803D]'
                            : countdown.urgency === 'overdue'
                            ? 'text-[#B91C1C]'
                            : countdown.urgency === 'soon'
                            ? 'text-[#B45309]'
                            : 'text-[#0F6248]'
                        }`}
                      >
                        {isCompleted ? copy.completedBadge : countdown.text}
                      </span>
                    </div>

                    <h2 className="text-xl font-bold text-[#111C17]">
                      {lang === 'ur' ? dl.titleUrdu : dl.titleEnglish}
                    </h2>

                    <div className="flex flex-wrap items-center gap-3 text-base font-mono-tabular text-[#1E2E26]" dir="ltr">
                      <span>{dl.dueDateIso}</span>
                      {typeof dl.amountPkr === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold">PKR {dl.amountPkr.toLocaleString('en-PK')}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {!isCompleted && (
                    <button
                      type="button"
                      disabled={busyId === dl.id}
                      onClick={() => handleMarkCompleted(dl)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>{copy.markCompleted}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#EDF2EF]">
                  {linkedDoc && (
                    <button
                      type="button"
                      onClick={() => onOpenDocument(linkedDoc)}
                      className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#1E2E26] hover:bg-[#F3F7F4]"
                    >
                      {lang === 'ur' ? 'متعلقہ دستاویز کھولیں' : 'Open Document'}
                    </button>
                  )}

                  {!isCompleted && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === dl.id}
                        onClick={() => handleToggleBrowser(dl)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#1E2E26] hover:bg-[#F3F7F4]"
                      >
                        <Bell className="w-4 h-4 text-[#0F6248]" aria-hidden="true" />
                        <span>
                          {dl.browserNotifyEnabled
                            ? copy.browserAlertsActive
                            : copy.enableBrowserAlerts}
                        </span>
                      </button>

                      {(dl.calendarEventLink && isValidSafeHttpsUrl(dl.calendarEventLink)) ||
                      dl.calendarEventId ? (
                        dl.calendarEventLink && isValidSafeHttpsUrl(dl.calendarEventLink) ? (
                          <a
                            href={dl.calendarEventLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-xl border border-[#C6DFD4] bg-[#F0F7F4] text-sm font-semibold text-[#0F6248]"
                          >
                            <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                            <span>{copy.syncedToCalendar}</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-xl border border-[#C6DFD4] bg-[#F0F7F4] text-sm font-semibold text-[#0F6248]">
                            <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                            <span>{copy.syncedToCalendar}</span>
                          </span>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === dl.id}
                          onClick={() => setCalendarTarget(dl)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-xl border border-[#0F6248] bg-white text-sm font-semibold text-[#0F6248] hover:bg-[#F0F7F4] disabled:opacity-60"
                        >
                          <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                          <span>{copy.syncGoogleCalendar}</span>
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(dl)}
                    aria-label={`${copy.deleteDocument}: ${dl.titleEnglish}`}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] ms-auto"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{lang === 'ur' ? 'حذف' : 'Delete'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(calendarTarget)}
        lang={lang}
        title={copy.confirmCalendarTitle}
        body={copy.confirmCalendarBody}
        details={
          calendarTarget ? `${calendarTarget.titleEnglish} — ${calendarTarget.dueDateIso}` : undefined
        }
        isLoading={Boolean(calendarTarget && busyId === calendarTarget.id)}
        onConfirm={handleConfirmCalendarSync}
        onCancel={() => setCalendarTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'ur' ? 'یاددہانی حذف کریں؟' : 'Delete this deadline reminder?'}
        body={
          lang === 'ur'
            ? 'یہ یاددہانی آپ کی فہرست سے حذف ہو جائے گی۔'
            : 'This reminder will be permanently removed from your list.'
        }
        destructive
        isLoading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
