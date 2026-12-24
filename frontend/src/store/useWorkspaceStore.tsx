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
  BackendConnectionStatus,
  CachedPaperMetadata,
  ConnectionLogEntry,
  HealthResponse,
  InFlightState,
  PaperLensTransport,
  PassNumber,
  SettingsStorageEnvelope,
  StudyNotebook,
  WorkspaceMode,
  WorkspaceStorageEnvelope,
} from '../types/paperlens';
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
  storageNotice: string | null;
  sidebarOpen: boolean;
  mobileSidebarOpen: boolean;
  rightDrawerOpen: boolean;
  settingsModalOpen: boolean;
  settingsModalHint: string | null;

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

  // Workspace & notebook mutation seams for downstream tickets
  createNotebook: () => StudyNotebook;
  selectNotebook: (chatId: string) => void;
  updateNotebook: (chatId: string, updater: (nb: StudyNotebook) => StudyNotebook) => void;
  deleteNotebook: (chatId: string) => void;
  setActivePass: (pass: PassNumber) => void;
  cachePaperMetadata: (meta: CachedPaperMetadata) => void;
  setInFlight: (next: InFlightState | null) => void;
  setChatError: (chatId: string, message: string | null) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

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

  const [inFlight, setInFlight] = useState<InFlightState | null>(null);
  const [chatErrors, setChatErrors] = useState<Record<string, string>>({});

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsModalHint, setSettingsModalHint] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const healthSeqRef = useRef(0);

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

  // Ensure initial workspace is persisted on first launch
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
      if (inFlight !== null) return;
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
    [inFlight, persistSettings, persistWorkspace, runHealthCheck],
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

  const setActivePass = useCallback(
    (pass: PassNumber) => {
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) =>
          chat.id === prev.activeChatId ? { ...chat, currentPass: pass } : chat,
        ),
      }));
    },
    [],
  );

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

  const activeNotebook = useMemo(() => {
    return (
      workspace.chats.find((chat) => chat.id === workspace.activeChatId) ?? workspace.chats[0]
    );
  }, [workspace]);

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
      storageNotice,
      sidebarOpen,
      mobileSidebarOpen,
      rightDrawerOpen,
      settingsModalOpen,
      settingsModalHint,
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
      updateNotebook,
      deleteNotebook,
      setActivePass,
      cachePaperMetadata,
      setInFlight,
      setChatError,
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
      storageNotice,
      sidebarOpen,
      mobileSidebarOpen,
      rightDrawerOpen,
      settingsModalOpen,
      settingsModalHint,
      getTransport,
      saveBaseUrl,
      testConnection,
      refreshIndexedPapers,
      setDemoMode,
      setAutoPinAccurateAnswers,
      clearLogs,
      dismissStorageNotice,
      openSettingsModal,
      closeSettingsModal,
      createNotebook,
      selectNotebook,
      updateNotebook,
      deleteNotebook,
      setActivePass,
      cachePaperMetadata,
      setChatError,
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
