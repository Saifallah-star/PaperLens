import { useEffect, useRef, useState } from 'react';
import { BookOpen, Menu, Moon, Sun } from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import { useStudyUi } from '../store/StudyUiContext';
import { ExportDropdown } from './ExportDropdown';

export function TopHeaderBar() {
  const { theme, toggleTheme } = useSettingsConnection();
  const { isDesktop, setMobileSidebarOpen, setRightDrawerOpen } = useUiShell();
  const { openStudyPrefs } = useStudyUi();
  const { activeNotebook, rightDrawerOpen, renameNotebook, setActivePass, inFlight } =
    useWorkspaceNotebooks();

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeNotebook.title);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurCommitRef = useRef(false);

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

  const hasPaper = Boolean(activeNotebook.paperId);

  // Exact Subframe 04 empty-state header: ultra minimal, only "Study Preferences" on the right
  if (!hasPaper) {
    return (
      <header
        className="flex h-14 shrink-0 items-center justify-between px-5 backdrop-blur-md"
        style={{ backgroundColor: 'transparent' }}
      >
        <div>
          {!isDesktop && (
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar"
              className="pl-hover-surface inline-flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ color: 'var(--muted)' }}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="pl-press pl-hover-surface inline-flex h-8 w-8 items-center justify-center rounded-[9px] border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => openStudyPrefs()}
            className="pl-press pl-hover-surface inline-flex items-center rounded-[9px] border px-3 py-1.5 text-[12px] font-medium"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            Study Preferences
          </button>
        </div>
      </header>
    );
  }

  const subtitle = activeNotebook.pendingQuestion
    ? activeNotebook.pendingQuestion.sectionMatched
    : activeNotebook.numChunks !== null
      ? `${activeNotebook.numChunks} chunks`
      : activeNotebook.paperId;

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-5 backdrop-blur-md"
      style={{
        backgroundColor: 'var(--sidebar-bg)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Left: Paper Title + subtle meta (no duplicate rail expand button or wordmark!) */}
      <div className="flex min-w-0 items-center gap-2.5">
        {!isDesktop && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open sidebar"
            className="pl-hover-surface inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ color: 'var(--muted)' }}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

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
            className="min-w-[160px] max-w-[300px] rounded-lg border px-2.5 py-1 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--forest)',
              color: 'var(--text)',
            }}
          />
        ) : (
          <div className="flex min-w-0 items-baseline gap-2">
            <h1
              onClick={startEditing}
              title="Click to rename notebook"
              className="font-display m-0 cursor-pointer truncate text-[14px] font-bold sm:text-[15px]"
              style={{ color: 'var(--text)' }}
            >
              {activeNotebook.title}
            </h1>
            {subtitle && (
              <span
                className="hidden truncate text-[12px] lg:inline"
                style={{ color: 'var(--muted)' }}
              >
                {subtitle}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center: Exact Subframe white pill segmented switcher */}
      <nav
        aria-label="Study stage"
        className="hidden items-center gap-0.5 rounded-[10px] border p-1 md:inline-flex"
        style={{
          backgroundColor: 'var(--surface)',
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
              className="rounded-[7px] px-3 py-1 text-[12px] font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: active ? 'var(--forest-tint)' : 'transparent',
                color: active ? 'var(--forest-text)' : 'var(--muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Theme toggle + Sources & Notes / Sources open + Export */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="pl-press pl-hover-surface inline-flex h-8 w-8 items-center justify-center rounded-[9px] border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setRightDrawerOpen(!rightDrawerOpen)}
          aria-expanded={rightDrawerOpen}
          className="pl-press inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold"
          style={{
            backgroundColor: rightDrawerOpen ? 'var(--forest)' : 'var(--surface)',
            borderColor: rightDrawerOpen ? 'var(--forest)' : 'var(--border)',
            color: rightDrawerOpen ? 'var(--forest-contrast)' : 'var(--text)',
          }}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">
            {rightDrawerOpen ? 'Sources open' : 'Sources & Notes'}
          </span>
        </button>
        <ExportDropdown notebook={activeNotebook} />
      </div>
    </header>
  );
}
