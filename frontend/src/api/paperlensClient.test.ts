import { describe, expect, it, vi } from 'vitest';
import {
  ENDPOINT_TIMEOUTS_MS,
  PaperLensApiError,
  createHttpPaperLensClient,
  normalizeBaseUrl,
  parseFastApiDetail,
} from './paperlensClient';
import type { ConnectionLogEntry } from '../types/paperlens';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

describe('normalizeBaseUrl', () => {
  it('trims whitespace and strips one or more trailing slashes', () => {
    expect(normalizeBaseUrl('  https://abc123.ngrok-free.app///  ')).toBe(
      'https://abc123.ngrok-free.app',
    );
    expect(normalizeBaseUrl('http://localhost:8000/')).toBe('http://localhost:8000');
  });

  it('rejects non-http(s) URLs with an INVALID_URL PaperLensApiError', () => {
    expect(() => normalizeBaseUrl('ftp://example.com')).toThrow(PaperLensApiError);
    expect(() => normalizeBaseUrl('example.ngrok-free.app')).toThrow(PaperLensApiError);
    expect(() => normalizeBaseUrl('javascript:alert(1)')).toThrow(PaperLensApiError);
    expect(() => normalizeBaseUrl('   ')).toThrow(PaperLensApiError);

    try {
      normalizeBaseUrl('ws://localhost:8000');
    } catch (error) {
      expect(error).toBeInstanceOf(PaperLensApiError);
      expect((error as PaperLensApiError).code).toBe('INVALID_URL');
    }
  });

  it('rejects URLs with embedded credentials, query parameters, or hash fragments', () => {
    const invalidUrls = [
      'https://user:secret@demo.ngrok-free.dev',
      'https://user@demo.ngrok-free.dev',
      'https://:secret@demo.ngrok-free.dev',
      'https://demo.ngrok-free.dev?token=123',
      'https://demo.ngrok-free.dev/?',
      'https://demo.ngrok-free.dev#section',
      'https://demo.ngrok-free.dev/#',
    ];

    for (const candidate of invalidUrls) {
      try {
        normalizeBaseUrl(candidate);
        expect.unreachable(`Expected normalizeBaseUrl("${candidate}") to throw`);
      } catch (error) {
        expect(error).toBeInstanceOf(PaperLensApiError);
        expect((error as PaperLensApiError).code).toBe('INVALID_URL');
      }
    }
  });
});

describe('parseFastApiDetail', () => {
  it('extracts string detail messages from FastAPI error payloads', () => {
    expect(parseFastApiDetail({ detail: 'Only PDF files are supported.' })).toBe(
      'Only PDF files are supported.',
    );
  });

  it('joins Pydantic validation array messages cleanly', () => {
    const payload = {
      detail: [
        { loc: ['body', 'section_query'], msg: 'Field required', type: 'missing' },
        { loc: ['body', 'difficulty'], msg: "Input should be 'easy', 'medium' or 'hard'", type: 'literal_error' },
      ],
    };
    expect(parseFastApiDetail(payload)).toBe(
      "Field required; Input should be 'easy', 'medium' or 'hard'",
    );
  });

  it('returns null for unrecognized payloads', () => {
    expect(parseFastApiDetail(null)).toBeNull();
    expect(parseFastApiDetail({ message: 'other' })).toBeNull();
    expect(parseFastApiDetail({ detail: [] })).toBeNull();
  });
});

