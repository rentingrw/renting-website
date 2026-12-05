'use client';

import { JobDescription } from '@rentingi/ui';
import { Bold, List } from 'lucide-react';
import { useRef } from 'react';

import { adminInput } from '@/components/admin/admin-ui';

type JobDescriptionFieldProps = {
  value: string;
  onChange: (next: string) => void;
};

function replaceRange(
  value: string,
  start: number,
  end: number,
  insert: string,
  selectionStart: number,
  selectionEnd: number,
) {
  return {
    value: value.slice(0, start) + insert + value.slice(end),
    selectionStart,
    selectionEnd,
  };
}

function toggleBold(value: string, start: number, end: number) {
  const selected = value.slice(start, end);
  if (selected.startsWith('**') && selected.endsWith('**') && selected.length >= 4) {
    const inner = selected.slice(2, -2);
    return replaceRange(value, start, end, inner, start, start + inner.length);
  }
  if (start >= 2 && value.slice(start - 2, start) === '**' && value.slice(end, end + 2) === '**') {
    const next = value.slice(0, start - 2) + selected + value.slice(end + 2);
    return { value: next, selectionStart: start - 2, selectionEnd: end - 2 };
  }
  const inner = selected || 'text';
  const wrapped = `**${inner}**`;
  return replaceRange(value, start, end, wrapped, start + 2, start + 2 + inner.length);
}

function toggleBullets(value: string, start: number, end: number) {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const lineEndIndex = value.indexOf('\n', end);
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
  const block = value.slice(lineStart, lineEnd);
  if (!block.trim()) {
    const insert = '- ';
    return replaceRange(value, lineStart, lineEnd, insert, lineStart + insert.length, lineStart + insert.length);
  }
  const lines = block.split('\n');
  const contentLines = lines.filter((line) => line.trim().length > 0);
  const allBullets = contentLines.length > 0 && contentLines.every((line) => /^\s*(?:[-*]|•)\s+/.test(line));
  const nextLines = lines.map((line) => {
    if (!line.trim()) return line;
    if (allBullets) return line.replace(/^\s*(?:[-*]|•)\s+/, '');
    if (/^\s*(?:[-*]|•)\s+/.test(line)) return line;
    return `- ${line}`;
  });
  const insert = nextLines.join('\n');
  return replaceRange(value, lineStart, lineEnd, insert, lineStart, lineStart + insert.length);
}

export function JobDescriptionField({ value, onChange }: JobDescriptionFieldProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  function apply(edit: { value: string; selectionStart: number; selectionEnd: number }) {
    onChange(edit.value);
    requestAnimationFrame(() => {
      const field = fieldRef.current;
      if (!field) return;
      field.focus();
      field.setSelectionRange(edit.selectionStart, edit.selectionEnd);
    });
  }

  function onBold() {
    const field = fieldRef.current;
    if (!field) return;
    apply(toggleBold(value, field.selectionStart, field.selectionEnd));
  }

  function onBullets() {
    const field = fieldRef.current;
    if (!field) return;
    apply(toggleBullets(value, field.selectionStart, field.selectionEnd));
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="job-description">
          Description
        </label>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onBold}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2 py-1 text-xs font-bold text-ink hover:bg-muted"
          >
            <Bold className="h-3.5 w-3.5" />
            Bold
          </button>
          <button
            type="button"
            onClick={onBullets}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2 py-1 text-xs font-bold text-ink hover:bg-muted"
          >
            <List className="h-3.5 w-3.5" />
            Bullets
          </button>
        </div>
      </div>
      <textarea
        id="job-description"
        ref={fieldRef}
        rows={8}
        className={`${adminInput} resize-y font-medium`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={'What the person will do.\n\n- Talk with customers\n- Keep listings accurate'}
      />
      <p className="mt-1 text-xs font-medium text-muted-foreground">
        Select text and use Bold. Select lines and use Bullets. Both show on the careers page.
      </p>
      {value.trim() ? (
        <div className="mt-3 rounded-xl border border-border bg-muted/40 p-3">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Preview</p>
          <JobDescription text={value} className="text-sm font-medium text-muted-foreground" />
        </div>
      ) : null}
    </div>
  );
}
