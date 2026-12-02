import type { AppLanguage, DeadlineReminderRecord } from '../../shared/types.ts';
import { getDaysUntilDeadline, shouldTriggerBrowserAlert } from '../../shared/validation.ts';

export type BrowserNotificationState = 'supported' | 'granted' | 'denied' | 'unsupported';

export function getBrowserNotificationState(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'supported';
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') return 'granted';
  if (perm === 'denied') return 'denied';
  return 'supported';
}

export function sendImmediateNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      tag: `samajh_${Date.now()}`,
    });
    return true;
  } catch {
    return false;
  }
}

export function getDueAlertDeadlines(
  deadlines: DeadlineReminderRecord[],
  now: Date = new Date()
): DeadlineReminderRecord[] {
  return deadlines.filter((d) => shouldTriggerBrowserAlert(d, now));
}

export function formatDeadlineCountdown(
  dueDateIso: string,
  lang: AppLanguage,
  now: Date = new Date()
): { text: string; urgency: 'overdue' | 'soon' | 'normal' } {
  const days = getDaysUntilDeadline(dueDateIso, now);
  if (days === null) {
    return { text: dueDateIso, urgency: 'normal' };
  }
  if (days < 0) {
    return {
      text: lang === 'ur' ? `${Math.abs(days)} دن گزر چکے ہیں` : `${Math.abs(days)} day(s) overdue`,
      urgency: 'overdue',
    };
  }
  if (days === 0) {
    return {
      text: lang === 'ur' ? 'آج آخری تاریخ ہے' : 'Due today',
      urgency: 'overdue',
    };
  }
  if (days <= 3) {
    return {
      text: lang === 'ur' ? `${days} دن باقی ہیں` : `${days} day(s) left`,
      urgency: 'soon',
    };
  }
  return {
    text: lang === 'ur' ? `${days} دن باقی ہیں` : `${days} days left`,
    urgency: 'normal',
  };
}
