import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BackendSettingsModal } from './components/BackendSettingsModal';
import { BottomComposer } from './components/BottomComposer';
import { ChatTimeline } from './components/ChatTimeline';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ConfirmDiscardDraftModal } from './components/ConfirmDiscardDraftModal';
import { EmptyWorkspaceState } from './components/EmptyWorkspaceState';
import { NoticeBanner } from './components/NoticeBanner';
import { PaperLibraryModal } from './components/PaperLibraryModal';
import { PaperReplacementModal } from './components/PaperReplacementModal';
import { RightDrawerShell } from './components/RightDrawerShell';
import { Sidebar } from './components/Sidebar';
import { StudyPreferencesModal } from './components/StudyPreferencesModal';
import { TopHeaderBar } from './components/TopHeaderBar';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
  WorkspaceProvider,
} from './store/useWorkspaceStore';
import { StudyUiProvider, useStudyUi } from './store/StudyUiContext';

export interface WorkspaceShellProps {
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
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return (
    <div
      role="status"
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
  const { settings, healthStatus, retryConnection, storageNotice, dismissStorageNotice } =
    useSettingsConnection();
  const {
    chatErrors,
    openSettingsModal,
    setChatError,
  } = useUiShell();
  const {
    preferences,
    setPreferences,
    studyPrefsOpen,
    closeStudyPrefs,
    paperLibraryOpen,
    closePaperLibrary,
  } = useStudyUi();
  const { activeNotebook, inFlight, cancelInFlight } = useWorkspaceNotebooks();

  const isUploadingInActive =
    inFlight !== null &&
    inFlight.chatId === activeNotebook.id &&
    inFlight.operation === 'upload';
  const activeUploadError =
    !activeNotebook.paperId ? (chatErrors[activeNotebook.id] ?? null) : null;
  const showTimeline = activeNotebook.messages.length > 0 || (inFlight !== null && inFlight.chatId === activeNotebook.id && inFlight.operation !== 'upload');

  return (
    <div
      className="flex h-full w-full overflow-hidden"
      style={{
        backgroundColor: 'var(--bg)',
        color: 'var(--text)',
      }}
    >
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeaderBar />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {storageNotice && (
            <div className="mx-auto w-full max-w-[780px] px-4 pt-3 sm:px-6">
              <NoticeBanner
                tone="info"
                message={storageNotice}
                onDismiss={dismissStorageNotice}
              />
            </div>
          )}

          {(activeUploadError || isUploadingInActive) && (
            <div className="mx-auto w-full max-w-[780px] space-y-2 px-4 pt-3 sm:px-6">
              {activeUploadError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--rust-tint)',
                    borderColor: 'var(--rust-border)',
                    color: 'var(--rust)',
                  }}
                >
                  <span className="min-w-0 flex-1 font-medium">{activeUploadError}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    {!settings.demoMode && healthStatus === 'offline' && (
                      <button
                        type="button"
                        onClick={() => void retryConnection()}
                        className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--rust)',
                          color: 'var(--rust)',
                        }}
                      >
                        Retry Connection
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openSettingsModal()}
                      className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--rust)',
                        color: 'var(--rust)',
                      }}
                    >
                      Backend Settings
                    </button>
                    <button
                      type="button"
                      aria-label="Dismiss error"
                      onClick={() => setChatError(activeNotebook.id, null)}
                      className="text-[11px] font-semibold hover:underline"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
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

          {showTimeline ? <ChatTimeline /> : <EmptyWorkspaceState />}
        </main>

        <BottomComposer />
      </div>

      <RightDrawerShell onSelectSection={onSelectSection} />
      <BackendSettingsModal />
      <StudyPreferencesModal
        open={studyPrefsOpen}
        onClose={closeStudyPrefs}
        preferences={preferences}
        onSave={setPreferences}
        onOpenBackendSettings={() => openSettingsModal()}
      />
      <PaperLibraryModal open={paperLibraryOpen} onClose={closePaperLibrary} />
      <ConfirmDeleteModal />
      <ConfirmDiscardDraftModal />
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
      <StudyUiProvider>
        <WorkspaceShell onSelectSection={onSelectSection} />
      </StudyUiProvider>
    </WorkspaceProvider>
  );
}
