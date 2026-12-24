import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  DEMO_WORKSPACE_STORAGE_KEY,
  LIVE_WORKSPACE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  createEmptyNotebook,
} from './utils/storage';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const HEALTH_PAYLOAD = {
  status: 'ok',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  adapter: 'qwen7b-paperlens-v1',
  gpu: 'Tesla T4',
  vram_allocated_gb: 5.33,
  cached_papers: ['attention_is_all_you_need'],
};

function configureLiveUrl(baseUrl = 'https://colab.ngrok-free.dev') {
  window.localStorage.setItem(
    SETTINGS_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      baseUrl,
      demoMode: false,
      autoPinAccurateAnswers: true,
      recentLogs: [],
    }),
  );
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: 1280,
  });
});

describe('Paper upload, GET /papers picker, responsive Right Drawer, Section Navigator & Paper Replacement', () => {
  it('validates .pdf (case-insensitive) and non-empty files client-side and redirects unconfigured uploads to Backend Settings', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    // Unconfigured: clicking Choose PDF opens Backend Settings with inline hint
    await user.click(screen.getByRole('button', { name: /Choose PDF/i }));
    const settingsDialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    expect(within(settingsDialog).getByRole('status')).toHaveTextContent(
      /Configure your Colab ngrok URL or enable Demo Mode/i,
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Invalid extension rejected client-side without calling fetch (use fireEvent to bypass accept attribute filtering)
    const fileInput = screen.getByLabelText(/^Upload PDF file$/i);
    const nonPdf = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [nonPdf] } });

    const invalidAlert = screen.getByRole('alert');
    expect(invalidAlert).toHaveTextContent(/not a PDF file/i);
    await user.click(within(invalidAlert).getByRole('button', { name: /Dismiss notice/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // 0-byte PDF rejected client-side
    const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [emptyPdf] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/empty \(0 bytes\)/i);

    // Valid uppercase .PDF while unconfigured opens Backend Settings with hint (no fetch)
    const validUpperPdf = new File(['%PDF-1.4 content'], 'PAPER.PDF', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [validUpperPdf] } });
    expect(screen.getByRole('dialog', { name: /Backend Settings/i })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles multi-file drop notice, sends FormData without manual Content-Type, caches sections[], and surfaces 400/422 errors inline', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://upload.ngrok-free.dev');

    let uploadAttempt = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: [] });
      if (url.endsWith('/upload')) {
        uploadAttempt += 1;
        // Verify multipart FormData with field "file" and NO manual Content-Type
        expect(init?.credentials).toBe('omit');
        const headers = new Headers(init?.headers);
        expect(headers.get('ngrok-skip-browser-warning')).toBe('true');
        expect(headers.has('content-type')).toBe(false);
        expect(init?.body).toBeInstanceOf(FormData);
        const sentFile = (init?.body as FormData).get('file');
        expect(sentFile).toBeInstanceOf(File);

        if (uploadAttempt === 1) {
          return jsonResponse({ detail: 'Could not extract readable text from PDF.' }, 422);
        }
        if (uploadAttempt === 2) {
          return jsonResponse({ detail: 'Only PDF files are supported.' }, 400);
        }
        return jsonResponse({
          paper_id: 'lora_paper',
          filename: 'LoRA_Paper.PDF',
          num_chunks: 34,
          sections: ['Abstract', '1 Introduction', '4.1 Low-Rank Parameterization'],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    // Empty indexed papers state
    expect(screen.getByText(/No indexed papers found/i)).toBeInTheDocument();

    const dropzone = screen.getByTestId('empty-pdf-dropzone');
    const firstPdf = new File(['%PDF-1.4 a'], 'LoRA_Paper.PDF', { type: 'application/pdf' });
    const secondPdf = new File(['%PDF-1.4 b'], 'second.pdf', { type: 'application/pdf' });

    // 1st attempt: Multi-file drop -> notice shown + 422 error surfaced in dismissible alert
    fireEvent.drop(dropzone, { dataTransfer: { files: [firstPdf, secondPdf] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Could not extract readable text from PDF\./i,
      );
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Multiple files dropped — processing only "LoRA_Paper\.PDF"/i,
    );

    // 2nd attempt: 400 error surfaced inline
    fireEvent.drop(dropzone, { dataTransfer: { files: [firstPdf] } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Only PDF files are supported\./i);
    });

    // 3rd attempt: Success -> attaches paper, caches sections[], auto-opens desktop Right Drawer
    fireEvent.drop(dropzone, { dataTransfer: { files: [firstPdf] } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'LoRA_Paper.PDF' })).toBeInTheDocument();
    });

    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    expect(within(drawer).getByText(/lora_paper · 34 chunks/i)).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: '4.1 Low-Rank Parameterization' })).toBeInTheDocument();

    // Verify cached in live namespace and NOT in demo namespace
    const liveSaved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    expect(liveSaved.paperMetadataCache.lora_paper).toMatchObject({
      paperId: 'lora_paper',
      filename: 'LoRA_Paper.PDF',
      numChunks: 34,
      sections: ['Abstract', '1 Introduction', '4.1 Low-Rank Parameterization'],
    });
    expect(window.localStorage.getItem(DEMO_WORKSPACE_STORAGE_KEY)).toBeNull();

    // Manual toggle closes desktop Right Drawer and stays respected when creating/attaching
    await user.click(screen.getByRole('button', { name: /Toggle Sources and Study Notes drawer/i }));
    expect(screen.queryByRole('complementary', { name: /Sources and study notes/i })).not.toBeInTheDocument();
  });

  it('reuses cached sections[] when selecting an indexed paper from GET /papers, supports manual refresh, and shows uncached manual section fallback', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://papers.ngrok-free.dev');

    // Pre-populate live cache with one cached paper, while GET /papers returns cached + uncached
    window.localStorage.setItem(
      LIVE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        activeChatId: 'nb_1',
        paperMetadataCache: {
          cached_paper: {
            paperId: 'cached_paper',
            filename: 'Cached Paper.pdf',
            numChunks: 28,
            sections: ['Abstract', '3.2 Method'],
            cachedAt: '2026-04-10T10:00:00.000Z',
          },
        },
        chats: [{ ...createEmptyNotebook('2026-04-10T10:00:00.000Z'), id: 'nb_1' }],
      }),
    );

    let papersCallCount = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) {
        papersCallCount += 1;
        return jsonResponse({
          papers:
            papersCallCount === 1
              ? ['cached_paper', 'uncached_drive_paper']
              : ['cached_paper', 'newly_synced_paper', 'uncached_drive_paper'],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const onSelectSection = vi.fn();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} onSelectSection={onSelectSection} />);

    // Auto GET /papers populated Empty State picker
    await waitFor(() => {
      expect(screen.getByText('Cached Paper.pdf')).toBeInTheDocument();
    });
    expect(screen.getByText('uncached_drive_paper')).toBeInTheDocument();

    // Manual refresh updates list
    await user.click(screen.getByRole('button', { name: /^Refresh indexed papers$/i }));
    await waitFor(() => {
      expect(screen.getByText('newly_synced_paper')).toBeInTheDocument();
    });

    // Pick cached paper -> Section Navigator populated immediately
    await user.click(screen.getByRole('button', { name: /Cached Paper\.pdf/i }));

    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    const secBtn = within(drawer).getByRole('button', { name: '3.2 Method' });
    await user.click(secBtn);
    expect(onSelectSection).toHaveBeenCalledWith('3.2 Method');

    // Now pick uncached paper from Right Drawer -> calm inline hint + manual section query input
    await user.click(within(drawer).getByRole('button', { name: /uncached_drive_paper/i }));

    expect(
      within(drawer).getByText(/Section headings weren't cached locally/i),
    ).toBeInTheDocument();
    const manualInput = within(drawer).getByLabelText(/Manual section query/i);
    const useBtn = within(drawer).getByRole('button', { name: /^Use$/i });
    expect(useBtn).toBeDisabled();

    await user.type(manualInput, '3.2.1');
    expect(useBtn).toBeEnabled();
    await user.click(useBtn);
    expect(onSelectSection).toHaveBeenCalledWith('3.2.1');
  });

  it('opens paper replacement confirmation modal when active notebook has messages, supporting Start New Notebook and Replace in Current Notebook', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://replace.ngrok-free.dev');

    const activeNb = {
      ...createEmptyNotebook('2026-04-10T10:00:00.000Z'),
      id: 'nb_with_msgs',
      title: 'My Custom Title',
      hasCustomTitle: true,
      paperId: 'paper_one',
      filename: 'Paper One.pdf',
      numChunks: 20,
      sections: ['Abstract'],
      pendingQuestion: {
        question: 'Explain equation 1.',
        sectionQuery: 'Abstract',
        sectionMatched: 'Abstract',
        pages: [1],
        difficulty: 'medium' as const,
        messageId: 'm_q',
      },
      messages: [
        {
          id: 'm_p1',
          createdAt: '2026-04-10T10:01:00.000Z',
          kind: 'assistant_pass1' as const,
          output: {
            prerequisites: [],
            claims_with_quotes: [],
            assumptions: [],
            five_cs_draft: {
              category: 'ML',
              context: 'C',
              correctness: 'OK',
              contributions: 'Contrib',
              clarity: 'Clear',
            },
          },
          metrics: {
            first_pass_valid: true,
            post_retry_valid: true,
            latency_sec: 10,
            tokens_per_sec: 7,
            peak_vram_gb: 5.5,
          },
        },
      ],
    };

    window.localStorage.setItem(
      LIVE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        activeChatId: activeNb.id,
        paperMetadataCache: {
          paper_two: {
            paperId: 'paper_two',
            filename: 'Paper Two.pdf',
            numChunks: 35,
            sections: ['Abstract', '2 Methods'],
            cachedAt: '2026-04-10T10:00:00.000Z',
          },
        },
        chats: [activeNb],
      }),
    );

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['paper_one', 'paper_two'] });
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    // Header chip shows 1 pass completed before replacement
    expect(screen.getByText('Paper One.pdf · 1 pass')).toBeInTheDocument();

    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    await waitFor(() => {
      expect(within(drawer).getByRole('button', { name: /Paper Two\.pdf/i })).toBeInTheDocument();
    });

    // Click Paper Two -> opens confirmation modal
    const paperTwoBtn = within(drawer).getByRole('button', { name: /Paper Two\.pdf/i });
    await user.click(paperTwoBtn);

    const modal = screen.getByRole('dialog', { name: /Replace Paper in Active Notebook/i });
    expect(modal).toHaveAttribute('aria-modal', 'true');

    // Escape closes and restores focus
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(paperTwoBtn).toHaveFocus();

    // Option A: Start New Notebook with this Paper (leaves original untouched)
    await user.click(paperTwoBtn);
    const modalA = screen.getByRole('dialog', { name: /Replace Paper in Active Notebook/i });
    await user.click(
      within(modalA).getByRole('button', { name: /Start New Notebook with this Paper/i }),
    );
    expect(screen.getByRole('heading', { name: 'Paper Two.pdf' })).toBeInTheDocument();

    // Switch back to original notebook and choose Option B: Replace Paper in Current Notebook
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    await user.click(within(nav).getByRole('button', { name: /^My Custom Title/i }));
    expect(screen.getByText('Paper One.pdf · 1 pass')).toBeInTheDocument();

    const drawerAgain = screen.getByRole('complementary', { name: /Sources and study notes/i });
    await user.click(within(drawerAgain).getByRole('button', { name: /Paper Two\.pdf/i }));

    const modalB = screen.getByRole('dialog', { name: /Replace Paper in Active Notebook/i });
    await user.click(
      within(modalB).getByRole('button', { name: /Replace Paper in Current Notebook/i }),
    );

    // Custom title preserved, system_notice divider appended, pass count reset to 0 (no "· 1 pass"), pendingQuestion cleared
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('heading', { name: 'My Custom Title' })).toBeInTheDocument();
    expect(within(header).getByText('Paper Two.pdf')).toBeInTheDocument();
    expect(within(header).queryByText(/Paper Two\.pdf · 1 pass/i)).not.toBeInTheDocument();
    expect(screen.getByText('Switched active paper to Paper Two.pdf')).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    const updatedOriginal = saved.chats.find((c: { id: string }) => c.id === 'nb_with_msgs');
    expect(updatedOriginal.pendingQuestion).toBeNull();
    expect(updatedOriginal.paperContextStartMessageId).toBeTruthy();
    expect(updatedOriginal.messages.at(-1)).toMatchObject({
      kind: 'system_notice',
      text: 'Switched active paper to Paper Two.pdf',
    });
  });

  it('renders responsive slide-over sheets with dimmed backdrop and Escape dismissal on < 1024px', async () => {
    const user = userEvent.setup();
    setViewportWidth(768);

    const fetchMock = vi.fn<typeof fetch>();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    // Enter Demo Mode so a paper is attached; on < 1024px Right Drawer defaults closed
    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('complementary', { name: /Sources and study notes drawer/i }),
    ).not.toBeInTheDocument();

    // Open Right Drawer slide-over sheet and dismiss via Escape
    await user.click(screen.getByRole('button', { name: /Toggle Sources and Study Notes drawer/i }));
    expect(
      screen.getByRole('complementary', { name: /Sources and study notes drawer/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('right-drawer-backdrop')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('complementary', { name: /Sources and study notes drawer/i }),
    ).not.toBeInTheDocument();

    // Open again and dismiss via backdrop click
    await user.click(screen.getByRole('button', { name: /Toggle Sources and Study Notes drawer/i }));
    await user.click(screen.getByTestId('right-drawer-backdrop'));
    expect(
      screen.queryByRole('complementary', { name: /Sources and study notes drawer/i }),
    ).not.toBeInTheDocument();

    // Open Mobile Sidebar slide-over and dismiss via backdrop
    await user.click(screen.getByRole('button', { name: /Open sidebar/i }));
    expect(
      screen.getByRole('complementary', { name: /Workspace sidebar drawer/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('mobile-sidebar-backdrop'));
    expect(
      screen.queryByRole('complementary', { name: /Workspace sidebar drawer/i }),
    ).not.toBeInTheDocument();
  });

  it('uploads PDFs in Demo Mode with synthetic sections while keeping live storage completely isolated', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });

    // Create fresh demo notebook and upload a PDF in Demo Mode
    await user.click(screen.getByRole('button', { name: /New Study Notebook/i }));
    const fileInput = screen.getByLabelText(/^Upload PDF file$/i);
    const demoPdf = new File(['%PDF-1.4 demo'], 'Vision Transformers.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, demoPdf);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Vision Transformers.pdf' })).toBeInTheDocument();
    });

    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    expect(within(drawer).getByRole('button', { name: '3 Methodology' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Demo cache holds vision_transformers, live cache does NOT
    const demoSaved = JSON.parse(window.localStorage.getItem(DEMO_WORKSPACE_STORAGE_KEY) || '{}');
    const liveSaved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    expect(demoSaved.paperMetadataCache.vision_transformers).toBeDefined();
    expect(liveSaved.paperMetadataCache?.vision_transformers).toBeUndefined();
  });

  it('supports cancelling an in-flight upload and surfaces network errors cleanly', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://net.ngrok-free.dev');

    let attempt = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: [] });
      if (url.endsWith('/upload')) {
        attempt += 1;
        if (attempt === 1) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        }
        throw new TypeError('Failed to fetch');
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(/^Upload PDF file$/i);
    const pdf = new File(['%PDF-1.4 content'], 'slow.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, pdf);

    // Inline progress banner with Cancel button appears
    expect(screen.getByText(/Parsing & indexing PDF on Colab/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(screen.getByRole('status')).toHaveTextContent(/Upload cancelled on client/i);

    // Retry -> network failure surfaces dismissible alert
    await user.upload(fileInput, pdf);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Unable to reach the Colab backend/i);
    });
  });

  it('rejects >50 MB PDFs and renamed non-PDF files without %PDF- header client-side before POST /upload', async () => {
    configureLiveUrl('https://guard.ngrok-free.dev');

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: [] });
      return jsonResponse({ detail: 'Unexpected upload call' }, 500);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(/^Upload PDF file$/i);

    // Oversized (>50 MB) PDF rejected without hitting /upload
    const hugePdf = new File(['%PDF-1.4 content'], 'giant-thesis.pdf', {
      type: 'application/pdf',
    });
    Object.defineProperty(hugePdf, 'size', { value: 50 * 1024 * 1024 + 1 });
    fireEvent.change(fileInput, { target: { files: [hugePdf] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/50 MB/i);

    // Renamed plain-text file with .pdf extension rejected by %PDF- header check without hitting /upload
    const fakePdf = new File(['<html>Not a PDF document</html>'], 'renamed-html.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [fakePdf] } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/%PDF-/i);
    });

    const uploadCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/upload'));
    expect(uploadCalls).toHaveLength(0);
  });

  it('persists uploaded Demo Mode papers across page reload without 404 on Pass 1/2/3', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });

    // Create fresh demo notebook and upload a custom Demo Mode PDF
    await user.click(screen.getByRole('button', { name: /New Study Notebook/i }));
    const fileInput = screen.getByLabelText(/^Upload PDF file$/i);
    const demoPdf = new File(['%PDF-1.4 demo content'], 'Vision Transformers.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, demoPdf);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Vision Transformers.pdf' })).toBeInTheDocument();
    });

    // Full reload (unmount + remount)
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Vision Transformers.pdf' })).toBeInTheDocument();
    });

    // Uploaded paper must still appear in GET /papers list inside drawer and succeed on Pass 1 (no 404)
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    await waitFor(() => {
      expect(within(drawer).getByText(/vision_transformers · 6 sections/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    await waitFor(() => {
      expect(screen.getByText(/Pass 1 · Triage & Context/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
