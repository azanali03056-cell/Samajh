import { ArrowLeft, ArrowRight, BellRing, CalendarClock, FileText, Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppLanguage,
  DeadlineReminderRecord,
  ProcessedDocumentRecord,
} from '../../shared/types.ts';
import { sortDeadlinesByDate } from '../../shared/validation.ts';
import { CATEGORY_LABELS, t } from '../i18n/translations.ts';
import { formatDeadlineCountdown, getDueAlertDeadlines } from '../services/browserNotifications.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface DashboardPageProps {
  lang: AppLanguage;
  user: User;
  documents: ProcessedDocumentRecord[];
  deadlines: DeadlineReminderRecord[];
  loadingData: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenDocument: (doc: ProcessedDocumentRecord) => void;
}

export function DashboardPage({
  lang,
  user,
  documents,
  deadlines,
  loadingData,
  onNavigate,
  onOpenDocument,
}: DashboardPageProps) {
  const copy = t(lang);
  const ArrowIcon = lang === 'ur' ? ArrowLeft : ArrowRight;

  const sortedDeadlines = sortDeadlinesByDate(deadlines).filter((d) => d.status === 'pending');
  const dueAlerts = getDueAlertDeadlines(sortedDeadlines);
  const recentDocs = documents.slice(0, 4);
  const upcomingDeadlines = sortedDeadlines.slice(0, 4);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Welcome & Primary Upload Action */}
      <section className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111C17]">
            {copy.dashboardWelcome}, {user.displayName || user.email}
          </h1>
          <p className="text-lg text-[#3E4F46]">{copy.dashboardSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="inline-flex items-center justify-center gap-3 min-h-[54px] px-7 py-3.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-lg font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{copy.primaryCta}</span>
        </button>
      </section>

      {/* Active Due Alerts Banner */}
      {dueAlerts.length > 0 && (
        <section
          aria-label="Urgent Deadline Alerts"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-[#991B1B]">
            <BellRing className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold">
                {lang === 'ur'
                  ? `توجہ: ${dueAlerts.length} آخری تاریخ قریب ہے یا گزر چکی ہے`
                  : `Attention: ${dueAlerts.length} deadline(s) approaching or due`}
              </h2>
              <p className="text-sm text-[#7F1D1D]">
                {dueAlerts.map((d) => `${d.issuerName} (${d.dueDateIso})`).join(' · ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('deadlines')}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold whitespace-nowrap"
          >
            {copy.viewAllDeadlines}
          </button>
        </section>
      )}

      {/* Two-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Documents */}
        <section className="lg:col-span-7 bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EF] pb-3">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-[#0F6248]" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#111C17]">{copy.recentDocuments}</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F6248] hover:underline whitespace-nowrap"
            >
              <span>{copy.viewAllDocuments}</span>
              <ArrowIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {loadingData ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-[#F3F7F4] animate-pulse" />
              ))}
            </div>
          ) : recentDocs.length === 0 ? (
            <div className="py-8 text-center space-y-4">
              <p className="text-base text-[#475569]">{copy.noDocumentsYet}</p>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="min-h-[44px] px-5 py-2 rounded-xl border border-[#0F6248] text-[#0F6248] font-semibold hover:bg-[#F0F7F4]"
              >
                {copy.navUpload}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EDF2EF]">
              {recentDocs.map((doc) => (
                <div key={doc.id} className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                      <span className="font-bold text-[#0F6248]">
                        {CATEGORY_LABELS[doc.category][lang]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.issuer.value || doc.fileName}</span>
                    </div>
                    <p className="text-base font-bold text-[#111C17] line-clamp-2">
                      {lang === 'ur' ? doc.urduHeadline : doc.englishHeadline}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#1E2E26] hover:bg-[#F3F7F4] whitespace-nowrap shrink-0"
                  >
                    {lang === 'ur' ? 'تفصیل دیکھیں' : 'Open'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Upcoming Deadlines */}
        <section className="lg:col-span-5 bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EF] pb-3">
            <div className="flex items-center gap-2.5">
              <CalendarClock className="w-5 h-5 text-[#0F6248]" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#111C17]">{copy.upcomingDeadlines}</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deadlines')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F6248] hover:underline whitespace-nowrap"
            >
              <span>{copy.viewAllDeadlines}</span>
              <ArrowIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {loadingData ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-[#F3F7F4] animate-pulse" />
              ))}
            </div>
          ) : upcomingDeadlines.length === 0 ? (
            <p className="py-6 text-center text-base text-[#475569]">{copy.noDeadlinesYet}</p>
          ) : (
            <div className="divide-y divide-[#EDF2EF]">
              {upcomingDeadlines.map((dl) => {
                const status = formatDeadlineCountdown(dl.dueDateIso, lang);
                return (
                  <div key={dl.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-base font-bold text-[#111C17] truncate">
                        {lang === 'ur' ? dl.titleUrdu : dl.titleEnglish}
                      </p>
                      <span
                        className={`text-xs font-bold whitespace-nowrap ${
                          status.urgency === 'overdue'
                            ? 'text-[#B91C1C]'
                            : status.urgency === 'soon'
                            ? 'text-[#B45309]'
                            : 'text-[#0F6248]'
                        }`}
                      >
                        {status.text}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-[#475569] font-mono-tabular" dir="ltr">
                      <span>{dl.dueDateIso}</span>
                      {typeof dl.amountPkr === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>PKR {dl.amountPkr.toLocaleString('en-PK')}</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
