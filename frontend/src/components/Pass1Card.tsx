import type { AssistantPass1Message, FiveCsDraft } from '../types/paperlens';
import { MetricsMicroChip } from './MetricsMicroChip';
import { VerbatimQuoteBlock } from './VerbatimQuoteBlock';

export interface Pass1CardProps {
  message: AssistantPass1Message;
}

const FIVE_CS_ENTRIES: ReadonlyArray<{ key: keyof FiveCsDraft; label: string }> = [
  { key: 'category', label: 'Category' },
  { key: 'context', label: 'Context' },
  { key: 'correctness', label: 'Correctness' },
  { key: 'contributions', label: 'Contributions' },
  { key: 'clarity', label: 'Clarity' },
];

export function Pass1Card({ message }: Pass1CardProps) {
  const { output, metrics } = message;

  return (
    <article
      aria-label="Pass 1 Triage and Context analysis"
      className="w-full space-y-5 rounded-2xl border p-5 sm:p-6"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--text)',
      }}
    >
      <div
        className="flex items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <span
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--oak)' }}
        >
          Pass 1 · Triage &amp; Context
        </span>
      </div>

      {/* Prerequisites */}
      <section aria-label="Prerequisites" className="space-y-2">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Prerequisites
        </h3>
        {output.prerequisites.length > 0 ? (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {output.prerequisites.map((prereq, idx) => (
              <li
                key={`${idx}-${prereq}`}
                className="rounded-full border px-3 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                {prereq}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Key Claims with Verbatim Quotes & Citation Pills */}
      <section aria-label="Key claims and verbatim quotes" className="space-y-2.5">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Key Claims &amp; Verbatim Evidence
        </h3>
        {output.claims_with_quotes.length > 0 ? (
          <ol className="m-0 list-none space-y-3 p-0">
            {output.claims_with_quotes.map((item, idx) => (
              <li
                key={`${idx}-${item.claim.slice(0, 24)}`}
                className="rounded-xl border p-3.5"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <p className="m-0 text-sm font-medium leading-relaxed" style={{ color: 'var(--text)' }}>
                  {item.claim}
                </p>
                <VerbatimQuoteBlock quote={item.verbatim_quote} citation={item.citation} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Assumptions */}
      <section aria-label="Assumptions" className="space-y-2">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Assumptions
        </h3>
        {output.assumptions.length > 0 ? (
          <ul
            className="m-0 list-disc space-y-1.5 pl-5 text-sm leading-relaxed"
            style={{ color: 'var(--text)' }}
          >
            {output.assumptions.map((assumption, idx) => (
              <li key={`${idx}-${assumption.slice(0, 24)}`}>{assumption}</li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Five Cs Draft */}
      <section aria-label="Five Cs draft" className="space-y-2.5">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Five Cs Draft
        </h3>
        <dl className="m-0 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {FIVE_CS_ENTRIES.map(({ key, label }, index) => {
            const rawValue = output.five_cs_draft[key]?.trim();
            return (
              <div
                key={key}
                className={`rounded-xl border p-3 ${index === FIVE_CS_ENTRIES.length - 1 ? 'sm:col-span-2' : ''}`}
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <dt
                  className="font-mono text-[11px] font-semibold uppercase"
                  style={{ color: 'var(--forest)' }}
                >
                  {label}
                </dt>
                <dd
                  className="m-0 mt-1 text-sm leading-relaxed"
                  style={{ color: rawValue ? 'var(--text)' : 'var(--muted)' }}
                >
                  {rawValue || 'None extracted'}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {/* Collapsible Metrics Micro-Chip */}
      <div className="border-t pt-3" style={{ borderColor: 'var(--border)' }}>
        <MetricsMicroChip metrics={metrics} />
      </div>
    </article>
  );
}
