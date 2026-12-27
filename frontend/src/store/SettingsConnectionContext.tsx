import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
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
  SettingsStorageEnvelope,
  ThemeMode,
  WorkspaceMode,
} from '../types/paperlens';
import { MAX_CONNECTION_LOGS, loadWorkspace, saveSettings } from '../utils/storage';

export interface TestConnectionResult {
  ok: boolean;
  error?: string;
  normalizedUrl?: string;
}

export interface SettingsConnectionContextValue {
  settings: SettingsStorageEnvelope;
  mode: WorkspaceMode;
  healthStatus: BackendConnectionStatus;
  healthData: HealthResponse | null;
  healthError: string | null;
  indexedPapers: string[];
  indexedPapersLoading: boolean;
  indexedPapersError: string | null;
  storageNotice: string | null;
  getTransport: () => PaperLensTransport | null;
  saveBaseUrl: (rawUrl: string) => Promise<TestConnectionResult>;
  testConnection: (rawUrlOverride?: string) => Promise<TestConnectionResult>;
  retryConnection: () => Promise<TestConnectionResult>;
  refreshIndexedPapers: () => Promise<void>;
  addIndexedPaper: (paperId: string) => void;
  setDemoMode: (enabled: boolean) => void;
  setAutoPinAccurateAnswers: (enabled: boolean) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  clearLogs: () => void;
  dismissStorageNotice: () => void;
  reportStorageNotice: (message: string) => void;
}

const SettingsConnectionContext = createContext<SettingsConnectionContextValue | null>(null);

export interface SettingsConnectionProviderProps {
  children: ReactNode;
  initialSettings: SettingsStorageEnvelope;
  initialDemoPaperCache?: Record<string, CachedPaperMetadata>;
  initialStorageNotice: string | null;
  inFlightRef: RefObject<InFlightState | null>;
  fetchImpl?: typeof fetch;
  demoDelayMs?: number;
}

