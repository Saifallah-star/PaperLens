import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createDemoPaperLensClient } from '../api/demoClient';
import {
  PaperLensApiError,
  createHttpPaperLensClient,
  normalizeBaseUrl,
} from '../api/paperlensClient';
import type {
  AssistantPass1Message,
  AssistantPass2GradeMessage,
  AssistantPass2QuestionMessage,
  AssistantPass3Message,
  BackendConnectionStatus,
  CachedPaperMetadata,
  ChatMessage,
  ConnectionLogEntry,
  Difficulty,
  HealthResponse,
  InFlightOperation,
  InFlightState,
  PaperLensTransport,
  PassNumber,
  PinnedNote,
  SettingsStorageEnvelope,
  StudyNotebook,
  UserPass1Message,
  UserPass2AnswerMessage,
  UserPass2QuestionMessage,
  UserPass3Message,
  WorkspaceMode,
  WorkspaceStorageEnvelope,
} from '../types/paperlens';
import {
  applyPaperBinding,
  createNotebookWithPaper,
  validatePdfFile,
  type PaperAttachmentInput,
} from '../utils/notebook';
import { mergePinnedNotesIntoDraft } from '../utils/pass3';
import {
  MAX_CONNECTION_LOGS,
  createEmptyNotebook,
  loadSettings,
  loadWorkspace,
  saveSettings,
  saveWorkspace,
} from '../utils/storage';

export interface TestConnectionResult {
  ok: boolean;
  error?: string;
  normalizedUrl?: string;
}

export interface PendingPaperReplacement {
  chatId: string;
  paper: PaperAttachmentInput;
}

export interface RequestedSectionQuery {
  chatId: string;
  sectionQuery: string;
  seq: number;
}

export interface PendingSectionSwitch {
  chatId: string;
  sectionQuery: string;
}

export interface RequestedPass3NotesTransfer {
  chatId: string;
  notes: string[];
  seq: number;
}

export type InferenceOperation = Exclude<InFlightOperation, 'upload'>;

export interface ExecuteInferenceOptions<TResult> {
  operation: InferenceOperation;
  chatId?: string;
  optimisticUserMessage?: ChatMessage;
  execute: (transport: PaperLensTransport, signal: AbortSignal) => Promise<TResult>;
  onCommit: (
    notebook: StudyNotebook,
    result: TResult,
    meta: { nowIso: string; optimisticUserMessage?: ChatMessage },
  ) => StudyNotebook;
}

export type ExecuteInferenceResult<TResult> =
  | { ok: true; result: TResult }
  | { ok: false; reason: 'locked' | 'unconfigured' | 'aborted' | 'error' };

function createMessageId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export interface WorkspaceContextValue {
  settings: SettingsStorageEnvelope;
  workspace: WorkspaceStorageEnvelope;
  mode: WorkspaceMode;
  activeNotebook: StudyNotebook;
  healthStatus: BackendConnectionStatus;
  healthData: HealthResponse | null;
  healthError: string | null;
  indexedPapers: string[];
  indexedPapersLoading: boolean;
  indexedPapersError: string | null;
  inFlight: InFlightState | null;
  chatErrors: Record<string, string>;
  chatNotices: Record<string, string>;
  storageNotice: string | null;
  isDesktop: boolean;
  sidebarOpen: boolean;
  mobileSidebarOpen: boolean;
  rightDrawerOpen: boolean;
  settingsModalOpen: boolean;
  settingsModalHint: string | null;
  pendingDeleteChatId: string | null;
  pendingPaperReplacement: PendingPaperReplacement | null;
  pendingSectionSwitch: PendingSectionSwitch | null;
  requestedSectionQuery: RequestedSectionQuery | null;
  requestedPass3NotesTransfer: RequestedPass3NotesTransfer | null;
  pass2AnswerDrafts: Record<string, string>;
  pass3NotesDrafts: Record<string, string>;

  // Transport seam for downstream tickets
  getTransport: () => PaperLensTransport | null;

  // Backend & settings actions
  saveBaseUrl: (rawUrl: string) => Promise<TestConnectionResult>;
  testConnection: (rawUrlOverride?: string) => Promise<TestConnectionResult>;
  refreshIndexedPapers: () => Promise<void>;
  setDemoMode: (enabled: boolean) => void;
  setAutoPinAccurateAnswers: (enabled: boolean) => void;
  clearLogs: () => void;
  dismissStorageNotice: () => void;

  // UI shell actions
  setSidebarOpen: (open: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setRightDrawerOpen: (open: boolean) => void;
  openSettingsModal: (hint?: string | null) => void;
  closeSettingsModal: () => void;

  // Workspace & notebook mutation seams
  createNotebook: () => StudyNotebook;
  selectNotebook: (chatId: string) => void;
  renameNotebook: (chatId: string, rawTitle: string) => boolean;
  requestDeleteNotebook: (chatId: string) => void;
  cancelDeleteNotebook: () => void;
  confirmDeleteNotebook: () => void;
  updateNotebook: (chatId: string, updater: (nb: StudyNotebook) => StudyNotebook) => void;
  deleteNotebook: (chatId: string) => void;
  setActivePass: (pass: PassNumber) => void;
  cachePaperMetadata: (meta: CachedPaperMetadata) => void;

  // Paper upload, indexed paper selection & replacement seams
  uploadPaperFiles: (files: FileList | File[], targetChatId?: string) => Promise<void>;
  selectIndexedPaper: (paperId: string, targetChatId?: string) => void;
  resolvePaperReplacement: (choice: 'new_notebook' | 'replace_current' | 'cancel') => void;

  // Section Navigator -> Pass 2 seam & draft guard
  selectSectionForPass2: (sectionQuery: string) => void;
  confirmSectionSwitch: () => void;
  cancelSectionSwitch: () => void;
  setPass2AnswerDraft: (chatId: string, draft: string) => void;

  // Pass 2 Socratic & Rubric Grading seams
  askPass2Question: (
    sectionQuery: string,
    difficulty: Difficulty,
    targetChatId?: string,
  ) => Promise<boolean>;
  submitPass2Answer: (studentAnswer: string, targetChatId?: string) => Promise<boolean>;
  skipPendingQuestion: (targetChatId?: string) => void;

  // Pinned Verified Notes CRUD & Pass 3 transfer/synthesis seams
  togglePinGradeMessage: (gradeMessageId: string, targetChatId?: string) => void;
  addPinnedNote: (text: string, targetChatId?: string) => boolean;
  updatePinnedNote: (noteId: string, text: string, targetChatId?: string) => boolean;
  deletePinnedNote: (noteId: string, targetChatId?: string) => void;
  sendPinnedNotesToPass3: () => void;
  setPass3NotesDraft: (chatId: string, draft: string) => void;
  mergePass3NotesDraft: (chatId: string, notes: readonly string[]) => void;
  runPass3Synthesis: (verifiedStudentNotes: string, targetChatId?: string) => Promise<boolean>;

  // In-flight & inference execution seams (shared across Pass 1, Pass 2, Pass 3)
  executeInference: <TResult>(
    options: ExecuteInferenceOptions<TResult>,
  ) => Promise<ExecuteInferenceResult<TResult>>;
  runPass1Triage: (targetChatId?: string) => Promise<boolean>;
  setInFlight: (next: InFlightState | null) => void;
  cancelInFlight: () => void;
  setChatError: (chatId: string, message: string | null) => void;
  setChatNotice: (chatId: string, message: string | null) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export interface WorkspaceProviderProps {
  children: ReactNode;
  fetchImpl?: typeof fetch;
  demoDelayMs?: number;
}

function getIsDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof window.matchMedia === 'function') {
    const mql = window.matchMedia('(min-width: 1024px)');
    if (typeof mql?.matches === 'boolean') {
      return mql.matches;
    }
  }
  return window.innerWidth >= 1024;
}

