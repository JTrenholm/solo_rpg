import React from 'react';

interface Props {
  text: string;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(line.slice(lastIdx, match.index));
    }
    const seg = match[0];
    if (seg.startsWith('**') && seg.endsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-semibold text-[var(--text)]">
          {seg.slice(2, -2)}
        </strong>
      );
    } else if (seg.startsWith('*') && seg.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-i-${partIdx++}`} className="italic">
          {seg.slice(1, -1)}
        </em>
      );
    } else if (seg.startsWith('`') && seg.endsWith('`')) {
      tokens.push(
        <code
          key={`${keyPrefix}-c-${partIdx++}`}
          className="font-mono-tab text-[12.5px] px-1.5 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)]"
        >
          {seg.slice(1, -1)}
        </code>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < line.length) {
    tokens.push(line.slice(lastIdx));
  }
  return tokens;
}

export const MarkdownText: React.FC<Props> = ({ text }) => {
  const blocks = String(text || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .filter((b) => b.trim().length > 0);

  return (
    <div className="flex flex-col gap-3 text-[15px] leading-[1.68] text-[var(--text)] tracking-[0.005em]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={bIdx} className="list-disc pl-5 space-y-1">
              {lines.map((l, lIdx) => (
                <li key={lIdx}>{renderInline(l.replace(/^\s*[-•*]\s+/, ''), `${bIdx}-${lIdx}`)}</li>
              ))}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*>\s?/.test(l))) {
          return (
            <blockquote
              key={bIdx}
              className="rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] px-3.5 py-2.5 text-[var(--text)]/95 italic"
            >
              {lines.map((l, lIdx) => (
                <React.Fragment key={lIdx}>
                  {renderInline(l.replace(/^\s*>\s?/, ''), `${bIdx}-${lIdx}`)}
                  {lIdx < lines.length - 1 && <br />}
                </React.Fragment>
              ))}
            </blockquote>
          );
        }
        return (
          <p key={bIdx} className="m-0">
            {lines.map((l, lIdx) => (
              <React.Fragment key={lIdx}>
                {renderInline(l, `${bIdx}-${lIdx}`)}
                {lIdx < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
};
