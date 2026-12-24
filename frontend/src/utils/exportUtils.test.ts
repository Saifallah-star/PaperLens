import { describe, expect, it, vi } from 'vitest';
import type {
  AssistantPass1Message,
  AssistantPass2GradeMessage,
  AssistantPass2QuestionMessage,
  AssistantPass3Message,
  InferenceMetrics,
  StudyNotebook,
} from '../types/paperlens';
import { createEmptyNotebook } from './storage';
import {
  exportNotebookToJson,
  exportNotebookToMarkdown,
  isNotebookExportable,
  sanitizeExportSlug,
  triggerFileDownload,
} from './exportUtils';

const SAMPLE_METRICS: InferenceMetrics = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 14.2,
  tokens_per_sec: 8.1,
  peak_vram_gb: 5.5,
};

function makeNotebook(overrides: Partial<StudyNotebook> = {}): StudyNotebook {
  return {
    ...createEmptyNotebook('2026-04-10T10:00:00.000Z'),
    id: 'nb_export_test',
    title: 'Attention Is All You Need.pdf',
    ...overrides,
  };
}

describe('isNotebookExportable', () => {
  it('returns false when notebook has no paper, no messages, and no pinned notes', () => {
    const empty = makeNotebook({
      paperId: null,
      filename: null,
      messages: [],
      pinnedNotes: [],
    });
    expect(isNotebookExportable(empty)).toBe(false);
  });

  it('returns true when a paper is attached even without messages or pinned notes', () => {
    const withPaper = makeNotebook({
      paperId: 'attention_is_all_you_need',
      filename: 'Attention Is All You Need.pdf',
      messages: [],
      pinnedNotes: [],
    });
    expect(isNotebookExportable(withPaper)).toBe(true);
  });

  it('returns true when pinned notes exist even without a paper or messages', () => {
    const withNote = makeNotebook({
      paperId: null,
      messages: [],
      pinnedNotes: [
        {
          id: 'note_1',
          text: 'Scaling avoids softmax saturation.',
          createdAt: '2026-04-10T10:01:00.000Z',
        },
      ],
    });
    expect(isNotebookExportable(withNote)).toBe(true);
  });

  it('returns true when messages exist even without a paper or pinned notes', () => {
    const withMsg = makeNotebook({
      paperId: null,
      pinnedNotes: [],
      messages: [
        {
          id: 'notice_1',
          createdAt: '2026-04-10T10:01:00.000Z',
          kind: 'system_notice',
          text: 'Switched active paper to Transformer.pdf',
        },
      ],
    });
    expect(isNotebookExportable(withMsg)).toBe(true);
  });
});

describe('sanitizeExportSlug', () => {
  it('produces a lowercase hyphenated slug and strips trailing .pdf extension', () => {
    expect(sanitizeExportSlug('Attention Is All You Need.pdf')).toBe(
      'attention-is-all-you-need',
    );
    expect(sanitizeExportSlug('  LoRA: Low-Rank Adaptation (2021)!  ')).toBe(
      'lora-low-rank-adaptation-2021',
    );
  });

  it('normalizes diacritics and collapses repeated symbols', () => {
    expect(sanitizeExportSlug('Résumé — Café & Naïve Bayes')).toBe(
      'resume-cafe-naive-bayes',
    );
    expect(sanitizeExportSlug('foo___bar///baz...qux')).toBe('foo-bar-baz-qux');
  });

  it('falls back to paperlens-notebook for empty, whitespace, symbol-only, or .pdf-only titles', () => {
    expect(sanitizeExportSlug('')).toBe('paperlens-notebook');
    expect(sanitizeExportSlug('   \t\n  ')).toBe('paperlens-notebook');
    expect(sanitizeExportSlug('!!! @@@ ###')).toBe('paperlens-notebook');
    expect(sanitizeExportSlug('.pdf')).toBe('paperlens-notebook');
  });
});

