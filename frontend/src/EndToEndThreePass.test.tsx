import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  DEMO_WORKSPACE_STORAGE_KEY,
  LIVE_WORKSPACE_STORAGE_KEY,
} from './utils/storage';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function installDownloadCapture() {
  const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

  const blobsByUrl = new Map<string, Blob>();
  let urlCounter = 0;

  const createObjectUrlMock = vi.fn((blob: Blob) => {
    const url = `blob:e2e-download-${++urlCounter}`;
    blobsByUrl.set(url, blob);
    return url;
  });
  const revokeObjectUrlMock = vi.fn();

  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: createObjectUrlMock,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: revokeObjectUrlMock,
  });

  const downloads: Array<{ filename: string; url: string; blob: Blob }> = [];
  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      const blob = blobsByUrl.get(this.href);
      if (blob) {
        downloads.push({ filename: this.download, url: this.href, blob });
      }
    });

  return {
    downloads,
    revokeObjectUrlMock,
    restore() {
      clickSpy.mockRestore();
      if (originalCreate) {
        Object.defineProperty(URL, 'createObjectURL', originalCreate);
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (originalRevoke) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    },
  };
}

const HEALTH_PAYLOAD = {
  status: 'ok',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  adapter: 'qwen7b-paperlens-v1',
  gpu: 'Tesla T4',
  vram_allocated_gb: 5.33,
  cached_papers: ['existing_paper'],
};

const METRICS = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 15.4,
  tokens_per_sec: 7.9,
  peak_vram_gb: 5.71,
};

const UPLOAD_PAYLOAD = {
  paper_id: 'attention_is_all_you_need',
  filename: 'Attention Is All You Need.pdf',
  num_chunks: 50,
  sections: [
    'Abstract',
    '1 Introduction',
    '3.2.1 Scaled Dot-Product Attention',
    '7 Conclusion',
  ],
};

const PASS1_PAYLOAD = {
  output: {
    prerequisites: ['Sequence-to-sequence models', 'Dot-product attention'],
    claims_with_quotes: [
      {
        claim: 'The Transformer relies exclusively on attention mechanisms without recurrence.',
        verbatim_quote:
          'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms.',
        citation: { verified: true, page: 1, section: 'Abstract' },
      },
      {
        claim: 'The model requires zero hyperparameter tuning.',
        verbatim_quote: 'No hyperparameter search was performed for any dataset.',
        citation: { verified: false, page: null, section: null },
      },
    ],
    assumptions: ['Parallel attention layers can model long-range dependencies effectively.'],
    five_cs_draft: {
      category: 'Neural Architecture',
      context: 'Recurrent sequence transduction bottlenecks parallel training.',
      correctness: 'Evaluated on WMT 2014 En-De and En-Fr benchmarks.',
      contributions: 'Scaled dot-product and multi-head self-attention.',
      clarity: 'Clear mathematical exposition and architecture figures.',
    },
  },
  metrics: METRICS,
};

const PASS2_QUESTION_PAYLOAD = {
  section_matched: '3.2.1 Scaled Dot-Product Attention',
  pages: [4],
  output: {
    question:
      'Why does Scaled Dot-Product Attention scale the query-key dot product by 1/sqrt(d_k)?',
    difficulty_level: 'medium' as const,
  },
  metrics: METRICS,
};

const PASS2_GRADE_PAYLOAD = {
  output: {
    accuracy_score: 92,
    is_distorted: false,
    missing_points: [],
    verbatim_evidence:
      'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
    citation: {
      verified: true,
      page: 4,
      section: '3.2.1 Scaled Dot-Product Attention',
    },
  },
  metrics: METRICS,
};

const PASS3_PAYLOAD = {
  output: {
    research_nuggets: [
      {
        takeaway:
          'Dividing dot products by sqrt(d_k) keeps softmax inputs in a healthy gradient regime.',
        verbatim_quote:
          'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
        citation: {
          verified: true,
          page: 4,
          section: '3.2.1 Scaled Dot-Product Attention',
        },
      },
    ],
    open_questions: ['How sensitive is scaling to alternative initialization schemes?'],
    linked_concepts: ['scaled-dot-product-attention', 'softmax-saturation'],
    counter_perspectives: [
      'Quadratic O(n^2) memory makes vanilla self-attention expensive on long contexts.',
    ],
  },
  metrics: METRICS,
};

