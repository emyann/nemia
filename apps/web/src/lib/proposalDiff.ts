/**
 * What a proposal changes in one definition, field by field, as its page draws it (`ProposalDiff`): the definition as it stood against it
 * as proposed (`proposedOf`, merged as apply merges it), each field that differs under its path in words (`step check · body`, `agent
 * writer · model`), its text diffed line by line with a few lines of context around each change (`fieldChanges`). A definition
 * the proposal makes has every field added, one it removes every field removed. Pure.
 */
import type { DiffRow, ListItemsOf, SetChange, SetChangeOf } from '../../contracts/diff-rows.contract.ts';
import { markedRows } from './diffRows.ts';

/** How many unchanged lines are kept around each change of a field's text. */
export const CONTEXT_LINES = 3;

/**
 * The keys whose value is a list of tools, read as a set: `tools` and each key that names the tools a session may or may not have
 * (the keys that end in `Tools`). A step's are arrays, an agent's a string with a comma between tools.
 */
const TOOL_KEY = /^(?:tools|[a-z]+Tools)$/;

/**
 * A tool list read as a set: what entered it, what left it, and how many tools stayed, with the rows that say so (an added row for each
 * tool that entered, a removed row for each that left, none numbered).
 */
type FieldSet = SetChange & { readonly rows: readonly DiffRow[] };

/** One field a proposal changes: its path in words, its lines, and, for a list of tools, its reading as a set. */
export type FieldChange = { readonly path: string; readonly lines: readonly DiffRow[]; readonly set?: FieldSet };

/**
 * A field of a definition's spec, flattened: its path's words, its text, whether its path opens on an item of a list, and, where its own
 * key is a list of tools, the tools.
 */
type Leaf = { readonly words: readonly string[]; readonly text: string; readonly opened: boolean; readonly tools?: readonly string[] };

/** The segments of a spec's path a person never needs to read: a step's `keys`, a file's `text`. */
const SILENT = new Set(['keys', 'text', 'spec']);

/** A field's name as a person reads it. */
const fieldWord = (key: string) => (key === 'readme' ? 'README' : key);

/** What a list's item is called by the list's name: `steps` holds steps. */
const singular = (key: string) => (key.endsWith('s') ? key.slice(0, -1) : key);

/** `value` as a record, or undefined where it is none. */
const recordOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/** The name an item of a list is told by, where it has one: its `name`, else its `path`. */
const itemName = (item: unknown) => {
  const record = recordOf(item);
  const name = record?.name ?? record?.path;
  return typeof name === 'string' ? name : undefined;
};

/** `value` as the text its diff reads: a string as it is, anything else as indented JSON. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));

/**
 * Each field of `value` under `words` into `into`, by `key`, which tells two paths apart; a list whose every item is named, by its items'
 * names, `opened` where the path opens on one.
 */
function flatten(value: unknown, words: readonly string[], key: string, opened: boolean, into: Map<string, Leaf>) {
  if (value === undefined) return;
  const record = recordOf(value);
  if (record !== undefined && Object.keys(record).length > 0) {
    for (const [k, v] of Object.entries(record)) flatten(v, SILENT.has(k) ? words : [...words, fieldWord(k)], `${key}.${k}`, opened, into);
    return;
  }
  if (Array.isArray(value) && value.length > 0 && value.every((item) => itemName(item) !== undefined)) {
    const list = words.at(-1) ?? 'item';
    const above = words.slice(0, -1);
    for (const item of value) {
      const name = itemName(item) ?? '';
      flatten(item, [...above, `${singular(list)} ${name}`], `${key}[${name}]`, opened || above.length === 0, into);
    }
    return;
  }
  into.set(key, { words, text: textOf(value), opened, tools: toolsOf(key, value) });
}

/** The tools a field names where its own key (the last of its `key`) is a list of tools: an array of strings, or a comma-joined string. */
function toolsOf(key: string, value: unknown) {
  if (!TOOL_KEY.test(/\.([A-Za-z]+)$/.exec(key)?.[1] ?? '')) return undefined;
  if (typeof value === 'string') return listItems(value);
  return Array.isArray(value) && value.every((item): item is string => typeof item === 'string') ? value : undefined;
}

/** The fields of `spec`, flattened, by the key that tells their paths apart. */
const leavesOf = (spec: unknown) => {
  const into = new Map<string, Leaf>();
  flatten(spec, [], '', false, into);
  return into;
};

/** One line of the diff before its context is cut. */
type Op = { readonly kind: 'context' | 'added' | 'removed'; readonly text: string };

