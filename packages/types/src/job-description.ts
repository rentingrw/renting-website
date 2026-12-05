export type JobTextRun = { bold: boolean; text: string };

export type JobDescriptionBlock =
  | { kind: 'paragraph'; lines: JobTextRun[][] }
  | { kind: 'list'; items: JobTextRun[][] };

const BULLET_LINE = /^\s*(?:[-*]|•)\s+(.+)$/;

export function parseJobInline(line: string): JobTextRun[] {
  const runs: JobTextRun[] = [];
  const pattern = /\*\*([^*\n]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line)) !== null) {
    if (match.index > last) {
      runs.push({ bold: false, text: line.slice(last, match.index) });
    }
    runs.push({ bold: true, text: match[1] });
    last = match.index + match[0].length;
  }
  if (last < line.length) runs.push({ bold: false, text: line.slice(last) });
  return runs;
}

export function parseJobDescription(source: string): JobDescriptionBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: JobDescriptionBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    if (lines[index].trim() === '') {
      index += 1;
      continue;
    }

    const bullet = BULLET_LINE.exec(lines[index]);
    if (bullet) {
      const items: JobTextRun[][] = [];
      while (index < lines.length) {
        if (lines[index].trim() === '') break;
        const item = BULLET_LINE.exec(lines[index]);
        if (!item) break;
        items.push(parseJobInline(item[1]));
        index += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }

    const paragraph: JobTextRun[][] = [];
    while (index < lines.length) {
      if (lines[index].trim() === '') break;
      if (BULLET_LINE.test(lines[index])) break;
      paragraph.push(parseJobInline(lines[index]));
      index += 1;
    }
    blocks.push({ kind: 'paragraph', lines: paragraph });
  }

  return blocks;
}
