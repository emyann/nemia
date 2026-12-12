/**
 * A markdown file cut into the parts a person reads one at a time (`outlineOf`): groups under a heading, each with its intro and its
 * items, an item being a list entry or paragraph that opens with a bold lead. Every segment is a range of the words, and together they
 * are exactly the words, so one edited segment is spliced back (`withSegment`) and the file written whole. Generic: it reads any markdown.
 */

/** A range of the words, from `start` up to `end`. */
export type Segment = { start: number; end: number };

/** One item: its bold lead as its title (no closing dot or colon), its number in the file and its range. */
export type OutlineItem = { title: string; number: number; segment: Segment };

/** A group: its heading's text (none before the first heading), the range of its intro, and its items. */
type OutlineGroup = { title: string | null; intro: Segment; items: OutlineItem[] };

/** The file cut. */
export type Outline = { groups: OutlineGroup[] };

const HEADING = /^#{1,6}\s+(.*?)\s*$/;
const LEAD = /^(?:[-*+]\s+|\d+[.)]\s+)?\*\*(.+?)\*\*/;

/** A bold lead's text without the dot, colon or dash that closes it. */
const titled = (lead: string) => lead.replace(/[.:;,\s]+$/, '');

/**
 * The words cut into groups and items. A line that opens with a bold lead starts an item, which runs to the next such line or heading;
 * a paragraph without a lead belongs to the item before it, or to the group's intro.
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
  return { groups: empty && rest.length > 0 ? rest : groups } satisfies Outline;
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
