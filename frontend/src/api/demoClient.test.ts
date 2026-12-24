import { describe, expect, it } from 'vitest';
import { DEMO_SEED_PAPER, createDemoPaperLensClient } from './demoClient';
import { PaperLensApiError } from './paperlensClient';

describe('createDemoPaperLensClient', () => {
  it('returns healthy mock Tesla T4 metadata and lists attention_is_all_you_need', async () => {
    const client = createDemoPaperLensClient({ delayMs: 0 });

    const health = await client.getHealth();
    expect(health).toMatchObject({
      status: 'ok',
      model: 'Qwen/Qwen2.5-7B-Instruct',
      adapter: 'qwen7b-paperlens-v1',
      gpu: 'Tesla T4',
      vram_allocated_gb: 5.33,
    });
    expect(health.cached_papers).toContain(DEMO_SEED_PAPER.paperId);

    const papers = await client.getPapers();
    expect(papers.papers).toContain('attention_is_all_you_need');
  });

  it('validates uploaded files and registers valid demo PDFs in session paper list', async () => {
    const client = createDemoPaperLensClient({ delayMs: 0 });

    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(client.uploadPdf(txt)).rejects.toMatchObject({
      code: 'HTTP',
      status: 400,
    });

    const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' });
    await expect(client.uploadPdf(emptyPdf)).rejects.toMatchObject({
      code: 'HTTP',
      status: 422,
    });

    const validPdf = new File(['%PDF-1.4 test'], 'Scaling Laws (2020).pdf', {
      type: 'application/pdf',
    });
    const uploaded = await client.uploadPdf(validPdf);
    expect(uploaded).toMatchObject({
      paper_id: 'scaling_laws_2020',
      filename: 'Scaling Laws (2020).pdf',
      num_chunks: 42,
    });
    expect(uploaded.sections).toEqual([
      'Abstract',
      '1 Introduction',
      '2 Background',
      '3 Methodology',
      '4 Experiments',
      '5 Conclusion',
    ]);

    const { papers } = await client.getPapers();
    expect(papers).toContain('scaling_laws_2020');
  });

  it('returns realistic Pass 1, Pass 2 (question + distortion/accurate grading), and Pass 3 outputs', async () => {
    const client = createDemoPaperLensClient({ delayMs: 0 });

    const p1 = await client.runPass1('attention_is_all_you_need');
    expect(p1.output.claims_with_quotes.some((c) => c.citation.verified)).toBe(true);
    expect(p1.output.claims_with_quotes.some((c) => !c.citation.verified)).toBe(true);
    expect(p1.output.five_cs_draft.category.length).toBeGreaterThan(0);

    await expect(
      client.runPass2Question({
        paper_id: 'attention_is_all_you_need',
        section_query: 'nonexistent-section-99',
        difficulty: 'medium',
      }),
    ).rejects.toMatchObject({
      code: 'HTTP',
      status: 404,
    });

    const q = await client.runPass2Question({
      paper_id: 'attention_is_all_you_need',
      section_query: '3.2.1',
      difficulty: 'hard',
    });
    expect(q.section_matched).toBe('3.2.1 Scaled Dot-Product Attention');
    expect(q.output.difficulty_level).toBe('hard');

    const distorted = await client.runPass2Grade({
      paper_id: 'attention_is_all_you_need',
      section_query: '3.2.1',
      question: q.output.question,
      student_answer: 'We multiply by sqrt(d_k) to make dot products larger.',
    });
    expect(distorted.output.is_distorted).toBe(true);
    expect(distorted.output.accuracy_score).toBeLessThan(40);

    const accurate = await client.runPass2Grade({
      paper_id: 'attention_is_all_you_need',
      section_query: '3.2.1',
      question: q.output.question,
      student_answer:
        'We divide by sqrt(d_k) so large dot products do not push softmax into vanishing gradient regions.',
    });
    expect(accurate.output.is_distorted).toBe(false);
    expect(accurate.output.accuracy_score).toBeGreaterThanOrEqual(70);

    const p3 = await client.runPass3Synthesize({
      paper_id: 'attention_is_all_you_need',
      verified_student_notes: '- Dividing dot products by sqrt(d_k) stabilizes softmax gradients.',
    });
    expect(p3.output.research_nuggets.length).toBeGreaterThanOrEqual(2);
    expect(p3.output.research_nuggets.some((n) => n.citation.verified)).toBe(true);
    expect(
      p3.output.research_nuggets.some(
        (n) => !n.citation.verified && n.citation.page === null && n.citation.section === null,
      ),
    ).toBe(true);
    expect(p3.output.open_questions.length).toBeGreaterThan(0);
    expect(p3.output.linked_concepts.length).toBeGreaterThan(0);
    expect(p3.output.counter_perspectives.length).toBeGreaterThan(0);
  });

  it('aborts cleanly when AbortSignal fires during simulated delay', async () => {
    const client = createDemoPaperLensClient({ delayMs: 500 });
    const controller = new AbortController();
    const promise = client.runPass1('attention_is_all_you_need', {
      signal: controller.signal,
    });
    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(PaperLensApiError);
    await expect(promise).rejects.toMatchObject({ code: 'ABORTED' });

    const p3Controller = new AbortController();
    const p3Promise = client.runPass3Synthesize(
      {
        paper_id: 'attention_is_all_you_need',
        verified_student_notes: '- Test note',
      },
      { signal: p3Controller.signal },
    );
    p3Controller.abort();
    await expect(p3Promise).rejects.toMatchObject({ code: 'ABORTED' });
  });
});