export function SettingsConnectionProvider({
  children,
  initialSettings,
  initialDemoPaperCache,
  initialStorageNotice,
  inFlightRef,
  fetchImpl,
  demoDelayMs,
}: SettingsConnectionProviderProps) {
  const [settings, setSettings] = useState<SettingsStorageEnvelope>(initialSettings);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialStorageNotice);

  const mode: WorkspaceMode = settings.demoMode ? 'demo' : 'live';

  const [healthStatus, setHealthStatus] = useState<BackendConnectionStatus>(() => {
    if (initialSettings.demoMode) return 'demo';
    if (!initialSettings.baseUrl) return 'unconfigured';
    return 'checking';
  });
  const [healthData, setHealthData] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [indexedPapers, setIndexedPapers] = useState<string[]>([]);
  const [indexedPapersLoading, setIndexedPapersLoading] = useState(false);
  const [indexedPapersError, setIndexedPapersError] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const healthSeqRef = useRef(0);
  const initialDemoCacheRef = useRef(initialDemoPaperCache);

  const reportStorageNotice = useCallback((message: string) => {
    setStorageNotice(message);
  }, []);

  const dismissStorageNotice = useCallback(() => {
    setStorageNotice(null);
  }, []);

  const persistSettings = useCallback((next: SettingsStorageEnvelope) => {
    const res = saveSettings(next);
    if (!res.ok && res.quotaExceeded && res.error) {
      setStorageNotice(res.error);
    }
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
      const cachedMap =
        initialDemoCacheRef.current ?? loadWorkspace('demo').data.paperMetadataCache;
      const cachedPapers = Object.values(cachedMap);
      demoClientRef.current = createDemoPaperLensClient({
        delayMs: demoDelayMs,
        initialPaperIds: Object.keys(cachedMap),
        initialPapers: cachedPapers,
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

  const runPapersFetch = useCallback(async (transport: PaperLensTransport, seq: number) => {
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
  }, []);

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
    if (initialSettings.demoMode) {
      void runHealthCheck(true, '');
    } else if (initialSettings.baseUrl.trim()) {
      void runHealthCheck(false, initialSettings.baseUrl);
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
    [inFlightRef, persistSettings, runHealthCheck],
  );

  // Strictly read-only GET /health probe: never mutates persisted settings.baseUrl
  const testConnection = useCallback(
    async (rawUrlOverride?: string): Promise<TestConnectionResult> => {
      if (settingsRef.current.demoMode && rawUrlOverride === undefined) {
        return runHealthCheck(true, '');
      }

      const candidate =
        rawUrlOverride !== undefined ? rawUrlOverride : settingsRef.current.baseUrl;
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

      return runHealthCheck(false, normalized);
    },
    [runHealthCheck],
  );

  const retryConnection = useCallback(async (): Promise<TestConnectionResult> => {
    if (settingsRef.current.demoMode) {
      return runHealthCheck(true, '');
    }
    return runHealthCheck(false, settingsRef.current.baseUrl);
  }, [runHealthCheck]);

  const refreshIndexedPapers = useCallback(async () => {
    const transport = getTransport();
    if (!transport) return;
    const seq = healthSeqRef.current;
    await runPapersFetch(transport, seq);
  }, [getTransport, runPapersFetch]);

  const addIndexedPaper = useCallback((paperId: string) => {
    setIndexedPapers((prev) => (prev.includes(paperId) ? prev : [...prev, paperId].sort()));
  }, []);

  const setDemoMode = useCallback(
    (enabled: boolean) => {
      if (inFlightRef.current !== null) return;
      if (settingsRef.current.demoMode === enabled) return;

      const nextSettings: SettingsStorageEnvelope = {
        ...settingsRef.current,
        demoMode: enabled,
      };
      setSettings(nextSettings);
      persistSettings(nextSettings);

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
    [inFlightRef, persistSettings, runHealthCheck],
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

  const theme: ThemeMode = settings.theme === 'light' ? 'light' : 'dark';

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
    }
  }, [theme]);

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setSettings((prev) => {
        const next: SettingsStorageEnvelope = {
          ...prev,
          theme: nextTheme,
        };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings],
  );

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const nextTheme: ThemeMode = prev.theme === 'light' ? 'dark' : 'light';
      const next: SettingsStorageEnvelope = {
        ...prev,
        theme: nextTheme,
      };
      persistSettings(next);
      return next;
    });
  }, [persistSettings]);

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

  const value = useMemo<SettingsConnectionContextValue>(
    () => ({
      settings,
      mode,
      healthStatus,
      healthData,
      healthError,
      indexedPapers,
      indexedPapersLoading,
      indexedPapersError,
      storageNotice,
      getTransport,
      saveBaseUrl,
      testConnection,
      retryConnection,
      refreshIndexedPapers,
      addIndexedPaper,
      setDemoMode,
      setAutoPinAccurateAnswers,
      theme,
      setTheme,
      toggleTheme,
      clearLogs,
      dismissStorageNotice,
      reportStorageNotice,
    }),
    [
      settings,
      mode,
      healthStatus,
      healthData,
      healthError,
      indexedPapers,
      indexedPapersLoading,
      indexedPapersError,
      storageNotice,
      getTransport,
      saveBaseUrl,
      testConnection,
      retryConnection,
      refreshIndexedPapers,
      addIndexedPaper,
      setDemoMode,
      setAutoPinAccurateAnswers,
      theme,
      setTheme,
      toggleTheme,
      clearLogs,
      dismissStorageNotice,
      reportStorageNotice,
    ],
  );

  return (
    <SettingsConnectionContext.Provider value={value}>
      {children}
    </SettingsConnectionContext.Provider>
  );
}

export function useSettingsConnection(): SettingsConnectionContextValue {
  const ctx = useContext(SettingsConnectionContext);
  if (!ctx) {
    throw new Error('useSettingsConnection must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
