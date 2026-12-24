import { BookOpen, FileText, Menu, PanelLeftOpen } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { Wordmark } from './Wordmark';

export function TopHeaderBar() {
  const {
    activeNotebook,
    sidebarOpen,
    rightDrawerOpen,
    setSidebarOpen,
    setMobileSidebarOpen,
    setRightDrawerOpen,
  } = useWorkspaceStore();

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
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          aria-label="Open sidebar"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5 lg:hidden"
          style={{ color: 'var(--muted)' }}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Desktop expand sidebar trigger when collapsed */}
        {!sidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Expand sidebar"
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5 lg:inline-flex"
            style={{ color: 'var(--muted)' }}
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {!sidebarOpen && (
          <span className="hidden lg:inline-flex">
            <Wordmark className="text-base" />
          </span>
        )}

        <h1
          className="m-0 truncate text-sm font-semibold sm:text-base"
          style={{ color: 'var(--text)' }}
        >
          {activeNotebook.title}
        </h1>

        {activeNotebook.filename && (
          <span
            className="hidden max-w-[220px] items-center gap-1.5 truncate rounded-full border px-2.5 py-0.5 font-mono text-[11px] sm:inline-flex"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
            title={activeNotebook.filename}
          >
            <FileText className="h-3 w-3 shrink-0" style={{ color: 'var(--forest)' }} aria-hidden="true" />
            <span className="truncate">{activeNotebook.filename}</span>
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setRightDrawerOpen(!rightDrawerOpen)}
          aria-expanded={rightDrawerOpen}
          aria-label="Toggle Sources and Study Notes drawer"
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-white"
          style={{
            backgroundColor: rightDrawerOpen ? 'var(--forest-tint)' : 'var(--surface)',
            borderColor: rightDrawerOpen ? 'var(--forest)' : 'var(--border)',
            color: rightDrawerOpen ? 'var(--forest-dark)' : 'var(--text)',
          }}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Sources &amp; Notes</span>
        </button>
      </div>
    </header>
  );
}