describe('End-to-End Three-Pass Study Journey', () => {
  let downloadCapture: ReturnType<typeof installDownloadCapture>;

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1280,
    });
    downloadCapture = installDownloadCapture();
  });

  afterEach(() => {
    downloadCapture.restore();
  });

  it('completes backend setup -> PDF upload -> Pass 1 -> Pass 2 Q&A + auto-pin -> Send Notes to Pass 3 -> Pass 3 Synthesis -> .md/.json Export -> reload persistence -> Demo Mode isolation', async () => {
    const user = userEvent.setup();
    const requestUrls: string[] = [];

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      requestUrls.push(url);
      expect(init?.credentials).toBe('omit');
      expect(new Headers(init?.headers).get('ngrok-skip-browser-warning')).toBe('true');

      if (url === 'https://e2e-colab.ngrok-free.dev/health') {
        return jsonResponse(HEALTH_PAYLOAD);
      }
      if (url === 'https://e2e-colab.ngrok-free.dev/papers') {
        return jsonResponse({ papers: ['existing_paper'] });
      }
      if (url === 'https://e2e-colab.ngrok-free.dev/upload') {
        expect(init?.method).toBe('POST');
        expect(init?.body).toBeInstanceOf(FormData);
        expect(new Headers(init?.headers).has('content-type')).toBe(false);
        return jsonResponse(UPLOAD_PAYLOAD);
      }
      if (url === 'https://e2e-colab.ngrok-free.dev/pass1/analyze') {
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'attention_is_all_you_need',
        });
        return jsonResponse(PASS1_PAYLOAD);
      }
      if (url === 'https://e2e-colab.ngrok-free.dev/pass2/question') {
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'attention_is_all_you_need',
          section_query: '3.2.1 Scaled Dot-Product Attention',
          difficulty: 'medium',
        });
        return jsonResponse(PASS2_QUESTION_PAYLOAD);
      }
      if (url === 'https://e2e-colab.ngrok-free.dev/pass2/grade') {
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'attention_is_all_you_need',
          section_query: '3.2.1 Scaled Dot-Product Attention',
          question: PASS2_QUESTION_PAYLOAD.output.question,
          student_answer:
            'Dividing query-key dot products by sqrt(d_k) keeps variance controlled so softmax does not saturate into tiny gradients.',
        });
        return jsonResponse(PASS2_GRADE_PAYLOAD);
      }
      if (url === 'https://e2e-colab.ngrok-free.dev/pass3/synthesize') {
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'attention_is_all_you_need',
          verified_student_notes:
            '- Dividing query-key dot products by sqrt(d_k) keeps variance controlled so softmax does not saturate into tiny gradients.',
        });
        return jsonResponse(PASS3_PAYLOAD);
      }
      return jsonResponse({ detail: `Unexpected URL: ${url}` }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    // 1. Cold start: Export button is disabled with "Nothing to export yet"
    const exportButton = screen.getByRole('button', { name: /Export/i });
    expect(exportButton).toBeDisabled();
    expect(exportButton).toHaveAttribute('title', 'Nothing to export yet');

    // 2. Configure live Colab backend URL (with trailing slashes to verify normalization)
    await user.click(screen.getByRole('button', { name: /Connect Colab Backend/i }));
    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    await user.type(
      within(dialog).getByLabelText(/Colab ngrok URL/i),
      'https://e2e-colab.ngrok-free.dev///',
    );
    await user.click(within(dialog).getByRole('button', { name: /Save URL/i }));

    await waitFor(() => {
      expect(within(dialog).getByText(/Connected/i)).toBeInTheDocument();
    });
    await user.click(within(dialog).getByRole('button', { name: /Close Backend Settings/i }));

    // 3. Upload a PDF
    const fileInput = screen.getByLabelText(/^Upload PDF file$/i);
    const pdfFile = new File(['%PDF-1.4 fake transformer content'], 'Attention Is All You Need.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, pdfFile);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Export/i })).toBeEnabled();

    // 4. Pass 1: Triage & Context
    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    await user.click(within(composer).getByRole('button', { name: /Run Triage/i }));

    await waitFor(() => {
      expect(screen.getByText(/Pass 1 · Triage & Context/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Verified · p.1 · Abstract')).toBeInTheDocument();
    expect(screen.getByText('Unverified')).toBeInTheDocument();
    expect(screen.getByText('Attention Is All You Need.pdf · 1 pass')).toBeInTheDocument();

    // 5. Pass 2A: Click Section Navigator item -> Ask Question
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    await user.click(
      within(drawer).getByRole('button', { name: /3\.2\.1 Scaled Dot-Product Attention/i }),
    );
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Why does Scaled Dot-Product Attention scale the query-key dot product by 1/sqrt(d_k)?',
        ),
      ).toBeInTheDocument();
    });

    // 6. Pass 2B: Submit accurate answer -> auto-pinned + 2 passes completed
    const answerBox = within(composer).getByLabelText(/Your answer/i);
    const studentAnswer =
      'Dividing query-key dot products by sqrt(d_k) keeps variance controlled so softmax does not saturate into tiny gradients.';
    await user.type(answerBox, studentAnswer);
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));

    await waitFor(() => {
      expect(screen.getByText('92 / 100')).toBeInTheDocument();
    });
    expect(screen.getByText('Accurate')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pinned ✓/i })).toBeInTheDocument();
    expect(screen.getByText('Attention Is All You Need.pdf · 2 passes')).toBeInTheDocument();

    // 7. Send Notes to Pass 3 -> Synthesize Nuggets -> 3 passes completed
    const notesSection = within(drawer).getByRole('region', { name: /Pinned verified notes/i });
    expect(within(notesSection).getByText(studentAnswer)).toBeInTheDocument();
    await user.click(within(notesSection).getByRole('button', { name: /Send Notes to Pass 3/i }));

    expect(within(composer).getByLabelText(/Verified student notes/i)).toHaveValue(
      `- ${studentAnswer}`,
    );
    await user.click(within(composer).getByRole('button', { name: /Synthesize Nuggets/i }));

    await waitFor(() => {
      expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
    });
    expect(screen.getByText('scaled-dot-product-attention')).toBeInTheDocument();
    expect(screen.getByText('Attention Is All You Need.pdf · 3 passes')).toBeInTheDocument();

    // 8. Export Markdown (.md) and JSON (.json) from Top Header dropdown
    await user.click(screen.getByRole('button', { name: /Export/i }));
    await user.click(screen.getByRole('menuitem', { name: /Export Markdown \(\.md\)/i }));

    await user.click(screen.getByRole('button', { name: /Export/i }));
    await user.click(screen.getByRole('menuitem', { name: /Export JSON \(\.json\)/i }));

    expect(downloadCapture.downloads).toHaveLength(2);
    const [mdDownload, jsonDownload] = downloadCapture.downloads;
    expect(mdDownload.filename).toBe('attention-is-all-you-need.md');
    expect(jsonDownload.filename).toBe('attention-is-all-you-need.json');

    const mdContent = await readBlobText(mdDownload.blob);
    expect(mdContent).toContain('# Attention Is All You Need.pdf');
    expect(mdContent).toContain('`attention_is_all_you_need`');
    expect(mdContent).toContain('## Pass 1: Triage & Context');
    expect(mdContent).toContain('[Verified · p.1 · Abstract]');
    expect(mdContent).toContain('[Unverified]');
    expect(mdContent).toContain('## Pass 2: Socratic Deep Read');
    expect(mdContent).toContain('92/100 — **Accurate**');
    expect(mdContent).toContain('## Pinned Verified Notes');
    expect(mdContent).toContain(`- ${studentAnswer}`);
    expect(mdContent).toContain('## Pass 3: Synthesis & Memory');
    expect(mdContent).toContain('`scaled-dot-product-attention`');
    expect(mdContent).toContain(
      'Quadratic O(n^2) memory makes vanilla self-attention expensive on long contexts.',
    );
    expect(mdContent).not.toContain('## Session Notes');

    const jsonContent = await readBlobText(jsonDownload.blob);
    const parsedJson = JSON.parse(jsonContent);
    expect(parsedJson.exportVersion).toBe(1);
    expect(typeof parsedJson.exportedAt).toBe('string');
    expect(parsedJson.notebook.paperId).toBe('attention_is_all_you_need');
    expect(parsedJson.notebook.pinnedNotes).toHaveLength(1);
    expect(parsedJson.notebook.messages.map((m: { kind: string }) => m.kind)).toEqual([
      'user_pass1',
      'assistant_pass1',
      'user_pass2_question',
      'assistant_pass2_question',
      'user_pass2_answer',
      'assistant_pass2_grade',
      'user_pass3',
      'assistant_pass3',
    ]);

    // 9. Full unmount / remount reload persistence from localStorage
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByText('Attention Is All You Need.pdf · 3 passes')).toBeInTheDocument();
    });
    expect(screen.getByText(/Pass 1 · Triage & Context/i)).toBeInTheDocument();
    expect(screen.getByText('92 / 100')).toBeInTheDocument();
    expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('complementary', { name: /Sources and study notes/i }),
      ).getByText(studentAnswer),
    ).toBeInTheDocument();

    // 10. Toggle Demo Mode & back to verify clean Live / Demo workspace isolation
    const liveCallCountBeforeDemo = requestUrls.length;
    await user.click(screen.getByRole('button', { name: /Backend status:/i }));
    const settingsDialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    const demoSwitch = within(settingsDialog).getByRole('switch', { name: /Offline Demo Mode/i });
    await user.click(demoSwitch);
    await user.click(
      within(settingsDialog).getByRole('button', { name: /Close Backend Settings/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Demo Mode/i })).toBeInTheDocument();
    });
    // Demo workspace starts fresh (0 passes completed, no live Pass 3 card leaked in)
    expect(screen.queryByText('Attention Is All You Need.pdf · 3 passes')).not.toBeInTheDocument();
    expect(screen.queryByText(/Pass 3 · Synthesis & Memory/i)).not.toBeInTheDocument();
    expect(window.localStorage.getItem(DEMO_WORKSPACE_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY)).not.toBeNull();
    expect(requestUrls.length).toBe(liveCallCountBeforeDemo);

    // Toggle Demo Mode back off -> live workspace returns completely intact
    await user.click(screen.getByRole('button', { name: /Backend status: Demo Mode/i }));
    const settingsDialog2 = screen.getByRole('dialog', { name: /Backend Settings/i });
    await user.click(
      within(settingsDialog2).getByRole('switch', { name: /Offline Demo Mode/i }),
    );
    await user.click(
      within(settingsDialog2).getByRole('button', { name: /Close Backend Settings/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Attention Is All You Need.pdf · 3 passes')).toBeInTheDocument();
    });
    expect(screen.getByText(/Pass 1 · Triage & Context/i)).toBeInTheDocument();
    expect(screen.getByText('92 / 100')).toBeInTheDocument();
    expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
  });
});
