import { useMemo, useRef, type ReactNode } from 'react';
import type { InFlightState, WorkspaceMode } from '../types/paperlens';
import { loadSettings, loadWorkspace } from '../utils/storage';
import {
  DraftsProvider,
  useDrafts,
  type DraftsContextValue,
  type RequestedPass3NotesTransfer,
  type RequestedSectionQuery,
} from './DraftsContext';
import {
  SettingsConnectionProvider,
  useSettingsConnection,
  type SettingsConnectionContextValue,
  type TestConnectionResult,
} from './SettingsConnectionContext';
import { UiShellProvider, useUiShell, type UiShellContextValue } from './UiShellContext';
import {
  WorkspaceNotebookProvider,
  useWorkspaceNotebooks,
  type ExecuteInferenceOptions,
  type ExecuteInferenceResult,
  type InferenceOperation,
  type PendingPaperReplacement,
  type PendingSectionSwitch,
  type WorkspaceNotebookContextValue,
} from './WorkspaceNotebookContext';

export type {
  DraftsContextValue,
  ExecuteInferenceOptions,
  ExecuteInferenceResult,
  InferenceOperation,
  PendingPaperReplacement,
  PendingSectionSwitch,
  RequestedPass3NotesTransfer,
  RequestedSectionQuery,
  SettingsConnectionContextValue,
  TestConnectionResult,
  UiShellContextValue,
  WorkspaceNotebookContextValue,
};

export { useDrafts, useSettingsConnection, useUiShell, useWorkspaceNotebooks };

export interface WorkspaceProviderProps {
  children: ReactNode;
  fetchImpl?: typeof fetch;
  demoDelayMs?: number;
}

export function WorkspaceProvider({
  children,
  fetchImpl,
  demoDelayMs,
}: WorkspaceProviderProps) {
  const inFlightRef = useRef<InFlightState | null>(null);

  const initialHydration = useMemo(() => {
    const settingsRes = loadSettings();
    const initialMode: WorkspaceMode = settingsRes.data.demoMode ? 'demo' : 'live';
    const workspaceRes = loadWorkspace(initialMode);

    const reasons = [settingsRes.recoveryReason, workspaceRes.recoveryReason].filter(
      (r): r is string => Boolean(r),
    );

    return {
      settings: settingsRes.data,
      initialMode,
      workspace: workspaceRes.data,
      initialDemoPaperCache:
        initialMode === 'demo' ? workspaceRes.data.paperMetadataCache : undefined,
      notice: reasons.length > 0 ? reasons.join(' ') : null,
    };
  }, []);

  return (
    <UiShellProvider>
      <DraftsProvider>
        <SettingsConnectionProvider
          initialSettings={initialHydration.settings}
          initialDemoPaperCache={initialHydration.initialDemoPaperCache}
          initialStorageNotice={initialHydration.notice}
          inFlightRef={inFlightRef}
          fetchImpl={fetchImpl}
          demoDelayMs={demoDelayMs}
        >
          <WorkspaceNotebookProvider
            initialMode={initialHydration.initialMode}
            initialWorkspace={initialHydration.workspace}
            inFlightRef={inFlightRef}
          >
            {children}
          </WorkspaceNotebookProvider>
        </SettingsConnectionProvider>
      </DraftsProvider>
    </UiShellProvider>
  );
}

export type WorkspaceContextValue = SettingsConnectionContextValue &
  UiShellContextValue &
  Omit<DraftsContextValue, 'pass2AnswerDraftsRef' | 'requestSectionQuery' | 'requestPass3NotesTransfer' | 'clearDrafts'> &
  WorkspaceNotebookContextValue;

/**
 * Convenience combined hook; prefer scoped hooks (`useSettingsConnection`,
 * `useUiShell`, `useDrafts`, `useWorkspaceNotebooks`) in components to avoid
 * unnecessary re-renders on draft keystrokes.
 */
export function useWorkspaceStore(): WorkspaceContextValue {
  const settingsConn = useSettingsConnection();
  const ui = useUiShell();
  const drafts = useDrafts();
  const notebooks = useWorkspaceNotebooks();

  return useMemo(
    () => ({
      ...settingsConn,
      ...ui,
      pass2AnswerDrafts: drafts.pass2AnswerDrafts,
      pass3NotesDrafts: drafts.pass3NotesDrafts,
      requestedSectionQuery: drafts.requestedSectionQuery,
      requestedPass3NotesTransfer: drafts.requestedPass3NotesTransfer,
      setPass2AnswerDraft: drafts.setPass2AnswerDraft,
      setPass3NotesDraft: drafts.setPass3NotesDraft,
      mergePass3NotesDraft: drafts.mergePass3NotesDraft,
      ...notebooks,
    }),
    [settingsConn, ui, drafts, notebooks],
  );
}