describe('exportNotebookToJson', () => {
  it('serializes a pretty-printed version 1 envelope preserving full notebook fidelity', () => {
    const notebook = makeNotebook({
      paperId: 'attention_is_all_you_need',
      filename: 'Attention Is All You Need.pdf',
      numChunks: 50,
      sections: ['Abstract', '3.2.1 Scaled Dot-Product Attention'],
      pinnedNotes: [
        {
          id: 'note_1',
          text: 'Dividing by sqrt(d_k) prevents softmax saturation.',
          section: '3.2.1 Scaled Dot-Product Attention',
          createdAt: '2026-04-10T10:05:00.000Z',
        },
      ],
    });

    const exportedAt = '2026-04-10T12:00:00.000Z';
    const raw = exportNotebookToJson(notebook, exportedAt);

    expect(raw).toContain('\n  "exportVersion": 1,');
    const parsed = JSON.parse(raw);
    expect(parsed).toEqual({
      exportVersion: 1,
      exportedAt,
      notebook,
    });
  });
});

describe('exportNotebookToMarkdown', () => {
  it('renders header metadata (omitting unknown numChunks) and omits all empty sections', () => {
    const notebook = makeNotebook({
      title: 'Attention Study Notes',
      paperId: 'attention_is_all_you_need',
      filename: 'Attention Is All You Need.pdf',
      numChunks: null,
      messages: [],
      pinnedNotes: [],
    });

    const md = exportNotebookToMarkdown(notebook, '2026-04-10T12:00:00.000Z');

    expect(md).toContain('# Attention Study Notes');
    expect(md).toContain('2026-04-10T12:00:00.000Z');
    expect(md).toContain('Attention Is All You Need.pdf');
    expect(md).toContain('`attention_is_all_you_need`');
    expect(md).not.toContain('Chunks:');
    expect(md).not.toContain('## Pass 1: Triage & Context');
    expect(md).not.toContain('## Pass 2: Socratic Deep Read');
    expect(md).not.toContain('## Pinned Verified Notes');
    expect(md).not.toContain('## Pass 3: Synthesis & Memory');
    expect(md).not.toContain('## Session Notes');
  });

  it('includes num_chunks when known and omits paper metadata when paperId is null', () => {
    const withChunks = makeNotebook({
      paperId: 'paper_1',
      filename: 'Paper.pdf',
      numChunks: 50,
    });
    expect(exportNotebookToMarkdown(withChunks, '2026-04-10T12:00:00.000Z')).toContain('50');

    const withoutPaper = makeNotebook({
      paperId: null,
      filename: null,
      numChunks: null,
      pinnedNotes: [
        {
          id: 'n1',
          text: 'Standalone pinned note',
          createdAt: '2026-04-10T10:05:00.000Z',
        },
      ],
    });
    const md = exportNotebookToMarkdown(withoutPaper, '2026-04-10T12:00:00.000Z');
    expect(md).not.toContain('Paper ID:');
    expect(md).toContain('## Pinned Verified Notes');
    expect(md).toContain('- Standalone pinned note');
  });

  it('formats single and multi-run Pass 1 with numbered Run headings, blockquoted quotes, verified/unverified citations, and Five Cs', () => {
    const pass1Run1: AssistantPass1Message = {
      id: 'a_p1_1',
      createdAt: '2026-04-10T10:01:00.000Z',
      kind: 'assistant_pass1',
      output: {
        prerequisites: ['Sequence-to-sequence models', 'Scaled dot-product math'],
        claims_with_quotes: [
          {
            claim: 'The Transformer dispenses with recurrence and convolutions entirely.',
            verbatim_quote:
              'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms.',
            citation: { verified: true, page: 1, section: 'Abstract' },
          },
          {
            claim: 'Training converges in 10 minutes on a single laptop.',
            verbatim_quote: 'Training finishes in ten minutes on consumer CPUs.',
            citation: { verified: false, page: null, section: null },
          },
        ],
        assumptions: ['Parallelizable self-attention offsets quadratic sequence cost.'],
        five_cs_draft: {
          category: 'Neural Architecture',
          context: 'Machine translation previously dominated by RNNs and CNNs.',
          correctness: 'Empirical BLEU gains with ablation tables.',
          contributions: 'Multi-head self-attention architecture.',
          clarity: 'Well-structured with diagrams.',
        },
      },
      metrics: SAMPLE_METRICS,
    };

    const singleRunMd = exportNotebookToMarkdown(
      makeNotebook({
        paperId: 'attention_is_all_you_need',
        filename: 'Attention Is All You Need.pdf',
        numChunks: 50,
        messages: [pass1Run1],
      }),
      '2026-04-10T12:00:00.000Z',
    );

    expect(singleRunMd).toContain('## Pass 1: Triage & Context');
    expect(singleRunMd).not.toContain('### Run 1');
    expect(singleRunMd).toContain('- Sequence-to-sequence models');
    expect(singleRunMd).toContain(
      '> We propose a new simple network architecture, the Transformer, based solely on attention mechanisms.',
    );
    expect(singleRunMd).toContain('[Verified · p.1 · Abstract]');
    expect(singleRunMd).toContain('[Unverified]');
    expect(singleRunMd).toContain('- **Category:** Neural Architecture');
    expect(singleRunMd).toContain('- **Clarity:** Well-structured with diagrams.');

    const pass1Run2: AssistantPass1Message = {
      ...pass1Run1,
      id: 'a_p1_2',
      createdAt: '2026-04-10T10:15:00.000Z',
      output: {
        ...pass1Run1.output,
        prerequisites: [],
        assumptions: [],
      },
    };

    const multiRunMd = exportNotebookToMarkdown(
      makeNotebook({
        paperId: 'attention_is_all_you_need',
        filename: 'Attention Is All You Need.pdf',
        messages: [pass1Run1, pass1Run2],
      }),
      '2026-04-10T12:00:00.000Z',
    );

    expect(multiRunMd).toContain('### Run 1');
    expect(multiRunMd).toContain('### Run 2');
    expect(multiRunMd).toContain('*None extracted*');
  });

  it('pairs Pass 2 questions with grades, marks skipped/unanswered questions, and handles standalone grade messages', () => {
    const skippedQ: AssistantPass2QuestionMessage = {
      id: 'a_p2q_skipped',
      createdAt: '2026-04-10T10:02:00.000Z',
      kind: 'assistant_pass2_question',
      sectionQuery: '1 Introduction',
      sectionMatched: '1 Introduction',
      pages: [2, 1],
      output: {
        question: 'Why do recurrent models limit parallelization across sequence positions?',
        difficulty_level: 'easy',
      },
      metrics: SAMPLE_METRICS,
    };

    const answeredQ: AssistantPass2QuestionMessage = {
      id: 'a_p2q_answered',
      createdAt: '2026-04-10T10:04:00.000Z',
      kind: 'assistant_pass2_question',
      sectionQuery: '3.2.1',
      sectionMatched: '3.2.1 Scaled Dot-Product Attention',
      pages: [4],
      output: {
        question: 'Why scale dot products by 1/sqrt(d_k)?',
        difficulty_level: 'medium',
      },
      metrics: SAMPLE_METRICS,
    };

    const matchedGrade: AssistantPass2GradeMessage = {
      id: 'a_p2g_matched',
      createdAt: '2026-04-10T10:05:00.000Z',
      kind: 'assistant_pass2_grade',
      question: 'Why scale dot products by 1/sqrt(d_k)?',
      sectionQuery: '3.2.1',
      sectionMatched: '3.2.1 Scaled Dot-Product Attention',
      studentAnswer: 'Large dot products saturate softmax into tiny gradient regions.',
      output: {
        accuracy_score: 88,
        is_distorted: false,
        missing_points: [],
        verbatim_evidence: 'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
        citation: {
          verified: true,
          page: 4,
          section: '3.2.1 Scaled Dot-Product Attention',
        },
      },
      metrics: SAMPLE_METRICS,
    };

    const standaloneGrade: AssistantPass2GradeMessage = {
      id: 'a_p2g_standalone',
      createdAt: '2026-04-10T10:08:00.000Z',
      kind: 'assistant_pass2_grade',
      question: 'What role does multi-head attention play?',
      sectionQuery: '3.2.2',
      sectionMatched: '3.2.2 Multi-Head Attention',
      studentAnswer: 'It multiplies keys by d_k to enlarge gradients.',
      output: {
        accuracy_score: 25,
        is_distorted: true,
        missing_points: ['Attends jointly to different representation subspaces.'],
        verbatim_evidence:
          'Multi-head attention allows the model to jointly attend to information from different representation subspaces.',
        citation: {
          verified: false,
          page: null,
          section: null,
        },
      },
      metrics: SAMPLE_METRICS,
    };

    const md = exportNotebookToMarkdown(
      makeNotebook({
        paperId: 'attention_is_all_you_need',
        filename: 'Attention Is All You Need.pdf',
        messages: [skippedQ, answeredQ, matchedGrade, standaloneGrade],
      }),
      '2026-04-10T12:00:00.000Z',
    );

    expect(md).toContain('## Pass 2: Socratic Deep Read');
    // Skipped question
    expect(md).toContain('1 Introduction (pp. 1, 2)');
    expect(md).toContain(
      'Why do recurrent models limit parallelization across sequence positions?',
    );
    expect(md).toContain('*Status: Unanswered / Skipped*');

    // Paired question & grade
    expect(md).toContain('3.2.1 Scaled Dot-Product Attention (p. 4)');
    expect(md).toContain('Why scale dot products by 1/sqrt(d_k)?');
    expect(md).toContain('Large dot products saturate softmax into tiny gradient regions.');
    expect(md).toContain('88/100');
    expect(md).toContain('Accurate');
    expect(md).toContain('No major omissions flagged');
    expect(md).toContain('> To counteract this effect, we scale the dot products by 1/sqrt(dk).');
    expect(md).toContain('[Verified · p.4 · 3.2.1 Scaled Dot-Product Attention]');

    // Standalone grade fallback
    expect(md).toContain('3.2.2 Multi-Head Attention');
    expect(md).toContain('What role does multi-head attention play?');
    expect(md).toContain('25/100');
    expect(md).toContain('Distortion Detected');
    expect(md).toContain('- Attends jointly to different representation subspaces.');
    expect(md).toContain('[Unverified]');
  });

  it('formats single and multi-run Pass 3 synthesis and timestamped Session Notes', () => {
    const pass3Run1: AssistantPass3Message = {
      id: 'a_p3_1',
      createdAt: '2026-04-10T10:10:00.000Z',
      kind: 'assistant_pass3',
      verifiedStudentNotes: '- Scaling keeps softmax gradients healthy.',
      output: {
        research_nuggets: [
          {
            takeaway: '1/sqrt(d_k) keeps dot-product variance stable.',
            verbatim_quote: 'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
            citation: {
              verified: true,
              page: 4,
              section: '3.2.1 Scaled Dot-Product Attention',
            },
          },
          {
            takeaway: 'Unverified synthesis claim.',
            verbatim_quote: 'Unverified quote text.',
            citation: {
              verified: false,
              page: null,
              section: null,
            },
          },
        ],
        open_questions: ['How does learned temperature compare to fixed 1/sqrt(d_k)?'],
        linked_concepts: ['scaled-dot-product-attention', 'softmax-saturation'],
        counter_perspectives: ['Quadratic O(n^2) memory limits very long contexts.'],
      },
      metrics: SAMPLE_METRICS,
    };

    const pass3Run2: AssistantPass3Message = {
      ...pass3Run1,
      id: 'a_p3_2',
      createdAt: '2026-04-10T10:20:00.000Z',
    };

    const singleRunMd = exportNotebookToMarkdown(
      makeNotebook({
        paperId: 'lora_paper',
        filename: 'LoRA.pdf',
        messages: [pass3Run1],
      }),
      '2026-04-10T12:00:00.000Z',
    );
    expect(singleRunMd).toContain('## Pass 3: Synthesis & Memory');
    expect(singleRunMd).not.toContain('### Run 1');
    expect(singleRunMd).toContain('### Research Nuggets');

    const md = exportNotebookToMarkdown(
      makeNotebook({
        paperId: 'lora_paper',
        filename: 'LoRA.pdf',
        messages: [
          {
            id: 'notice_1',
            createdAt: '2026-04-10T10:09:00.000Z',
            kind: 'system_notice',
            text: 'Switched active paper to LoRA.pdf',
          },
          pass3Run1,
          pass3Run2,
        ],
      }),
      '2026-04-10T12:00:00.000Z',
    );

    expect(md).toContain('## Pass 3: Synthesis & Memory');
    expect(md).toContain('### Run 1');
    expect(md).toContain('### Run 2');
    expect(md).toContain('1/sqrt(d_k) keeps dot-product variance stable.');
    expect(md).toContain('[Verified · p.4 · 3.2.1 Scaled Dot-Product Attention]');
    expect(md).toContain('[Unverified]');
    expect(md).toContain('- How does learned temperature compare to fixed 1/sqrt(d_k)?');
    expect(md).toContain('`scaled-dot-product-attention`');
    expect(md).toContain('- Quadratic O(n^2) memory limits very long contexts.');

    expect(md).toContain('## Session Notes');
    expect(md).toContain('2026-04-10T10:09:00.000Z');
    expect(md).toContain('Switched active paper to LoRA.pdf');
  });

  it('neutralizes raw HTML tags and escapes backticks and embedded newlines in Markdown output', () => {
    const notebook = makeNotebook({
      title: 'Title <img src=x onerror=alert(1)>\n# Injected Heading',
      paperId: 'paper_`evil`<script>',
      filename: 'Paper <svg onload=alert(1)>.pdf',
      pinnedNotes: [
        {
          id: 'n_xss',
          text: 'Note with <script>alert(1)</script> and `code`\n## Fake Section',
          createdAt: '2026-04-10T10:05:00.000Z',
        },
      ],
      messages: [
        {
          id: 'a_p3_xss',
          createdAt: '2026-04-10T10:10:00.000Z',
          kind: 'assistant_pass3',
          verifiedStudentNotes: '- Note',
          output: {
            research_nuggets: [
              {
                takeaway: 'Takeaway with <img onerror=xss> and `tick`',
                verbatim_quote: 'Quote <b>bold</b> and ```fenced```',
                citation: { verified: true, page: 2, section: 'Sec <1>' },
              },
            ],
            open_questions: ['Question with <iframe src="evil">?'],
            linked_concepts: ['concept`with`ticks', 'tag<script>'],
            counter_perspectives: ['Counter <a href="javascript:1">link</a>'],
          },
          metrics: SAMPLE_METRICS,
        },
      ],
    });

    const md = exportNotebookToMarkdown(notebook, '2026-04-10T12:00:00.000Z');

    // No raw HTML tags survive anywhere in the Markdown export
    expect(md).not.toContain('<img');
    expect(md).not.toContain('<script>');
    expect(md).not.toContain('<svg');
    expect(md).not.toContain('<iframe');
    expect(md).not.toContain('<a href');
    expect(md).not.toContain('<b>');

    // Neutralized HTML entities are preserved as readable text
    expect(md).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(md).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    // Embedded newlines in title/notes cannot inject new Markdown headings
    expect(md).not.toMatch(/^# Injected Heading/m);
    expect(md).not.toMatch(/^## Fake Section/m);

    // Backticks inside inline text are escaped, and backticks inside code spans use safe multi-backtick fencing
    expect(md).toContain('\\`code\\`');
    expect(md).toContain('\\`\\`\\`fenced\\`\\`\\`');
    expect(md).toContain('``concept`with`ticks``');
  });
});

describe('triggerFileDownload', () => {
  it('creates a Blob object URL, clicks a download anchor with the filename, cleans up DOM, and revokes the URL', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

    let capturedBlob: Blob | null = null;
    const createObjectUrlMock = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return 'blob:paperlens-mock-url';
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

    const clickedDownloads: Array<{ href: string; download: string }> = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedDownloads.push({ href: this.href, download: this.download });
      });

    try {
      triggerFileDownload('study.md', '# Hello', 'text/markdown;charset=utf-8');

      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      expect(capturedBlob).toBeInstanceOf(Blob);
      expect(capturedBlob!.type).toBe('text/markdown;charset=utf-8');
      const blobText = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(capturedBlob!);
      });
      expect(blobText).toBe('# Hello');

      expect(clickedDownloads).toEqual([
        { href: 'blob:paperlens-mock-url', download: 'study.md' },
      ]);
      expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:paperlens-mock-url');
      expect(document.querySelector('a[download="study.md"]')).toBeNull();
    } finally {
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
    }
  });
});
