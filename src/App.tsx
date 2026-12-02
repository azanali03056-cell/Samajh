import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  AppLanguage,
  DeadlineReminderRecord,
  ProcessedDocumentRecord,
} from '../shared/types.ts';
import {
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
} from './firebase/client.ts';
import {
  subscribeToDeadlines,
  subscribeToDocuments,
  upsertUserProfile,
} from './firebase/firestoreService.ts';
import {
  getDueAlertDeadlines,
  sendImmediateNotification,
} from './services/browserNotifications.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Navbar, type AppRoute } from './components/Navbar.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { UploadPage } from './pages/UploadPage.tsx';
import { ExplanationPage } from './pages/ExplanationPage.tsx';
import { MyDocumentsPage } from './pages/MyDocumentsPage.tsx';
import { DeadlinesPage } from './pages/DeadlinesPage.tsx';

function SamajhShell() {
  const [lang, setLang] = useState<AppLanguage>('ur');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [route, setRoute] = useState<AppRoute>('landing');
  const [documents, setDocuments] = useState<ProcessedDocumentRecord[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineReminderRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<ProcessedDocumentRecord | null>(null);
  const [activeAudioBase64, setActiveAudioBase64] = useState<string | null>(null);
  const [activeAudioError, setActiveAudioError] = useState<string | null>(null);

  const notifiedDeadlineIdsRef = useRef<Set<string>>(new Set());
  const langRef = useRef<AppLanguage>(lang);

  // Sync HTML lang and dir attributes whenever language changes
  useEffect(() => {
    langRef.current = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void upsertUserProfile(nextUser, langRef.current).catch((err) => {
          console.error('Profile sync failed:', err);
        });
        setRoute((prev) => (prev === 'landing' ? 'dashboard' : prev));
      } else {
        setDocuments([]);
        setDeadlines([]);
        setActiveDoc(null);
        setRoute('landing');
      }
    });
    return unsub;
  }, []);

  // Subscribe to user's private Firestore documents and deadlines
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingData(true);
    setDataError(null);

    let docsLoaded = false;
    let deadlinesLoaded = false;
    const checkDone = () => {
      if (docsLoaded && deadlinesLoaded) setLoadingData(false);
    };

    const unsubDocs = subscribeToDocuments(
      user.uid,
      (docs) => {
        setDocuments(docs);
        docsLoaded = true;
        checkDone();
      },
      (err) => {
        setDataError(err.message);
        docsLoaded = true;
        checkDone();
      }
    );

    const unsubDeadlines = subscribeToDeadlines(
      user.uid,
      (items) => {
        setDeadlines(items);
        deadlinesLoaded = true;
        checkDone();

        // Trigger due browser notifications once per session per deadline
        const due = getDueAlertDeadlines(items);
        const activeLang = langRef.current;
        for (const dl of due) {
          if (!notifiedDeadlineIdsRef.current.has(dl.id)) {
            const sent = sendImmediateNotification(
              activeLang === 'ur'
                ? `سمجھ یاددہانی: ${dl.issuerName}`
                : `Samajh Reminder: ${dl.issuerName}`,
              `${activeLang === 'ur' ? dl.titleUrdu : dl.titleEnglish} (${dl.dueDateIso})`
            );
            if (sent) {
              notifiedDeadlineIdsRef.current.add(dl.id);
            }
          }
        }
      },
      (err) => {
        setDataError(err.message);
        deadlinesLoaded = true;
        checkDone();
      }
    );

    return () => {
      unsubDocs();
      unsubDeadlines();
    };
  }, [authReady, user]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const signedInUser = await signInWithGoogle();
      await upsertUserProfile(signedInUser, lang);
      setRoute('dashboard');
    } catch (err) {
      setAuthError(
        lang === 'ur'
          ? 'Google سائن ان مکمل نہیں ہو سکا۔ براہ کرم دوبارہ کوشش کریں۔'
          : err instanceof Error
          ? err.message
          : 'Google sign-in failed. Please try again.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setRoute('landing');
  };

  const handleToggleLanguage = () => {
    const nextLang: AppLanguage = lang === 'ur' ? 'en' : 'ur';
    setLang(nextLang);
    if (user) {
      void upsertUserProfile(user, nextLang).catch(() => undefined);
    }
  };

  const handleNavigate = (nextRoute: AppRoute) => {
    if (!user && nextRoute !== 'landing') {
      void handleSignIn();
      return;
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDocument = (doc: ProcessedDocumentRecord) => {
    setActiveDoc(doc);
    setActiveAudioBase64(null);
    setActiveAudioError(null);
    setRoute('explanation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAnalysisComplete = (
    doc: ProcessedDocumentRecord,
    audioBase64Wav: string | null,
    audioError: string | null
  ) => {
    setActiveDoc(doc);
    setActiveAudioBase64(audioBase64Wav);
    setActiveAudioError(audioError);
    setRoute('explanation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#111C17] flex flex-col">
      <Navbar
        lang={lang}
        user={user}
        currentRoute={route}
        onNavigate={handleNavigate}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onToggleLanguage={handleToggleLanguage}
      />

      <main className="flex-1">
        {!authReady ? (
          <div className="max-w-4xl mx-auto px-6 py-16 space-y-4">
            <div className="h-12 w-64 rounded-xl bg-[#E8EFEA] animate-pulse" />
            <div className="h-40 rounded-2xl bg-white border border-[#DCE5E0] animate-pulse" />
          </div>
        ) : !user || route === 'landing' ? (
          <LandingPage
            lang={lang}
            isSigningIn={isSigningIn}
            authError={authError}
            onStartAuth={user ? () => setRoute('upload') : handleSignIn}
          />
        ) : (
          <>
            {dataError && (
              <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
                <p
                  role="alert"
                  className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3"
                >
                  {dataError}
                </p>
              </div>
            )}

            {route === 'dashboard' && (
              <DashboardPage
                lang={lang}
                user={user}
                documents={documents}
                deadlines={deadlines}
                loadingData={loadingData}
                onNavigate={handleNavigate}
                onOpenDocument={handleOpenDocument}
              />
            )}

            {route === 'upload' && (
              <UploadPage
                lang={lang}
                user={user}
                onAnalysisComplete={handleAnalysisComplete}
              />
            )}

            {route === 'explanation' && activeDoc && (
              <ExplanationPage
                lang={lang}
                user={user}
                documentRecord={activeDoc}
                initialAudioBase64={activeAudioBase64}
                initialAudioError={activeAudioError}
                savedDeadlines={deadlines}
                onBack={() => handleNavigate('documents')}
              />
            )}

            {route === 'documents' && (
              <MyDocumentsPage
                lang={lang}
                user={user}
                documents={documents}
                loading={loadingData}
                onOpenDocument={handleOpenDocument}
                onGoUpload={() => handleNavigate('upload')}
              />
            )}

            {route === 'deadlines' && (
              <DeadlinesPage
                lang={lang}
                user={user}
                deadlines={deadlines}
                documents={documents}
                loading={loadingData}
                onOpenDocument={handleOpenDocument}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SamajhShell />
    </ErrorBoundary>
  );
}
