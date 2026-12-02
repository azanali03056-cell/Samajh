import { useState } from 'react';
import { FileText, Search, Trash2, Volume2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppLanguage,
  ProcessedDocumentRecord,
  SupportedCategory,
} from '../../shared/types.ts';
import { CATEGORY_LABELS, t } from '../i18n/translations.ts';
import { deleteDocumentAndDeadlines } from '../firebase/firestoreService.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';

interface MyDocumentsPageProps {
  lang: AppLanguage;
  user: User;
  documents: ProcessedDocumentRecord[];
  loading: boolean;
  onOpenDocument: (doc: ProcessedDocumentRecord) => void;
  onGoUpload: () => void;
}

export function MyDocumentsPage({
  lang,
  user,
  documents,
  loading,
  onOpenDocument,
  onGoUpload,
}: MyDocumentsPageProps) {
  const copy = t(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SupportedCategory>('all');
  const [deleteTarget, setDeleteTarget] = useState<ProcessedDocumentRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = documents.filter((doc) => {
    if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      doc.urduHeadline.toLowerCase().includes(q) ||
      doc.englishHeadline.toLowerCase().includes(q) ||
      (doc.issuer.value ?? '').toLowerCase().includes(q) ||
      doc.fileName.toLowerCase().includes(q)
    );
  });

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteDocumentAndDeadlines(user.uid, deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#111C17]">{copy.navDocuments}</h1>
        <button
          type="button"
          onClick={onGoUpload}
          className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white font-bold transition-colors whitespace-nowrap"
        >
          {copy.navUpload}
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#DCE5E0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-5 h-5 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3.5"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
            className="w-full min-h-[44px] ps-11 pe-4 rounded-xl border border-[#CBD5E1] bg-[#F8FAF9] text-base text-[#111C17] focus:bg-white"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F3F7F4] rounded-xl"
          role="group"
          aria-label="Category filter"
        >
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-white text-[#0F6248] shadow-sm'
                : 'text-[#3E4F46] hover:text-[#111C17]'
            }`}
          >
            {copy.allCategories}
          </button>
          {(Object.keys(CATEGORY_LABELS) as SupportedCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white text-[#0F6248] shadow-sm'
                  : 'text-[#3E4F46] hover:text-[#111C17]'
              }`}
            >
              {CATEGORY_LABELS[cat][lang]}
            </button>
          ))}
        </div>
      </div>

      {deleteError && (
        <p role="alert" className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
          {deleteError}
        </p>
      )}

      {/* Document List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#DCE5E0] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#DCE5E0] rounded-2xl p-10 text-center space-y-4">
          <FileText className="w-10 h-10 text-[#64748B] mx-auto" aria-hidden="true" />
          <p className="text-lg text-[#475569]">{copy.noDocumentsYet}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((doc) => {
            const firstAmount = doc.amounts.find((a) => a.amount !== null);
            return (
              <article
                key={doc.id}
                className="bg-white border border-[#DCE5E0] rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-2 flex-1 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-[#475569]">
                    <span className="font-bold text-[#0F6248]">
                      {CATEGORY_LABELS[doc.category][lang]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{doc.issuer.value || doc.fileName}</span>
                    {firstAmount && firstAmount.amount !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-semibold text-[#111C17]" dir="ltr">
                          {firstAmount.currency} {firstAmount.amount.toLocaleString('en-PK')}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="text-xl font-bold text-[#111C17]">
                    {lang === 'ur' ? doc.urduHeadline : doc.englishHeadline}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white font-semibold transition-colors whitespace-nowrap"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span>{lang === 'ur' ? 'وضاحت اور آواز' : 'Open & Listen'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(doc)}
                    aria-label={`${copy.deleteDocument}: ${doc.issuer.value || doc.fileName}`}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] font-semibold hover:bg-[#FEE2E2] transition-colors whitespace-nowrap"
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
        open={Boolean(deleteTarget)}
        lang={lang}
        title={copy.confirmDeleteTitle}
        body={copy.confirmDeleteBody}
        details={deleteTarget ? `${deleteTarget.issuer.value || deleteTarget.fileName}` : undefined}
        destructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
