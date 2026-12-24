import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BackendSettingsModal } from './components/BackendSettingsModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { EmptyWorkspaceState } from './components/EmptyWorkspaceState';
import { NoticeBanner } from './components/NoticeBanner';
import { PaperReplacementModal } from './components/PaperReplacementModal';
import { RightDrawerShell } from './components/RightDrawerShell';
import { Sidebar } from './components/Sidebar';
import { TopHeaderBar } from './components/TopHeaderBar';
import { WorkspaceProvider, useWorkspaceStore } from './store/useWorkspaceStore';

interface WorkspaceShellProps {
  onSelectSection?: (sectionQuery: string) => void;
}

function UploadInFlightBanner({
  startedAt,
  isDemo,
  onCancel,
}: {
  startedAt: number;
  isDemo: boolean;
  onCancel: () => void;
}) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
  );

  useEffect(() => {
    setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return (
    <div
      aria-live="polite"
      className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--text)',
      }}
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <Loader2
          className="h-3.5 w-3.5 animate-spin"
          style={{ color: 'var(--forest)' }}
          aria-hidden="true"
        />
        {isDemo
          ? `Indexing Demo PDF... ${elapsedSec}s`
          : `Parsing & indexing PDF on Colab... ${elapsedSec}s`}
      </span>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-black/5"
        style={{
          borderColor: 'var(--border)',
          color: 'var(--muted)',
        }}
      >
        Cancel
      </button>
    </div>
  );
}

function WorkspaceShell({ onSelectSection }: WorkspaceShellProps) {
  const {
    settings,
    activeNotebook,
    inFlight,
    storageNotice,
    chatErrors,
    chatNotices,
    dismissStorageNotice,
    setChatError,
    setChatNotice,
    cancelInFlight,
  } = useWorkspaceStore();

  const activeError = chatErrors[activeNotebook.id] ?? null;
  const activeNotice = chatNotices[activeNotebook.id] ?? null;
  const isUploadingInActive =
    inFlight?.chatId === activeNotebook.id && inFlight.operation === 'upload';

  return (
    <div
      className="flex h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeaderBar />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {(storageNotice || activeNotice || activeError || isUploadingInActive) && (
            <div className="mx-auto w-full max-w-[780px] space-y-2 px-4 pt-3 sm:px-6">
              {storageNotice && (
                <NoticeBanner
                  message={storageNotice}
                  tone="info"
                  onDismiss={dismissStorageNotice}
                />
              )}
              {activeNotice && (
                <NoticeBanner
                  message={activeNotice}
                  tone="info"
                  onDismiss={() => setChatNotice(activeNotebook.id, null)}
                />
              )}
              {activeError && (
                <NoticeBanner
                  message={activeError}
                  tone="error"
                  onDismiss={() => setChatError(activeNotebook.id, null)}
                />
              )}
              {isUploadingInActive && inFlight && (
                <UploadInFlightBanner
                  startedAt={inFlight.startedAt}
                  isDemo={settings.demoMode}
                  onCancel={cancelInFlight}
                />
              )}
            </div>
          )}

          {activeNotebook.messages.length === 0 ? (
            <EmptyWorkspaceState />
          ) : (
            <div className="mx-auto w-full max-w-[780px] flex-1 space-y-4 px-4 py-6 sm:px-6">
              {activeNotebook.messages.map((msg) => {
                if (msg.kind === 'system_notice') {
                  return (
                    <div
                      key={msg.id}
                      role="separator"
                      aria-label={msg.text}
                      className="flex items-center gap-3 py-1"
                    >
                      <span className="h-px flex-1" style={{ backgroundColor: 'var(--border)' }} />
                      <span
                        className="rounded-full border px-3 py-0.5 font-mono text-[11px]"
                        style={{
                          backgroundColor: 'var(--sidebar-bg)',
                          borderColor: 'var(--border)',
                          color: 'var(--muted)',
                        }}
                      >
                        {msg.text}
                      </span>
                      <span className="h-px flex-1" style={{ backgroundColor: 'var(--border)' }} />
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className="rounded-2xl border px-4 py-3 text-sm"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                      {msg.kind}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      <RightDrawerShell onSelectSection={onSelectSection} />
      <BackendSettingsModal />
      <ConfirmDeleteModal />
      <PaperReplacementModal />
    </div>
  );
}

export interface AppProps {
  fetchImpl?: typeof fetch;
  demoDelayMs?: number;
  onSelectSection?: (sectionQuery: string) => void;
}

export function App({ fetchImpl, demoDelayMs, onSelectSection }: AppProps = {}) {
  return (
    <WorkspaceProvider fetchImpl={fetchImpl} demoDelayMs={demoDelayMs}>
      <WorkspaceShell onSelectSection={onSelectSection} />
    </WorkspaceProvider>
  );
}
