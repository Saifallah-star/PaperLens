import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_WORKSPACE_STORAGE_KEY,
  LIVE_WORKSPACE_STORAGE_KEY,
  MAX_CONNECTION_LOGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  loadWorkspace,
  saveSettings,
  saveWorkspace,
} from './storage';
import type { ConnectionLogEntry } from '../types/paperlens';

function makeLog(index: number): ConnectionLogEntry {
  return {
    id: `log-${index}`,
    timestamp: new Date(1700000000000 + index * 1000).toISOString(),
    method: 'GET',
    endpoint: '/health',
    status: 200,
    latencyMs: 40 + index,
    ok: true,
  };
}

describe('storage persistence seam', () => {
  it('uses the exact isolated localStorage keys specified', () => {
    expect(SETTINGS_STORAGE_KEY).toBe('paperlens.settings.v1');
    expect(LIVE_WORKSPACE_STORAGE_KEY).toBe('paperlens.workspace.live.v1');
    expect(DEMO_WORKSPACE_STORAGE_KEY).toBe('paperlens.workspace.demo.v1');
    expect(MAX_CONNECTION_LOGS).toBe(20);
  });

  it('initializes cold-start live workspace with one active empty "New Study Notebook"', () => {
    const result = loadWorkspace('live', window.localStorage);

    expect(result.recovered).toBe(false);
    expect(result.data.schemaVersion).toBe(1);
    expect(result.data.chats).toHaveLength(1);
    const [chat] = result.data.chats;
    expect(result.data.activeChatId).toBe(chat.id);
    expect(chat.title).toBe('New Study Notebook');
    expect(chat.hasCustomTitle).toBe(false);
    expect(chat.paperId).toBeNull();
    expect(chat.currentPass).toBe(1);
    expect(chat.messages).toEqual([]);
  });

  it('seeds first-enable demo workspace with attention_is_all_you_need isolated from live storage', () => {
    const live = loadWorkspace('live', window.localStorage);
    saveWorkspace('live', live.data, window.localStorage);

    const demo = loadWorkspace('demo', window.localStorage);
    saveWorkspace('demo', demo.data, window.localStorage);

    expect(demo.recovered).toBe(false);
    expect(demo.data.chats).toHaveLength(1);
    expect(demo.data.chats[0]).toMatchObject({
      paperId: 'attention_is_all_you_need',
      filename: 'Attention Is All You Need.pdf',
      numChunks: 50,
    });
    expect(demo.data.paperMetadataCache['attention_is_all_you_need']?.sections).toContain(
      '3.2.1 Scaled Dot-Product Attention',
    );

    const reloadedLive = loadWorkspace('live', window.localStorage);
    expect(reloadedLive.data.chats[0].paperId).toBeNull();
    expect(reloadedLive.data.paperMetadataCache['attention_is_all_you_need']).toBeUndefined();
  });

  it('recovers gracefully from corrupted JSON in settings and workspace namespaces', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, '{not valid json');
    window.localStorage.setItem(LIVE_WORKSPACE_STORAGE_KEY, '<<<corrupt>>>');

    const settingsResult = loadSettings(window.localStorage);
    expect(settingsResult.recovered).toBe(true);
    expect(settingsResult.recoveryReason).toMatch(/corrupted/i);
    expect(settingsResult.data).toEqual({
      schemaVersion: 1,
      baseUrl: '',
      demoMode: false,
      autoPinAccurateAnswers: true,
      theme: 'dark',
      recentLogs: [],
    });

    const workspaceResult = loadWorkspace('live', window.localStorage);
    expect(workspaceResult.recovered).toBe(true);
    expect(workspaceResult.recoveryReason).toMatch(/corrupted/i);
    expect(workspaceResult.data.chats).toHaveLength(1);
    expect(workspaceResult.data.chats[0].title).toBe('New Study Notebook');
  });

  it('recovers gracefully from unsupported schemaVersion in settings and workspace', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 99, baseUrl: 'https://old.ngrok-free.dev' }),
    );
    window.localStorage.setItem(
      LIVE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 2, activeChatId: 'x', paperMetadataCache: {}, chats: [] }),
    );

    const settingsResult = loadSettings(window.localStorage);
    expect(settingsResult.recovered).toBe(true);
    expect(settingsResult.recoveryReason).toMatch(/schema version/i);
    expect(settingsResult.data.baseUrl).toBe('');

    const workspaceResult = loadWorkspace('live', window.localStorage);
    expect(workspaceResult.recovered).toBe(true);
    expect(workspaceResult.recoveryReason).toMatch(/schema version/i);
    expect(workspaceResult.data.chats[0].title).toBe('New Study Notebook');
  });

  it('caps recentLogs at 20 entries when persisting settings', () => {
    const logs = Array.from({ length: 28 }, (_, i) => makeLog(i));
    const res = saveSettings(
      {
        schemaVersion: 1,
        baseUrl: 'https://abc.ngrok-free.dev',
        demoMode: false,
        autoPinAccurateAnswers: false,
        recentLogs: logs,
      },
      window.localStorage,
    );
    expect(res.ok).toBe(true);

    const reloaded = loadSettings(window.localStorage);
    expect(reloaded.data.recentLogs).toHaveLength(20);
    expect(reloaded.data.recentLogs[0].id).toBe('log-8');
    expect(reloaded.data.recentLogs[19].id).toBe('log-27');
  });

  it('guards writes against QuotaExceededError without throwing', () => {
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError');
    const throwingStorage = {
      getItem: vi.fn().mockReturnValue(null),
      setItem: vi.fn().mockImplementation(() => {
        throw quotaError;
      }),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(),
      length: 0,
    } as unknown as Storage;

    const settingsWrite = saveSettings(
      {
        schemaVersion: 1,
        baseUrl: 'https://abc.ngrok-free.dev',
        demoMode: false,
        autoPinAccurateAnswers: true,
        recentLogs: [],
      },
      throwingStorage,
    );
    expect(settingsWrite).toMatchObject({
      ok: false,
      quotaExceeded: true,
    });

    const live = loadWorkspace('live', window.localStorage);
    const workspaceWrite = saveWorkspace('live', live.data, throwingStorage);
    expect(workspaceWrite).toMatchObject({
      ok: false,
      quotaExceeded: true,
    });
  });

  it('validates nested StudyNotebook shapes (pendingQuestion, paperContextStartMessageId, sections, pinnedNotes, messages) and recovers from tampered entries', () => {
    const validBase = loadWorkspace('live', window.localStorage).data;
    const validChat = validBase.chats[0];

    // Case 1: notebook missing pendingQuestion (undefined) would crash BottomComposer
    const missingPending = { ...validChat } as Record<string, unknown>;
    delete missingPending.pendingQuestion;

    window.localStorage.setItem(
      LIVE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        activeChatId: validChat.id,
        paperMetadataCache: {},
        chats: [missingPending],
      }),
    );

    const res1 = loadWorkspace('live', window.localStorage);
    expect(res1.recovered).toBe(true);
    expect(res1.data.chats).toHaveLength(1);
    expect(res1.data.chats[0].pendingQuestion).toBeNull();
    expect(res1.data.chats[0].paperContextStartMessageId).toBeNull();

    // Case 2: notebook with malformed pendingQuestion, non-string sections, bad pinnedNote, and bad message
    const badPending = { ...validChat, id: 'bad_pending', pendingQuestion: { question: 123 } };
    const badContext = { ...validChat, id: 'bad_ctx', paperContextStartMessageId: 42 };
    const badSections = { ...validChat, id: 'bad_sec', sections: ['Abstract', 99] };
    const badNotes = { ...validChat, id: 'bad_notes', pinnedNotes: [{ id: 'n1' }] };
    const badMessages = {
      ...validChat,
      id: 'bad_msgs',
      messages: [{ id: 'm1', createdAt: '2026-04-10T00:00:00Z', kind: 'unknown_kind' }],
    };

    window.localStorage.setItem(
      LIVE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        activeChatId: 'bad_pending',
        paperMetadataCache: {},
        chats: [badPending, badContext, badSections, badNotes, badMessages, validChat],
      }),
    );

    const res2 = loadWorkspace('live', window.localStorage);
    expect(res2.recovered).toBe(false);
    expect(res2.data.chats.map((c) => c.id)).toEqual([validChat.id]);
    expect(res2.data.activeChatId).toBe(validChat.id);
  });

  it('sanitizes paperMetadataCache entries and strips prototype pollution keys', () => {
    const validBase = loadWorkspace('live', window.localStorage).data;
    const rawJson = `{
      "schemaVersion": 1,
      "activeChatId": "${validBase.chats[0].id}",
      "paperMetadataCache": {
        "__proto__": { "polluted": true },
        "constructor": { "paperId": "constructor", "filename": "x.pdf", "numChunks": 1, "sections": [], "cachedAt": "2026-01-01T00:00:00Z" },
        "prototype": { "paperId": "prototype", "filename": "y.pdf", "numChunks": 1, "sections": [], "cachedAt": "2026-01-01T00:00:00Z" },
        "broken_paper": { "paperId": "broken_paper", "filename": "broken.pdf", "numChunks": 10, "sections": "not-an-array", "cachedAt": "2026-01-01T00:00:00Z" },
        "good_paper": { "paperId": "good_paper", "filename": "Good.pdf", "numChunks": 12, "sections": ["Abstract"], "cachedAt": "2026-01-01T00:00:00Z" }
      },
      "chats": ${JSON.stringify(validBase.chats)}
    }`;

    window.localStorage.setItem(LIVE_WORKSPACE_STORAGE_KEY, rawJson);
    const loaded = loadWorkspace('live', window.localStorage);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(loaded.data.paperMetadataCache)).toEqual(['good_paper']);
    expect(loaded.data.paperMetadataCache['good_paper']).toMatchObject({
      paperId: 'good_paper',
      filename: 'Good.pdf',
      sections: ['Abstract'],
    });
    expect(loaded.data.paperMetadataCache['broken_paper']).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(loaded.data.paperMetadataCache, '__proto__')).toBe(
      false,
    );
    expect(
      Object.prototype.hasOwnProperty.call(loaded.data.paperMetadataCache, 'constructor'),
    ).toBe(false);
    expect(
      Object.prototype.hasOwnProperty.call(loaded.data.paperMetadataCache, 'prototype'),
    ).toBe(false);
  });
});