export function WorkspaceProvider({
  children,
  fetchImpl,
  demoDelayMs,
}: WorkspaceProviderProps) {
  const initialHydration = useMemo(() => {
    const settingsRes = loadSettings();
    const initialMode: WorkspaceMode = settingsRes.data.demoMode ? 'demo' : 'live';
    const workspaceRes = loadWorkspace(initialMode);

    const reasons = [settingsRes.recoveryReason, workspaceRes.recoveryReason].filter(
      (r): r is string => Boolean(r),
    );

    return {
      settings: settingsRes.data,
      workspace: workspaceRes.data,
      notice: reasons.length > 0 ? reasons.join(' ') : null,
    };
  }, []);

  const [settings, setSettings] = useState<SettingsStorageEnvelope>(initialHydration.settings);
  const [workspace, setWorkspace] = useState<WorkspaceStorageEnvelope>(initialHydration.workspace);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialHydration.notice);

  const mode: WorkspaceMode = settings.demoMode ? 'demo' : 'live';

  const [healthStatus, setHealthStatus] = useState<BackendConnectionStatus>(() => {
    if (initialHydration.settings.demoMode) return 'demo';
    if (!initialHydration.settings.baseUrl) return 'unconfigured';
    return 'checking';
  });
  const [healthData, setHealthData] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [indexedPapers, setIndexedPapers] = useState<string[]>([]);
  const [indexedPapersLoading, setIndexedPapersLoading] = useState(false);
  const [indexedPapersError, setIndexedPapersError] = useState<string | null>(null);

  const [inFlight, setInFlightState] = useState<InFlightState | null>(null);
  const [chatErrors, setChatErrors] = useState<Record<string, string>>({});
  const [chatNotices, setChatNotices] = useState<Record<string, string>>({});

  const [isDesktop, setIsDesktop] = useState<boolean>(() => getIsDesktopViewport());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [rightDrawerDesktopPref, setRightDrawerDesktopPref] = useState<'auto' | 'open' | 'closed'>(
    'auto',
  );
  const [rightDrawerMobileOpen, setRightDrawerMobileOpen] = useState(false);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsModalHint, setSettingsModalHint] = useState<string | null>(null);
  const [pendingDeleteChatId, setPendingDeleteChatId] = useState<string | null>(null);
  const [pendingPaperReplacement, setPendingPaperReplacement] =
    useState<PendingPaperReplacement | null>(null);
  const [pendingSectionSwitch, setPendingSectionSwitch] =
    useState<PendingSectionSwitch | null>(null);
  const [requestedSectionQuery, setRequestedSectionQuery] =
    useState<RequestedSectionQuery | null>(null);
  const [requestedPass3NotesTransfer, setRequestedPass3NotesTransfer] =
    useState<RequestedPass3NotesTransfer | null>(null);
  const [pass2AnswerDrafts, setPass2AnswerDrafts] = useState<Record<string, string>>({});
  const [pass3NotesDrafts, setPass3NotesDrafts] = useState<Record<string, string>>({});

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const inFlightRef = useRef(inFlight);
  inFlightRef.current = inFlight;

  const isDesktopRef = useRef(isDesktop);
  isDesktopRef.current = isDesktop;

  const pass2AnswerDraftsRef = useRef(pass2AnswerDrafts);
  pass2AnswerDraftsRef.current = pass2AnswerDrafts;

  const healthSeqRef = useRef(0);
  const requestIdRef = useRef(0);
  const sectionSeqRef = useRef(0);
  const pass3TransferSeqRef = useRef(0);

  const setInFlight = useCallback((next: InFlightState | null) => {
    inFlightRef.current = next;
    setInFlightState(next);
  }, []);

  // Track responsive viewport breakpoint (< 1024px vs >= 1024px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleViewportChange = () => {
      const nextDesktop = getIsDesktopViewport();
      setIsDesktop(nextDesktop);
      if (nextDesktop) {
        setMobileSidebarOpen(false);
        setRightDrawerMobileOpen(false);
      }
    };

    window.addEventListener('resize', handleViewportChange);

    let mql: MediaQueryList | null = null;
    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(min-width: 1024px)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleViewportChange);
      }
    }

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleViewportChange);
      }
    };
  }, []);

  const appendLog = useCallback((entry: ConnectionLogEntry) => {
    setSettings((prev) => {
      const next: SettingsStorageEnvelope = {
        ...prev,
        recentLogs: [...prev.recentLogs, entry].slice(-MAX_CONNECTION_LOGS),
      };
      const writeRes = saveSettings(next);
      if (!writeRes.ok && writeRes.quotaExceeded && writeRes.error) {
        setStorageNotice(writeRes.error);
      }
      return next;
    });
  }, []);

  const demoClientRef = useRef<PaperLensTransport | null>(null);
  const getDemoClient = useCallback((): PaperLensTransport => {
    if (!demoClientRef.current) {
      demoClientRef.current = createDemoPaperLensClient({
        delayMs: demoDelayMs,
        onLog: appendLog,
      });
    }
    return demoClientRef.current;
  }, [appendLog, demoDelayMs]);

  const createTransportFor = useCallback(
    (targetDemoMode: boolean, targetBaseUrl: string): PaperLensTransport | null => {
      if (targetDemoMode) {
        return getDemoClient();
      }
      if (!targetBaseUrl.trim()) {
        return null;
      }
      return createHttpPaperLensClient({
        baseUrl: targetBaseUrl,
        fetchImpl,
        onLog: appendLog,
      });
    },
    [appendLog, fetchImpl, getDemoClient],
  );

  const getTransport = useCallback((): PaperLensTransport | null => {
    return createTransportFor(settingsRef.current.demoMode, settingsRef.current.baseUrl);
  }, [createTransportFor]);

  const persistSettings = useCallback((next: SettingsStorageEnvelope) => {
    const res = saveSettings(next);
    if (!res.ok && res.quotaExceeded && res.error) {
      setStorageNotice(res.error);
    }
  }, []);

  const persistWorkspace = useCallback(
    (targetMode: WorkspaceMode, next: WorkspaceStorageEnvelope) => {
      const res = saveWorkspace(targetMode, next);
      if (!res.ok && res.quotaExceeded && res.error) {
        setStorageNotice(res.error);
      }
    },
    [],
  );

  useEffect(() => {
    persistWorkspace(mode, workspace);
  }, [mode, workspace, persistWorkspace]);

  const runPapersFetch = useCallback(
    async (transport: PaperLensTransport, seq: number) => {
      setIndexedPapersLoading(true);
      setIndexedPapersError(null);
      try {
        const res = await transport.getPapers();
        if (healthSeqRef.current !== seq) return;
        setIndexedPapers(res.papers);
      } catch (err) {
        if (healthSeqRef.current !== seq) return;
        setIndexedPapersError(
          err instanceof Error ? err.message : 'Unable to load indexed papers.',
        );
      } finally {
        if (healthSeqRef.current === seq) {
          setIndexedPapersLoading(false);
        }
      }
    },
    [],
  );

  const runHealthCheck = useCallback(
    async (targetDemoMode: boolean, targetBaseUrl: string): Promise<TestConnectionResult> => {
      const seq = ++healthSeqRef.current;

      if (targetDemoMode) {
        setHealthStatus('demo');
        setHealthError(null);
        const demoTransport = getDemoClient();
        try {
          const data = await demoTransport.getHealth();
          if (healthSeqRef.current !== seq) return { ok: true };
          setHealthData(data);
          await runPapersFetch(demoTransport, seq);
          return { ok: true };
        } catch (err) {
          if (healthSeqRef.current !== seq) return { ok: false };
          const message = err instanceof Error ? err.message : 'Demo health check failed.';
          setHealthError(message);
          return { ok: false, error: message };
        }
      }

      if (!targetBaseUrl.trim()) {
        setHealthStatus('unconfigured');
        setHealthData(null);
        setHealthError(null);
        setIndexedPapers([]);
        setIndexedPapersError(null);
        return { ok: false, error: 'Backend URL is not configured.' };
      }

      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeBaseUrl(targetBaseUrl);
      } catch (err) {
        const message =
          err instanceof PaperLensApiError ? err.message : 'Enter a valid http:// or https:// URL.';
        return { ok: false, error: message };
      }

      setHealthStatus('checking');
      setHealthError(null);

      const transport = createTransportFor(false, normalizedUrl);
      if (!transport) {
        setHealthStatus('unconfigured');
        return { ok: false, error: 'Backend URL is not configured.' };
      }

      try {
        const data = await transport.getHealth();
        if (healthSeqRef.current !== seq) return { ok: true, normalizedUrl };
        setHealthData(data);
        setHealthStatus('connected');
        setHealthError(null);
        await runPapersFetch(transport, seq);
        return { ok: true, normalizedUrl };
      } catch (err) {
        if (healthSeqRef.current !== seq) return { ok: false, normalizedUrl };
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach the Colab backend. Check Backend Settings or switch to Demo Mode.';
        setHealthData(null);
        setHealthStatus('offline');
        setHealthError(message);
        return { ok: false, error: message, normalizedUrl };
      }
    },
    [createTransportFor, getDemoClient, runPapersFetch],
  );

  // Automatic initial GET /health on mount when baseUrl configured or demoMode active
  useEffect(() => {
    if (initialHydration.settings.demoMode) {
      void runHealthCheck(true, '');
    } else if (initialHydration.settings.baseUrl.trim()) {
      void runHealthCheck(false, initialHydration.settings.baseUrl);
    }
    // Intentionally run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveBaseUrl = useCallback(
    async (rawUrl: string): Promise<TestConnectionResult> => {
      if (inFlightRef.current !== null) {
        return {
          ok: false,
          error: 'Wait for the active request to finish before changing the backend URL.',
        };
      }
      const trimmed = rawUrl.trim();
      if (!trimmed) {
        const nextSettings: SettingsStorageEnvelope = {
          ...settingsRef.current,
          baseUrl: '',
        };
        setSettings(nextSettings);
        persistSettings(nextSettings);
        if (!nextSettings.demoMode) {
          healthSeqRef.current += 1;
          setHealthStatus('unconfigured');
          setHealthData(null);
          setHealthError(null);
          setIndexedPapers([]);
        }
        return { ok: true, normalizedUrl: '' };
      }

      let normalized: string;
      try {
        normalized = normalizeBaseUrl(trimmed);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Enter a valid http:// or https:// URL.',
        };
      }

      const nextSettings: SettingsStorageEnvelope = {
        ...settingsRef.current,
        baseUrl: normalized,
      };
      setSettings(nextSettings);
      persistSettings(nextSettings);

      if (nextSettings.demoMode) {
        return { ok: true, normalizedUrl: normalized };
      }

      return runHealthCheck(false, normalized);
    },
    [persistSettings, runHealthCheck],
  );

  const testConnection = useCallback(
    async (rawUrlOverride?: string): Promise<TestConnectionResult> => {
      if (settingsRef.current.demoMode && rawUrlOverride === undefined) {
        return runHealthCheck(true, '');
      }

      const candidate = rawUrlOverride !== undefined ? rawUrlOverride : settingsRef.current.baseUrl;
      if (!candidate.trim()) {
        return {
          ok: false,
          error: 'Enter your Colab ngrok URL (starting with http:// or https://) before testing.',
        };
      }

      let normalized: string;
      try {
        normalized = normalizeBaseUrl(candidate);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Enter a valid http:// or https:// URL.',
        };
      }

      if (normalized !== settingsRef.current.baseUrl) {
        const nextSettings: SettingsStorageEnvelope = {
          ...settingsRef.current,
          baseUrl: normalized,
        };
        setSettings(nextSettings);
        persistSettings(nextSettings);
      }

      return runHealthCheck(false, normalized);
    },
    [persistSettings, runHealthCheck],
  );

  const refreshIndexedPapers = useCallback(async () => {
    const transport = getTransport();
    if (!transport) return;
    const seq = healthSeqRef.current;
    await runPapersFetch(transport, seq);
  }, [getTransport, runPapersFetch]);

  const setDemoMode = useCallback(
    (enabled: boolean) => {
      if (inFlightRef.current !== null) return;
      if (settingsRef.current.demoMode === enabled) return;

      const nextMode: WorkspaceMode = enabled ? 'demo' : 'live';
      const nextSettings: SettingsStorageEnvelope = {
        ...settingsRef.current,
        demoMode: enabled,
      };
      setSettings(nextSettings);
      persistSettings(nextSettings);

      const loaded = loadWorkspace(nextMode);
      if (loaded.recoveryReason) {
        setStorageNotice(loaded.recoveryReason);
      }
      setWorkspace(loaded.data);
      persistWorkspace(nextMode, loaded.data);
      setChatErrors({});
      setChatNotices({});
      setPass2AnswerDrafts({});
      setPass3NotesDrafts({});
      setRequestedPass3NotesTransfer(null);
      setPendingDeleteChatId(null);
      setPendingPaperReplacement(null);
      setPendingSectionSwitch(null);

      if (enabled) {
        void runHealthCheck(true, '');
      } else if (nextSettings.baseUrl.trim()) {
        void runHealthCheck(false, nextSettings.baseUrl);
      } else {
        healthSeqRef.current += 1;
        setHealthStatus('unconfigured');
        setHealthData(null);
        setHealthError(null);
        setIndexedPapers([]);
        setIndexedPapersError(null);
      }
    },
    [persistSettings, persistWorkspace, runHealthCheck],
  );

  const setAutoPinAccurateAnswers = useCallback(
    (enabled: boolean) => {
      setSettings((prev) => {
        const next: SettingsStorageEnvelope = {
          ...prev,
          autoPinAccurateAnswers: enabled,
        };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings],
  );

  const clearLogs = useCallback(() => {
    setSettings((prev) => {
      const next: SettingsStorageEnvelope = {
        ...prev,
        recentLogs: [],
      };
      persistSettings(next);
      return next;
    });
  }, [persistSettings]);

  const dismissStorageNotice = useCallback(() => {
    setStorageNotice(null);
  }, []);

  const setRightDrawerOpen = useCallback((open: boolean) => {
    if (isDesktopRef.current) {
      setRightDrawerDesktopPref(open ? 'open' : 'closed');
    } else {
      setRightDrawerMobileOpen(open);
    }
  }, []);

  const openSettingsModal = useCallback((hint: string | null = null) => {
    setSettingsModalHint(hint);
    setSettingsModalOpen(true);
  }, []);

  const closeSettingsModal = useCallback(() => {
    setSettingsModalOpen(false);
    setSettingsModalHint(null);
  }, []);

  const createNotebook = useCallback((): StudyNotebook => {
    const fresh = createEmptyNotebook();
    setWorkspace((prev) => ({
      ...prev,
      activeChatId: fresh.id,
      chats: [fresh, ...prev.chats],
    }));
    return fresh;
  }, []);

  const selectNotebook = useCallback((chatId: string) => {
    setWorkspace((prev) => {
      if (!prev.chats.some((c) => c.id === chatId)) return prev;
      return {
        ...prev,
        activeChatId: chatId,
      };
    });
  }, []);

  const renameNotebook = useCallback((chatId: string, rawTitle: string): boolean => {
    const trimmed = rawTitle.trim();
    if (!trimmed) {
      return false;
    }
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      chats: prev.chats.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              title: trimmed,
              hasCustomTitle: true,
              updatedAt: nowIso,
            }
          : chat,
      ),
    }));
    return true;
  }, []);

  const updateNotebook = useCallback(
    (chatId: string, updater: (nb: StudyNotebook) => StudyNotebook) => {
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) => (chat.id === chatId ? updater(chat) : chat)),
      }));
    },
    [],
  );

  const deleteNotebook = useCallback((chatId: string) => {
    if (inFlightRef.current?.chatId === chatId) return;
    setWorkspace((prev) => {
      const remaining = prev.chats.filter((c) => c.id !== chatId);
      if (remaining.length === 0) {
        const fresh = createEmptyNotebook();
        return {
          ...prev,
          activeChatId: fresh.id,
          chats: [fresh],
        };
      }
      const nextActive =
        prev.activeChatId === chatId
          ? [...remaining].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0].id
          : prev.activeChatId;
      return {
        ...prev,
        activeChatId: nextActive,
        chats: remaining,
      };
    });
  }, []);

  const requestDeleteNotebook = useCallback((chatId: string) => {
    if (inFlightRef.current?.chatId === chatId) return;
    setPendingDeleteChatId(chatId);
  }, []);

  const cancelDeleteNotebook = useCallback(() => {
    setPendingDeleteChatId(null);
  }, []);

  const confirmDeleteNotebook = useCallback(() => {
    if (!pendingDeleteChatId) return;
    if (inFlightRef.current?.chatId === pendingDeleteChatId) {
      setPendingDeleteChatId(null);
      return;
    }
    deleteNotebook(pendingDeleteChatId);
    setPendingDeleteChatId(null);
  }, [deleteNotebook, pendingDeleteChatId]);

  const setActivePass = useCallback((pass: PassNumber) => {
    setWorkspace((prev) => ({
      ...prev,
      chats: prev.chats.map((chat) =>
        chat.id === prev.activeChatId ? { ...chat, currentPass: pass } : chat,
      ),
    }));
  }, []);

  const cachePaperMetadata = useCallback((meta: CachedPaperMetadata) => {
    setWorkspace((prev) => ({
      ...prev,
      paperMetadataCache: {
        ...prev.paperMetadataCache,
        [meta.paperId]: meta,
      },
    }));
  }, []);

  const setChatError = useCallback((chatId: string, message: string | null) => {
    setChatErrors((prev) => {
      if (message === null) {
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: message };
    });
  }, []);

  const setChatNotice = useCallback((chatId: string, message: string | null) => {
    setChatNotices((prev) => {
      if (message === null) {
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: message };
    });
  }, []);

  const attachOrPromptPaper = useCallback(
    (chatId: string, paper: PaperAttachmentInput, nowIso = new Date().toISOString()) => {
      const targetChat = workspaceRef.current.chats.find((c) => c.id === chatId);
      if (!targetChat) return;

      if (targetChat.messages.length === 0 || targetChat.paperId === paper.paperId) {
        updateNotebook(chatId, (nb) => applyPaperBinding(nb, paper, { nowIso }));
      } else {
        setPendingPaperReplacement({ chatId, paper });
      }
    },
    [updateNotebook],
  );

  const uploadPaperFiles = useCallback(
    async (files: FileList | File[], targetChatId?: string) => {
      if (inFlightRef.current !== null) return;
      const list = Array.from(files);
      if (list.length === 0) return;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      setChatError(originChatId, null);
      setChatNotice(originChatId, null);

      const file = list[0];
      const validationError = validatePdfFile(file);
      if (validationError) {
        setChatError(originChatId, validationError);
        return;
      }

      if (list.length > 1) {
        setChatNotice(
          originChatId,
          `Multiple files dropped — processing only "${file.name}".`,
        );
      }

      if (!settingsRef.current.demoMode && settingsRef.current.baseUrl.trim() === '') {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
        );
        return;
      }

      const transport = getTransport();
      if (!transport) {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
        );
        return;
      }

      const requestId = ++requestIdRef.current;
      const abortController = new AbortController();
      const lock: InFlightState = {
        requestId,
        chatId: originChatId,
        operation: 'upload',
        startedAt: Date.now(),
        abortController,
      };
      setInFlight(lock);

      const getCurrentInFlightRequestId = () => inFlightRef.current?.requestId ?? null;

      try {
        const res = await transport.uploadPdf(file, { signal: abortController.signal });
        if (getCurrentInFlightRequestId() !== requestId) {
          return;
        }

        setInFlight(null);

        const nowIso = new Date().toISOString();
        const cachedMeta: CachedPaperMetadata = {
          paperId: res.paper_id,
          filename: res.filename,
          numChunks: res.num_chunks,
          sections: [...res.sections],
          cachedAt: nowIso,
        };

        cachePaperMetadata(cachedMeta);
        setIndexedPapers((prev) =>
          prev.includes(res.paper_id) ? prev : [...prev, res.paper_id].sort(),
        );

        attachOrPromptPaper(originChatId, cachedMeta, nowIso);
      } catch (err) {
        if (getCurrentInFlightRequestId() !== requestId) {
          return;
        }
        setInFlight(null);

        if (err instanceof PaperLensApiError && err.code === 'ABORTED') {
          setChatNotice(originChatId, 'Upload cancelled on client.');
          return;
        }

        setChatError(
          originChatId,
          err instanceof Error ? err.message : 'Unable to upload PDF. Please try again.',
        );
      }
    },
    [
      attachOrPromptPaper,
      cachePaperMetadata,
      getTransport,
      openSettingsModal,
      setChatError,
      setChatNotice,
      setInFlight,
    ],
  );

  const selectIndexedPaper = useCallback(
    (paperId: string, targetChatId?: string) => {
      if (inFlightRef.current !== null) return;
      const trimmedId = paperId.trim();
      if (!trimmedId) return;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      setChatError(originChatId, null);

      const cached = workspaceRef.current.paperMetadataCache[trimmedId];
      const paper: PaperAttachmentInput = cached
        ? {
            paperId: cached.paperId,
            filename: cached.filename,
            numChunks: cached.numChunks,
            sections: [...cached.sections],
          }
        : {
            paperId: trimmedId,
            filename: trimmedId,
            numChunks: null,
            sections: [],
          };

      attachOrPromptPaper(originChatId, paper);
    },
    [attachOrPromptPaper, setChatError],
  );

  const setPass2AnswerDraft = useCallback((chatId: string, draft: string) => {
    setPass2AnswerDrafts((prev) => {
      if ((prev[chatId] ?? '') === draft) return prev;
      if (draft === '') {
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: draft };
    });
  }, []);

  const setPass3NotesDraft = useCallback((chatId: string, draft: string) => {
    setPass3NotesDrafts((prev) => {
      if ((prev[chatId] ?? '') === draft) return prev;
      if (draft === '') {
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: draft };
    });
  }, []);

  const mergePass3NotesDraft = useCallback((chatId: string, notes: readonly string[]) => {
    setPass3NotesDrafts((prev) => {
      const current = prev[chatId] ?? '';
      const merged = mergePinnedNotesIntoDraft(current, notes);
      if (merged === current) return prev;
      return { ...prev, [chatId]: merged };
    });
  }, []);

  const resolvePaperReplacement = useCallback(
    (choice: 'new_notebook' | 'replace_current' | 'cancel') => {
      const pending = pendingPaperReplacement;
      setPendingPaperReplacement(null);
      if (!pending || choice === 'cancel') return;

      const nowIso = new Date().toISOString();
      if (choice === 'new_notebook') {
        const fresh = createNotebookWithPaper(pending.paper, nowIso);
        setWorkspace((prev) => ({
          ...prev,
          activeChatId: fresh.id,
          chats: [fresh, ...prev.chats],
        }));
        return;
      }

      updateNotebook(pending.chatId, (nb) =>
        applyPaperBinding(nb, pending.paper, { replaceInPlace: true, nowIso }),
      );
      setPass2AnswerDraft(pending.chatId, '');
    },
    [pendingPaperReplacement, setPass2AnswerDraft, updateNotebook],
  );

  const applySectionSelectionForPass2 = useCallback(
    (chatId: string, sectionQuery: string) => {
      setPass2AnswerDraft(chatId, '');
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) =>
          chat.id === chatId ? { ...chat, currentPass: 2, pendingQuestion: null } : chat,
        ),
      }));
      setRequestedSectionQuery({
        chatId,
        sectionQuery,
        seq: ++sectionSeqRef.current,
      });
    },
    [setPass2AnswerDraft],
  );

  const selectSectionForPass2 = useCallback(
    (sectionQuery: string) => {
      const trimmed = sectionQuery.trim();
      if (!trimmed) return;
      const chatId = workspaceRef.current.activeChatId;
      const targetChat = workspaceRef.current.chats.find((c) => c.id === chatId);
      const currentDraft = pass2AnswerDraftsRef.current[chatId] ?? '';

      if (targetChat?.pendingQuestion !== null && currentDraft.trim().length > 0) {
        setPendingSectionSwitch({ chatId, sectionQuery: trimmed });
        return;
      }

      applySectionSelectionForPass2(chatId, trimmed);
    },
    [applySectionSelectionForPass2],
  );

  const confirmSectionSwitch = useCallback(() => {
    const pending = pendingSectionSwitch;
    setPendingSectionSwitch(null);
    if (!pending) return;
    applySectionSelectionForPass2(pending.chatId, pending.sectionQuery);
  }, [applySectionSelectionForPass2, pendingSectionSwitch]);

  const cancelSectionSwitch = useCallback(() => {
    setPendingSectionSwitch(null);
  }, []);

  const executeInference = useCallback(
    async <TResult,>(
      options: ExecuteInferenceOptions<TResult>,
    ): Promise<ExecuteInferenceResult<TResult>> => {
      if (inFlightRef.current !== null) {
        return { ok: false, reason: 'locked' };
      }

      const originChatId = options.chatId ?? workspaceRef.current.activeChatId;
      setChatError(originChatId, null);
      setChatNotice(originChatId, null);

      if (!settingsRef.current.demoMode && settingsRef.current.baseUrl.trim() === '') {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before running analysis.',
        );
        return { ok: false, reason: 'unconfigured' };
      }

      const transport = getTransport();
      if (!transport) {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before running analysis.',
        );
        return { ok: false, reason: 'unconfigured' };
      }

      const requestId = ++requestIdRef.current;
      const abortController = new AbortController();
      const lock: InFlightState = {
        requestId,
        chatId: originChatId,
        operation: options.operation,
        startedAt: Date.now(),
        abortController,
        optimisticUserMessage: options.optimisticUserMessage,
      };
      setInFlight(lock);

      const getCurrentInFlightRequestId = () => inFlightRef.current?.requestId ?? null;

      try {
        const result = await options.execute(transport, abortController.signal);
        if (getCurrentInFlightRequestId() !== requestId) {
          return { ok: false, reason: 'aborted' };
        }

        setInFlight(null);
        const nowIso = new Date().toISOString();
        updateNotebook(originChatId, (nb) =>
          options.onCommit(nb, result, {
            nowIso,
            optimisticUserMessage: options.optimisticUserMessage,
          }),
        );
        return { ok: true, result };
      } catch (err) {
        if (getCurrentInFlightRequestId() !== requestId) {
          return { ok: false, reason: 'aborted' };
        }

        setInFlight(null);

        if (err instanceof PaperLensApiError && err.code === 'ABORTED') {
          setChatNotice(
            originChatId,
            'Request cancelled on client. Note: the Colab GPU may finish the previous run before accepting the next request.',
          );
          return { ok: false, reason: 'aborted' };
        }

        setChatError(
          originChatId,
          err instanceof Error ? err.message : 'Inference request failed. Please try again.',
        );
        return { ok: false, reason: 'error' };
      }
    },
    [getTransport, openSettingsModal, setChatError, setChatNotice, setInFlight, updateNotebook],
  );

  const runPass1Triage = useCallback(
    async (targetChatId?: string): Promise<boolean> => {
      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const optimisticUserMessage: UserPass1Message = {
        id: createMessageId('u_p1'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass1',
        label: 'Run Pass 1: Triage & Context',
      };

      const outcome = await executeInference({
        operation: 'pass1',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) => transport.runPass1(paperId, { signal }),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantMsg: AssistantPass1Message = {
            id: createMessageId('a_p1'),
            createdAt: nowIso,
            kind: 'assistant_pass1',
            output: response.output,
            metrics: response.metrics,
          };
          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            messages: [...nb.messages, ...appended],
          };
        },
      });

      return outcome.ok;
    },
    [executeInference],
  );

  const askPass2Question = useCallback(
    async (
      sectionQuery: string,
      difficulty: Difficulty,
      targetChatId?: string,
    ): Promise<boolean> => {
      const trimmedQuery = sectionQuery.trim();
      if (!trimmedQuery) return false;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const optimisticUserMessage: UserPass2QuestionMessage = {
        id: createMessageId('u_p2q'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass2_question',
        sectionQuery: trimmedQuery,
        difficulty,
      };

      const outcome = await executeInference({
        operation: 'pass2_question',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) =>
          transport.runPass2Question(
            {
              paper_id: paperId,
              section_query: trimmedQuery,
              difficulty,
            },
            { signal },
          ),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantId = createMessageId('a_p2q');
          const assistantMsg: AssistantPass2QuestionMessage = {
            id: assistantId,
            createdAt: nowIso,
            kind: 'assistant_pass2_question',
            sectionQuery: trimmedQuery,
            sectionMatched: response.section_matched,
            pages: [...response.pages],
            output: response.output,
            metrics: response.metrics,
          };
          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            currentPass: 2,
            pendingQuestion: {
              question: response.output.question,
              sectionQuery: trimmedQuery,
              sectionMatched: response.section_matched,
              pages: [...response.pages],
              difficulty: response.output.difficulty_level,
              messageId: assistantId,
            },
            messages: [...nb.messages, ...appended],
          };
        },
      });

      if (outcome.ok) {
        setPass2AnswerDraft(originChatId, '');
      }

      return outcome.ok;
    },
    [executeInference, setPass2AnswerDraft],
  );

  const submitPass2Answer = useCallback(
    async (studentAnswer: string, targetChatId?: string): Promise<boolean> => {
      const trimmedAnswer = studentAnswer.trim();
      if (!trimmedAnswer) return false;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId || !targetNotebook.pendingQuestion) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const pending = targetNotebook.pendingQuestion;
      const optimisticUserMessage: UserPass2AnswerMessage = {
        id: createMessageId('u_p2a'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass2_answer',
        question: pending.question,
        sectionQuery: pending.sectionQuery,
        studentAnswer: trimmedAnswer,
      };

      const outcome = await executeInference({
        operation: 'pass2_grade',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) =>
          transport.runPass2Grade(
            {
              paper_id: paperId,
              section_query: pending.sectionQuery,
              question: pending.question,
              student_answer: trimmedAnswer,
            },
            { signal },
          ),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantId = createMessageId('a_p2g');
          const assistantMsg: AssistantPass2GradeMessage = {
            id: assistantId,
            createdAt: nowIso,
            kind: 'assistant_pass2_grade',
            question: pending.question,
            sectionQuery: pending.sectionQuery,
            sectionMatched: pending.sectionMatched,
            studentAnswer: trimmedAnswer,
            output: response.output,
            metrics: response.metrics,
          };

          const shouldAutoPin =
            settingsRef.current.autoPinAccurateAnswers &&
            !response.output.is_distorted &&
            response.output.accuracy_score >= 70 &&
            !nb.pinnedNotes.some((n) => n.sourceMessageId === assistantId);

          const nextPinnedNotes: PinnedNote[] = shouldAutoPin
            ? [
                ...nb.pinnedNotes,
                {
                  id: createMessageId('note'),
                  text: trimmedAnswer,
                  sourceMessageId: assistantId,
                  section: pending.sectionMatched,
                  isDistorted: false,
                  createdAt: nowIso,
                },
              ]
            : nb.pinnedNotes;

          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            pendingQuestion: null,
            pinnedNotes: nextPinnedNotes,
            messages: [...nb.messages, ...appended],
          };
        },
      });

      if (outcome.ok) {
        setPass2AnswerDraft(originChatId, '');
      }

      return outcome.ok;
    },
    [executeInference, setPass2AnswerDraft],
  );

  const skipPendingQuestion = useCallback(
    (targetChatId?: string) => {
      if (inFlightRef.current !== null) return;
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      setPass2AnswerDraft(chatId, '');
      updateNotebook(chatId, (nb) => ({
        ...nb,
        pendingQuestion: null,
      }));
    },
    [setPass2AnswerDraft, updateNotebook],
  );

  const togglePinGradeMessage = useCallback(
    (gradeMessageId: string, targetChatId?: string) => {
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      updateNotebook(chatId, (nb) => {
        const existingIndex = nb.pinnedNotes.findIndex(
          (note) => note.sourceMessageId === gradeMessageId,
        );
        if (existingIndex >= 0) {
          return {
            ...nb,
            updatedAt: nowIso,
            pinnedNotes: nb.pinnedNotes.filter((note) => note.sourceMessageId !== gradeMessageId),
          };
        }

        const gradeMsg = nb.messages.find(
          (msg): msg is AssistantPass2GradeMessage =>
            msg.kind === 'assistant_pass2_grade' && msg.id === gradeMessageId,
        );
        if (!gradeMsg) return nb;

        const text = gradeMsg.studentAnswer.trim();
        if (!text) return nb;

        const newNote: PinnedNote = {
          id: createMessageId('note'),
          text,
          sourceMessageId: gradeMsg.id,
          section: gradeMsg.sectionMatched,
          isDistorted: gradeMsg.output.is_distorted,
          createdAt: nowIso,
        };

        return {
          ...nb,
          updatedAt: nowIso,
          pinnedNotes: [...nb.pinnedNotes, newNote],
        };
      });
    },
    [updateNotebook],
  );

  const addPinnedNote = useCallback(
    (text: string, targetChatId?: string): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      const note: PinnedNote = {
        id: createMessageId('note'),
        text: trimmed,
        createdAt: nowIso,
      };
      updateNotebook(chatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        pinnedNotes: [...nb.pinnedNotes, note],
      }));
      return true;
    },
    [updateNotebook],
  );

  const updatePinnedNote = useCallback(
    (noteId: string, text: string, targetChatId?: string): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      updateNotebook(chatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        pinnedNotes: nb.pinnedNotes.map((note) =>
          note.id === noteId ? { ...note, text: trimmed } : note,
        ),
      }));
      return true;
    },
    [updateNotebook],
  );

  const deletePinnedNote = useCallback(
    (noteId: string, targetChatId?: string) => {
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      updateNotebook(chatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        pinnedNotes: nb.pinnedNotes.filter((note) => note.id !== noteId),
      }));
    },
    [updateNotebook],
  );

  const sendPinnedNotesToPass3 = useCallback(() => {
    const chatId = workspaceRef.current.activeChatId;
    const targetChat = workspaceRef.current.chats.find((c) => c.id === chatId);
    if (!targetChat || !targetChat.paperId || targetChat.pinnedNotes.length === 0) {
      return;
    }

    const notes = targetChat.pinnedNotes.map((n) => n.text.trim()).filter(Boolean);
    if (notes.length === 0) return;

    // Switch to Pass 3 WITHOUT clearing any active Pass 2 pendingQuestion
    setWorkspace((prev) => ({
      ...prev,
      chats: prev.chats.map((chat) =>
        chat.id === chatId ? { ...chat, currentPass: 3 } : chat,
      ),
    }));
    setRequestedPass3NotesTransfer({
      chatId,
      notes,
      seq: ++pass3TransferSeqRef.current,
    });
  }, []);

  const runPass3Synthesis = useCallback(
    async (verifiedStudentNotes: string, targetChatId?: string): Promise<boolean> => {
      const trimmedNotes = verifiedStudentNotes.trim();
      if (!trimmedNotes) return false;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const optimisticUserMessage: UserPass3Message = {
        id: createMessageId('u_p3'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass3',
        verifiedStudentNotes: trimmedNotes,
      };

      const outcome = await executeInference({
        operation: 'pass3',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) =>
          transport.runPass3Synthesize(
            {
              paper_id: paperId,
              verified_student_notes: trimmedNotes,
            },
            { signal },
          ),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantMsg: AssistantPass3Message = {
            id: createMessageId('a_p3'),
            createdAt: nowIso,
            kind: 'assistant_pass3',
            verifiedStudentNotes: trimmedNotes,
            output: response.output,
            metrics: response.metrics,
          };
          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            messages: [...nb.messages, ...appended],
          };
        },
      });

      if (outcome.ok) {
        setPass3NotesDraft(originChatId, '');
      }

      return outcome.ok;
    },
    [executeInference, setPass3NotesDraft],
  );

  const cancelInFlight = useCallback(() => {
    const current = inFlightRef.current;
    if (!current) return;
    setInFlight(null);
    current.abortController.abort();
    const notice =
      current.operation === 'upload'
        ? 'Upload cancelled on client.'
        : 'Request cancelled on client. Note: the Colab GPU may finish the previous run before accepting the next request.';
    setChatNotice(current.chatId, notice);
  }, [setChatNotice, setInFlight]);

  const activeNotebook = useMemo(() => {
    return (
      workspace.chats.find((chat) => chat.id === workspace.activeChatId) ?? workspace.chats[0]
    );
  }, [workspace]);

  const rightDrawerOpen = isDesktop
    ? rightDrawerDesktopPref === 'auto'
      ? Boolean(activeNotebook.paperId)
      : rightDrawerDesktopPref === 'open'
    : rightDrawerMobileOpen;

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      settings,
      workspace,
      mode,
      activeNotebook,
      healthStatus,
      healthData,
      healthError,
      indexedPapers,
      indexedPapersLoading,
      indexedPapersError,
      inFlight,
      chatErrors,
      chatNotices,
      storageNotice,
      isDesktop,
      sidebarOpen,
      mobileSidebarOpen,
      rightDrawerOpen,
      settingsModalOpen,
      settingsModalHint,
      pendingDeleteChatId,
      pendingPaperReplacement,
      pendingSectionSwitch,
      requestedSectionQuery,
      requestedPass3NotesTransfer,
      pass2AnswerDrafts,
      pass3NotesDrafts,
      getTransport,
      saveBaseUrl,
      testConnection,
      refreshIndexedPapers,
      setDemoMode,
      setAutoPinAccurateAnswers,
      clearLogs,
      dismissStorageNotice,
      setSidebarOpen,
      setMobileSidebarOpen,
      setRightDrawerOpen,
      openSettingsModal,
      closeSettingsModal,
      createNotebook,
      selectNotebook,
      renameNotebook,
      requestDeleteNotebook,
      cancelDeleteNotebook,
      confirmDeleteNotebook,
      updateNotebook,
      deleteNotebook,
      setActivePass,
      cachePaperMetadata,
      uploadPaperFiles,
      selectIndexedPaper,
      resolvePaperReplacement,
      selectSectionForPass2,
      confirmSectionSwitch,
      cancelSectionSwitch,
      setPass2AnswerDraft,
      askPass2Question,
      submitPass2Answer,
      skipPendingQuestion,
      togglePinGradeMessage,
      addPinnedNote,
      updatePinnedNote,
      deletePinnedNote,
      sendPinnedNotesToPass3,
      setPass3NotesDraft,
      mergePass3NotesDraft,
      runPass3Synthesis,
      executeInference,
      runPass1Triage,
      setInFlight,
      cancelInFlight,
      setChatError,
      setChatNotice,
    }),
    [
      settings,
      workspace,
      mode,
      activeNotebook,
      healthStatus,
      healthData,
      healthError,
      indexedPapers,
      indexedPapersLoading,
      indexedPapersError,
      inFlight,
      chatErrors,
      chatNotices,
      storageNotice,
      isDesktop,
      sidebarOpen,
      mobileSidebarOpen,
      rightDrawerOpen,
      settingsModalOpen,
      settingsModalHint,
      pendingDeleteChatId,
      pendingPaperReplacement,
      pendingSectionSwitch,
      requestedSectionQuery,
      requestedPass3NotesTransfer,
      pass2AnswerDrafts,
      pass3NotesDrafts,
      getTransport,
      saveBaseUrl,
      testConnection,
      refreshIndexedPapers,
      setDemoMode,
      setAutoPinAccurateAnswers,
      clearLogs,
      dismissStorageNotice,
      setRightDrawerOpen,
      openSettingsModal,
      closeSettingsModal,
      createNotebook,
      selectNotebook,
      renameNotebook,
      requestDeleteNotebook,
      cancelDeleteNotebook,
      confirmDeleteNotebook,
      updateNotebook,
      deleteNotebook,
      setActivePass,
      cachePaperMetadata,
      uploadPaperFiles,
      selectIndexedPaper,
      resolvePaperReplacement,
      selectSectionForPass2,
      confirmSectionSwitch,
      cancelSectionSwitch,
      setPass2AnswerDraft,
      askPass2Question,
      submitPass2Answer,
      skipPendingQuestion,
      togglePinGradeMessage,
      addPinnedNote,
      updatePinnedNote,
      deletePinnedNote,
      sendPinnedNotesToPass3,
      setPass3NotesDraft,
      mergePass3NotesDraft,
      runPass3Synthesis,
      executeInference,
      runPass1Triage,
      setInFlight,
      cancelInFlight,
      setChatError,
      setChatNotice,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceStore(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaceStore must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
