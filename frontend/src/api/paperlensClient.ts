import type {
  AgentMessageStreamRequest,
  AgentStreamHandlers,
  ConnectionLogEntry,
  HealthResponse,
  PaperLensTransport,
  PapersResponse,
  Pass1Response,
  Pass2GradeRequest,
  Pass2GradeResponse,
  Pass2QuestionRequest,
  Pass2QuestionResponse,
  Pass3Response,
  Pass3SynthesizeRequest,
  RequestOptions,
  UploadResponse,
} from '../types/paperlens';
import { createId } from '../utils/id';
import {
  isValidHealthResponse,
  isValidPapersResponse,
  isValidPass1Response,
  isValidPass2GradeResponse,
  isValidPass2QuestionResponse,
  isValidPass3Response,
  isValidUploadResponse,
} from '../utils/validators';

export const ENDPOINT_TIMEOUTS_MS = {
  health: 15_000,
  papers: 15_000,
  upload: 120_000,
  inference: 240_000,
} as const;

export type ApiErrorCode =
  | 'INVALID_URL'
  | 'INTERSTITIAL'
  | 'INVALID_RESPONSE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'NETWORK'
  | 'HTTP';

export class PaperLensApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | null;
  readonly detail?: string;

  constructor(
    message: string,
    options: { code: ApiErrorCode; status?: number | null; detail?: string },
  ) {
    super(message);
    this.name = 'PaperLensApiError';
    this.code = options.code;
    this.status = options.status ?? null;
    this.detail = options.detail;
  }
}

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new PaperLensApiError('Backend URL is required (must start with http:// or https://).', {
      code: 'INVALID_URL',
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new PaperLensApiError('Enter a valid http:// or https:// backend URL.', {
      code: 'INVALID_URL',
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new PaperLensApiError('Backend URL must use http:// or https://.', {
      code: 'INVALID_URL',
    });
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new PaperLensApiError(
      'Backend URL must not include embedded credentials (username or password).',
      {
        code: 'INVALID_URL',
      },
    );
  }

  if (
    parsed.search !== '' ||
    parsed.hash !== '' ||
    trimmed.includes('?') ||
    trimmed.includes('#')
  ) {
    throw new PaperLensApiError(
      'Backend URL must not include query parameters (?) or URL fragments (#).',
      {
        code: 'INVALID_URL',
      },
    );
  }

  return trimmed.replace(/\/+$/, '');
}

export function parseFastApiDetail(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('detail' in payload)) {
    return null;
  }

  const detail = (payload as { detail: unknown }).detail;

  if (typeof detail === 'string') {
    const trimmed = detail.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (item && typeof item === 'object' && 'msg' in item && typeof item.msg === 'string') {
          return item.msg.trim();
        }
        return null;
      })
      .filter((msg): msg is string => Boolean(msg));

    return messages.length > 0 ? messages.join('; ') : null;
  }

  return null;
}

function looksLikeHtml(contentType: string, rawText: string): boolean {
  if (contentType.toLowerCase().includes('text/html')) {
    return true;
  }
  const head = rawText.trimStart().slice(0, 64).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.startsWith('<body');
}

export interface HttpClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  onLog?: (entry: ConnectionLogEntry) => void;
}

