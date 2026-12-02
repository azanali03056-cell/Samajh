import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppLanguage } from '../../shared/types.ts';
import { t } from '../i18n/translations.ts';

export type AppRoute = 'landing' | 'dashboard' | 'upload' | 'explanation' | 'documents' | 'deadlines';

interface NavbarProps {
  lang: AppLanguage;
  user: User | null;
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onToggleLanguage: () => void;
}

export function Navbar({
  lang,
  user,
  currentRoute,
  onNavigate,
  onSignIn,
  onSignOut,
  onToggleLanguage,
}: NavbarProps) {
  const copy = t(lang);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ label: string; route?: AppRoute; href?: string }> = user
    ? [
        { label: copy.navDashboard, route: 'dashboard' },
        { label: copy.navUpload, route: 'upload' },
        { label: copy.navDocuments, route: 'documents' },
        { label: copy.navDeadlines, route: 'deadlines' },
      ]
    : [
        { label: copy.navHowItWorks, href: '#how-it-works' },
        { label: copy.navCategories, href: '#supported-categories' },
        { label: copy.navPrivacy, href: '#privacy-trust' },
        { label: lang === 'ur' ? 'نمونہ' : 'Sample', href: '#sample-preview' },
      ];

  const handleNavClick = (item: { route?: AppRoute; href?: string }) => {
    setMobileMenuOpen(false);
    if (item.route) {
      onNavigate(item.route);
    } else if (item.href) {
      if (currentRoute !== 'landing') {
        onNavigate('landing');
        setTimeout(() => {
          document.querySelector(item.href!)?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      } else {
        document.querySelector(item.href)?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <div className="bg-white border-b border-[#DCE5E0]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate(user ? 'dashboard' : 'landing')}
          className="text-xl font-bold text-[#0F6248] tracking-tight whitespace-nowrap shrink-0 hover:opacity-90"
        >
          {copy.brandFull}
        </button>

        {/* Zone 2: 4 single-line navigation links */}
        <nav
          aria-label={lang === 'ur' ? 'بنیادی مینو' : 'Primary Navigation'}
          className="hidden md:flex items-center gap-6 text-base font-medium text-[#3E4F46]"
        >
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNavClick(item)}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#0F6248] hover:underline underline-offset-4 ${
                item.route && currentRoute === item.route
                  ? 'text-[#0F6248] font-bold underline'
                  : ''
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Button */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#1E2E26] hover:bg-[#F3F7F4] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.signOut}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-5 py-2 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {copy.primaryCta}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#DCE5E0] text-[#111C17]"
            aria-label={
              mobileMenuOpen
                ? lang === 'ur'
                  ? 'مینو بند کریں'
                  : 'Close menu'
                : lang === 'ur'
                ? 'مینو کھولیں'
                : 'Open menu'
            }
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#EDF2EF] bg-white px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNavClick(item)}
              className="block w-full text-start px-3 py-3 rounded-xl text-base font-semibold text-[#1E2E26] hover:bg-[#F3F7F4]"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-[#EDF2EF]">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-base font-semibold text-[#1E2E26]"
              >
                {copy.signOut}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#0F6248] text-white text-base font-semibold"
              >
                {copy.primaryCta}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Calm Accessibility Utility Bar: Language Switcher + Account Greeting */}
      <div className="bg-[#F3F7F4] border-t border-[#E6EEE9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="text-[#3E4F46] font-medium truncate max-w-xs sm:max-w-md">
            {user
              ? `${copy.dashboardWelcome}: ${user.displayName || user.email}`
              : copy.promise}
          </div>

          <div
            className="flex items-center gap-2 shrink-0"
            role="group"
            aria-label={lang === 'ur' ? 'زبان منتخب کریں' : 'Language switcher'}
          >
            <button
              type="button"
              onClick={() => {
                if (lang !== 'ur') onToggleLanguage();
              }}
              className={`min-h-[32px] px-3 py-1 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                lang === 'ur'
                  ? 'bg-[#0F6248] text-white'
                  : 'bg-white text-[#1E2E26] border border-[#DCE5E0] hover:bg-[#F8FAF9]'
              }`}
            >
              اردو
            </button>
            <button
              type="button"
              onClick={() => {
                if (lang !== 'en') onToggleLanguage();
              }}
              className={`min-h-[32px] px-3 py-1 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-[#0F6248] text-white'
                  : 'bg-white text-[#1E2E26] border border-[#DCE5E0] hover:bg-[#F8FAF9]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
