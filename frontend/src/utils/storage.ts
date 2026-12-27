import { DEMO_SEED_PAPER } from '../api/demoClient';
import type {
  CachedPaperMetadata,
  ChatMessage,
  ConnectionLogEntry,
  PendingQuestion,
  PinnedNote,
  SettingsStorageEnvelope,
  StudyNotebook,
  WorkspaceMode,
  WorkspaceStorageEnvelope,
} from '../types/paperlens';
import { createId } from './id';
import {
  isDifficulty,
  isFiniteNumber,
  isNumberArray,
  isRecord,
  isStringArray,
  isValidInferenceMetrics,
  isValidPass1Output,
  isValidPass2GradeOutput,
  isValidPass2QuestionOutput,
  isValidPass3Output,
} from './validators';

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

const FORBIDDEN_CACHE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function createEmptyNotebook(nowIso = new Date().toISOString()): StudyNotebook {
  return {
    id: createId('nb'),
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
    id: createId('demo_nb'),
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
    theme: 'dark',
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
    (isFiniteNumber(value.status) || value.status === null) &&
    isFiniteNumber(value.latencyMs) &&
    typeof value.ok === 'boolean' &&
    (value.detail === undefined || typeof value.detail === 'string')
  );
}

function isValidCachedPaperMetadata(value: unknown): value is CachedPaperMetadata {
  if (!isRecord(value)) return false;
  return (
    typeof value.paperId === 'string' &&
    value.paperId.length > 0 &&
    typeof value.filename === 'string' &&
    (isFiniteNumber(value.numChunks) || value.numChunks === null) &&
    isStringArray(value.sections) &&
    typeof value.cachedAt === 'string'
  );
}

function sanitizePaperMetadataCache(
  raw: Record<string, unknown>,
): Record<string, CachedPaperMetadata> {
  const safeMap: Record<string, CachedPaperMetadata> = Object.create(null);
  for (const [key, value] of Object.entries(raw)) {
    if (FORBIDDEN_CACHE_KEYS.has(key)) continue;
    if (!isValidCachedPaperMetadata(value)) continue;
    safeMap[key] = {
      paperId: value.paperId,
      filename: value.filename,
      numChunks: value.numChunks,
      sections: [...value.sections],
      cachedAt: value.cachedAt,
    };
  }
  return Object.assign({}, safeMap);
}

function isValidPendingQuestion(value: unknown): value is PendingQuestion {
  if (!isRecord(value)) return false;
  return (
    typeof value.question === 'string' &&
    typeof value.sectionQuery === 'string' &&
    typeof value.sectionMatched === 'string' &&
    isNumberArray(value.pages) &&
    isDifficulty(value.difficulty) &&
    typeof value.messageId === 'string'
  );
}

function isValidPinnedNote(value: unknown): value is PinnedNote {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.text === 'string' &&
    typeof value.createdAt === 'string' &&
    (value.sourceMessageId === undefined || typeof value.sourceMessageId === 'string') &&
    (value.section === undefined || typeof value.section === 'string') &&
    (value.isDistorted === undefined || typeof value.isDistorted === 'boolean')
  );
}

