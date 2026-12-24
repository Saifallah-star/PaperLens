import { DEMO_SEED_PAPER } from '../api/demoClient';
import type {
  CachedPaperMetadata,
  ConnectionLogEntry,
  SettingsStorageEnvelope,
  StudyNotebook,
  WorkspaceMode,
  WorkspaceStorageEnvelope,
} from '../types/paperlens';

export const SETTINGS_STORAGE_KEY = 'paperlens.settings.v1';
export const LIVE_WORKSPACE_STORAGE_KEY = 'paperlens.workspace.live.v1';
export const DEMO_WORKSPACE_STORAGE_KEY = 'paperlens.workspace.demo.v1';
export const CURRENT_SCHEMA_VERSION = 1 as const;
export const MAX_CONNECTION_LOGS = 20;

export interface StorageLoadResult<T> {
  data: T;
  recovered: boolean;
  recoveryReason?: string;
}

export interface StorageWriteResult {
  ok: boolean;
  quotaExceeded?: boolean;
  error?: string;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyNotebook(nowIso = new Date().toISOString()): StudyNotebook {
  return {
    id: generateId('nb'),
    title: 'New Study Notebook',
    hasCustomTitle: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    paperId: null,
    filename: null,
    numChunks: null,
    sections: [],
    paperContextStartMessageId: null,
    currentPass: 1,
    pendingQuestion: null,
    pinnedNotes: [],
    messages: [],
  };
}

export function createDemoSeedNotebook(nowIso = new Date().toISOString()): StudyNotebook {
  return {
    id: generateId('demo_nb'),
    title: DEMO_SEED_PAPER.filename,
    hasCustomTitle: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    paperId: DEMO_SEED_PAPER.paperId,
    filename: DEMO_SEED_PAPER.filename,
    numChunks: DEMO_SEED_PAPER.numChunks,
    sections: [...DEMO_SEED_PAPER.sections],
    paperContextStartMessageId: null,
    currentPass: 1,
    pendingQuestion: null,
    pinnedNotes: [],
    messages: [],
  };
}

export function createDefaultSettings(): SettingsStorageEnvelope {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    baseUrl: '',
    demoMode: false,
    autoPinAccurateAnswers: true,
    recentLogs: [],
  };
}

export function createDefaultWorkspace(mode: WorkspaceMode): WorkspaceStorageEnvelope {
  const nowIso = new Date().toISOString();
  if (mode === 'demo') {
    const seedChat = createDemoSeedNotebook(nowIso);
    const seedMeta: CachedPaperMetadata = {
      ...DEMO_SEED_PAPER,
      sections: [...DEMO_SEED_PAPER.sections],
      cachedAt: nowIso,
    };
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeChatId: seedChat.id,
      paperMetadataCache: {
        [DEMO_SEED_PAPER.paperId]: seedMeta,
      },
      chats: [seedChat],
    };
  }

  const starter = createEmptyNotebook(nowIso);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeChatId: starter.id,
    paperMetadataCache: {},
    chats: [starter],
  };
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isQuotaExceededError(error: unknown): boolean {
  if (error instanceof DOMException) {
    return (
      error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014
    );
  }
  return false;
}

function isValidLogEntry(value: unknown): value is ConnectionLogEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.timestamp === 'string' &&
    (value.method === 'GET' || value.method === 'POST') &&
    typeof value.endpoint === 'string' &&
    (typeof value.status === 'number' || value.status === null) &&
    typeof value.latencyMs === 'number' &&
    typeof value.ok === 'boolean'
  );
}

function isValidNotebook(value: unknown): value is StudyNotebook {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.hasCustomTitle === 'boolean' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    (typeof value.paperId === 'string' || value.paperId === null) &&
    (typeof value.filename === 'string' || value.filename === null) &&
    (typeof value.numChunks === 'number' || value.numChunks === null) &&
    Array.isArray(value.sections) &&
    (value.currentPass === 1 || value.currentPass === 2 || value.currentPass === 3) &&
    Array.isArray(value.pinnedNotes) &&
    Array.isArray(value.messages)
  );
}

function getWorkspaceKey(mode: WorkspaceMode): string {
  return mode === 'demo' ? DEMO_WORKSPACE_STORAGE_KEY : LIVE_WORKSPACE_STORAGE_KEY;
}

export function loadSettings(storage?: Storage | null): StorageLoadResult<SettingsStorageEnvelope> {
  const store = storage ?? getDefaultStorage();
  if (!store) {
    return { data: createDefaultSettings(), recovered: false };
  }

  let raw: string | null = null;
  try {
    raw = store.getItem(SETTINGS_STORAGE_KEY);
  } catch {
    return {
      data: createDefaultSettings(),
      recovered: true,
      recoveryReason: 'Browser storage could not be read; reset PaperLens settings to defaults.',
    };
  }

  if (raw === null) {
    return { data: createDefaultSettings(), recovered: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const fallback = createDefaultSettings();
    saveSettings(fallback, store);
    return {
      data: fallback,
      recovered: true,
      recoveryReason:
        'Saved PaperLens settings were corrupted and have been cleanly reset to defaults.',
    };
  }

  if (!isRecord(parsed) || parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    const fallback = createDefaultSettings();
    saveSettings(fallback, store);
    return {
      data: fallback,
      recovered: true,
      recoveryReason:
        'Saved PaperLens settings used an unsupported schema version and were reset to defaults.',
    };
  }

  if (
    typeof parsed.baseUrl !== 'string' ||
    typeof parsed.demoMode !== 'boolean' ||
    typeof parsed.autoPinAccurateAnswers !== 'boolean' ||
    !Array.isArray(parsed.recentLogs)
  ) {
    const fallback = createDefaultSettings();
    saveSettings(fallback, store);
    return {
      data: fallback,
      recovered: true,
      recoveryReason:
        'Saved PaperLens settings had an invalid format and have been reset to defaults.',
    };
  }

  const sanitizedLogs = parsed.recentLogs.filter(isValidLogEntry).slice(-MAX_CONNECTION_LOGS);

  return {
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      baseUrl: parsed.baseUrl,
      demoMode: parsed.demoMode,
      autoPinAccurateAnswers: parsed.autoPinAccurateAnswers,
      recentLogs: sanitizedLogs,
    },
    recovered: false,
  };
}