/** How many lines `was` and `now` share at their head, and then at their tail. */
function sharedEnds(was: readonly string[], now: readonly string[]) {
  let head = 0;
  while (head < was.length && head < now.length && was[head] === now[head]) head++;
  let tail = 0;
  while (tail < was.length - head && tail < now.length - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  return { head, tail };
}

/** The length of the longest run of lines `a` from `i` and `b` from `j` share, for every `i` and `j`. */
function commonFrom(a: readonly string[], b: readonly string[]) {
  const width = b.length + 1;
  const common = new Uint32Array((a.length + 1) * width);
  const at = (i: number, j: number) => common[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i * width + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  return at;
}

/** `a` against `b` along their longest shared run (`commonFrom`): each line kept, removed or added, each removal first. */
function walked(a: readonly string[], b: readonly string[]) {
  const at = commonFrom(a, b);
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const same = i < a.length && j < b.length && a[i] === b[j];
    const removes = !same && i < a.length && (j >= b.length || at(i + 1, j) >= at(i, j + 1));
    if (same || removes) ops.push({ kind: same ? 'context' : 'removed', text: a[i] ?? '' });
    else ops.push({ kind: 'added', text: b[j] ?? '' });
    if (same || removes) i++;
    if (same || !removes) j++;
  }
  return ops;
}

/** `was` against `now`, line by line: the lines they share at each end kept, and between them their longest shared run (`walked`). */
function lineOps(was: readonly string[], now: readonly string[]) {
  const { head, tail } = sharedEnds(was, now);
  const kept = (lines: readonly string[]) => lines.map((text) => ({ kind: 'context', text }) satisfies Op);
  const middle = walked(was.slice(head, was.length - tail), now.slice(head, now.length - tail));
  return [...kept(was.slice(0, head)), ...middle, ...kept(was.slice(was.length - tail))];
}

/** The words of a run of `count` unchanged lines left out. */
const leftOut = (count: number) => `${count} unchanged line${count === 1 ? '' : 's'}`;

/**
 * `ops` as rows, each numbered on the sides it stands on: a removed line by where it was, an added one by where it is now, a kept one
 * by both.
 */
function numbered(ops: readonly Op[]) {
  let was = 1;
  let now = 1;
  return ops.map((op) => {
    const words = op.text === '' ? [] : [{ text: op.text, changed: false }];
    if (op.kind === 'removed') return { kind: 'removed', was: was++, now: null, words } satisfies DiffRow;
    if (op.kind === 'added') return { kind: 'added', was: null, now: now++, words } satisfies DiffRow;
    return { kind: 'context', was: was++, now: now++, words } satisfies DiffRow;
  });
}

/** `rows` with only the CONTEXT_LINES unchanged lines around each change kept, each longer run left out as a `hunk` row. */
function withContext(rows: readonly DiffRow[]) {
  const near = rows.map(() => false);
  rows.forEach((row, at) => {
    if (row.kind === 'context') return;
    for (let k = Math.max(0, at - CONTEXT_LINES); k <= Math.min(rows.length - 1, at + CONTEXT_LINES); k++) near[k] = true;
  });
  const kept: DiffRow[] = [];
  let skipped = 0;
  const hunk = () => ({ kind: 'hunk', was: null, now: null, words: [{ text: leftOut(skipped), changed: false }] }) satisfies DiffRow;
  rows.forEach((row, at) => {
    if (near[at]) {
      if (skipped > 0) kept.push(hunk());
      skipped = 0;
      kept.push(row);
    } else skipped++;
  });
  if (skipped > 0) kept.push(hunk());
  return kept;
}

/**
 * The tools a list names, as a person reads them: a string split at its commas outside brackets (`Bash(git log --format=%H,%s)` is one
 * tool), each trimmed, none blank.
 * @param text A comma-joined list of tools.
 */
export const listItems: ListItemsOf = (text: string) => {
  const items: string[] = [];
  let depth = 0;
  let from = 0;
  for (let at = 0; at <= text.length; at++) {
    const c = text.charAt(at);
    if (c === '(' || c === '[' || c === '{') depth++;
    else if ((c === ')' || c === ']' || c === '}') && depth > 0) depth--;
    if (at === text.length || (c === ',' && depth === 0)) {
      const item = text.slice(from, at).trim();
      if (item !== '') items.push(item);
      from = at + 1;
    }
  }
  return items;
};

/**
 * What a list gained and lost, as sets: the tools of `now` not in `was`, those of `was` not in `now`, and how many stayed.
 * @param was The tools as they stood.
 * @param now The tools as proposed.
 */
export const setChange: SetChangeOf = (was: readonly string[], now: readonly string[]) => {
  const entered: string[] = [];
  const left: string[] = [];
  let kept = 0;
  for (const item of now) {
    if (!was.includes(item) && !entered.includes(item)) entered.push(item);
  }
  for (const item of was) {
    if (!now.includes(item) && !left.includes(item)) left.push(item);
  }
  const seen: string[] = [];
  for (const item of now) {
    if (was.includes(item) && !seen.includes(item)) {
      seen.push(item);
      kept++;
    }
  }
  return { entered, left, kept };
};

/** The rows that say a set changed: an added row for each tool that entered, a removed row for each that left, none numbered. */
const setRows = (change: SetChange) =>
  [
    ...change.entered.map((text) => ({ kind: 'added', was: null, now: null, words: [{ text, changed: false }] }) satisfies DiffRow),
    ...change.left.map((text) => ({ kind: 'removed', was: null, now: null, words: [{ text, changed: false }] }) satisfies DiffRow),
  ] satisfies DiffRow[];

/**
 * The set reading of a tool list from `was` to `now`: undefined where neither side is a list of tools, null where both name the same
 * tools (a reorder is no change), else what entered and left with the rows that say so.
 */
function setOf(was: readonly string[] | undefined, now: readonly string[] | undefined) {
  if (was === undefined && now === undefined) return undefined;
  const change = setChange(was ?? [], now ?? []);
  return change.entered.length === 0 && change.left.length === 0 ? null : { ...change, rows: setRows(change) };
}

/** The lines of `text`, none for none. */
const linesOf = (text: string | undefined) => (text === undefined ? [] : text.split('\n'));

/**
 * Each field that differs between `before` and `after`, two specs of the definition `kind` `name`, under its path in words, its lines
 * diffed with CONTEXT_LINES of context; in the order the fields stood, those it adds after. A path that does not open on an item of a
 * list (a step, a file) opens on the definition (`agent writer · model`). Undefined for a side is no definition there: every
 * field of the other is added, or removed.
 * @param kind The definition's kind, as a proposal's object names it (`Workflow`, `Agent`, …).
 * @param name The definition's name.
 * @param before Its spec as it stood; undefined where there was none.
 * @param after Its spec as proposed; undefined where the proposal removes it.
 */
export function fieldChanges(kind: string, name: string, before: unknown, after: unknown) {
  const was = leavesOf(before);
  const now = leavesOf(after);
  const keys = [...was.keys(), ...[...now.keys()].filter((k) => !was.has(k))];
  const own = `${kind.toLowerCase()} ${name}`;
  return keys.flatMap((key) => {
    const a = was.get(key);
    const b = now.get(key);
    if (a?.text === b?.text) return [];
    const leaf = b ?? a;
    const path = [...(leaf?.opened ? [] : [own]), ...(leaf?.words ?? [])].join(' · ');
    const set = setOf(a?.tools, b?.tools);
    if (set === null) return [];
    const lines = markedRows(withContext(numbered(lineOps(linesOf(a?.text), linesOf(b?.text)))));
    return [{ path, lines, ...(set ? { set } : {}) } satisfies FieldChange];
  });
}

/** A README's frontmatter block at its head, as apply reads one. */
const FRONTMATTER = /^---[ \t]*\n([\s\S]*?\n)?---[ \t]*(?:\n|$)/;

/** `text` as apply reads it for a frontmatter: no byte order mark, each line ending a line feed. */
const normal = (text: string) => text.replace(/^\u{feff}/u, '').replace(/\r\n/g, '\n');

/** The README apply writes for `given` over `onDisk`: `given` whole where it opens with a frontmatter, else under `onDisk`'s. */
const readmeOver = (onDisk: string, given: string) =>
  FRONTMATTER.test(normal(given)) ? given : (FRONTMATTER.exec(normal(onDisk))?.[0] ?? '') + given;

/**
 * The spec the definition `kind` will hold once a proposal's `spec` is applied over `before`, as apply merges it: a Factory's parts it
 * names over those it holds; a Workflow's README and other files, and an Agent's `overridable:`, kept where the proposal leaves them out,
 * and a Workflow's README given without a frontmatter written under the one it has; any other spec as proposed. Undefined where the
 * proposal removes the definition.
 * @param kind The definition's kind.
 * @param before Its spec as it stood; undefined where there was none.
 * @param spec Its spec as the proposal carries it; undefined where it removes the definition.
 */
export function proposedOf(kind: string, before: unknown, spec: unknown) {
  const now = recordOf(spec);
  const was = recordOf(before);
  if (now === undefined || was === undefined) return spec;
  if (kind === 'Factory') return { ...was, ...now };
  const keptOut = kind === 'Workflow' ? ['readme', 'files'] : kind === 'Agent' ? ['overridable'] : [];
  const kept = Object.fromEntries(keptOut.filter((k) => now[k] === undefined && was[k] !== undefined).map((k) => [k, was[k]]));
  const composed =
    kind === 'Workflow' && typeof now.readme === 'string' && typeof was.readme === 'string'
      ? { readme: readmeOver(was.readme, now.readme) }
      : {};
  return { ...now, ...kept, ...composed };
}
