import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, ShieldCheck, Volume2 } from 'lucide-react';
import type { AppLanguage } from '../../shared/types.ts';
import { CATEGORY_LABELS, t } from '../i18n/translations.ts';
import { GoogleSignInButton } from '../components/GoogleSignInButton.tsx';
import { SampleDemoFlow } from '../components/SampleDemoFlow.tsx';

interface LandingPageProps {
  lang: AppLanguage;
  isSigningIn: boolean;
  authError: string | null;
  onStartAuth: () => void;
}

export function LandingPage({
  lang,
  isSigningIn,
  authError,
  onStartAuth,
}: LandingPageProps) {
  const copy = t(lang);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [catImgFailed, setCatImgFailed] = useState(false);

  const ArrowIcon = lang === 'ur' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6 bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-10">
            <p className="text-base font-bold text-[#0F6248]">{copy.brandFull}</p>

            <h1
              className={`font-bold text-[#111C17] text-balance ${
                lang === 'ur' ? 'font-urdu-display' : ''
              }`}
              style={{ fontSize: 'clamp(1.9rem, 3.6vw, 3rem)' }}
            >
              {copy.promise}
            </h1>

            <p className="text-lg sm:text-xl text-[#33413B] leading-relaxed max-w-2xl">
              {copy.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onStartAuth}
                disabled={isSigningIn}
                className="inline-flex items-center justify-center gap-3 min-h-[54px] px-7 py-3.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-lg font-bold transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <span>{copy.primaryCta}</span>
                <ArrowIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
              </button>

              <GoogleSignInButton
                lang={lang}
                onClick={onStartAuth}
                disabled={isSigningIn}
              />
            </div>

            {authError && (
              <p
                role="alert"
                className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3"
              >
                {authError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#475569] pt-2 border-t border-[#EDF2EF]">
              <span>{lang === 'ur' ? 'مفت اور نجی' : 'Private Google Account'}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'ur' ? 'آسان اردو آواز' : 'Natural Urdu Audio'}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'ur' ? '4 سرکاری و بینک اقسام' : '4 Official Document Types'}</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_samajh_family_1796133170447.jpg"
                alt={
                  lang === 'ur'
                    ? 'ایک بزرگ پاکستانی شہری صبح کی روشنی میں اطمینان سے اپنا سرکاری کاغذ اور ٹیبلٹ دیکھ رہے ہیں'
                    : 'An elderly Pakistani citizen calmly reviewing an official paper notice beside a tablet'
                }
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-72 lg:h-full object-cover rounded-2xl border border-[#DCE5E0]"
              />
            ) : (
              <div className="w-full h-72 lg:h-full rounded-2xl border border-[#DCE5E0] bg-[#E8F1EC] flex flex-col items-center justify-center p-8 text-center space-y-3">
                <Volume2 className="w-12 h-12 text-[#0F6248]" aria-hidden="true" />
                <p className="text-xl font-bold text-[#111C17]">{copy.promise}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#111C17]">{copy.howItWorksTitle}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {copy.howItWorksSteps.map((step) => (
            <div
              key={step.num}
              className="bg-white border border-[#DCE5E0] rounded-2xl p-6 space-y-3"
            >
              <p className="text-sm font-mono-tabular font-bold text-[#0F6248]">{step.num}.</p>
              <h3 className="text-xl font-bold text-[#111C17] leading-snug">{step.title}</h3>
              <p className="text-base text-[#3E4F46] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Categories */}
      <section id="supported-categories" className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#111C17]">
                {copy.supportedTitle}
              </h2>
              <p className="text-base sm:text-lg text-[#3E4F46] leading-relaxed">
                {copy.supportedSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(Object.keys(CATEGORY_LABELS) as Array<keyof typeof CATEGORY_LABELS>).map((key) => {
                const item = CATEGORY_LABELS[key];
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-[#E2E8E5] bg-[#F8FAF9] p-4 space-y-1.5"
                  >
                    <h3 className="text-lg font-bold text-[#0F6248]">{item[lang]}</h3>
                    <p className="text-sm text-[#3E4F46] leading-relaxed">
                      {lang === 'ur' ? item.descUr : item.descEn}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            {!catImgFailed ? (
              <img
                src="/src/assets/images/category_documents_flatlay_1796133170376.jpg"
                alt={
                  lang === 'ur'
                    ? 'میز پر صاف ستھرے سرکاری اور بینک کاغذات اور عینک'
                    : 'Neatly arranged official paper notices, envelope, pen, and reading glasses'
                }
                referrerPolicy="no-referrer"
                onError={() => setCatImgFailed(true)}
                className="w-full h-72 lg:h-full object-cover rounded-xl border border-[#DCE5E0]"
              />
            ) : (
              <div className="w-full h-72 rounded-xl border border-[#DCE5E0] bg-[#F3F7F4] flex items-center justify-center p-6 text-center">
                <p className="text-lg font-semibold text-[#0F6248]">{copy.supportedTitle}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Interactive Sample Preview */}
      <section id="sample-preview" className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="space-y-2 max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#111C17]">
            {copy.samplePreviewTitle}
          </h2>
          <p className="text-base sm:text-lg text-[#3E4F46]">{copy.samplePreviewSubtitle}</p>
        </div>

        <SampleDemoFlow
          lang={lang}
          isSigningIn={isSigningIn}
          onStartAuth={onStartAuth}
        />
      </section>

      {/* Privacy & Trust */}
      <section id="privacy-trust" className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-[#0F6248] text-white rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 shrink-0" aria-hidden="true" />
            <h2 className="text-2xl sm:text-3xl font-bold">{copy.privacyTitle}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {copy.privacyPoints.map((pt, i) => (
              <div key={i} className="bg-white/10 border border-white/15 rounded-xl p-5 space-y-2">
                <CheckCircle2 className="w-5 h-5 text-[#A7F3D0]" aria-hidden="true" />
                <p className="text-base leading-relaxed text-white/95">{pt}</p>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/15">
            <div className="flex items-center gap-2 text-sm text-white/90">
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'ur'
                  ? 'صرف آپ کا Google اکاؤنٹ آپ کے محفوظ دستاویزات تک رسائی رکھتا ہے۔'
                  : 'Only your authenticated Google account can access your saved documents.'}
              </span>
            </div>

            <button
              type="button"
              onClick={onStartAuth}
              disabled={isSigningIn}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-white text-[#0F6248] font-bold hover:bg-[#F0F7F4] transition-colors whitespace-nowrap"
            >
              {copy.primaryCta}
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 border-t border-[#DCE5E0] flex flex-wrap items-center justify-between gap-4 text-sm text-[#475569]">
        <p>
          {copy.brandFull} · {copy.promise}
        </p>
        <p>
          {lang === 'ur'
            ? 'براہ کرم قانونی یا مالی کارروائی سے پہلے اصل دستاویز کی تصدیق ضرور کریں۔'
            : 'Always verify critical details against your original paper notice.'}
        </p>
      </footer>
    </div>
  );
}
