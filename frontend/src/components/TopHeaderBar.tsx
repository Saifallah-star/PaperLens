import { useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, Menu, PanelLeftOpen, Pencil } from 'lucide-react';
import { useUiShell, useWorkspaceNotebooks } from '../store/useWorkspaceStore';
import { formatPaperChipLabel, getCompletedPassCount } from '../utils/notebook';
import { ExportDropdown } from './ExportDropdown';
import { Wordmark } from './Wordmark';

export function TopHeaderBar() {
  const { isDesktop, sidebarOpen, setSidebarOpen, setMobileSidebarOpen, setRightDrawerOpen } =
    useUiShell();
  const { activeNotebook, rightDrawerOpen, renameNotebook, setActivePass, inFlight } =
    useWorkspaceNotebooks();

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeNotebook.title);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurCommitRef = useRef(false);

  // Reset inline edit state if user switches notebooks
  useEffect(() => {
    setIsEditingTitle(false);
    setTitleDraft(activeNotebook.title);
  }, [activeNotebook.id, activeNotebook.title]);

  useEffect(() => {
    if (isEditingTitle) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isEditingTitle]);

  function startEditing() {
    skipBlurCommitRef.current = false;
    setTitleDraft(activeNotebook.title);
    setIsEditingTitle(true);
  }

  function commitTitle() {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false;
      return;
    }
    renameNotebook(activeNotebook.id, titleDraft);
    setIsEditingTitle(false);
  }

  function cancelEditing() {
    skipBlurCommitRef.current = true;
    setTitleDraft(activeNotebook.title);
    setIsEditingTitle(false);
  }

  const completedPasses = getCompletedPassCount(activeNotebook);
  const paperChipText = activeNotebook.paperId
    ? formatPaperChipLabel(activeNotebook.filename ?? activeNotebook.paperId, completedPasses)
    : null;

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4"
      style={{
        backgroundColor: 'var(--bg)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Mobile sidebar trigger */}
        {!isDesktop && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open sidebar"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
            style={{ color: 'var(--muted)' }}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {/* Desktop expand sidebar trigger when collapsed */}
        {isDesktop && !sidebarOpen && (
          <>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Expand sidebar"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
              style={{ color: 'var(--muted)' }}
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="inline-flex">
              <Wordmark className="text-base" />
            </span>
          </>
        )}

        {/* Inline renameable notebook title */}
        {isEditingTitle ? (
          <input
            ref={inputRef}
            type="text"
            value={titleDraft}
            aria-label="Edit notebook title"
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitTitle();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                cancelEditing();
              }
            }}
            className="min-w-[160px] max-w-[320px] rounded-lg border px-2.5 py-1 text-sm font-semibold sm:text-base"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--forest)',
              color: 'var(--text)',
            }}
          />
        ) : (
          <div className="flex min-w-0 items-center gap-1">
            <h1
              onClick={startEditing}
              title="Click to rename notebook"
              className="m-0 cursor-pointer truncate text-sm font-semibold sm:text-base"
              style={{ color: 'var(--text)' }}
            >
              {activeNotebook.title}
            </h1>
            <button
              type="button"
              onClick={startEditing}
              aria-label="Rename notebook"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
              style={{ color: 'var(--muted)' }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {paperChipText && (
          <span
            className="hidden max-w-[260px] items-center gap-1.5 truncate rounded-full border px-2.5 py-0.5 font-mono text-[11px] sm:inline-flex"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
            title={paperChipText}
          >
            <FileText
              className="h-3 w-3 shrink-0"
              style={{ color: 'var(--forest)' }}
              aria-hidden="true"
            />
            <span className="truncate">{paperChipText}</span>
          </span>
        )}
      </div>

      {/* Center 3-stage segmented navigation matching Subframe redesign */}
      {activeNotebook.paperId && (
        <nav
          aria-label="Study stage"
          className="hidden items-center gap-0.5 rounded-full border p-0.5 md:inline-flex"
          style={{
            backgroundColor: 'var(--sidebar-bg)',
            borderColor: 'var(--border)',
          }}
        >
          {(
            [
              { pass: 1, label: 'Overview' },
              { pass: 2, label: 'Guided Q&A' },
              { pass: 3, label: 'Study Notes' },
            ] as const
          ).map((tab) => {
            const active = activeNotebook.currentPass === tab.pass;
            return (
              <button
                key={tab.pass}
                type="button"
                disabled={inFlight !== null}
                onClick={() => setActivePass(tab.pass)}
                aria-pressed={active}
                className="rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: active ? 'var(--forest-tint)' : 'transparent',
                  color: active ? 'var(--forest-dark)' : 'var(--muted)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      )}

      <div className="flex shrink-0 items-center gap-2">
        <ExportDropdown notebook={activeNotebook} />
        <button
          type="button"
          onClick={() => setRightDrawerOpen(!rightDrawerOpen)}
          aria-expanded={rightDrawerOpen}
          aria-label="Toggle Sources and Study Notes drawer"
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
          style={{
            backgroundColor: rightDrawerOpen ? 'var(--forest)' : 'var(--surface)',
            borderColor: rightDrawerOpen ? 'var(--forest)' : 'var(--border)',
            color: rightDrawerOpen ? '#FFFFFF' : 'var(--text)',
          }}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">
            {rightDrawerOpen ? 'Sources open' : 'Sources & Notes'}
          </span>
        </button>
      </div>
    </header>
  );
}
