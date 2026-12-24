import type { Citation } from '../types/paperlens';
import { CitationPill } from './CitationPill';

export interface VerbatimQuoteBlockProps {
  quote: string;
  citation: Citation;
}

export function VerbatimQuoteBlock({ quote, citation }: VerbatimQuoteBlockProps) {
  const trimmed = quote.trim();

  return (
    <div
      className="mt-2 rounded-r-xl border-l-2 px-3 py-2"
      style={{
        backgroundColor: 'var(--amber-tint)',
        borderLeftColor: 'var(--amber)',
      }}
    >
      <blockquote
        className="m-0 text-xs leading-relaxed italic"
        style={{ color: 'var(--text)' }}
      >
        &ldquo;{trimmed || 'No verbatim quote extracted.'}&rdquo;
      </blockquote>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <CitationPill citation={citation} />
      </div>
    </div>
  );
}
