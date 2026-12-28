import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  LayoutGrid,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import { useStudyUi } from '../store/StudyUiContext';
import type { BackendConnectionStatus, StudyNotebook } from '../types/paperlens';
import { filterAndGroupNotebooks } from '../utils/notebook';
import { PaperLensLogo } from './PaperLensLogo';
import { Wordmark } from './Wordmark';

function getStatusDotColor(status: BackendConnectionStatus): string {
  switch (status) {
    case 'connected':
      return 'var(--forest)';
    case 'checking':
      return 'var(--amber)';
    case 'offline':
      return 'var(--rust)';
    case 'demo':
      return 'var(--oak)';
    default:
      return 'var(--muted)';
  }
}

export function Sidebar() {
  const { healthStatus } = useSettingsConnection();
  const {
    isDesktop,
    sidebarOpen,
    mobileSidebarOpen,
    settingsModalOpen,
    setSidebarOpen,
    setMobileSidebarOpen,
  } = useUiShell();
  const { openStudyPrefs, openPaperLibrary } = useStudyUi();
  const {
    workspace,
    activeNotebook,
    inFlight,
    pendingDeleteChatId,
    pendingPaperReplacement,
    createNotebook,
    selectNotebook,
    renameNotebook,
    requestDeleteNotebook,
  } = useWorkspaceNotebooks();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openMenuChatId, setOpenMenuChatId] = useState<string | null>(null);
  const [railHovered, setRailHovered] = useState(false);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurCommitRef = useRef(false);

  const anyModalOpen =
    settingsModalOpen || pendingDeleteChatId !== null || pendingPaperReplacement !== null;

  useEffect(() => {
    if (!mobileSidebarOpen || anyModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen, anyModalOpen, setMobileSidebarOpen]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!openMenuChatId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuChatId(null);
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-notebook-menu-root="true"]')) {
        setOpenMenuChatId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [openMenuChatId]);

  useEffect(() => {
    if (editingChatId) {
      requestAnimationFrame(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      });
    }
  }, [editingChatId]);

  const grouped = useMemo(
    () => filterAndGroupNotebooks(workspace.chats, searchQuery),
    [workspace.chats, searchQuery],
  );

  function startEditing(chat: StudyNotebook) {
    skipBlurCommitRef.current = false;
    setOpenMenuChatId(null);
    setEditingChatId(chat.id);
    setRenameDraft(chat.title);
  }

  function commitRename(chatId: string) {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false;
      return;
    }
    renameNotebook(chatId, renameDraft);
    setEditingChatId(null);
  }

  function cancelRename() {
    skipBlurCommitRef.current = true;
    setEditingChatId(null);
  }

  function getNotebookBadge(chat: StudyNotebook): { text: string; color: string } | null {
    if (!chat.paperId) return null;
    const hasDistortion = chat.messages.some(
      (m) => m.kind === 'assistant_pass2_grade' && m.output.is_distorted,
    );
    if (hasDistortion) return { text: 'Review', color: 'var(--rust-text)' };
    return { text: `P${chat.currentPass}`, color: 'var(--forest-text)' };
  }

  function getNotebookSubtitle(chat: StudyNotebook): string {
    if (!chat.paperId) return 'No paper attached';
    if (chat.pendingQuestion) return `Active · ${chat.pendingQuestion.sectionMatched}`;
    const hasPass3 = chat.messages.some((m) => m.kind === 'assistant_pass3');
    if (hasPass3) return 'Study notes ready';
    const hasPass1 = chat.messages.some((m) => m.kind === 'assistant_pass1');
    if (hasPass1) return 'Overview ready';
    return chat.paperId;
  }

  function renderNotebookRow(chat: StudyNotebook) {
    const isActive = chat.id === activeNotebook.id;
    const isEditing = editingChatId === chat.id;
    const isDeleteLocked = inFlight?.chatId === chat.id;
    const isMenuOpen = openMenuChatId === chat.id;
    const badge = getNotebookBadge(chat);

    return (
      <li
        key={chat.id}
        className="sidebar-item-row relative rounded-[10px] transition-colors"
        style={{
          backgroundColor: isActive ? 'var(--forest-tint)' : 'transparent',
        }}
      >
        {isEditing ? (
          <div className="flex items-center gap-1 px-2.5 py-2">
            <input
              ref={renameInputRef}
              type="text"
              value={renameDraft}
              aria-label={`Rename ${chat.title}`}
              onChange={(event) => setRenameDraft(event.target.value)}
              onBlur={() => commitRename(chat.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitRename(chat.id);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  cancelRename();
                }
              }}
              className="min-w-0 flex-1 rounded-md border px-2 py-1 text-xs font-medium"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--forest)',
                color: 'var(--text)',
              }}
            />
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => commitRename(chat.id)}
              aria-label="Save title"
              className="pl-hover-surface inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
              style={{ color: 'var(--forest-text)' }}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-1 px-2.5 py-2">
            <button
              type="button"
              onClick={() => {
                selectNotebook(chat.id);
                if (!isDesktop) setMobileSidebarOpen(false);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="truncate text-[13px] leading-[18px]"
                  style={{
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? 'var(--forest-text)' : 'var(--text)',
                  }}
                >
                  {chat.title}
                </span>
                {badge && (
                  <span
                    className="shrink-0 text-[11px] font-semibold"
                    style={{ color: badge.color }}
                  >
                    {badge.text}
                  </span>
                )}
              </div>
              <p
                className="mt-0.5 mb-0 truncate text-[11px]"
                style={{ color: isActive ? 'var(--forest-muted)' : 'var(--muted)' }}
              >
                {getNotebookSubtitle(chat)}
              </p>
            </button>

            <div
              className="sidebar-item-hover-actions absolute top-1.5 right-1.5 items-center gap-0.5 rounded-md px-0.5 shadow-sm backdrop-blur-md"
              style={{ backgroundColor: 'var(--sidebar-bg)' }}
            >
              <button
                type="button"
                onClick={() => startEditing(chat)}
                aria-label={`Rename ${chat.title}`}
                className="pl-hover-surface inline-flex h-6 w-6 items-center justify-center rounded"
                style={{ color: 'var(--muted)' }}
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={isDeleteLocked}
                onClick={() => requestDeleteNotebook(chat.id)}
                aria-label={`Delete ${chat.title}`}
                className="pl-hover-surface inline-flex h-6 w-6 items-center justify-center rounded disabled:opacity-40"
                style={{ color: 'var(--rust-text)' }}
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <div className="relative" data-notebook-menu-root="true">
              <button
                type="button"
                onClick={() => setOpenMenuChatId(isMenuOpen ? null : chat.id)}
                aria-label={`Actions for ${chat.title}`}
                className="sidebar-item-touch-trigger pl-hover-surface h-7 w-7 items-center justify-center rounded-md"
                style={{ color: 'var(--muted)' }}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>
              {isMenuOpen && (
                <div
                  className="absolute right-0 z-30 mt-1 w-32 rounded-xl border p-1 shadow-lg"
                  style={{
                    backgroundColor: 'var(--surface-solid)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => startEditing(chat)}
                    className="pl-hover-surface flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs"
                    style={{ color: 'var(--text)' }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Rename
                  </button>
                  <button
                    type="button"
                    disabled={isDeleteLocked}
                    onClick={() => {
                      setOpenMenuChatId(null);
                      requestDeleteNotebook(chat.id);
                    }}
                    className="pl-hover-rust flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs disabled:opacity-40"
                    style={{ color: 'var(--rust-text)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </li>
    );
  }

  const sidebarContent = (
    <div
      className="flex h-full w-[268px] flex-col border-r"
      style={{
        backgroundColor: 'var(--sidebar-bg)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top: Logo + PaperLens wordmark + Search + Collapse */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <div className="flex items-center gap-2">
          <PaperLensLogo className="h-7 w-7 shrink-0" />
          <Wordmark className="text-[18px]" />
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search notebooks"
            className="pl-hover-tint inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => (isDesktop ? setSidebarOpen(false) : setMobileSidebarOpen(false))}
            aria-label="Collapse sidebar"
            className="pl-hover-tint inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Primary navigation links matching Subframe 02 */}
      <div className="space-y-0.5 px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            createNotebook();
            if (!isDesktop) setMobileSidebarOpen(false);
          }}
          className="pl-hover-tint flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium transition-colors"
          style={{ color: 'var(--text)' }}
        >
          <SquarePen className="h-4 w-4" style={{ color: 'var(--text)' }} aria-hidden="true" />
          New study chat
        </button>
        <button
          type="button"
          onClick={() => {
            openPaperLibrary();
            if (!isDesktop) setMobileSidebarOpen(false);
          }}
          className="pl-hover-tint flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium transition-colors"
          style={{ color: 'var(--text)' }}
        >
          <LayoutGrid className="h-4 w-4" style={{ color: 'var(--text)' }} aria-hidden="true" />
          Paper Library
        </button>

        {searchOpen && (
          <div className="relative pt-2">
            <Search
              className="pointer-events-none absolute top-[19px] left-2.5 h-3.5 w-3.5"
              style={{ color: 'var(--muted)' }}
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              aria-label="Search notebooks"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search sessions..."
              className="w-full rounded-[10px] border py-1.5 pr-7 pl-8 text-xs"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="pl-hover-surface absolute top-[18px] right-2 inline-flex h-4 w-4 items-center justify-center rounded-full"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Grouped sessions */}
      <nav aria-label="Study notebooks" className="flex-1 space-y-4 overflow-y-auto px-3 py-1">
        {grouped.today.length === 0 && grouped.earlier.length === 0 ? (
          <p className="px-2.5 py-4 text-xs" style={{ color: 'var(--muted)' }}>
            No matching study sessions.
          </p>
        ) : (
          <>
            {grouped.today.length > 0 && (
              <div>
                <p
                  className="mb-1 px-2.5 text-[11px] font-medium"
                  style={{ color: 'var(--muted)' }}
                >
                  Today
                </p>
                <ul className="m-0 list-none space-y-1 p-0">
                  {grouped.today.map(renderNotebookRow)}
                </ul>
              </div>
            )}
            {grouped.earlier.length > 0 && (
              <div>
                <p
                  className="mb-1 px-2.5 text-[11px] font-medium"
                  style={{ color: 'var(--muted)' }}
                >
                  Earlier sessions
                </p>
                <ul className="m-0 list-none space-y-1 p-0">
                  {grouped.earlier.map(renderNotebookRow)}
                </ul>
              </div>
            )}
          </>
        )}
      </nav>

      {/* Footer: Study Preferences matching Subframe 02 */}
      <div className="border-t px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
        <button
          type="button"
          onClick={() => openStudyPrefs()}
          className="pl-hover-tint flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-[13px] font-medium transition-colors"
          style={{ color: 'var(--text)' }}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="h-4 w-4" style={{ color: 'var(--muted)' }} aria-hidden="true" />
            Study Preferences
          </span>
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: getStatusDotColor(healthStatus) }}
            title={`Backend status: ${healthStatus}`}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );

  // Desktop: exact Subframe 64px collapsed icon rail (01 / 01B / 03 / 04) or open 268px sidebar (02)
  if (isDesktop) {
    return (
      <aside
        aria-label="Workspace sidebar"
        className={`shrink-0 transition-all duration-200 ${sidebarOpen ? 'w-[268px]' : 'w-16'}`}
      >
        {sidebarOpen ? (
          sidebarContent
        ) : (
          <div
            className="flex h-full w-16 flex-none flex-col items-center justify-between border-r py-3.5"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex w-full flex-col items-center gap-4">
              {/* Hover swaps PaperLens logo for open-sidebar button + dark-forest tooltip */}
              <div className="relative flex w-full items-center justify-center">
                <button
                  type="button"
                  onMouseEnter={() => setRailHovered(true)}
                  onMouseLeave={() => setRailHovered(false)}
                  onFocus={() => setRailHovered(true)}
                  onBlur={() => setRailHovered(false)}
                  onClick={() => {
                    setRailHovered(false);
                    setSidebarOpen(true);
                  }}
                  aria-label="Open sidebar"
                  className="flex h-10 w-10 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: railHovered ? 'var(--forest-tint)' : 'transparent',
                    color: 'var(--forest-text)',
                  }}
                >
                  {railHovered ? (
                    <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
                  ) : (
                    <PaperLensLogo className="h-8 w-8 shrink-0" />
                  )}
                </button>
                {railHovered && (
                  <div
                    role="tooltip"
                    className="animate-tooltip-in paperlens-floating-shadow pointer-events-none absolute top-[3px] left-[62px] z-30 flex items-center rounded-[9px] px-3 py-1.5"
                    style={{ backgroundColor: 'var(--forest)' }}
                  >
                    <span
                      className="whitespace-nowrap text-[12px] font-medium"
                      style={{ color: 'var(--forest-contrast)' }}
                    >
                      Open sidebar
                    </span>
                  </div>
                )}
              </div>

              <div className="flex w-full flex-col items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => createNotebook()}
                  aria-label="New study chat"
                  title="New study chat"
                  className="pl-hover-tint flex h-10 w-10 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: !activeNotebook.paperId ? 'var(--forest-tint)' : 'transparent',
                    color: !activeNotebook.paperId ? 'var(--forest-text)' : 'var(--muted)',
                  }}
                >
                  <SquarePen className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSidebarOpen(true);
                    setSearchOpen(true);
                  }}
                  aria-label="Search study notebooks"
                  title="Search study notebooks"
                  className="pl-hover-tint flex h-10 w-10 items-center justify-center rounded-full transition-colors"
                  style={{ color: 'var(--muted)' }}
                >
                  <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => openPaperLibrary()}
                  aria-label="Paper Library"
                  title="Paper Library"
                  className="pl-hover-tint flex h-10 w-10 items-center justify-center rounded-full transition-colors"
                  style={{ color: 'var(--muted)' }}
                >
                  <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openStudyPrefs()}
              aria-label="Study Preferences"
              title="Study Preferences"
              className="pl-hover-tint relative flex h-10 w-10 items-center justify-center rounded-full transition-colors"
              style={{ color: 'var(--muted)' }}
            >
              <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
    );
  }

  if (!mobileSidebarOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex">
      <div
        data-testid="mobile-sidebar-backdrop"
        className="animate-fade-in fixed inset-0 backdrop-blur-[2px]"
        style={{ backgroundColor: 'var(--modal-backdrop)' }}
        aria-hidden="true"
        onClick={() => setMobileSidebarOpen(false)}
      />
      <aside
        aria-label="Workspace sidebar drawer"
        className="animate-drawer-in-left paperlens-floating-shadow relative z-10 h-full"
      >
        {sidebarContent}
      </aside>
    </div>
  );
}
