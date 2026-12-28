import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';

function normalizeLatexDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, expr: string) => `$$${expr}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, expr: string) => `$${expr}$`);
}

export interface MathTextProps {
  content: string;
  className?: string;
  inline?: boolean;
}

export function MathText({ content, className = '', inline = false }: MathTextProps) {
  const normalized = normalizeLatexDelimiters(content);
  return (
    <span className={className}>
      <ReactMarkdown
        remarkPlugins={[[remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) =>
            inline ? (
              <span>{children}</span>
            ) : (
              <p className="m-0 mb-2 last:mb-0 leading-relaxed">{children}</p>
            ),
          strong: ({ children }) => (
            <strong className="font-semibold" style={{ color: 'var(--text)' }}>
              {children}
            </strong>
          ),
          ul: ({ children }) => <ul className="m-0 mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
          ol: ({ children }) => (
            <ol className="m-0 mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
          ),
          code: ({ children }) => (
            <code
              className="rounded px-1 py-0.5 font-mono text-[0.9em]"
              style={{ backgroundColor: 'var(--sidebar-bg)', color: 'var(--text)' }}
            >
              {children}
            </code>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
              style={{ color: 'var(--forest-text)' }}
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className="m-0 mb-2 border-l-2 pl-3 last:mb-0"
              style={{ borderLeftColor: 'var(--border-dashed)', color: 'var(--muted)' }}
            >
              {children}
            </blockquote>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </span>
  );
}
