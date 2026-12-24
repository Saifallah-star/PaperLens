import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { BackendSettingsModal } from './components/BackendSettingsModal';
import { BottomComposer } from './components/BottomComposer';
import { ChatTimeline } from './components/ChatTimeline';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ConfirmDiscardDraftModal } from './components/ConfirmDiscardDraftModal';
import { EmptyWorkspaceState } from './components/EmptyWorkspaceState';
import { NoticeBanner } from './components/NoticeBanner';
import { PaperReplacementModal } from './components/PaperReplacementModal';
import { RightDrawerShell } from './components/RightDrawerShell';
import { Sidebar } from './components/Sidebar';
import {
  StudyPreferencesModal,
  loadStudyPreferences,
  saveStudyPreferences,
  type StudyPreferences,
} from './components/StudyPreferencesModal';
import { TopHeaderBar } from './components/TopHeaderBar';
import {
  WorkspaceProvider,
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from './store/useWorkspaceStore';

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
  const [studyPrefsOpen, setStudyPrefsOpen] = useState(false);
  const [studyPrefs, setStudyPrefs] = useState<StudyPreferences>(() => loadStudyPreferences());
  const {
    settings,
    healthStatus,
    healthError,
    storageNotice,
    dismissStorageNotice,
    retryConnection,
  } = useSettingsConnection();
  const { openSettingsModal } = useUiShell();
  const { activeNotebook, inFlight, cancelInFlight } = useWorkspaceNotebooks();

  const isUploadingInActive =
    inFlight?.chatId === activeNotebook.id && inFlight.operation === 'upload';
  const isInferenceInActive =
    inFlight !== null &&
    inFlight.chatId === activeNotebook.id &&
    inFlight.operation !== 'upload';
  const showTimeline = activeNotebook.messages.length > 0 || isInferenceInActive;
  const showTopOfflineBanner =
    !settings.demoMode && healthStatus === 'offline' && activeNotebook.paperId !== null;

  return (
    <div
      className="flex h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeaderBar />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
          {(storageNotice || showTopOfflineBanner || isUploadingInActive) && (
            <div className="mx-auto w-full max-w-[780px] space-y-2 px-4 pt-3 sm:px-6">
              {storageNotice && (
                <NoticeBanner
                  message={storageNotice}
                  tone="info"
                  onDismiss={dismissStorageNotice}
                />
              )}
              {showTopOfflineBanner && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--rust-tint)',
                    borderColor: 'var(--rust)',
                    color: 'var(--rust)',
                  }}
                >
                  <span>
                    {healthError ??
                      'Colab backend is offline. Retry the connection or update Backend Settings.'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void retryConnection()}
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--rust)',
                        color: 'var(--rust)',
                      }}
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Retry Connection
                    </button>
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
        onClose={() => setStudyPrefsOpen(false)}
        preferences={studyPrefs}
        onSave={(next) => {
          setStudyPrefs(next);
          saveStudyPreferences(next);
        }}
        onOpenBackendSettings={() => openSettingsModal()}
      />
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
      <WorkspaceShell onSelectSection={onSelectSection} />
    </WorkspaceProvider>
  );
}
