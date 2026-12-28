import { useStudyUi } from '../store/StudyUiContext';
import type { AssistantPass3Message } from '../types/paperlens';
import { MathText } from './MathText';
import { MetricsMicroChip } from './MetricsMicroChip';

export interface Pass3CardProps {
  message: AssistantPass3Message;
}

export function Pass3Card({ message }: Pass3CardProps) {
  const { output, metrics } = message;
  const { preferences } = useStudyUi();

  return (
    <article aria-label="Pass 3 Synthesis" className="animate-fade-up w-full space-y-6">
      <div>
        <h3 className="font-display m-0 text-[19px] font-bold" style={{ color: 'var(--text)' }}>
          Study Notes &amp; Key Takeaways
        </h3>
        <p className="mt-1 mb-0 text-[12.5px]" style={{ color: 'var(--muted)' }}>
          Verified takeaways anchored directly to original excerpts from the paper.
        </p>
      </div>

      {/* Research Nuggets */}
      <div className="space-y-4">
        {output.research_nuggets.length > 0 ? (
          output.research_nuggets.map((nugget, idx) => {
            const verified = nugget.citation.verified;
            const meta = verified
              ? [
                  nugget.citation.page !== null ? `p. ${nugget.citation.page}` : null,
                  nugget.citation.section,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Unverified';
            return (
              <div
                key={`${idx}-${nugget.takeaway.slice(0, 20)}`}
                className="space-y-2.5 border-b pb-4 last:border-b-0"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <p
                    className="m-0 text-[14px] font-semibold leading-snug"
                    style={{ color: 'var(--text)' }}
                  >
                    {nugget.takeaway}
                  </p>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: verified ? 'var(--forest-tint)' : 'var(--amber-tint)',
                      color: verified ? 'var(--forest-text)' : 'var(--amber-text)',
                    }}
                  >
                    {verified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <div
                  className="rounded-lg border-l-[3px] px-4 py-3"
                  style={{
                    backgroundColor: preferences.highlightExcerpts
                      ? 'var(--parchment)'
                      : 'var(--surface)',
                    borderLeftColor: verified ? 'var(--forest)' : 'var(--amber)',
                  }}
                >
                  <blockquote
                    className="m-0 mb-1.5 text-[12.5px] leading-relaxed"
                    style={{ color: 'var(--text)' }}
                  >
                    <MathText content={nugget.verbatim_quote} inline />
                  </blockquote>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                    {meta}
                  </span>
                </div>
              </div>
            );
          })
        ) : (
          <p className="m-0 text-xs" style={{ color: 'var(--muted)' }}>
            None extracted
          </p>
        )}
      </div>

      {/* Exact Subframe 03 two-column Open Questions | Opposing Viewpoints split */}
      <div
        className={`grid grid-cols-1 gap-6 border-t pt-5 ${
          preferences.includeOpposingViewpoints ? 'sm:grid-cols-2' : ''
        }`}
        style={{ borderColor: 'var(--border)' }}
      >
        <section aria-label="Open Questions" className="space-y-2.5">
          <h4 className="m-0 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
            Open Questions
          </h4>
          {output.open_questions.length > 0 ? (
            <ul
              className="m-0 list-none space-y-2 p-0 text-[12.5px] leading-relaxed"
              style={{ color: 'var(--muted)' }}
            >
              {output.open_questions.map((q, idx) => (
                <li key={`${idx}-${q.slice(0, 16)}`}>{q}</li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-xs" style={{ color: 'var(--muted)' }}>
              None extracted
            </p>
          )}
        </section>

        {preferences.includeOpposingViewpoints && (
          <section
            aria-label="Opposing Viewpoints"
            className="space-y-2.5 sm:border-l sm:pl-6"
            style={{ borderColor: 'var(--amber)' }}
          >
            <h4 className="m-0 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
              Opposing Viewpoints
            </h4>
            {output.counter_perspectives.length > 0 ? (
              <ul
                className="m-0 list-none space-y-2 p-0 text-[12.5px] leading-relaxed"
                style={{ color: 'var(--muted)' }}
              >
                {output.counter_perspectives.map((cp, idx) => (
                  <li key={`${idx}-${cp.slice(0, 16)}`}>{cp}</li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs" style={{ color: 'var(--muted)' }}>
                None extracted
              </p>
            )}
          </section>
        )}
      </div>

      {/* Linked concepts */}
      {output.linked_concepts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {output.linked_concepts.map((concept, idx) => (
            <span
              key={`${concept}-${idx}`}
              className="rounded-full border px-2.5 py-0.5 font-mono text-[11px]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--muted)',
              }}
            >
              {concept}
            </span>
          ))}
        </div>
      )}

      <MetricsMicroChip metrics={metrics} />
    </article>
  );
}
