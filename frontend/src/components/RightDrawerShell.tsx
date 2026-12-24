import { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

export function RightDrawerShell() {
  const { activeNotebook, rightDrawerOpen, setRightDrawerOpen } = useWorkspaceStore();

  useEffect(() => {
    if (!rightDrawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRightDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rightDrawerOpen, setRightDrawerOpen]);

  if (!rightDrawerOpen) {
    return null;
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
        <section>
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
              <p className="m-0 text-sm font-medium" style={{ color: 'var(--text)' }}>
                {activeNotebook.filename}
              </p>
              <p className="mt-1 mb-0 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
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

        {activeNotebook.sections.length > 0 && (
          <section>
            <h2
              className="m-0 text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--muted)' }}
            >
              Sections
            </h2>
            <ul className="mt-2 mb-0 list-none space-y-1 p-0">
              {activeNotebook.sections.map((section) => (
                <li
                  key={section}
                  className="rounded-lg border px-2.5 py-1.5 font-mono text-xs"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  {section}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside aria-label="Sources and study notes" className="hidden shrink-0 lg:block">
        {content}
      </aside>

      <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
        <div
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
    </>
  );
}
