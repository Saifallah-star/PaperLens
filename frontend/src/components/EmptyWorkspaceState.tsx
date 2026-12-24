import { FileUp, FlaskConical, Plug, Sparkles } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { Wordmark } from './Wordmark';

const THREE_PASS_STEPS = [
  {
    pass: 'Pass 1 · Triage',
    detail: 'Extract prerequisites, verbatim-cited claims, assumptions, and a Five Cs draft.',
  },
  {
    pass: 'Pass 2 · Socratic',
    detail: 'Answer targeted section questions in your own words with strict rubric grading.',
  },
  {
    pass: 'Pass 3 · Synthesize',
    detail: 'Turn verified notes into research nuggets, linked concepts, and counter-perspectives.',
  },
] as const;

export function EmptyWorkspaceState() {
  const {
    settings,
    activeNotebook,
    healthStatus,
    openSettingsModal,
    setDemoMode,
  } = useWorkspaceStore();

  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const hasAttachedPaper = Boolean(activeNotebook.paperId);

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="mb-6 text-center">
        <Wordmark className="text-3xl" />
        <p className="mt-2.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          Source-grounded Three-Pass AI reading workspace for research papers.
        </p>
      </div>

      {/* Cold-start unconfigured backend setup bar */}
      {isUnconfigured && (
        <section
          aria-label="Backend setup prompt"
          className="paperlens-floating-shadow mb-6 w-full rounded-2xl border p-5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="m-0 text-sm font-semibold" style={{ color: 'var(--text)' }}>
                Connect your Colab backend or explore offline
              </h2>
              <p className="mt-1 mb-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                Point PaperLens at your live Colab <span className="font-mono">ngrok</span> HTTPS
                URL, or start immediately in isolated Demo Mode with sample papers.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openSettingsModal()}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors"
                style={{ backgroundColor: 'var(--forest)' }}
              >
                <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                Connect Colab Backend
              </button>
              <button
                type="button"
                onClick={() => setDemoMode(true)}
                className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors hover:bg-black/[0.02]"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <FlaskConical
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--oak)' }}
                  aria-hidden="true"
                />
                Try Offline Demo Mode
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Primary paper card (ready state or prompt to connect before uploading) */}
      <section
        aria-label="Paper workspace overview"
        className="w-full rounded-2xl border p-6 text-center"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        {hasAttachedPaper ? (
          <div className="flex flex-col items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-medium"
              style={{
                backgroundColor: 'var(--forest-tint)',
                color: 'var(--forest-dark)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {settings.demoMode ? 'Demo Paper Ready' : 'Paper Attached'}
            </span>
            <p className="mt-1 mb-0 text-base font-semibold" style={{ color: 'var(--text)' }}>
              {activeNotebook.filename}
            </p>
            <p className="m-0 font-mono text-xs" style={{ color: 'var(--muted)' }}>
              {activeNotebook.paperId}
              {activeNotebook.numChunks !== null ? ` · ${activeNotebook.numChunks} chunks` : ''}
              {activeNotebook.sections.length > 0
                ? ` · ${activeNotebook.sections.length} sections`
                : ''}
            </p>
            <p className="mt-2 mb-0 max-w-md text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              Your workspace is connected and ready. Three-Pass triage, Socratic questioning, and
              synthesis controls will attach directly to this study notebook.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-full border"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--forest)',
              }}
            >
              <FileUp className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="m-0 text-sm font-semibold" style={{ color: 'var(--text)' }}>
              Attach a research paper PDF to begin
            </p>
            <p className="m-0 max-w-md text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {isUnconfigured
                ? 'Configure your Colab backend URL or enable Demo Mode first to index a PDF or browse indexed papers.'
                : healthStatus === 'offline'
                  ? 'Your configured Colab backend appears offline. Open Backend Settings to verify the ngrok tunnel or switch to Demo Mode.'
                  : 'Connected to your PaperLens backend. Upload a PDF or select an indexed paper to start Pass 1 triage.'}
            </p>
            {(isUnconfigured || healthStatus === 'offline') && (
              <button
                type="button"
                onClick={() =>
                  openSettingsModal(
                    isUnconfigured
                      ? 'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.'
                      : 'Check your Colab ngrok URL and test the connection before uploading.',
                  )
                }
                className="mt-1 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-black/[0.02]"
                style={{
                  backgroundColor: 'var(--sidebar-bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                Open Backend Settings
              </button>
            )}
          </div>
        )}
      </section>

      {/* Brief Three-Pass caption */}
      <div className="mt-6 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
        {THREE_PASS_STEPS.map((step) => (
          <div
            key={step.pass}
            className="rounded-xl border px-3.5 py-3"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
            }}
          >
            <p
              className="m-0 font-mono text-[11px] font-semibold"
              style={{ color: 'var(--forest)' }}
            >
              {step.pass}
            </p>
            <p className="mt-1 mb-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {step.detail}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
