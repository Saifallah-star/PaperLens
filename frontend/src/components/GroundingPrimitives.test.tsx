import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CitationPill } from './CitationPill';
import { MetricsMicroChip } from './MetricsMicroChip';

describe('CitationPill', () => {
  it('renders Verified with page and section when both are present', () => {
    render(
      <CitationPill
        citation={{
          verified: true,
          page: 4,
          section: '3.2.1 Scaled Dot-Product Attention',
        }}
      />,
    );

    expect(
      screen.getByText('Verified · p.4 · 3.2.1 Scaled Dot-Product Attention'),
    ).toBeInTheDocument();
  });

  it('omits null page and null section parts when verified', () => {
    const { rerender } = render(
      <CitationPill citation={{ verified: true, page: 2, section: null }} />,
    );
    expect(screen.getByText('Verified · p.2')).toBeInTheDocument();

    rerender(<CitationPill citation={{ verified: true, page: null, section: 'Abstract' }} />);
    expect(screen.getByText('Verified · Abstract')).toBeInTheDocument();

    rerender(<CitationPill citation={{ verified: true, page: null, section: null }} />);
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it('renders Unverified when verified is false', () => {
    render(<CitationPill citation={{ verified: false, page: null, section: null }} />);
    expect(screen.getByText('Unverified')).toBeInTheDocument();
  });
});

describe('MetricsMicroChip', () => {
  it('stays collapsed by default and expands to show latency, throughput, peak VRAM, and 1st-pass JSON status', async () => {
    const user = userEvent.setup();
    render(
      <MetricsMicroChip
        metrics={{
          first_pass_valid: true,
          post_retry_valid: true,
          latency_sec: 14.2,
          tokens_per_sec: 7.4,
          peak_vram_gb: 5.82,
        }}
      />,
    );

    const toggle = screen.getByRole('button', { name: /metrics/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/7\.4 tok\/s/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/5\.82 GB/i)).not.toBeInTheDocument();
    expect(screen.queryByText('1st-pass JSON')).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('14.2s')).toBeInTheDocument();
    expect(screen.getByText('7.4 tok/s')).toBeInTheDocument();
    expect(screen.getByText('5.82 GB')).toBeInTheDocument();
    expect(screen.getByText('1st-pass JSON')).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('1st-pass JSON')).not.toBeInTheDocument();
  });

  it('renders Repaired JSON when first_pass_valid is false and post_retry_valid is true', async () => {
    const user = userEvent.setup();
    render(
      <MetricsMicroChip
        metrics={{
          first_pass_valid: false,
          post_retry_valid: true,
          latency_sec: 32.5,
          tokens_per_sec: 6.1,
          peak_vram_gb: 6.1,
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /metrics/i }));
    expect(screen.getByText('Repaired JSON')).toBeInTheDocument();
  });

  it('renders Schema Warning when both first_pass_valid and post_retry_valid are false', async () => {
    const user = userEvent.setup();
    render(
      <MetricsMicroChip
        metrics={{
          first_pass_valid: false,
          post_retry_valid: false,
          latency_sec: 48.0,
          tokens_per_sec: 5.2,
          peak_vram_gb: 6.45,
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /metrics/i }));
    expect(screen.getByText('Schema Warning')).toBeInTheDocument();
  });
});
