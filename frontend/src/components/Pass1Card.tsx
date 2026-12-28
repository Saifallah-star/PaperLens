import { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useStudyUi } from '../store/StudyUiContext';
import { useWorkspaceNotebooks } from '../store/useWorkspaceStore';
import type { AssistantPass1Message } from '../types/paperlens';
import { PaperLensLogo } from './PaperLensLogo';
import { MathText } from './MathText';
import { MetricsMicroChip } from './MetricsMicroChip';

export interface Pass1CardProps {
  message: AssistantPass1Message;
}

export function Pass1Card({ message }: Pass1CardProps) {
  const { output, metrics } = message;
  const { preferences } = useStudyUi();
  const { activeNotebook, inFlight, sendAgentMessage } = useWorkspaceNotebooks();
  const [collapsedQuotes, setCollapsedQuotes] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    output.claims_with_quotes.forEach((item, idx) => {
      if (!item.citation.verified) init[idx] = true;
    });
    return init;
  });

  const verifiedCount = output.claims_with_quotes.filter((c) => c.citation.verified).length;
  const unverifiedCount = output.claims_with_quotes.length - verifiedCount;

  const coreSections = activeNotebook.sections.filter(
    (s) => !/^(title|abstract|acknowledg|references|appendix)/i.test(s),
  );
  const firstRecSection = coreSections[0] ?? '3.2.1';
  const shortRec = firstRecSection.match(/^\d+(?:\.\d+)*/)?.[0] ?? firstRecSection;

  const fiveCsRows: ReadonlyArray<{ label: string; value: string }> = [
    { label: 'Category', value: output.five_cs_draft.category },
    { label: 'Context', value: output.five_cs_draft.context },
    { label: 'Correctness', value: output.five_cs_draft.correctness },
    { label: 'Contributions', value: output.five_cs_draft.contributions },
    { label: 'Clarity', value: output.five_cs_draft.clarity },
  ];

  return (
    <article aria-label="Pass 1 Triage" className="animate-fade-up w-full space-y-6">
      {/* Subtle PaperLens · Overview header */}
      <div className="flex items-center gap-2">
        <PaperLensLogo className="h-5 w-5 shrink-0" />
        <span className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
          PaperLens
        </span>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>
          · Overview
        </span>
      </div>

      <p className="m-0 text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
        Here is a grounded map of the paper from the Abstract, Introduction, and Conclusion. Review
        the background concepts, check each claim against the original excerpt, and move into
        Guided Q&amp;A whenever you are ready.
      </p>

      {/* Helpful Background chips */}
      <section aria-label="Helpful Background" className="space-y-2.5">
        <h3 className="m-0 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
          Helpful Background
        </h3>
        {output.prerequisites.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {output.prerequisites.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                {item}
              </span>
            ))}
          </div>
        ) : (
          <p className="m-0 text-xs" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Key Claims & Original Evidence */}
      <section aria-label="Key Claims and Original Evidence" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
            Key Claims &amp; Original Evidence
          </h3>
          {output.claims_with_quotes.length > 0 && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--forest-tint)',
                color: 'var(--forest-text)',
              }}
            >
              {verifiedCount} Verified
              {unverifiedCount > 0 ? ` · ${unverifiedCount} Check Needed` : ''}
            </span>
          )}
        </div>

        {output.claims_with_quotes.length > 0 ? (
          <div className="space-y-4">
            {output.claims_with_quotes.map((entry, idx) => {
              const verified = entry.citation.verified;
              const isCollapsed = Boolean(collapsedQuotes[idx]);
              const metaLabel = verified
                ? [
                    entry.citation.page !== null ? `p. ${entry.citation.page}` : null,
                    entry.citation.section,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : [
                    entry.citation.page !== null ? `p. ${entry.citation.page}` : null,
                    entry.citation.section,
                    'Paraphrased wording',
                  ]
                    .filter(Boolean)
                    .join(' · ');

              return (
                <div key={`${idx}-${entry.claim.slice(0, 20)}`} className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className="m-0 text-[13.5px] font-semibold leading-snug"
                      style={{ color: 'var(--text)' }}
                    >
                      {entry.claim}
                    </p>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: verified ? 'var(--forest-tint)' : 'var(--amber-tint)',
                        color: verified ? 'var(--forest-text)' : 'var(--amber-text)',
                      }}
                    >
                      {verified ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      )}
                      {verified ? 'Verified' : 'Unverified'}
                    </span>
                  </div>

                  {/* Warm parchment quote block with working collapse/expand toggle */}
                  <div
                    className="rounded-lg border-l-[3px] px-4 py-3"
                    style={{
                      backgroundColor: preferences.highlightExcerpts
                        ? 'var(--parchment)'
                        : 'var(--surface)',
                      borderLeftColor: verified ? 'var(--forest)' : 'var(--amber)',
                    }}
                  >
                    {!isCollapsed && (
                      <blockquote
                        className="m-0 mb-2 text-[13px] leading-relaxed"
                        style={{ color: 'var(--text)' }}
                      >
                        <MathText content={entry.verbatim_quote} inline />
                      </blockquote>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono" style={{ color: 'var(--muted)' }}>
                        {metaLabel || 'Source excerpt'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedQuotes((prev) => ({ ...prev, [idx]: !isCollapsed }))
                        }
                        className="font-medium transition-colors hover:underline"
                        style={{ color: 'var(--muted)' }}
                      >
                        {isCollapsed ? 'Expand excerpt' : 'Collapse excerpt'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="m-0 text-xs" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Five Cs Snapshot table matching Subframe 01 */}
      <section aria-label="Five Cs Snapshot" className="space-y-2.5">
        <h3 className="m-0 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
          Five Cs Snapshot
        </h3>
        <div
          className="overflow-hidden rounded-xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {fiveCsRows.map((row, idx) => (
            <div
              key={row.label}
              className={`grid grid-cols-1 gap-1 px-4 py-2.5 text-[12.5px] sm:grid-cols-[130px_1fr] sm:gap-4 ${
                idx > 0 ? 'border-t' : ''
              }`}
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--muted)' }}>
                {row.label}
              </span>
              <span className="leading-relaxed" style={{ color: 'var(--text)' }}>
                {row.value || 'None extracted'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Exact Subframe 01 Suggested next step card with working actions */}
      <div
        className="space-y-3 rounded-xl px-4 py-4"
        style={{ backgroundColor: 'var(--forest-tint)' }}
      >
        <div className="space-y-1">
          <p className="m-0 text-[12.5px] font-bold" style={{ color: 'var(--text)' }}>
            Suggested next step
          </p>
          <p className="m-0 text-[12.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            Read <strong style={{ color: 'var(--text)' }}>{firstRecSection}</strong> first, then
            start Guided Q&amp;A to check your understanding with source-backed questions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={inFlight !== null}
            onClick={() => void sendAgentMessage(`Test me on ${firstRecSection}`)}
            className="pl-press rounded-lg px-3.5 py-2 text-[12px] font-semibold disabled:opacity-50"
            style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
          >
            Start Guided Q&amp;A on {shortRec}
          </button>
          <button
            type="button"
            disabled={inFlight !== null}
            onClick={() =>
              void sendAgentMessage(
                `Explain ${output.prerequisites[0] ?? 'the key concepts'} first`,
              )
            }
            className="pl-hover-surface rounded-lg border px-3.5 py-2 text-[12px] font-medium transition-colors disabled:opacity-50"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            Explain {output.prerequisites[0] ?? 'background'} first
          </button>
        </div>
      </div>

      <MetricsMicroChip metrics={metrics} />
    </article>
  );
}