export function saveSettings(
  settings: SettingsStorageEnvelope,
  storage?: Storage | null,
): StorageWriteResult {
  const store = storage ?? getDefaultStorage();
  if (!store) {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }

  const normalized: SettingsStorageEnvelope = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    baseUrl: settings.baseUrl,
    demoMode: settings.demoMode,
    autoPinAccurateAnswers: settings.autoPinAccurateAnswers,
    recentLogs: settings.recentLogs.slice(-MAX_CONNECTION_LOGS),
  };

  try {
    store.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    return { ok: true };
  } catch (error) {
    if (isQuotaExceededError(error)) {
      return {
        ok: false,
        quotaExceeded: true,
        error:
          'Browser localStorage quota exceeded. Your session remains active in memory, but new settings could not be saved.',
      };
    }
    return {
      ok: false,
      error: 'Unable to persist PaperLens settings to browser storage.',
    };
  }
}

export function loadWorkspace(
  mode: WorkspaceMode,
  storage?: Storage | null,
): StorageLoadResult<WorkspaceStorageEnvelope> {
  const store = storage ?? getDefaultStorage();
  const key = getWorkspaceKey(mode);
  const label = mode === 'demo' ? 'Demo workspace' : 'Study workspace';

  if (!store) {
    return { data: createDefaultWorkspace(mode), recovered: false };
  }

  let raw: string | null = null;
  try {
    raw = store.getItem(key);
  } catch {
    return {
      data: createDefaultWorkspace(mode),
      recovered: true,
      recoveryReason: `${label} could not be read from browser storage and was re-initialized.`,
    };
  }

  if (raw === null) {
    return { data: createDefaultWorkspace(mode), recovered: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const fallback = createDefaultWorkspace(mode);
    saveWorkspace(mode, fallback, store);
    return {
      data: fallback,
      recovered: true,
      recoveryReason: `${label} data was corrupted and has been cleanly reset to defaults.`,
    };
  }

  if (!isRecord(parsed) || parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    const fallback = createDefaultWorkspace(mode);
    saveWorkspace(mode, fallback, store);
    return {
      data: fallback,
      recovered: true,
      recoveryReason: `${label} used an unsupported schema version and was cleanly reset to defaults.`,
    };
  }

  if (
    typeof parsed.activeChatId !== 'string' ||
    !isRecord(parsed.paperMetadataCache) ||
    !Array.isArray(parsed.chats)
  ) {
    const fallback = createDefaultWorkspace(mode);
    saveWorkspace(mode, fallback, store);
    return {
      data: fallback,
      recovered: true,
      recoveryReason: `${label} data had an invalid structure and was cleanly reset to defaults.`,
    };
  }

  const validChats = parsed.chats.filter(isValidNotebook);
  if (validChats.length === 0) {
    const fallback = createDefaultWorkspace(mode);
    return {
      data: {
        ...fallback,
        paperMetadataCache: parsed.paperMetadataCache as Record<string, CachedPaperMetadata>,
      },
      recovered: false,
    };
  }

  const activeChatExists = validChats.some((chat) => chat.id === parsed.activeChatId);
  const activeChatId = activeChatExists ? parsed.activeChatId : validChats[0].id;

  return {
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeChatId,
      paperMetadataCache: parsed.paperMetadataCache as Record<string, CachedPaperMetadata>,
      chats: validChats,
    },
    recovered: false,
  };
}

export function saveWorkspace(
  mode: WorkspaceMode,
  workspace: WorkspaceStorageEnvelope,
  storage?: Storage | null,
): StorageWriteResult {
  const store = storage ?? getDefaultStorage();
  if (!store) {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }

  const key = getWorkspaceKey(mode);
  const envelope: WorkspaceStorageEnvelope = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeChatId: workspace.activeChatId,
    paperMetadataCache: workspace.paperMetadataCache,
    chats: workspace.chats,
  };

  try {
    store.setItem(key, JSON.stringify(envelope));
    return { ok: true };
  } catch (error) {
    if (isQuotaExceededError(error)) {
      return {
        ok: false,
        quotaExceeded: true,
        error:
          'Browser localStorage quota exceeded. Your study notebooks remain active in memory, but changes could not be saved.',
      };
    }
    return {
      ok: false,
      error: 'Unable to persist study workspace to browser storage.',
    };
  }
}
