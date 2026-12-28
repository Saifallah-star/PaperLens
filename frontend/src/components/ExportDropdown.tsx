import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Download, FileJson, FileText } from 'lucide-react';
import type { StudyNotebook } from '../types/paperlens';
import {
  exportNotebookToJson,
  exportNotebookToMarkdown,
  isNotebookExportable,
  sanitizeExportSlug,
  triggerFileDownload,
} from '../utils/exportUtils';

export interface ExportDropdownProps {
  notebook: StudyNotebook;
}

export function ExportDropdown({ notebook }: ExportDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();

  const exportable = isNotebookExportable(notebook);

  useEffect(() => {
    if (!exportable && open) {
      setOpen(false);
    }
  }, [exportable, open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function handleExportMarkdown() {
    const slug = sanitizeExportSlug(notebook.title);
    const markdown = exportNotebookToMarkdown(notebook);
    triggerFileDownload(`${slug}.md`, markdown, 'text/markdown;charset=utf-8');
    setOpen(false);
  }

  function handleExportJson() {
    const slug = sanitizeExportSlug(notebook.title);
    const json = exportNotebookToJson(notebook);
    triggerFileDownload(`${slug}.json`, json, 'application/json;charset=utf-8');
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        disabled={!exportable}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={exportable ? 'Export study notebook' : 'Nothing to export yet'}
        className="pl-hover-surface inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-45"
        style={{
          backgroundColor: open ? 'var(--forest-tint)' : 'var(--surface)',
          borderColor: open ? 'var(--forest)' : 'var(--border)',
          color: open ? 'var(--forest-text)' : 'var(--text)',
        }}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Export</span>
        <ChevronDown
          className={`hidden h-3 w-3 shrink-0 transition-transform sm:inline ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && exportable && (
        <div
          id={menuId}
          role="menu"
          aria-label="Export study notebook format"
          className="paperlens-floating-shadow absolute right-0 top-full z-40 mt-1.5 w-52 rounded-xl border p-1"
          style={{
            backgroundColor: 'var(--surface-solid)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleExportMarkdown}
            className="pl-hover-surface flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors"
            style={{ color: 'var(--text)' }}
          >
            <FileText
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--forest-text)' }}
              aria-hidden="true"
            />
            <span>Export Markdown (.md)</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleExportJson}
            className="pl-hover-surface flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors"
            style={{ color: 'var(--text)' }}
          >
            <FileJson
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--oak)' }}
              aria-hidden="true"
            />
            <span>Export JSON (.json)</span>
          </button>
        </div>
      )}
    </div>
  );
}
