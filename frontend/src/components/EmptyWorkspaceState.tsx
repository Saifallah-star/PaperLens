import { FlaskConical, Plug, Sparkles } from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import { PaperPickerPanel } from './PaperPickerPanel';

const THREE_PASS_STEPS = [
  {
    stage: 'Stage 1',
    pass: 'Overview',
    detail: 'Background concepts, main claims paired with exact quotes, and a concise Five Cs snapshot.',
  },
  {
    stage: 'Stage 2',
    pass: 'Guided Q&A',
    detail: 'Section-by-section questions with hints, clear feedback, and original paper evidence.',
  },
  {
    stage: 'Stage 3',
    pass: 'Study Notes',
    detail: 'Verified takeaways, open questions to investigate next, and opposing viewpoints.',
  },
] as const;

export function EmptyWorkspaceState() {
  const { settings, setDemoMode } = useSettingsConnection();
  const { openSettingsModal, setRightDrawerOpen } = useUiShell();
  const { activeNotebook, inFlight } = useWorkspaceNotebooks();

  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const hasAttachedPaper = Boolean(activeNotebook.paperId);
  const isLocked = inFlight !== null;

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="mb-7 max-w-lg text-center">
        <h2
          className="m-0 text-2xl font-bold tracking-tight sm:text-[28px]"
          style={{ color: 'var(--text)' }}
        >
          Read deeply before you summarize
        </h2>
        <p className="mt-2.5 mb-0 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          Upload any research paper to work through three focused stages: map the big picture,
          test your understanding, and keep source-backed study notes.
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
                disabled={isLocked}
                onClick={() => setDemoMode(true)}
                className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors hover:bg-black/[0.02] disabled:opacity-45"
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

      {/* Primary paper attachment / ready overview card */}
      <section
        aria-label="Paper workspace overview"
        className="w-full rounded-2xl border p-6"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        {hasAttachedPaper ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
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
            <p
              className="mt-2 mb-0 max-w-md text-xs leading-relaxed"
              style={{ color: 'var(--muted)' }}
            >
              This study notebook is bound to your paper. Inspect sections or switch papers from the
              Sources &amp; Notes drawer, or begin Pass 1 triage below.
            </p>
            <button
              type="button"
              onClick={() => setRightDrawerOpen(true)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-black/[0.02]"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              Open Sources &amp; Sections
            </button>
          </div>
        ) : (
          <PaperPickerPanel variant="spacious" idPrefix="empty" />
        )}
      </section>

      {/* Brief Three-Stage caption matching Subframe redesign */}
      <div
        className="mt-7 grid w-full grid-cols-1 gap-5 border-t pt-5 sm:grid-cols-3"
        style={{ borderColor: 'var(--border)' }}
      >
        {THREE_PASS_STEPS.map((step) => (
          <div key={step.stage} className="space-y-1">
            <p className="m-0 text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {step.stage}
            </p>
            <p className="m-0 text-sm font-semibold" style={{ color: 'var(--text)' }}>
              {step.pass}
            </p>
            <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {step.detail}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