describe('createHttpPaperLensClient', () => {
  it('exposes the exact endpoint timeout budgets specified', () => {
    expect(ENDPOINT_TIMEOUTS_MS.health).toBe(15_000);
    expect(ENDPOINT_TIMEOUTS_MS.papers).toBe(15_000);
    expect(ENDPOINT_TIMEOUTS_MS.upload).toBe(120_000);
    expect(ENDPOINT_TIMEOUTS_MS.inference).toBe(240_000);
  });

  it('normalizes URL, attaches ngrok header and credentials: omit on GET /health, and logs the call', async () => {
    const logs: ConnectionLogEntry[] = [];
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        status: 'ok',
        model: 'Qwen/Qwen2.5-7B-Instruct',
        adapter: 'qwen7b-paperlens-v1',
        gpu: 'Tesla T4',
        vram_allocated_gb: 5.33,
        cached_papers: ['attention_is_all_you_need'],
      }),
    );

    const client = createHttpPaperLensClient({
      baseUrl: 'https://demo.ngrok-free.dev///',
      fetchImpl: fetchMock,
      onLog: (entry) => logs.push(entry),
    });

    const health = await client.getHealth();

    expect(health.gpu).toBe('Tesla T4');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://demo.ngrok-free.dev/health');
    expect(init?.method).toBe('GET');
    expect(init?.credentials).toBe('omit');
    const headers = new Headers(init?.headers);
    expect(headers.get('ngrok-skip-browser-warning')).toBe('true');

    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      method: 'GET',
      endpoint: '/health',
      status: 200,
      ok: true,
    });
  });

  it('sends FormData without manual Content-Type on POST /upload', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        paper_id: 'attention_is_all_you_need',
        filename: 'attention.pdf',
        num_chunks: 50,
        sections: ['Abstract', '1 Introduction'],
      }),
    );

    const client = createHttpPaperLensClient({
      baseUrl: 'https://demo.ngrok-free.dev/',
      fetchImpl: fetchMock,
    });

    const pdf = new File(['%PDF-1.4 content'], 'attention.pdf', { type: 'application/pdf' });
    const res = await client.uploadPdf(pdf);

    expect(res.paper_id).toBe('attention_is_all_you_need');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://demo.ngrok-free.dev/upload');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('omit');
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get('file')).toBe(pdf);
    const headers = new Headers(init?.headers);
    expect(headers.get('ngrok-skip-browser-warning')).toBe('true');
    expect(headers.has('content-type')).toBe(false);
  });

  it('detects HTML ngrok interstitials returned with HTTP 200 OK', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<!DOCTYPE html><html><body>Visit Site - ngrok</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
    );

    const client = createHttpPaperLensClient({
      baseUrl: 'https://demo.ngrok-free.dev',
      fetchImpl: fetchMock,
    });

    await expect(client.getHealth()).rejects.toMatchObject({
      name: 'PaperLensApiError',
      code: 'INTERSTITIAL',
      status: 200,
    });
  });

  it('surfaces FastAPI string and Pydantic validation array errors on non-2xx responses', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ detail: "No chunks found matching section: '9.9'" }, 404),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            detail: [
              { loc: ['body', 'student_answer'], msg: 'String should have at least 1 character', type: 'string_too_short' },
            ],
          },
          422,
        ),
      );

    const client = createHttpPaperLensClient({
      baseUrl: 'https://demo.ngrok-free.dev',
      fetchImpl: fetchMock,
    });

    await expect(
      client.runPass2Question({
        paper_id: 'attention_is_all_you_need',
        section_query: '9.9',
        difficulty: 'medium',
      }),
    ).rejects.toMatchObject({
      code: 'HTTP',
      status: 404,
      message: "No chunks found matching section: '9.9'",
    });

    await expect(
      client.runPass2Grade({
        paper_id: 'attention_is_all_you_need',
        section_query: '3.2.1',
        question: 'Why scale?',
        student_answer: '',
      }),
    ).rejects.toMatchObject({
      code: 'HTTP',
      status: 422,
      message: 'String should have at least 1 character',
    });
  });

  it('maps network failures to a concise offline error directing users to Backend Settings or Demo Mode', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));

    const client = createHttpPaperLensClient({
      baseUrl: 'https://offline.ngrok-free.dev',
      fetchImpl: fetchMock,
    });

    await expect(client.getPapers()).rejects.toMatchObject({
      code: 'NETWORK',
      status: null,
    });
    await expect(client.getPapers()).rejects.toThrow(/Backend Settings|Demo Mode/i);
  });

  it('enforces endpoint timeout budgets via AbortController', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn<typeof fetch>().mockImplementation((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      });

      const client = createHttpPaperLensClient({
        baseUrl: 'https://slow.ngrok-free.dev',
        fetchImpl: fetchMock,
      });

      const promise = client.getHealth();
      const assertion = expect(promise).rejects.toMatchObject({
        code: 'TIMEOUT',
      });

      await vi.advanceTimersByTimeAsync(ENDPOINT_TIMEOUTS_MS.health + 50);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects malformed JSON response shapes per endpoint with an INVALID_RESPONSE PaperLensApiError', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' })) // missing health fields
      .mockResolvedValueOnce(jsonResponse({ papers: [123] })) // non-string papers
      .mockResolvedValueOnce(jsonResponse({ paper_id: 'p1', sections: 'bad' })) // malformed upload
      .mockResolvedValueOnce(jsonResponse({ output: { prerequisites: [] } })) // malformed pass1
      .mockResolvedValueOnce(jsonResponse({ section_matched: '1', pages: ['not-num'] })) // malformed pass2q
      .mockResolvedValueOnce(jsonResponse({ output: { accuracy_score: 'high' } })) // malformed pass2g
      .mockResolvedValueOnce(jsonResponse({ output: { research_nuggets: 'none' } })); // malformed pass3

    const client = createHttpPaperLensClient({
      baseUrl: 'https://demo.ngrok-free.dev',
      fetchImpl: fetchMock,
    });

    await expect(client.getHealth()).rejects.toMatchObject({
      name: 'PaperLensApiError',
      code: 'INVALID_RESPONSE',
      status: 200,
    });
    await expect(client.getPapers()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(
      client.uploadPdf(new File(['%PDF-1.4'], 'test.pdf', { type: 'application/pdf' })),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(client.runPass1('p1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(
      client.runPass2Question({ paper_id: 'p1', section_query: '1', difficulty: 'medium' }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(
      client.runPass2Grade({
        paper_id: 'p1',
        section_query: '1',
        question: 'Q?',
        student_answer: 'A',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(
      client.runPass3Synthesize({ paper_id: 'p1', verified_student_notes: '- Note' }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
