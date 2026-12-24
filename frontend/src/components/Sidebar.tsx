import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import type { BackendConnectionStatus, StudyNotebook } from '../types/paperlens';
import { filterAndGroupNotebooks } from '../utils/notebook';
import { Wordmark } from './Wordmark';

function getStatusVisuals(status: BackendConnectionStatus) {
  switch (status) {
    case 'connected':
      return { label: 'Connected', dotColor: 'var(--forest)', pulse: false };
    case 'checking':
      return { label: 'Checking...', dotColor: 'var(--amber)', pulse: true };
    case 'offline':
      return { label: 'Offline', dotColor: 'var(--rust)', pulse: false };
    case 'demo':
      return { label: 'Demo Mode', dotColor: 'var(--oak)', pulse: false };
    case 'unconfigured':
    default:
      return { label: 'Not Configured', dotColor: 'var(--muted)', pulse: false };
  }
}

export function Sidebar() {
  const { healthStatus, healthData } = useSettingsConnection();
  const {
    isDesktop,
    sidebarOpen,
    mobileSidebarOpen,
    settingsModalOpen,
    setSidebarOpen,
    setMobileSidebarOpen,
    openSettingsModal,
  } = useUiShell();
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

  const [searchQuery, setSearchQuery] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openMenuChatId, setOpenMenuChatId] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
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
    if (!openMenuChatId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuChatId(null);
      }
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

  const statusInfo = getStatusVisuals(healthStatus);
  const hardwareHint =
    healthStatus === 'connected' && healthData
      ? `${healthData.gpu} · ${healthData.vram_allocated_gb.toFixed(2)} GB`
      : healthStatus === 'demo'
        ? 'Offline sample workspace'
        : null;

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

  function renderNotebookRow(chat: StudyNotebook) {
    const isActive = chat.id === activeNotebook.id;
    const isEditing = editingChatId === chat.id;
    const isDeleteLocked = inFlight?.chatId === chat.id;
    const isMenuOpen = openMenuChatId === chat.id;

    return (
      <li
        key={chat.id}
        className="paperlens-notebook-row group relative rounded-xl border transition-colors"
        style={{
          backgroundColor: isActive ? 'var(--surface)' : 'transparent',
          borderColor: isActive ? 'var(--border)' : 'transparent',
        }}
      >
        {isEditing ? (
          <div className="px-2 py-1.5">
            <input
              ref={renameInputRef}
              type="text"
              value={renameDraft}
              aria-label="Rename notebook title"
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
              className="w-full rounded-lg border px-2 py-1 text-sm font-medium"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--forest)',
                color: 'var(--text)',
              }}
            />
          </div>
        ) : (
          <div className="flex items-center gap-1 pr-1">
            <button
              type="button"
              onClick={() => {
                selectNotebook(chat.id);
                setMobileSidebarOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className="flex min-w-0 flex-1 flex-col gap-1 px-2.5 py-2 text-left"
              style={{ color: 'var(--text)' }}
            >
              <span className="truncate text-sm font-medium">{chat.title}</span>
              {chat.paperId && (
                <span className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono" style={{ color: 'var(--muted)' }}>
                    {chat.paperId}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'var(--forest-tint)',
                      color: 'var(--forest)',
                    }}
                  >
                    P{chat.currentPass}
                  </span>
                </span>
              )}
            </button>

            {/* Desktop fine-pointer hover/focus-within actions */}
            <div className="paperlens-desktop-hover-actions flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-label={`Rename ${chat.title}`}
                onClick={() => startEditing(chat)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                style={{ color: 'var(--muted)' }}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${chat.title}`}
                disabled={isDeleteLocked}
                title={
                  isDeleteLocked
                    ? 'Cannot delete while a request is in progress for this notebook'
                    : `Delete ${chat.title}`
                }
                onClick={() => requestDeleteNotebook(chat.id)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-black/5 disabled:opacity-35"
                style={{ color: 'var(--rust)' }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Persistent touch-friendly action menu trigger (<1024px & coarse pointer) */}
            <div className="relative shrink-0" data-notebook-menu-root="true">
              <button
                type="button"
                aria-label={`More actions for ${chat.title}`}
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                onClick={() => setOpenMenuChatId(isMenuOpen ? null : chat.id)}
                className="paperlens-touch-action-trigger inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                style={{ color: 'var(--muted)' }}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>

              {isMenuOpen && (
                <div
                  role="menu"
                  aria-label={`Actions for ${chat.title}`}
                  className="paperlens-floating-shadow absolute top-full right-0 z-20 mt-1 w-36 rounded-xl border p-1"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => startEditing(chat)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-black/5"
                    style={{ color: 'var(--text)' }}
                  >
                    <Pencil className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} aria-hidden="true" />
                    Rename
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isDeleteLocked}
                    onClick={() => {
                      setOpenMenuChatId(null);
                      requestDeleteNotebook(chat.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-black/5 disabled:opacity-40"
                    style={{ color: 'var(--rust)' }}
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

  const hasMatches = grouped.today.length > 0 || grouped.earlier.length > 0;

  const sidebarContent = (
    <div
      className="flex h-full w-[268px] flex-col border-r"
      style={{
        backgroundColor: 'var(--sidebar-bg)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top branding + collapse */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <Wordmark className="text-[19px]" />
        {isDesktop ? (
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
            style={{ color: 'var(--muted)' }}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* New notebook action + Search filter */}
      <div className="space-y-2 px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            createNotebook();
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors hover:bg-white"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Plus className="h-4 w-4" style={{ color: 'var(--forest)' }} aria-hidden="true" />
          New Study Notebook
        </button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            aria-label="Search notebooks"
            placeholder="Search notebooks or papers..."
            className="w-full rounded-xl border py-1.5 pr-7 pl-8 text-xs transition-colors"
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
              aria-label="Clear notebook search"
              className="absolute top-1/2 right-1.5 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md hover:bg-black/5"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped Notebook list */}
      <nav aria-label="Study notebooks" className="flex-1 space-y-4 overflow-y-auto px-3 py-1">
        {!hasMatches ? (
          <p className="px-2 py-4 text-center text-xs" style={{ color: 'var(--muted)' }}>
            No notebooks match &ldquo;{searchQuery.trim()}&rdquo;
          </p>
        ) : (
          <>
            {grouped.today.length > 0 && (
              <div>
                <p
                  className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider uppercase"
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
                  className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider uppercase"
                  style={{ color: 'var(--muted)' }}
                >
                  Earlier
                </p>
                <ul className="m-0 list-none space-y-1 p-0">
                  {grouped.earlier.map(renderNotebookRow)}
                </ul>
              </div>
            )}
          </>
        )}
      </nav>

      {/* Discreet Backend Status pill */}
      <div className="border-t p-3" style={{ borderColor: 'var(--border)' }}>
        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            openSettingsModal();
          }}
          aria-label={`Backend status: ${statusInfo.label}`}
          className="flex w-full items-center justify-between gap-2 rounded-full border px-3 py-2 text-left transition-colors hover:bg-white"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${statusInfo.pulse ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: statusInfo.dotColor }}
            />
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold leading-tight">
                {statusInfo.label}
              </span>
              {hardwareHint && (
                <span
                  className="block truncate font-mono text-[10px] leading-tight"
                  style={{ color: 'var(--muted)' }}
                >
                  {hardwareHint}
                </span>
              )}
            </span>
          </span>
          <SlidersHorizontal
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--muted)' }}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <aside
        aria-label="Workspace sidebar"
        className={`shrink-0 transition-all duration-200 ${
          sidebarOpen ? 'w-[268px]' : 'w-[52px]'
        }`}
      >
        {sidebarOpen ? (
          sidebarContent
        ) : (
          <div
            className="flex h-full w-[52px] flex-col items-center justify-between border-r py-3"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                style={{ color: 'var(--forest)' }}
              >
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  createNotebook();
                }}
                aria-label="New study chat"
                title="New study chat"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors hover:bg-white"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--forest)',
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Search study notebooks"
                title="Search study notebooks"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                style={{ color: 'var(--muted)' }}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => openSettingsModal()}
                aria-label="Open Backend Settings"
                title="Backend Settings"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                style={{ color: 'var(--muted)' }}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </aside>
    );
  }

  if (!mobileSidebarOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex">
      <div
        data-testid="mobile-sidebar-backdrop"
        className="fixed inset-0 bg-black/25 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={() => setMobileSidebarOpen(false)}
      />
      <aside
        aria-label="Workspace sidebar drawer"
        className="paperlens-floating-shadow relative z-10 h-full"
      >
        {sidebarContent}
      </aside>
    </div>
  );
}
