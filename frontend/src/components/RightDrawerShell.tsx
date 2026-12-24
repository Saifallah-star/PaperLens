import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Compass, Info, X } from 'lucide-react';
import { useUiShell, useWorkspaceNotebooks } from '../store/useWorkspaceStore';
import { PaperPickerPanel } from './PaperPickerPanel';
import { PinnedNotesSection } from './PinnedNotesSection';

export interface RightDrawerShellProps {
  onSelectSection?: (sectionQuery: string) => void;
}

export function RightDrawerShell({ onSelectSection }: RightDrawerShellProps) {
  const { isDesktop, settingsModalOpen, setRightDrawerOpen } = useUiShell();
  const {
    activeNotebook,
    rightDrawerOpen,
    inFlight,
    pendingDeleteChatId,
    pendingPaperReplacement,
    pendingSectionSwitch,
    selectSectionForPass2,
  } = useWorkspaceNotebooks();

  const [manualSectionInput, setManualSectionInput] = useState('');
  const isLocked = inFlight !== null;

  const anyModalOpen =
    settingsModalOpen ||
    pendingDeleteChatId !== null ||
    pendingPaperReplacement !== null ||
    pendingSectionSwitch !== null;

  useEffect(() => {
    setManualSectionInput('');
  }, [activeNotebook.id, activeNotebook.paperId]);

  useEffect(() => {
    if (!rightDrawerOpen || isDesktop || anyModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setRightDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rightDrawerOpen, isDesktop, anyModalOpen, setRightDrawerOpen]);

  if (!rightDrawerOpen) {
    return null;
  }

  function handleSectionSelect(sectionQuery: string) {
    if (isLocked) return;
    const trimmed = sectionQuery.trim();
    if (!trimmed) return;
    if (onSelectSection) {
      onSelectSection(trimmed);
    } else {
      selectSectionForPass2(trimmed);
    }
    if (!isDesktop) {
      setRightDrawerOpen(false);
    }
  }

  function handleManualSectionSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isLocked) return;
    const trimmed = manualSectionInput.trim();
    if (!trimmed) return;
    handleSectionSelect(trimmed);
    setManualSectionInput('');
  }

  const content = (
    <div
      className="flex h-full w-[300px] flex-col border-l"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{ borderColor: 'var(--border)' }}
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <BookOpen className="h-4 w-4" style={{ color: 'var(--forest)' }} aria-hidden="true" />
          Sources &amp; Study Notes
        </span>
        <button
          type="button"
          onClick={() => setRightDrawerOpen(false)}
          aria-label="Close Sources and Study Notes drawer"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Active Paper Metadata */}
        <section aria-label="Active paper details">
          <h2
            className="m-0 text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--muted)' }}
          >
            Active Paper
          </h2>
          {activeNotebook.paperId ? (
            <div
              className="mt-2 rounded-xl border p-3"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
              }}
            >
              <p className="m-0 break-words text-sm font-medium" style={{ color: 'var(--text)' }}>
                {activeNotebook.filename ?? activeNotebook.paperId}
              </p>
              <p className="mt-1 mb-0 break-all font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                {activeNotebook.paperId}
                {activeNotebook.numChunks !== null ? ` · ${activeNotebook.numChunks} chunks` : ''}
              </p>
            </div>
          ) : (
            <p className="mt-2 mb-0 text-xs" style={{ color: 'var(--muted)' }}>
              No paper attached to this notebook yet.
            </p>
          )}
        </section>

        {/* Section Navigator (cached sections vs uncached manual query fallback) */}
        {activeNotebook.paperId && (
          <section aria-label="Section navigator">
            <h2
              className="m-0 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--muted)' }}
            >
              <Compass className="h-3.5 w-3.5" style={{ color: 'var(--forest)' }} aria-hidden="true" />
              Section Navigator
            </h2>

            {activeNotebook.sections.length > 0 ? (
              <ul className="mt-2 mb-0 list-none space-y-1 p-0">
                {activeNotebook.sections.map((section) => (
                  <li key={section}>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleSectionSelect(section)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left font-mono text-xs transition-colors hover:bg-black/[0.02] disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    >
                      <span className="truncate">{section}</span>
                      <ArrowRight
                        className="h-3 w-3 shrink-0"
                        style={{ color: 'var(--muted)' }}
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div
                className="mt-2 space-y-2.5 rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <p className="m-0 flex items-start gap-1.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--oak)' }}
                    aria-hidden="true"
                  />
                  <span>
                    Section headings weren&apos;t cached locally for this indexed paper. Enter a
                    section keyword or number (e.g.{' '}
                    <span className="font-mono">3.2.1</span>,{' '}
                    <span className="font-mono">Introduction</span>,{' '}
                    <span className="font-mono">abstract</span>) to query in Pass 2.
                  </span>
                </p>

                <form onSubmit={handleManualSectionSubmit} className="flex gap-1.5">
                  <input
                    type="text"
                    value={manualSectionInput}
                    disabled={isLocked}
                    onChange={(event) => setManualSectionInput(event.target.value)}
                    aria-label="Manual section query"
                    placeholder="e.g. 3.2.1, Introduction, abstract"
                    className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 font-mono text-xs disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isLocked || manualSectionInput.trim().length === 0}
                    className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                    style={{ backgroundColor: 'var(--forest)' }}
                  >
                    Use
                  </button>
                </form>
              </div>
            )}
          </section>
        )}

        {/* Pinned Verified Notes (Pass 2 -> Pass 3 bridge) */}
        <PinnedNotesSection
          onAfterSendToPass3={() => {
            if (!isDesktop) {
              setRightDrawerOpen(false);
            }
          }}
        />

        {/* Replace / Attach Paper controls */}
        <section aria-label="Attach or replace paper">
          <h2
            className="m-0 mb-2 text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--muted)' }}
          >
            {activeNotebook.paperId ? 'Replace Paper' : 'Attach Paper'}
          </h2>
          <PaperPickerPanel variant="compact" idPrefix="drawer" />
        </section>
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <aside aria-label="Sources and study notes" className="shrink-0">
        {content}
      </aside>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        data-testid="right-drawer-backdrop"
        className="fixed inset-0 bg-black/25 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={() => setRightDrawerOpen(false)}
      />
      <aside
        aria-label="Sources and study notes drawer"
        className="paperlens-floating-shadow relative z-10 h-full"
      >
        {content}
      </aside>
    </div>
  );
}
