import { useId, useRef } from 'react';
import { Paperclip, Sparkles } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { PassNumber } from '../types/paperlens';
import { NoticeBanner } from './NoticeBanner';

const PASS_TABS: ReadonlyArray<{ pass: PassNumber; shortLabel: string; fullLabel: string }> = [
  { pass: 1, shortLabel: 'Pass 1', fullLabel: 'Pass 1: Triage' },
  { pass: 2, shortLabel: 'Pass 2', fullLabel: 'Pass 2: Socratic' },
  { pass: 3, shortLabel: 'Pass 3', fullLabel: 'Pass 3: Synthesize' },
];

export function BottomComposer() {
  const {
    settings,
    activeNotebook,
    inFlight,
    chatErrors,
    chatNotices,
    requestedSectionQuery,
    setActivePass,
    uploadPaperFiles,
    runPass1Triage,
    openSettingsModal,
    setChatError,
    setChatNotice,
  } = useWorkspaceStore();

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasPaper = Boolean(activeNotebook.paperId);
  const isLocked = inFlight !== null;
  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const activeError = chatErrors[activeNotebook.id] ?? null;
  const activeNotice = chatNotices[activeNotebook.id] ?? null;
  const currentPass = activeNotebook.currentPass;

  const activeSectionHint =
    requestedSectionQuery?.chatId === activeNotebook.id
      ? requestedSectionQuery.sectionQuery
      : null;

  function handleAttachClick() {
    if (isLocked) return;
    if (isUnconfigured) {
      openSettingsModal(
        'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
      );
      return;
    }
    fileInputRef.current?.click();
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) {
      void uploadPaperFiles(files);
    }
    event.target.value = '';
  }

  return (
    <div className="relative shrink-0">
      {/* Gentle --bg bottom fade above the floating pill */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-6 -mt-6 w-full"
        style={{
          background: 'linear-gradient(to top, var(--bg), rgba(255, 253, 249, 0))',
        }}
      />

      <div
        className="mx-auto w-full max-w-[780px] space-y-2.5 px-4 pb-4 sm:px-6"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        {/* Per-chat ephemeral notice & --rust error banners directly above composer */}
        {activeNotice && (
          <NoticeBanner
            message={activeNotice}
            tone="info"
            onDismiss={() => setChatNotice(activeNotebook.id, null)}
          />
        )}
        {activeError && (
          <NoticeBanner
            message={activeError}
            tone="error"
            onDismiss={() => setChatError(activeNotebook.id, null)}
          />
        )}

        {/* Floating phase-aware pill composer (strictly zero free-form chat input) */}
        <section
          role="region"
          aria-label="Reading pass composer"
          className="paperlens-floating-shadow rounded-[20px] border p-3 transition-colors"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Hidden composer PDF file input */}
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept=".pdf,application/pdf"
            disabled={isLocked}
            onChange={handleFileChange}
            aria-label="Attach PDF file from composer"
            className="sr-only"
          />

          {/* Top row: Left + PDF attach trigger & Segmented Pass 1 / Pass 2 / Pass 3 selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={handleAttachClick}
              aria-label="Attach PDF"
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/[0.02] disabled:opacity-45"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <Paperclip className="h-3.5 w-3.5" style={{ color: 'var(--forest)' }} aria-hidden="true" />
              <span>+ PDF</span>
            </button>

            <div
              role="tablist"
              aria-label="Reading passes"
              className={`inline-flex items-center gap-1 rounded-full border p-0.5 ${
                !hasPaper ? 'opacity-55' : ''
              }`}
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
              }}
            >
              {PASS_TABS.map((tab) => {
                const isSelected = currentPass === tab.pass;
                return (
                  <button
                    key={tab.pass}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    disabled={!hasPaper}
                    onClick={() => setActivePass(tab.pass)}
                    className="rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60"
                    style={
                      isSelected && hasPaper
                        ? {
                            backgroundColor: 'var(--forest)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--muted)',
                          }
                    }
                  >
                    <span className="hidden sm:inline">{tab.fullLabel}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phase-aware body */}
          <div
            className={`mt-2.5 border-t pt-2.5 ${!hasPaper ? 'opacity-65' : ''}`}
            style={{ borderColor: 'var(--border)' }}
          >
            {currentPass === 1 && (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {hasPaper
                    ? 'Extract prerequisites, verbatim claims, assumptions & Five Cs draft'
                    : 'Attach or select a research paper PDF above to start Pass 1, Pass 2, or Pass 3.'}
                </p>
                <button
                  type="button"
                  disabled={!hasPaper || isLocked}
                  onClick={() => void runPass1Triage()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                  style={{ backgroundColor: 'var(--forest)' }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Run Triage
                </button>
              </div>
            )}

            {currentPass === 2 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {hasPaper ? (
                    activeSectionHint ? (
                      <>
                        Selected section:{' '}
                        <span className="font-mono font-medium" style={{ color: 'var(--text)' }}>
                          {activeSectionHint}
                        </span>{' '}
                        — Pass 2 Socratic questioning &amp; rubric grading coming in the next step.
                      </>
                    ) : (
                      'Pass 2: Socratic Deep Read — pick a section in Sources & Notes or run Pass 1 triage first.'
                    )
                  ) : (
                    'Attach or select a research paper PDF above to start Pass 2 Socratic reading.'
                  )}
                </p>
              </div>
            )}

            {currentPass === 3 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {hasPaper
                    ? 'Pass 3: Synthesis & Anti-Echo-Chamber Memory — curate verified notes from Pass 2 to synthesize research nuggets.'
                    : 'Attach or select a research paper PDF above to start Pass 3 synthesis.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
