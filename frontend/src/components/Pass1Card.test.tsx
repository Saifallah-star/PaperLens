import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssistantPass1Message } from '../types/paperlens';
import { InferenceWaitingSkeleton } from './InferenceWaitingSkeleton';
import { Pass1Card } from './Pass1Card';

const SAMPLE_PASS1_MESSAGE: AssistantPass1Message = {
  id: 'm_p1_1',
  createdAt: '2026-04-10T10:00:00.000Z',
  kind: 'assistant_pass1',
  output: {
    prerequisites: ['Dot-product attention', 'Sequence-to-sequence models'],
    claims_with_quotes: [
      {
        claim: 'The Transformer relies solely on attention mechanisms.',
        verbatim_quote: 'We propose a new simple network architecture, the Transformer.',
        citation: { verified: true, page: 1, section: 'Abstract' },
      },
      {
        claim: 'Self-attention outperforms all modalities out of the box.',
        verbatim_quote: 'Self-attention beats everything.',
        citation: { verified: false, page: null, section: null },
      },
    ],
    assumptions: ['Sequence lengths keep quadratic attention tractable.'],
    five_cs_draft: {
      category: 'Neural sequence transduction architecture',
      context: 'Recurrent models limit parallelization.',
      correctness: 'Strong WMT 2014 benchmarks.',
      contributions: 'Introduces Multi-Head Attention.',
      clarity: 'Well-organized architecture breakdown.',
    },
  },
  metrics: {
    first_pass_valid: true,
    post_retry_valid: true,
    latency_sec: 14.2,
    tokens_per_sec: 7.4,
    peak_vram_gb: 5.82,
  },
};

afterEach(() => {
  vi.useRealTimers();
});

describe('Pass1Card', () => {
  it('renders prerequisites, claims with verbatim quotes & citation pills, assumptions, Five Cs draft, and collapsed metrics', async () => {
    const user = userEvent.setup();
    render(<Pass1Card message={SAMPLE_PASS1_MESSAGE} />);

    expect(screen.getByText(/Pass 1 · Triage & Context/i)).toBeInTheDocument();
    expect(screen.getByText('Dot-product attention')).toBeInTheDocument();
    expect(screen.getByText('Sequence-to-sequence models')).toBeInTheDocument();

    expect(
      screen.getByText('The Transformer relies solely on attention mechanisms.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/We propose a new simple network architecture, the Transformer\./),
    ).toBeInTheDocument();
    expect(screen.getByText('Verified · p.1 · Abstract')).toBeInTheDocument();
    expect(screen.getByText('Unverified')).toBeInTheDocument();

    expect(
      screen.getByText('Sequence lengths keep quadratic attention tractable.'),
    ).toBeInTheDocument();

    // Five Cs draft fields
    expect(screen.getByText('Category')).toBeInTheDocument();
    expect(screen.getByText('Neural sequence transduction architecture')).toBeInTheDocument();
    expect(screen.getByText('Context')).toBeInTheDocument();
    expect(screen.getByText('Recurrent models limit parallelization.')).toBeInTheDocument();
    expect(screen.getByText('Correctness')).toBeInTheDocument();
    expect(screen.getByText('Strong WMT 2014 benchmarks.')).toBeInTheDocument();
    expect(screen.getByText('Contributions')).toBeInTheDocument();
    expect(screen.getByText('Introduces Multi-Head Attention.')).toBeInTheDocument();
    expect(screen.getByText('Clarity')).toBeInTheDocument();
    expect(screen.getByText('Well-organized architecture breakdown.')).toBeInTheDocument();

    // Metrics micro-chip starts collapsed and expands on click
    const metricsToggle = screen.getByRole('button', { name: /metrics/i });
    expect(metricsToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(metricsToggle);
    expect(screen.getByText('1st-pass JSON')).toBeInTheDocument();
  });

  it('renders calm "None extracted" fallbacks when prerequisites, claims, or assumptions are empty', () => {
    const emptyMsg: AssistantPass1Message = {
      ...SAMPLE_PASS1_MESSAGE,
      id: 'm_p1_empty',
      output: {
        prerequisites: [],
        claims_with_quotes: [],
        assumptions: [],
        five_cs_draft: {
          category: 'Survey',
          context: 'Overview',
          correctness: 'Sound',
          contributions: 'Taxonomy',
          clarity: 'Clear',
        },
      },
    };

    render(<Pass1Card message={emptyMsg} />);
    expect(screen.getAllByText('None extracted')).toHaveLength(3);
  });
});

describe('InferenceWaitingSkeleton', () => {
  it('renders aria-live="polite" with GPU label, updates elapsed timer every second, and invokes onCancel', () => {
    vi.useFakeTimers();
    const now = new Date('2026-04-10T10:00:00.000Z').getTime();
    vi.setSystemTime(now);

    const onCancel = vi.fn();
    render(
      <InferenceWaitingSkeleton
        startedAt={now}
        gpuName="Tesla T4"
        isDemo={false}
        onCancel={onCancel}
      />,
    );

    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('Analyzing on Tesla T4... 0s');

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(region).toHaveTextContent('Analyzing on Tesla T4... 2s');

    act(() => {
      screen.getByRole('button', { name: /^Cancel$/i }).click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('uses fallback label when gpuName is absent and Demo label in Demo Mode', () => {
    const now = Date.now();
    const { rerender } = render(
      <InferenceWaitingSkeleton
        startedAt={now}
        gpuName={null}
        isDemo={false}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/Analyzing paper\.\.\. \d+s/);

    rerender(
      <InferenceWaitingSkeleton
        startedAt={now}
        gpuName="Tesla T4"
        isDemo={true}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/Simulating Demo response\.\.\. \d+s/);
  });
});
