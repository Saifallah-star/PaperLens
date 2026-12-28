import { useState } from 'react';
import { Activity, ChevronDown, ChevronRight } from 'lucide-react';
import type { InferenceMetrics } from '../types/paperlens';

export interface MetricsMicroChipProps {
  metrics: InferenceMetrics;
}

function getSchemaStatus(metrics: InferenceMetrics): {
  label: '1st-pass JSON' | 'Repaired JSON' | 'Schema Warning';
  color: string;
  bgColor: string;
} {
  if (metrics.first_pass_valid) {
    return {
      label: '1st-pass JSON',
      color: 'var(--forest-text)',
      bgColor: 'var(--forest-tint)',
    };
  }
  if (metrics.post_retry_valid) {
    return {
      label: 'Repaired JSON',
      color: 'var(--amber-text)',
      bgColor: 'var(--amber-tint)',
    };
  }
  return {
    label: 'Schema Warning',
    color: 'var(--rust-text)',
    bgColor: 'var(--rust-tint)',
  };
}

export function MetricsMicroChip({ metrics }: MetricsMicroChipProps) {
  const [expanded, setExpanded] = useState(false);
  const schema = getSchemaStatus(metrics);

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="pl-hover-surface inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
          color: 'var(--muted)',
        }}
      >
        <Activity className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Metrics</span>
        {expanded ? (
          <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div
          className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border px-3 py-2 font-mono text-[11px]"
          style={{
            backgroundColor: 'var(--sidebar-bg)',
            borderColor: 'var(--border)',
            color: 'var(--muted)',
          }}
        >
          <span>
            Latency:{' '}
            <strong className="font-semibold" style={{ color: 'var(--text)' }}>
              {metrics.latency_sec.toFixed(1)}s
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Speed:{' '}
            <strong className="font-semibold" style={{ color: 'var(--text)' }}>
              {metrics.tokens_per_sec.toFixed(1)} tok/s
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Peak VRAM:{' '}
            <strong className="font-semibold" style={{ color: 'var(--text)' }}>
              {metrics.peak_vram_gb.toFixed(2)} GB
            </strong>
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: schema.bgColor,
              color: schema.color,
            }}
          >
            {schema.label}
          </span>
        </div>
      )}
    </div>
  );
}
