import { useState } from 'react';
import { Bell, BellRing, CalendarCheck, CalendarPlus, Check, ExternalLink } from 'lucide-react';
import type {
  AppLanguage,
  DeadlineReminderRecord,
  ExtractedDate,
  SupportedCategory,
} from '../../shared/types.ts';
import { isValidIsoDate, isValidSafeHttpsUrl } from '../../shared/validation.ts';
import { t } from '../i18n/translations.ts';
import {
  saveConfirmedDeadline,
  updateDeadlineCalendarSync,
  updateDeadlineNotifications,
} from '../firebase/firestoreService.ts';
import {
  getBrowserNotificationState,
  requestBrowserNotificationPermission,
  sendImmediateNotification,
} from '../services/browserNotifications.ts';
import { formatCalendarSyncError, syncDeadlineToGoogleCalendar } from '../services/googleCalendar.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface RemindersModuleProps {
  lang: AppLanguage;
  uid: string | null;
  documentId: string;
  documentCategory: SupportedCategory;
  issuerName: string;
  dates: ExtractedDate[];
  primaryAmountPkr: number | null;
  savedDeadlines: DeadlineReminderRecord[];
  readOnlyPreview?: boolean;
}

export function RemindersModule({
  lang,
  uid,
  documentId,
  documentCategory,
  issuerName,
  dates,
  primaryAmountPkr,
  savedDeadlines,
  readOnlyPreview = false,
}: RemindersModuleProps) {
  const copy = t(lang);
  const [leadDaysByIndex, setLeadDaysByIndex] = useState<Record<number, number>>({});
  const [browserAlertByIndex, setBrowserAlertByIndex] = useState<Record<number, boolean>>({});
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [calendarConfirmDeadline, setCalendarConfirmDeadline] =
    useState<DeadlineReminderRecord | null>(null);
  const [syncingCalendar, setSyncingCalendar] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [notifPermission, setNotifPermission] = useState(getBrowserNotificationState());

  const validDates = dates.filter((d) => isValidIsoDate(d.isoDate));
  const docDeadlines = savedDeadlines.filter((dl) => dl.documentId === documentId);

  const handleSaveDeadline = async (dateItem: ExtractedDate, idx: number) => {
    if (readOnlyPreview || !uid) {
      setFeedback({
        type: 'err',
        msg:
          lang === 'ur'
            ? 'یاددہانی محفوظ کرنے کے لیے پہلے Google سے سائن ان کریں۔'
            : 'Please sign in with Google to save deadline reminders.',
      });
      return;
    }

    if (!isValidIsoDate(dateItem.isoDate)) return;

    const wantBrowser = browserAlertByIndex[idx] ?? true;
    const leadDays = leadDaysByIndex[idx] ?? 3;

    setSavingIdx(idx);
    setFeedback(null);
    try {
      let enabledBrowser = false;
      if (wantBrowser) {
        const perm = await requestBrowserNotificationPermission();
        setNotifPermission(perm);
        enabledBrowser = perm === 'granted';
      }

      await saveConfirmedDeadline({
        uid,
        documentId,
        documentCategory,
        issuerName,
        titleUrdu: `${issuerName}: ${dateItem.label}`,
        titleEnglish: `${issuerName} — ${dateItem.label}`,
        dueDateIso: dateItem.isoDate,
        rawDateText: dateItem.rawText,
        amountPkr: primaryAmountPkr,
        browserNotifyEnabled: enabledBrowser,
        leadDays,
      });

      if (enabledBrowser) {
        sendImmediateNotification(
          lang === 'ur' ? 'سمجھ یاددہانی محفوظ ہو گئی' : 'Samajh Reminder Saved',
          `${issuerName} (${dateItem.isoDate})`
        );
      }

      setFeedback({
        type: 'ok',
        msg:
          lang === 'ur'
            ? 'آخری تاریخ آپ کی فہرست میں محفوظ ہو گئی ہے۔'
            : 'Deadline reminder saved to your account.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to save reminder.',
      });
    } finally {
      setSavingIdx(null);
    }
  };

  const handleToggleBrowserNotification = async (dl: DeadlineReminderRecord) => {
    if (!uid) return;
    setFeedback(null);
    try {
      let nextEnabled = !dl.browserNotifyEnabled;
      if (nextEnabled) {
        const perm = await requestBrowserNotificationPermission();
        setNotifPermission(perm);
        if (perm !== 'granted') {
          setFeedback({
            type: 'err',
            msg:
              lang === 'ur'
                ? 'براؤزر میں نوٹیفکیشن کی اجازت بند ہے۔ براہ کرم براؤزر سیٹنگ سے اجازت دیں۔'
                : 'Browser notifications are blocked or unsupported in this browser window.',
          });
          return;
        }
      }
      await updateDeadlineNotifications(uid, dl.id, nextEnabled, dl.leadDays);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Could not update notification settings.',
      });
    }
  };

  const handleConfirmCalendarSync = async () => {
    if (!uid || !calendarConfirmDeadline) return;
    setSyncingCalendar(true);
    setFeedback(null);
    try {
      const synced = await syncDeadlineToGoogleCalendar({ deadline: calendarConfirmDeadline });
      await updateDeadlineCalendarSync(
        uid,
        calendarConfirmDeadline.id,
        synced.eventId,
        synced.htmlLink
      );
      setFeedback({
        type: 'ok',
        msg:
          lang === 'ur'
            ? 'یہ آخری تاریخ آپ کے Google Calendar میں شامل کر دی گئی ہے۔'
            : 'Deadline synced to your Google Calendar with alerts.',
      });
      setCalendarConfirmDeadline(null);
    } catch (err) {
      setCalendarConfirmDeadline(null);
      setFeedback({
        type: 'err',
        msg: formatCalendarSyncError(err, lang),
      });
    } finally {
      setSyncingCalendar(false);
    }
  };

  return (
    <section
      aria-label={copy.remindersTitle}
      className="bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EF] pb-3">
        <div className="flex items-center gap-2.5">
          <BellRing className="w-6 h-6 text-[#0F6248] shrink-0" aria-hidden="true" />
          <h3 className="text-xl font-bold text-[#111C17]">{copy.remindersTitle}</h3>
        </div>
        <span className="text-sm text-[#475569]">
          {notifPermission === 'granted'
            ? copy.browserAlertsActive
            : lang === 'ur'
            ? 'براؤزر یا کیلنڈر الرٹ منتخب کریں'
            : 'Browser or Calendar Alerts'}
        </span>
      </div>

      {validDates.length === 0 ? (
        <p className="text-base text-[#475569]">
          {lang === 'ur'
            ? 'اس دستاویز میں کوئی واضح کیلنڈر تاریخ نہیں ملی۔ غیر واضح تاریخ کے لیے متعلقہ دفتر سے تصدیق کریں۔'
            : 'No unambiguous calendar date was extracted from this document.'}
        </p>
      ) : (
        <div className="space-y-4">
          {validDates.map((d, idx) => {
            const matchingSaved = docDeadlines.find((dl) => dl.dueDateIso === d.isoDate);
            const leadDays = leadDaysByIndex[idx] ?? 3;
            const wantBrowser = browserAlertByIndex[idx] ?? true;

            return (
              <div
                key={`${d.label}_${idx}`}
                className="rounded-xl border border-[#E2E8E5] bg-[#F8FAF9] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-base font-bold text-[#111C17]">{d.label}</p>
                    <p className="text-sm text-[#3E4F46] font-mono-tabular" dir="ltr">
                      {d.isoDate} · {d.rawText}
                    </p>
                  </div>

                  {matchingSaved ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#15803D]">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>{copy.reminderSaved}</span>
                    </span>
                  ) : null}
                </div>

                {!matchingSaved ? (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 text-sm font-medium text-[#1E2E26]">
                      <input
                        type="checkbox"
                        checked={wantBrowser}
                        onChange={(e) =>
                          setBrowserAlertByIndex((prev) => ({
                            ...prev,
                            [idx]: e.target.checked,
                          }))
                        }
                        className="w-5 h-5 accent-[#0F6248] rounded"
                      />
                      <span>{copy.enableBrowserAlerts}</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-sm text-[#3E4F46]">
                      <span>{lang === 'ur' ? 'کتنے دن پہلے یاد دلائیں:' : 'Alert before:'}</span>
                      <select
                        value={leadDays}
                        onChange={(e) =>
                          setLeadDaysByIndex((prev) => ({
                            ...prev,
                            [idx]: Number(e.target.value),
                          }))
                        }
                        className="min-h-[38px] px-3 py-1 rounded-lg border border-[#CBD5E1] bg-white text-[#111C17] font-semibold"
                      >
                        <option value={1}>{lang === 'ur' ? '1 دن پہلے' : '1 day before'}</option>
                        <option value={3}>{lang === 'ur' ? '3 دن پہلے' : '3 days before'}</option>
                        <option value={7}>{lang === 'ur' ? '7 دن پہلے' : '7 days before'}</option>
                      </select>
                    </label>

                    <button
                      type="button"
                      onClick={() => handleSaveDeadline(d, idx)}
                      disabled={savingIdx === idx}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{savingIdx === idx ? '...' : copy.saveReminder}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleBrowserNotification(matchingSaved)}
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#1E2E26] hover:bg-[#F3F7F4] whitespace-nowrap"
                    >
                      <Bell className="w-4 h-4 text-[#0F6248]" aria-hidden="true" />
                      <span>
                        {matchingSaved.browserNotifyEnabled
                          ? copy.browserAlertsActive
                          : copy.enableBrowserAlerts}
                      </span>
                    </button>

                    {(matchingSaved.calendarEventLink &&
                    isValidSafeHttpsUrl(matchingSaved.calendarEventLink)) ||
                    matchingSaved.calendarEventId ? (
                      matchingSaved.calendarEventLink &&
                      isValidSafeHttpsUrl(matchingSaved.calendarEventLink) ? (
                        <a
                          href={matchingSaved.calendarEventLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#C6DFD4] bg-[#F0F7F4] text-sm font-semibold text-[#0F6248] hover:bg-[#E2EFE8] whitespace-nowrap"
                        >
                          <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                          <span>{copy.syncedToCalendar}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#C6DFD4] bg-[#F0F7F4] text-sm font-semibold text-[#0F6248] whitespace-nowrap">
                          <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                          <span>{copy.syncedToCalendar}</span>
                        </span>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={syncingCalendar}
                        onClick={() => setCalendarConfirmDeadline(matchingSaved)}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#0F6248] bg-white text-sm font-semibold text-[#0F6248] hover:bg-[#F0F7F4] whitespace-nowrap disabled:opacity-60"
                      >
                        <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                        <span>{copy.syncGoogleCalendar}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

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

      <ConfirmModal
        open={Boolean(calendarConfirmDeadline)}
        lang={lang}
        title={copy.confirmCalendarTitle}
        body={copy.confirmCalendarBody}
        details={
          calendarConfirmDeadline
            ? `${calendarConfirmDeadline.titleEnglish} — ${calendarConfirmDeadline.dueDateIso}`
            : undefined
        }
        isLoading={syncingCalendar}
        onConfirm={handleConfirmCalendarSync}
        onCancel={() => setCalendarConfirmDeadline(null)}
      />
    </section>
  );
}
