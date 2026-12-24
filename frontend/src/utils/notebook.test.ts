import { describe, expect, it } from 'vitest';
import type { ChatMessage, StudyNotebook } from '../types/paperlens';
import { createEmptyNotebook } from './storage';
import {
  MAX_PDF_FILE_SIZE_BYTES,
  applyPaperBinding,
  createNotebookWithPaper,
  filterAndGroupNotebooks,
  formatPaperChipLabel,
  getCompletedPassCount,
  validatePdfFile,
  validatePdfHeader,
} from './notebook';

function makeNotebook(overrides: Partial<StudyNotebook> = {}): StudyNotebook {
  return {
    ...createEmptyNotebook('2026-04-10T10:00:00.000Z'),
    ...overrides,
  };
}

const SAMPLE_METRICS = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 12.1,
  tokens_per_sec: 7.2,
  peak_vram_gb: 5.5,
};

describe('notebook pure domain rules', () => {
  it('validates PDF files case-insensitively and rejects non-PDF, 0-byte, >50 MB, and non-%PDF- header files', async () => {
    const validLower = new File(['%PDF-1.4'], 'paper.pdf', { type: 'application/pdf' });
    const validUpper = new File(['%PDF-1.4'], 'TRANSFORMER.PDF', { type: 'application/pdf' });
    const nonPdf = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' });
    const oversizedPdf = new File(['%PDF-1.4'], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversizedPdf, 'size', { value: MAX_PDF_FILE_SIZE_BYTES + 1 });
    const renamedNonPdf = new File(['<html>not a real pdf</html>'], 'renamed.pdf', {
      type: 'application/pdf',
    });

    expect(validatePdfFile(validLower)).toBeNull();
    expect(validatePdfFile(validUpper)).toBeNull();
    expect(validatePdfFile(nonPdf)).toMatch(/\.pdf/i);
    expect(validatePdfFile(emptyPdf)).toMatch(/empty|0 bytes/i);
    expect(validatePdfFile(oversizedPdf)).toMatch(/50 MB/i);

    await expect(validatePdfHeader(validLower)).resolves.toBeNull();
    await expect(validatePdfHeader(renamedNonPdf)).resolves.toMatch(/%PDF-/i);
  });

  it('sorts descending by updatedAt, filters by title/filename/paperId, and groups into Today vs Earlier', () => {
    const now = new Date(2026, 3, 10, 15, 0, 0); // local 2026-04-10 15:00
    const todayLate = makeNotebook({
      id: 'nb_today_late',
      title: 'Attention Notes',
      filename: 'Attention Is All You Need.pdf',
      paperId: 'attention_is_all_you_need',
      updatedAt: new Date(2026, 3, 10, 14, 30, 0).toISOString(),
    });
    const todayEarly = makeNotebook({
      id: 'nb_today_early',
      title: 'BERT Deep Read',
      filename: 'bert_pretraining.pdf',
      paperId: 'bert_2018',
      updatedAt: new Date(2026, 3, 10, 9, 0, 0).toISOString(),
    });
    const earlier = makeNotebook({
      id: 'nb_earlier',
      title: 'ResNet Study',
      filename: 'Deep Residual Learning.pdf',
      paperId: 'resnet_he_2015',
      updatedAt: new Date(2026, 3, 9, 22, 0, 0).toISOString(),
    });

    const all = filterAndGroupNotebooks([todayEarly, earlier, todayLate], '', now);
    expect(all.today.map((n) => n.id)).toEqual(['nb_today_late', 'nb_today_early']);
    expect(all.earlier.map((n) => n.id)).toEqual(['nb_earlier']);

    // Filter by title
    expect(filterAndGroupNotebooks([todayEarly, earlier, todayLate], 'bert', now).today.map((n) => n.id)).toEqual([
      'nb_today_early',
    ]);
    // Filter by filename
    expect(filterAndGroupNotebooks([todayEarly, earlier, todayLate], 'residual', now).earlier.map((n) => n.id)).toEqual([
      'nb_earlier',
    ]);
    // Filter by paperId
    expect(
      filterAndGroupNotebooks([todayEarly, earlier, todayLate], 'attention_is_all', now).today.map((n) => n.id),
    ).toEqual(['nb_today_late']);
  });

  it('derives completed pass counts strictly after paperContextStartMessageId and formats chip labels', () => {
    const messages: ChatMessage[] = [
      {
        id: 'm1',
        createdAt: '2026-04-10T10:00:00.000Z',
        kind: 'assistant_pass1',
        output: {
          prerequisites: [],
          claims_with_quotes: [],
          assumptions: [],
          five_cs_draft: { category: '', context: '', correctness: '', contributions: '', clarity: '' },
        },
        metrics: SAMPLE_METRICS,
      },
      {
        id: 'm2',
        createdAt: '2026-04-10T10:05:00.000Z',
        kind: 'assistant_pass2_grade',
        question: 'Q?',
        sectionQuery: '3.2.1',
        sectionMatched: '3.2.1',
        studentAnswer: 'A',
        output: {
          accuracy_score: 85,
          is_distorted: false,
          missing_points: [],
          verbatim_evidence: 'Quote',
          citation: { verified: true, page: 4, section: '3.2.1' },
        },
        metrics: SAMPLE_METRICS,
      },
      {
        id: 'notice_switch',
        createdAt: '2026-04-10T10:10:00.000Z',
        kind: 'system_notice',
        text: 'Switched active paper to NewPaper.pdf',
      },
      {
        id: 'm3',
        createdAt: '2026-04-10T10:12:00.000Z',
        kind: 'assistant_pass3',
        verifiedStudentNotes: '- Note',
        output: {
          research_nuggets: [],
          open_questions: [],
          linked_concepts: [],
          counter_perspectives: [],
        },
        metrics: SAMPLE_METRICS,
      },
    ];

    const fullNotebook = makeNotebook({ messages, paperContextStartMessageId: null });
    expect(getCompletedPassCount(fullNotebook)).toBe(3);

    const afterSwitch = makeNotebook({ messages, paperContextStartMessageId: 'notice_switch' });
    expect(getCompletedPassCount(afterSwitch)).toBe(1);

    expect(formatPaperChipLabel('paper.pdf', 0)).toBe('paper.pdf');
    expect(formatPaperChipLabel('paper.pdf', 1)).toBe('paper.pdf · 1 pass');
    expect(formatPaperChipLabel('paper.pdf', 2)).toBe('paper.pdf · 2 passes');
  });

  it('binds paper directly on empty notebook and appends system_notice + clears pendingQuestion on in-place replacement', () => {
    const emptyDefault = makeNotebook({ title: 'New Study Notebook', hasCustomTitle: false });
    const bound = applyPaperBinding(
      emptyDefault,
      {
        paperId: 'lora_2021',
        filename: 'LoRA.pdf',
        numChunks: 30,
        sections: ['Abstract', '1 Introduction'],
      },
      { nowIso: '2026-04-10T12:00:00.000Z' },
    );

    expect(bound.paperId).toBe('lora_2021');
    expect(bound.title).toBe('LoRA.pdf');
    expect(bound.hasCustomTitle).toBe(false);
    expect(bound.sections).toEqual(['Abstract', '1 Introduction']);

    // Custom title is preserved when replacing in-place
    const withHistory = makeNotebook({
      title: 'My Custom Course Notes',
      hasCustomTitle: true,
      paperId: 'old_paper',
      filename: 'Old.pdf',
      pendingQuestion: {
        question: 'Why?',
        sectionQuery: '1',
        sectionMatched: '1 Intro',
        pages: [1],
        difficulty: 'medium',
        messageId: 'q1',
      },
      messages: [
        {
          id: 'm1',
          createdAt: '2026-04-10T10:00:00.000Z',
          kind: 'user_pass1',
          label: 'Run Pass 1 Triage',
        },
      ],
    });

    const replaced = applyPaperBinding(
      withHistory,
      {
        paperId: 'new_paper',
        filename: 'New.pdf',
        numChunks: 45,
        sections: ['Abstract'],
      },
      {
        replaceInPlace: true,
        noticeId: 'sys_1',
        nowIso: '2026-04-10T12:30:00.000Z',
      },
    );

    expect(replaced.title).toBe('My Custom Course Notes');
    expect(replaced.paperId).toBe('new_paper');
    expect(replaced.pendingQuestion).toBeNull();
    expect(replaced.paperContextStartMessageId).toBe('sys_1');
    expect(replaced.messages).toHaveLength(2);
    expect(replaced.messages[1]).toEqual({
      id: 'sys_1',
      createdAt: '2026-04-10T12:30:00.000Z',
      kind: 'system_notice',
      text: 'Switched active paper to New.pdf',
    });

    const freshPaperNb = createNotebookWithPaper(
      { paperId: 'paper_x', filename: 'Paper X.pdf', numChunks: 12, sections: ['Abstract'] },
      '2026-04-10T13:00:00.000Z',
    );
    expect(freshPaperNb.title).toBe('Paper X.pdf');
    expect(freshPaperNb.hasCustomTitle).toBe(false);
    expect(freshPaperNb.paperId).toBe('paper_x');
  });
});
