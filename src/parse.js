/**
 * Parser for the llms.txt format (https://llmstxt.org).
 *
 * Structure of a valid file:
 *   # Title                      (required, exactly one H1, first content line)
 *   > Short summary              (optional blockquote)
 *   Free-form details            (optional, no headings)
 *   ## Section                   (zero or more H2 "file list" sections)
 *   - [Link title](url): notes   (markdown list of links)
 *
 * The parser is deliberately lenient: it records everything it sees, with
 * line numbers, so that `validate()` can report precise problems.
 */

const LINK_ITEM = /^[-*+]\s+\[([^\]]*)\]\(([^)\s]*)(?:\s+"[^"]*")?\)\s*(?::\s*(.*))?$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;

/**
 * @typedef {{ title: string, url: string, notes: string | null, line: number }} Link
 * @typedef {{ text: string, line: number }} RawItem
 * @typedef {{ name: string, line: number, links: Link[], invalidItems: RawItem[], otherLines: RawItem[] }} Section
 * @typedef {{ level: number, text: string, line: number }} Heading
 * @typedef {{
 *   title: string | null,
 *   titleLine: number | null,
 *   summary: string | null,
 *   details: string,
 *   sections: Section[],
 *   headings: Heading[],
 *   preambleHeadings: Heading[],
 *   leadingContent: RawItem[],
 * }} LlmsTxt
 */

/**
 * Parse llms.txt source text into a structured document.
 * @param {string} text
 * @returns {LlmsTxt}
 */
export function parse(text) {
  if (typeof text !== 'string') {
    throw new TypeError('parse() expects a string');
  }

  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);

  /** @type {LlmsTxt} */
  const doc = {
    title: null,
    titleLine: null,
    summary: null,
    details: '',
    sections: [],
    headings: [],
    preambleHeadings: [],
    leadingContent: [],
  };

  /** @type {Section | null} */
  let section = null;
  const summaryLines = [];
  const detailLines = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineNo = i + 1;
    const trimmed = raw.trim();

    if (/^(```|~~~)/.test(trimmed)) inFence = !inFence;

    const heading = !inFence ? HEADING.exec(trimmed) : null;
    if (heading) {
      const level = heading[1].length;
      const textValue = heading[2].trim();
      doc.headings.push({ level, text: textValue, line: lineNo });

      if (level === 1 && doc.title === null && section === null) {
        doc.title = textValue;
        doc.titleLine = lineNo;
        continue;
      }
      if (level === 2) {
        section = { name: textValue, line: lineNo, links: [], invalidItems: [], otherLines: [] };
        doc.sections.push(section);
        continue;
      }
      if (section === null) doc.preambleHeadings.push({ level, text: textValue, line: lineNo });
      else section.otherLines.push({ text: trimmed, line: lineNo });
      continue;
    }

    if (trimmed === '') {
      if (section === null && doc.title !== null && detailLines.length > 0) detailLines.push('');
      continue;
    }

    if (doc.title === null && section === null) {
      doc.leadingContent.push({ text: trimmed, line: lineNo });
      continue;
    }

    if (section === null) {
      if (trimmed.startsWith('>') && detailLines.length === 0) {
        summaryLines.push(trimmed.replace(/^>\s?/, ''));
      } else {
        detailLines.push(raw.replace(/\s+$/, ''));
      }
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const m = LINK_ITEM.exec(trimmed);
      if (m) {
        section.links.push({
          title: m[1].trim(),
          url: m[2].trim(),
          notes: m[3] !== undefined && m[3].trim() !== '' ? m[3].trim() : null,
          line: lineNo,
        });
      } else {
        section.invalidItems.push({ text: trimmed, line: lineNo });
      }
    } else {
      section.otherLines.push({ text: trimmed, line: lineNo });
    }
  }

  doc.summary = summaryLines.length ? summaryLines.join(' ').trim() : null;
  doc.details = detailLines.join('\n').trim();
  return doc;
}
