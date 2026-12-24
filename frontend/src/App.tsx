import { BackendSettingsModal } from './components/BackendSettingsModal';
import { EmptyWorkspaceState } from './components/EmptyWorkspaceState';
import { NoticeBanner } from './components/NoticeBanner';
import { RightDrawerShell } from './components/RightDrawerShell';
import { Sidebar } from './components/Sidebar';
import { TopHeaderBar } from './components/TopHeaderBar';
import { WorkspaceProvider, useWorkspaceStore } from './store/useWorkspaceStore';

function WorkspaceShell() {
  const { storageNotice, dismissStorageNotice } = useWorkspaceStore();

  return (
    <div
      className="flex h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeaderBar />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {storageNotice && (
            <div className="mx-auto w-full max-w-[760px] px-4 pt-3 sm:px-6">
              <NoticeBanner
                message={storageNotice}
                tone="info"
                onDismiss={dismissStorageNotice}
              />
            </div>
          )}

          <EmptyWorkspaceState />
        </main>
      </div>

      <RightDrawerShell />
      <BackendSettingsModal />
    </div>
  );
}

export interface AppProps {
  fetchImpl?: typeof fetch;
  demoDelayMs?: number;
}

export function App({ fetchImpl, demoDelayMs }: AppProps = {}) {
  return (
    <WorkspaceProvider fetchImpl={fetchImpl} demoDelayMs={demoDelayMs}>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
}