export function createHttpPaperLensClient(options: HttpClientOptions): PaperLensTransport {
  const normalizedBaseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: typeof fetch =
    options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  async function request<T>(config: {
    method: 'GET' | 'POST';
    endpoint: string;
    timeoutMs: number;
    validate: (payload: unknown) => payload is T;
    body?: BodyInit;
    isJsonBody?: boolean;
    signal?: AbortSignal;
  }): Promise<T> {
    const startedAt = performance.now();
    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => {
      controller.abort();
    };

    if (config.signal) {
      if (config.signal.aborted) {
        controller.abort();
      } else {
        config.signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, config.timeoutMs);

    const headers = new Headers({
      'ngrok-skip-browser-warning': 'true',
    });
    if (config.isJsonBody) {
      headers.set('Content-Type', 'application/json');
    }

    const emitLog = (status: number | null, ok: boolean, detail?: string) => {
      if (!options.onLog) return;
      options.onLog({
        id: createId('log'),
        timestamp: new Date().toISOString(),
        method: config.method,
        endpoint: config.endpoint,
        status,
        latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
        ok,
        detail,
      });
    };

    try {
      const response = await fetchFn(`${normalizedBaseUrl}${config.endpoint}`, {
        method: config.method,
        headers,
        body: config.body,
        credentials: 'omit',
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') ?? '';
      const rawText = await response.text();

      if (response.ok) {
        if (looksLikeHtml(contentType, rawText)) {
          const message =
            'Received an HTML page instead of JSON. Check that your Colab ngrok URL is active and not returning an ngrok interstitial or invalid route.';
          emitLog(response.status, false, message);
          throw new PaperLensApiError(message, {
            code: 'INTERSTITIAL',
            status: response.status,
            detail: message,
          });
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          const message =
            'Received a non-JSON response from the backend. Verify the ngrok tunnel URL in Backend Settings.';
          emitLog(response.status, false, message);
          throw new PaperLensApiError(message, {
            code: 'INTERSTITIAL',
            status: response.status,
            detail: message,
          });
        }

        if (!config.validate(parsed)) {
          const message = `Received a malformed response from ${config.endpoint}. Verify your PaperLens backend URL and API version.`;
          emitLog(response.status, false, message);
          throw new PaperLensApiError(message, {
            code: 'INVALID_RESPONSE',
            status: response.status,
            detail: message,
          });
        }

        emitLog(response.status, true);
        return parsed;
      }

      let extractedDetail: string | null = null;
      if (rawText.trim()) {
        try {
          const parsedError: unknown = JSON.parse(rawText);
          extractedDetail = parseFastApiDetail(parsedError);
        } catch {
          if (looksLikeHtml(contentType, rawText)) {
            extractedDetail =
              'Backend returned an HTML error page (possible expired ngrok tunnel or proxy error).';
          }
        }
      }

      const errorMessage =
        extractedDetail ??
        `Request failed with HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}.`;

      emitLog(response.status, false, errorMessage);
      throw new PaperLensApiError(errorMessage, {
        code: 'HTTP',
        status: response.status,
        detail: errorMessage,
      });
    } catch (error) {
      if (error instanceof PaperLensApiError) {
        throw error;
      }

      if (timedOut) {
        const seconds = Math.round(config.timeoutMs / 1000);
        const message = `Request timed out after ${seconds}s waiting for the Colab backend.`;
        emitLog(null, false, message);
        throw new PaperLensApiError(message, {
          code: 'TIMEOUT',
          status: null,
          detail: message,
        });
      }

      if (
        (error instanceof DOMException && error.name === 'AbortError') ||
        config.signal?.aborted
      ) {
        const message = 'Request cancelled on client.';
        emitLog(null, false, message);
        throw new PaperLensApiError(message, {
          code: 'ABORTED',
          status: null,
          detail: message,
        });
      }

      const message =
        'Unable to reach the Colab backend. Check your ngrok URL in Backend Settings or switch to Demo Mode.';
      emitLog(null, false, message);
      throw new PaperLensApiError(message, {
        code: 'NETWORK',
        status: null,
        detail: message,
      });
    } finally {
      clearTimeout(timeoutId);
      config.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    getHealth(reqOptions?: RequestOptions) {
      return request<HealthResponse>({
        method: 'GET',
        endpoint: '/health',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.health,
        validate: isValidHealthResponse,
        signal: reqOptions?.signal,
      });
    },

    getPapers(reqOptions?: RequestOptions) {
      return request<PapersResponse>({
        method: 'GET',
        endpoint: '/papers',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.papers,
        validate: isValidPapersResponse,
        signal: reqOptions?.signal,
      });
    },

    uploadPdf(file: File, reqOptions?: RequestOptions) {
      const formData = new FormData();
      formData.append('file', file);
      return request<UploadResponse>({
        method: 'POST',
        endpoint: '/upload',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.upload,
        validate: isValidUploadResponse,
        body: formData,
        isJsonBody: false,
        signal: reqOptions?.signal,
      });
    },

    runPass1(paperId: string, reqOptions?: RequestOptions) {
      return request<Pass1Response>({
        method: 'POST',
        endpoint: '/pass1/analyze',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.inference,
        validate: isValidPass1Response,
        body: JSON.stringify({ paper_id: paperId }),
        isJsonBody: true,
        signal: reqOptions?.signal,
      });
    },

    runPass2Question(payload: Pass2QuestionRequest, reqOptions?: RequestOptions) {
      return request<Pass2QuestionResponse>({
        method: 'POST',
        endpoint: '/pass2/question',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.inference,
        validate: isValidPass2QuestionResponse,
        body: JSON.stringify(payload),
        isJsonBody: true,
        signal: reqOptions?.signal,
      });
    },

    runPass2Grade(payload: Pass2GradeRequest, reqOptions?: RequestOptions) {
      return request<Pass2GradeResponse>({
        method: 'POST',
        endpoint: '/pass2/grade',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.inference,
        validate: isValidPass2GradeResponse,
        body: JSON.stringify(payload),
        isJsonBody: true,
        signal: reqOptions?.signal,
      });
    },

    runPass3Synthesize(payload: Pass3SynthesizeRequest, reqOptions?: RequestOptions) {
      return request<Pass3Response>({
        method: 'POST',
        endpoint: '/pass3/synthesize',
        timeoutMs: ENDPOINT_TIMEOUTS_MS.inference,
        validate: isValidPass3Response,
        body: JSON.stringify(payload),
        isJsonBody: true,
        signal: reqOptions?.signal,
      });
    },

    async streamAgentMessage(
      payload: AgentMessageStreamRequest,
      handlers: AgentStreamHandlers,
      signal?: AbortSignal,
    ) {
      const endpoint = '/agent/message/stream';
      const url = `${normalizedBaseUrl}${endpoint}`;
      const startedAt = Date.now();
      const headers = new Headers();
      headers.set('ngrok-skip-browser-warning', 'true');
      headers.set('Content-Type', 'application/json');
      headers.set('Accept', 'text/event-stream');

      const emitStreamLog = (status: number | null, ok: boolean, detail?: string) => {
        if (!options.onLog) return;
        options.onLog({
          id: createId('log'),
          timestamp: new Date().toISOString(),
          method: 'POST',
          endpoint,
          status,
          latencyMs: Math.max(0, Math.round(Date.now() - startedAt)),
          ok,
          detail,
        });
      };

      let response: Response;
      try {
        response = await fetchFn(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          credentials: 'omit',
          signal,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new PaperLensApiError('Request aborted.', { code: 'ABORTED' });
        }
        const message =
          err instanceof Error ? err.message : 'Unable to reach PaperLens backend.';
        emitStreamLog(null, false, message);
        throw new PaperLensApiError(
          'Could not connect to the backend. Check the ngrok URL in Backend Settings or enable Demo Mode.',
          { code: 'NETWORK' },
        );
      }

      if (!response.ok) {
        const rawText = await response.text();
        const detail =
          parseFastApiDetail(rawText) ?? `Request failed with HTTP ${response.status}.`;
        emitStreamLog(response.status, false, detail);
        throw new PaperLensApiError(detail, { status: response.status, code: 'HTTP' });
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        const msg =
          'Received HTML instead of an SSE stream. Check your ngrok URL or browser warning header.';
        emitStreamLog(response.status, false, msg);
        throw new PaperLensApiError(msg, { status: response.status, code: 'INTERSTITIAL' });
      }

      if (!response.body) {
        const msg = 'Streaming response body is unavailable in this browser.';
        emitStreamLog(response.status, false, msg);
        throw new PaperLensApiError(msg, { status: response.status, code: 'INVALID_RESPONSE' });
      }

      emitStreamLog(response.status, true);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const dispatchFrame = (rawFrame: string) => {
        const trimmed = rawFrame.trim();
        if (!trimmed) return;
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of trimmed.split(/\r?\n/)) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) return;
        let data: unknown;
        try {
          data = JSON.parse(dataLines.join('\n'));
        } catch {
          return;
        }
        switch (eventName) {
          case 'meta':
            handlers.onMeta?.(data as Parameters<NonNullable<AgentStreamHandlers['onMeta']>>[0]);
            break;
          case 'status':
            handlers.onStatus?.(
              data as Parameters<NonNullable<AgentStreamHandlers['onStatus']>>[0],
            );
            break;
          case 'token':
            handlers.onToken?.(data as Parameters<NonNullable<AgentStreamHandlers['onToken']>>[0]);
            break;
          case 'card':
            handlers.onCard?.(data as Parameters<NonNullable<AgentStreamHandlers['onCard']>>[0]);
            break;
          case 'suggestions':
            handlers.onSuggestions?.(
              data as Parameters<NonNullable<AgentStreamHandlers['onSuggestions']>>[0],
            );
            break;
          case 'error':
            handlers.onError?.(data as Parameters<NonNullable<AgentStreamHandlers['onError']>>[0]);
            break;
          case 'done':
            handlers.onDone?.(data as Parameters<NonNullable<AgentStreamHandlers['onDone']>>[0]);
            break;
        }
      };

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            dispatchFrame(frame);
          }
        }
        buffer += decoder.decode();
        if (buffer.trim()) {
          dispatchFrame(buffer);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new PaperLensApiError('Request aborted.', { code: 'ABORTED' });
        }
        throw err;
      } finally {
        reader.releaseLock();
      }
    },
  };
}
