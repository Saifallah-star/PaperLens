import { useEffect, useState } from 'react';
import { Download, FileJson, FileText, X } from 'lucide-react';
import { useUiShell, useWorkspaceNotebooks } from '../store/useWorkspaceStore';
import {
  exportNotebookToJson,
  exportNotebookToMarkdown,
  isNotebookExportable,
  sanitizeExportSlug,
  triggerFileDownload,
} from '../utils/exportUtils';
import { PaperPickerPanel } from './PaperPickerPanel';
import { PinnedNotesSection } from './PinnedNotesSection';

type DrawerTab = 'passages' | 'five_cs' | 'notes' | 'export';

export interface RightDrawerShellProps {
  onSelectSection?: (sectionQuery: string) => void;
}

export function RightDrawerShell({ onSelectSection }: RightDrawerShellProps = {}) {
  const { isDesktop, settingsModalOpen, setRightDrawerOpen } = useUiShell();
  const {
    activeNotebook,
    rightDrawerOpen,
    inFlight,
    pendingDeleteChatId,
    pendingPaperReplacement,
    pendingSectionSwitch,
    sendAgentMessage,
  } = useWorkspaceNotebooks();

  const [activeTab, setActiveTab] = useState<DrawerTab>('passages');

  const isLocked = inFlight !== null;
  const anyModalOpen =
    settingsModalOpen ||
    pendingDeleteChatId !== null ||
    pendingPaperReplacement !== null ||
    pendingSectionSwitch !== null;

  useEffect(() => {
    if (!rightDrawerOpen || isDesktop || anyModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRightDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rightDrawerOpen, isDesktop, anyModalOpen, setRightDrawerOpen]);

  if (!rightDrawerOpen) {
    return null;
  }

  // Locate latest Five Cs snapshot from either direct pass1 or agent pass1 message
  let latestFiveCs: {
    category: string;
    context: string;
    correctness: string;
    contributions: string;
    clarity: string;
  } | null = null;
  for (let i = activeNotebook.messages.length - 1; i >= 0; i--) {
    const m = activeNotebook.messages[i];
    if (m.kind === 'assistant_pass1') {
      latestFiveCs = m.output.five_cs_draft;
      break;
    }
    if (m.kind === 'assistant_agent' && m.cardType === 'pass1' && m.cardPayload && 'output' in m.cardPayload) {
      const out = m.cardPayload.output as { five_cs_draft?: typeof latestFiveCs };
      if (out.five_cs_draft) {
        latestFiveCs = out.five_cs_draft;
        break;
      }
    }
  }

  const canExport = isNotebookExportable(activeNotebook);

  const handleSectionClick = (sec: string) => {
    if (isLocked) return;
    if (onSelectSection) {
      onSelectSection(sec);
      return;
    }
    void sendAgentMessage(`Test me on ${sec}`);
  };

  const drawerContent = (
    <div
      className="flex h-full w-[320px] flex-col border-l"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Header matching Subframe 03 */}
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{ borderColor: 'var(--border)' }}
      >
        <h2 className="font-display m-0 text-[14px] font-bold" style={{ color: 'var(--text)' }}>
          Sources &amp; Notes
        </h2>
        <button
          type="button"
          onClick={() => setRightDrawerOpen(false)}
          aria-label="Close Sources & Notes"
          className="pl-hover-surface inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Sub-tabs matching Subframe 03 (Passages / Five Cs / Notes / Export) */}
      <div
        className="flex shrink-0 items-center gap-4 border-b px-4"
        style={{ borderColor: 'var(--border)' }}
      >
        {(
          [
            { id: 'passages', label: `Passages (${activeNotebook.sections.length})` },
            { id: 'five_cs', label: 'Five Cs' },
            { id: 'notes', label: `Notes (${activeNotebook.pinnedNotes.length})` },
            { id: 'export', label: 'Export' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="relative py-2.5 text-[12px] font-semibold transition-colors"
              style={{
                color: active ? 'var(--forest-text)' : 'var(--muted)',
              }}
            >
              {tab.label}
              {active && (
                <span
                  className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full"
                  style={{ backgroundColor: 'var(--forest-text)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable tab body */}
      <div key={activeTab} className="animate-fade-in flex-1 space-y-4 overflow-y-auto p-4">
        {activeTab === 'passages' && (
          <>
            {!activeNotebook.paperId ? (
              <PaperPickerPanel variant="compact" idPrefix="drawer" />
            ) : activeNotebook.sections.length > 0 ? (
              <div className="space-y-2.5">
                {activeNotebook.sections.map((section, idx) => (
                  <button
                    key={section}
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleSectionClick(section)}
                    className="pl-hover-surface w-full rounded-xl border p-3 text-left transition-colors disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[11px] font-medium"
                        style={{ color: 'var(--text)' }}
                      >
                        {section}
                      </span>
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: idx === 0 ? 'var(--forest-text)' : 'var(--muted)' }}
                      >
                        {idx === 0 ? 'Primary' : 'Quiz'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                Section metadata was not cached locally for this indexed paper. Ask about any
                section number or name directly in the composer (for example, “Test me on 3.2.1”).
              </p>
            )}
          </>
        )}

        {activeTab === 'five_cs' && (
          <>
            {latestFiveCs ? (
              <div
                className="overflow-hidden rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                {(
                  [
                    ['Category', latestFiveCs.category],
                    ['Context', latestFiveCs.context],
                    ['Correctness', latestFiveCs.correctness],
                    ['Contributions', latestFiveCs.contributions],
                    ['Clarity', latestFiveCs.clarity],
                  ] as const
                ).map(([label, val], idx) => (
                  <div
                    key={label}
                    className={`space-y-1 p-3 text-xs ${idx > 0 ? 'border-t' : ''}`}
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <p className="m-0 font-semibold" style={{ color: 'var(--muted)' }}>
                      {label}
                    </p>
                    <p className="m-0 leading-relaxed" style={{ color: 'var(--text)' }}>
                      {val}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  No Five Cs snapshot yet for this notebook.
                </p>
                {activeNotebook.paperId && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => void sendAgentMessage('Illustrate this paper')}
                    className="pl-press rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
                  >
                    Generate Overview
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'notes' && <PinnedNotesSection />}

        {activeTab === 'export' && (
          <div className="space-y-3">
            <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              Download your complete study notebook including Overview claims, Guided Q&amp;A
              grades, verified notes, and Study Notes.
            </p>
            <button
              type="button"
              disabled={!canExport}
              onClick={() => {
                const slug = sanitizeExportSlug(activeNotebook.title);
                triggerFileDownload(
                  `${slug}.md`,
                  exportNotebookToMarkdown(activeNotebook),
                  'text/markdown;charset=utf-8',
                );
              }}
              className="pl-hover-surface flex w-full items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors disabled:opacity-45"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <FileText className="h-4 w-4" style={{ color: 'var(--forest-text)' }} aria-hidden="true" />
              Export Markdown (.md)
            </button>
            <button
              type="button"
              disabled={!canExport}
              onClick={() => {
                const slug = sanitizeExportSlug(activeNotebook.title);
                triggerFileDownload(
                  `${slug}.json`,
                  exportNotebookToJson(activeNotebook),
                  'application/json;charset=utf-8',
                );
              }}
              className="pl-hover-surface flex w-full items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors disabled:opacity-45"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <FileJson className="h-4 w-4" style={{ color: 'var(--oak)' }} aria-hidden="true" />
              Export JSON (.json)
            </button>

            <div className="border-t pt-3" style={{ borderColor: 'var(--border)' }}>
              <p
                className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold"
                style={{ color: 'var(--muted)' }}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Replace or attach paper
              </p>
              <PaperPickerPanel variant="compact" idPrefix="drawer-replace" />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <aside aria-label="Sources and Study Notes drawer" className="animate-drawer-in-right">
        {drawerContent}
      </aside>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="animate-fade-in fixed inset-0 backdrop-blur-[2px]"
        style={{ backgroundColor: 'var(--modal-backdrop)' }}
        aria-hidden="true"
        onClick={() => setRightDrawerOpen(false)}
      />
      <aside
        aria-label="Sources and Study Notes sheet"
        className="animate-drawer-in-right paperlens-floating-shadow relative z-10 h-full"
      >
        {drawerContent}
      </aside>
    </div>
  );
}
