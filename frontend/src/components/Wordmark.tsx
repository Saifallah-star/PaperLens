export interface WordmarkProps {
  className?: string;
}

export function Wordmark({ className = 'text-xl' }: WordmarkProps) {
  return (
    <span className={`paperlens-wordmark inline-flex items-baseline ${className}`}>
      <span style={{ color: 'var(--oak)' }}>Paper</span>
      <span style={{ color: 'var(--forest-text)' }}>Lens</span>
    </span>
  );
}
