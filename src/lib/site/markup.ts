/**
 * The tiny markup of long-form sections (design.md D12): a blank line ends a paragraph, "## " starts
 * a heading, "- " starts a bullet item. Parsed into blocks that the renderer turns into React
 * elements, so no HTML is ever injected. Pure.
 */

export type MarkupBlock = { type: 'heading'; text: string } | { type: 'paragraph'; text: string } | { type: 'list'; items: string[] };

export function parseMarkup(source: string): MarkupBlock[] {
  const blocks: MarkupBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  const flushList = () => {
    if (list.length > 0) blocks.push({ type: 'list', items: list });
    list = [];
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
    } else if (line === '##' || line.startsWith('## ')) {
      // A bare marker (its text deleted) adds nothing.
      flushParagraph();
      flushList();
      const text = line.slice(2).trim();
      if (text) blocks.push({ type: 'heading', text });
    } else if (line === '-' || line.startsWith('- ')) {
      flushParagraph();
      const item = line.slice(1).trim();
      if (item) list.push(item);
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

/** One entry per non-empty line, for "bullets" textareas. */
export function linesOf(source: string): string[] {
  return source
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean);
}
