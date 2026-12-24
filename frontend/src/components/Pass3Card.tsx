import type { AssistantPass3Message } from '../types/paperlens';
import { MetricsMicroChip } from './MetricsMicroChip';
import { VerbatimQuoteBlock } from './VerbatimQuoteBlock';

export interface Pass3CardProps {
  message: AssistantPass3Message;
}

export function Pass3Card({ message }: Pass3CardProps) {
  const { output, metrics } = message;

  return (
    <article
      aria-label="Pass 3 Synthesis and Memory"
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
          Pass 3 · Synthesis &amp; Memory
        </span>
      </div>

      {/* Research Nuggets with Verbatim Quotes & Citation Pills */}
      <section aria-label="Research nuggets" className="space-y-2.5">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Research Nuggets
        </h3>
        {output.research_nuggets.length > 0 ? (
          <ol className="m-0 list-none space-y-3 p-0">
            {output.research_nuggets.map((nugget, idx) => (
              <li
                key={`${idx}-${nugget.takeaway.slice(0, 24)}`}
                className="rounded-xl border p-3.5"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <p
                  className="m-0 text-sm font-medium leading-relaxed"
                  style={{ color: 'var(--text)' }}
                >
                  {nugget.takeaway}
                </p>
                <VerbatimQuoteBlock quote={nugget.verbatim_quote} citation={nugget.citation} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Open Questions */}
      <section aria-label="Open questions" className="space-y-2">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Open Questions
        </h3>
        {output.open_questions.length > 0 ? (
          <ul
            className="m-0 list-disc space-y-1.5 pl-5 text-sm leading-relaxed"
            style={{ color: 'var(--text)' }}
          >
            {output.open_questions.map((question, idx) => (
              <li key={`${idx}-${question.slice(0, 24)}`}>{question}</li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Linked Concepts (monospace pills) */}
      <section aria-label="Linked concepts" className="space-y-2">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Linked Concepts
        </h3>
        {output.linked_concepts.length > 0 ? (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {output.linked_concepts.map((concept, idx) => (
              <li
                key={`${idx}-${concept}`}
                className="rounded-full border px-3 py-1 font-mono text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                {concept}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Counter-Perspectives (Oak Brown left-border accent) */}
      <section aria-label="Counter-perspectives" className="space-y-2">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--oak)' }}
        >
          Counter-Perspectives
        </h3>
        {output.counter_perspectives.length > 0 ? (
          <ul className="m-0 list-none space-y-2 p-0">
            {output.counter_perspectives.map((perspective, idx) => (
              <li
                key={`${idx}-${perspective.slice(0, 24)}`}
                className="rounded-r-xl border border-l-[3px] px-3.5 py-2.5 text-sm leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  borderLeftColor: 'var(--oak)',
                  color: 'var(--text)',
                }}
              >
                {perspective}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </section>

      {/* Collapsible Metrics Micro-Chip */}
      <div className="border-t pt-3" style={{ borderColor: 'var(--border)' }}>
        <MetricsMicroChip metrics={metrics} />
      </div>
    </article>
  );
}
