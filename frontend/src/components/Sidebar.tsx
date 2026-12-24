import { useEffect } from 'react';
import { PanelLeftClose, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { BackendConnectionStatus } from '../types/paperlens';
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
  const {
    workspace,
    activeNotebook,
    healthStatus,
    healthData,
    sidebarOpen,
    mobileSidebarOpen,
    setSidebarOpen,
    setMobileSidebarOpen,
    createNotebook,
    selectNotebook,
    openSettingsModal,
  } = useWorkspaceStore();

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen, setMobileSidebarOpen]);

  const statusInfo = getStatusVisuals(healthStatus);
  const hardwareHint =
    healthStatus === 'connected' && healthData
      ? `${healthData.gpu} · ${healthData.vram_allocated_gb.toFixed(2)} GB`
      : healthStatus === 'demo'
        ? 'Offline sample workspace'
        : null;

  const sortedChats = [...workspace.chats].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );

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
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Collapse sidebar"
          className="hidden h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5 lg:inline-flex"
          style={{ color: 'var(--muted)' }}
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close sidebar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5 lg:hidden"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* New notebook action */}
      <div className="px-3 pb-3">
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
      </div>

      {/* Notebook list */}
      <nav aria-label="Study notebooks" className="flex-1 overflow-y-auto px-3 py-1">
        <p
          className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Notebooks
        </p>
        <ul className="m-0 list-none space-y-1 p-0">
          {sortedChats.map((chat) => {
            const isActive = chat.id === activeNotebook.id;
            return (
              <li key={chat.id}>
                <button
                  type="button"
                  onClick={() => {
                    selectNotebook(chat.id);
                    setMobileSidebarOpen(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex w-full flex-col gap-1 rounded-xl border px-2.5 py-2 text-left transition-colors"
                  style={{
                    backgroundColor: isActive ? 'var(--surface)' : 'transparent',
                    borderColor: isActive ? 'var(--border)' : 'transparent',
                    color: 'var(--text)',
                  }}
                >
                  <span className="truncate text-sm font-medium">{chat.title}</span>
                  {chat.paperId && (
                    <span className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className="truncate font-mono"
                        style={{ color: 'var(--muted)' }}
                      >
                        {chat.paperId}
                      </span>
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold"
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
              </li>
            );
          })}
        </ul>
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

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          sidebarOpen ? 'w-[268px]' : 'w-0 overflow-hidden'
        }`}
      >
        {sidebarOpen && sidebarContent}
      </aside>

      {/* Tablet/Mobile slide-over sheet */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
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
      )}
    </>
  );
}
