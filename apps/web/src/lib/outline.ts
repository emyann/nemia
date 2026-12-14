/**
 * A markdown file cut into the parts a person reads one at a time (`outlineOf`): groups under a heading, each with its intro and its
 * items, an item being a list entry or paragraph that opens with a bold lead, or, in a file that has one, a group's own text before its
 * first lead (a section's paragraph, its plain bullets), so nothing in the file is left out of the outline. Every segment is a range of
 * the words, and together they are exactly the words, so one edited segment is spliced back (`withSegment`) and the file written whole.
 * Generic: it reads any markdown.
 */

/** A range of the words, from `start` up to `end`. */
export type Segment = { start: number; end: number };

/**
 * One item: its bold lead as its title (no closing dot or colon), or a group's own text's first sentence; its number in the file and its
 * range.
 */
type OutlineItem = { title: string; number: number; segment: Segment };

/** A group: its heading's text (none before the first heading), the range of its intro (its heading line), and its items. */
type OutlineGroup = { title: string | null; intro: Segment; items: OutlineItem[] };

/** The file cut. */
export type Outline = { groups: OutlineGroup[] };

const HEADING = /^#{1,6}\s+(.*?)\s*$/;
const LEAD = /^(?:[-*+]\s+|\d+[.)]\s+)?\*\*(.+?)\*\*/;

/** A bold lead's text without the dot, colon or dash that closes it. */
const titled = (lead: string) => lead.replace(/[.:;,\s]+$/, '');

/** The longest title a group's own text is named by, in characters, cut at a word with an ellipsis past it. */
const TITLE_LENGTH = 80;

/**
 * A group's own text named by its first sentence, its list marker and its paired inline marks (code, bold, emphasis) taken off, a lone
 * mark and an underscore inside a word kept, cut at `TITLE_LENGTH`.
 */
const sentenceOf = (text: string) => {
  const flat = text
    .replace(/^(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(\S(?:.*?\S)?)\1/g, '$2')
    .replace(/(^|[^\w*])([*_])(\S(?:.*?\S)?)\2(?![\w*])/g, '$1$3')
    .replace(/\s+/g, ' ')
    .trim();
  const sentence = titled(/^(.+?[.:;])(?:\s|$)/.exec(flat)?.[1] ?? flat);
  if (sentence.length <= TITLE_LENGTH) return sentence;
  const cut = sentence.slice(0, TITLE_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : TITLE_LENGTH).replace(/[,;:\s]+$/, '')}…`;
};

/** The group's own text after its heading line made the first item of `group`, its intro left the heading line and the space before. */
const withOwnText = (words: string, group: OutlineGroup) => {
  const line = group.title === null ? group.intro.start : words.indexOf('\n', group.intro.start) + 1;
  const body = line <= 0 || line > group.intro.end ? group.intro.end : line;
  const offset = words.slice(body, group.intro.end).search(/\S/);
  if (offset < 0) return group;
  const start = body + offset;
  const own: OutlineItem = { title: sentenceOf(words.slice(start, group.intro.end)), number: 0, segment: { start, end: group.intro.end } };
  return { title: group.title, intro: { start: group.intro.start, end: start }, items: [own, ...group.items] } satisfies OutlineGroup;
};

/**
 * The words cut into groups and items. A line that opens with a bold lead starts an item, which runs to the next such line or heading;
 * a paragraph without a lead belongs to the item before it, or, before a group's first lead, is that group's own item, where the file
 * has a lead at all (a file with none reads whole). Items are numbered across the file.
 * @param words The file's text.
 */
export const outlineOf = (words: string) => {
  const groups: OutlineGroup[] = [];
  let group: OutlineGroup = { title: null, intro: { start: 0, end: 0 }, items: [] };
  let number = 0;
  let at = 0;
  const lines = words.split('\n');
  const close = (end: number) => {
    const last = group.items[group.items.length - 1];
    if (last === undefined) group.intro.end = end;
    else last.segment.end = end;
  };
  for (const line of lines) {
    const start = at;
    at += line.length + 1;
    const heading = HEADING.exec(line);
    const lead = LEAD.exec(line);
    if (heading !== null) {
      close(start);
      groups.push(group);
      group = { title: heading[1] ?? '', intro: { start, end: start }, items: [] };
    } else if (lead !== null) {
      close(start);
      number += 1;
      group.items.push({ title: titled(lead[1] ?? ''), number, segment: { start, end: start } });
    }
  }
  close(words.length);
  groups.push(group);
  const [first, ...rest] = groups;
  const empty = first !== undefined && first.intro.end <= first.intro.start && first.items.length === 0;
  const kept = empty && rest.length > 0 ? rest : groups;
  if (number === 0) return { groups: kept } satisfies Outline;
  let counted = 0;
  const numbered = kept
    .map((g) => withOwnText(words, g))
    .map((g) => ({ ...g, items: g.items.map((it) => ({ ...it, number: (counted += 1) })) }) satisfies OutlineGroup);
  return { groups: numbered } satisfies Outline;
};

/**
 * The items of an outline, in the file's order.
 * @param outline The file cut.
 */
export const itemsOf = (outline: Outline) => outline.groups.flatMap((g) => g.items);

/**
 * The words with the range `segment` replaced by `text`, followed by the whitespace the range's own text ended in, so the blank line
 * after an item stays.
 * @param words The file's text.
 * @param segment The range to replace.
 * @param text What takes its place.
 */
export const withSegment = (words: string, segment: Segment, text: string) => {
  const kept = words.slice(segment.start, segment.end);
  const tail = /\s*$/.exec(kept)?.[0] ?? '';
  return words.slice(0, segment.start) + text.trimEnd() + tail + words.slice(segment.end);
};

/**
 * The words with a new item `text` after the last item of the first group that has one, or at the end of the file where none has.
 * @param words The file's text.
 * @param outline The file cut.
 * @param text The new item.
 */
export const withAdded = (words: string, outline: Outline, text: string) => {
  const found = outline.groups.find((g) => g.items.length > 0)?.items.at(-1);
  const at = found === undefined ? words.length : found.segment.end;
  const before = words.slice(0, at);
  const lead = before === '' || before.endsWith('\n') ? '' : '\n';
  return before + lead + text.replace(/\n*$/, '\n') + words.slice(at);
};
