'use client';

import { parseJobDescription, type JobTextRun } from '@rentingi/types';

type JobDescriptionProps = {
  text: string;
  className?: string;
};

function renderRuns(runs: JobTextRun[]) {
  return runs.map((run, index) =>
    run.bold ? (
      <strong key={index} className="font-bold text-foreground">
        {run.text}
      </strong>
    ) : (
      <span key={index}>{run.text}</span>
    ),
  );
}

export function JobDescription({ text, className }: JobDescriptionProps) {
  const blocks = parseJobDescription(text);
  if (blocks.length === 0) return null;

  return (
    <div className={className}>
      {blocks.map((block, index) =>
        block.kind === 'list' ? (
          <ul key={index} className="my-2 list-disc space-y-1 pl-5 last:mb-0">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>{renderRuns(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={index} className="my-2 whitespace-pre-wrap last:mb-0">
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {renderRuns(line)}
              </span>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