function isValidChatMessage(value: unknown): value is ChatMessage {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || typeof value.createdAt !== 'string') {
    return false;
  }

  switch (value.kind) {
    case 'user_pass1':
      return typeof value.label === 'string';
    case 'assistant_pass1':
      return isValidPass1Output(value.output) && isValidInferenceMetrics(value.metrics);
    case 'user_pass2_question':
      return typeof value.sectionQuery === 'string' && isDifficulty(value.difficulty);
    case 'assistant_pass2_question':
      return (
        typeof value.sectionQuery === 'string' &&
        typeof value.sectionMatched === 'string' &&
        isNumberArray(value.pages) &&
        isValidPass2QuestionOutput(value.output) &&
        isValidInferenceMetrics(value.metrics)
      );
    case 'user_pass2_answer':
      return (
        typeof value.question === 'string' &&
        typeof value.sectionQuery === 'string' &&
        typeof value.studentAnswer === 'string'
      );
    case 'assistant_pass2_grade':
      return (
        typeof value.question === 'string' &&
        typeof value.sectionQuery === 'string' &&
        typeof value.sectionMatched === 'string' &&
        typeof value.studentAnswer === 'string' &&
        isValidPass2GradeOutput(value.output) &&
        isValidInferenceMetrics(value.metrics)
      );
    case 'user_pass3':
      return typeof value.verifiedStudentNotes === 'string';
    case 'assistant_pass3':
      return (
        typeof value.verifiedStudentNotes === 'string' &&
        isValidPass3Output(value.output) &&
        isValidInferenceMetrics(value.metrics)
      );
    case 'user_agent':
      return typeof value.text === 'string';
    case 'assistant_agent':
      return (
        (value.introText === undefined || typeof value.introText === 'string') &&
        (value.proseText === undefined || typeof value.proseText === 'string') &&
        (value.nextStepText === undefined || typeof value.nextStepText === 'string')
      );
    case 'system_notice':
      return typeof value.text === 'string';
    default:
      return false;
  }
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
    (isFiniteNumber(value.numChunks) || value.numChunks === null) &&
    isStringArray(value.sections) &&
    (typeof value.paperContextStartMessageId === 'string' ||
      value.paperContextStartMessageId === null) &&
    (value.currentPass === 1 || value.currentPass === 2 || value.currentPass === 3) &&
    (value.pendingQuestion === null || isValidPendingQuestion(value.pendingQuestion)) &&
    Array.isArray(value.pinnedNotes) &&
    value.pinnedNotes.every(isValidPinnedNote) &&
    Array.isArray(value.messages) &&
    value.messages.every(isValidChatMessage) &&
    (value.stage === undefined ||
      value.stage === 'no_paper' ||
      value.stage === 'uploaded' ||
      value.stage === 'triaged' ||
      value.stage === 'reading' ||
      value.stage === 'awaiting_answer' ||
      value.stage === 'synthesized') &&
    (value.lastSection === undefined ||
      value.lastSection === null ||
      typeof value.lastSection === 'string') &&
    (value.lastChunkId === undefined ||
      value.lastChunkId === null ||
      isFiniteNumber(value.lastChunkId)) &&
    (value.lastQuestion === undefined ||
      value.lastQuestion === null ||
      typeof value.lastQuestion === 'string') &&
    (value.coveredSections === undefined || isStringArray(value.coveredSections)) &&
    (value.chatMode === undefined || value.chatMode === 'guided' || value.chatMode === 'open')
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
  const theme = parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : 'dark';

  return {
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      baseUrl: parsed.baseUrl,
      demoMode: parsed.demoMode,
      autoPinAccurateAnswers: parsed.autoPinAccurateAnswers,
      theme,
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
    theme: settings.theme === 'light' ? 'light' : 'dark',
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

  const sanitizedCache = sanitizePaperMetadataCache(parsed.paperMetadataCache);
  const validChats = parsed.chats.filter(isValidNotebook);
  if (validChats.length === 0) {
    const fallback = createDefaultWorkspace(mode);
    const hadInvalidChats = parsed.chats.length > 0;
    const nextData: WorkspaceStorageEnvelope = {
      ...fallback,
      paperMetadataCache: hadInvalidChats ? fallback.paperMetadataCache : sanitizedCache,
    };
    if (hadInvalidChats) {
      saveWorkspace(mode, nextData, store);
    }
    return {
      data: nextData,
      recovered: hadInvalidChats,
      recoveryReason: hadInvalidChats
        ? `${label} contained invalid notebook data and was cleanly reset to defaults.`
        : undefined,
    };
  }

  const activeChatExists = validChats.some((chat) => chat.id === parsed.activeChatId);
  const activeChatId = activeChatExists ? parsed.activeChatId : validChats[0].id;

  return {
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeChatId,
      paperMetadataCache: sanitizedCache,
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
