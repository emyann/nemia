/**
 * What a proposal changes in one definition, field by field, as its page draws it (`ProposalDiff`): the definition as it stood against it
 * as proposed (`proposedOf`, merged as apply merges it), each field that differs under its path in words (`step check · body`, `agent
 * writer · model`), its text diffed line by line with a few lines of context around each change (`fieldChanges`). A definition
 * the proposal makes has every field added, one it removes every field removed. How many lines an object adds and removes is counted by
 * `objectLines`, what a list serves beside each change, so the page and the list agree. Pure; the board draws it and the orchestrator
 * counts with it, one copy.
 */
import type { CountedAgainst } from '../contracts/proposal-lines.contract.ts';
import type { ListItemsOf, SetChange, SetChangeOf } from '../contracts/tool-sets.contract.ts';
import { NODE_KEY_FORM, NODE_KEYS } from './workflow.ts';
import { PROPOSAL_NOT_YET_APPLIED, PROPOSAL_PUT_ASIDE, type ChangeVerb } from './words.ts';

/** A run of a line's text, and whether it is lit as a change inside its line. */
type Word = { readonly text: string; readonly changed: boolean };

/** What a line of a field's diff is: kept for context, added, removed, or a run of kept lines left out. */
export type FieldLineKind = 'context' | 'added' | 'removed' | 'hunk';

/** One row of a field's diff: its kind, its number as it was and as it is now (null on a side it does not stand on), and its text. */
export type FieldLine = {
  readonly kind: FieldLineKind;
  readonly was: number | null;
  readonly now: number | null;
  readonly words: readonly Word[];
};

/** How many unchanged lines are kept around each change of a field's text. */
export const CONTEXT_LINES = 3;

/**
 * The keys whose value is a list of tools, read as a set: the list keys `objects` names for a step whose name ends in `tools` (the tools a
 * session has, may use and may not). A step's are arrays, an agent's a string with a comma between tools.
 */
const TOOL_KEYS: readonly string[] = NODE_KEYS.filter((key) => NODE_KEY_FORM[key] === 'list' && key.toLowerCase().endsWith('tools'));

/**
 * A tool list read as a set: what entered it, what left it, and how many tools stayed, with the rows that say so (an added row for each
 * tool that entered, a removed row for each that left, none numbered).
 */
type FieldSet = SetChange & { readonly rows: readonly FieldLine[] };

/** One field a proposal changes: its path in words, its lines, and, for a list of tools, its reading as a set. */
export type FieldChange = { readonly path: string; readonly lines: readonly FieldLine[]; readonly set?: FieldSet };

/**
 * A field of a definition's spec, flattened: its path's words, its text, whether its path opens on an item of a list, and, where its own
 * key is a list of tools, the tools.
 */
type Leaf = { readonly words: readonly string[]; readonly text: string; readonly opened: boolean; readonly tools?: readonly string[] };

/** The segments of a spec's path a person never needs to read: a step's `keys`, a file's `text`. */
const SILENT = new Set(['keys', 'text', 'spec']);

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

/** `value` with its keys in order where it is a record, for `JSON.stringify` to write: the order they were written in says nothing. */
const keysInOrder = (_key: string, value: unknown) => {
  const record = recordOf(value);
  return record === undefined ? value : Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
};

/** `value` as the text its diff reads: a string as it is, anything else as indented JSON, each record's keys in order. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, keysInOrder, 2));

/**
 * Each field of `value` under `words` into `into`, by `key`, which tells two paths apart; a list whose every item is named, by its items'
 * names, `opened` where the path opens on one. A null is no field: it says a value is not there.
 */
function flatten(value: unknown, words: readonly string[], key: string, opened: boolean, into: Map<string, Leaf>) {
  if (value === undefined || value === null) return;
  const record = recordOf(value);
  if (record !== undefined && Object.keys(record).length > 0) {
    for (const [k, v] of Object.entries(record)) flatten(v, SILENT.has(k) ? words : [...words, k], `${key}.${k}`, opened, into);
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
  if (!TOOL_KEYS.includes(/\.([A-Za-z]+)$/.exec(key)?.[1] ?? '')) return undefined;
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
    if (op.kind === 'removed') return { kind: 'removed', was: was++, now: null, words } satisfies FieldLine;
    if (op.kind === 'added') return { kind: 'added', was: null, now: now++, words } satisfies FieldLine;
    return { kind: 'context', was: was++, now: now++, words } satisfies FieldLine;
  });
}

/** `rows` with only the CONTEXT_LINES unchanged lines around each change kept, each longer run left out as a `hunk` row. */
function withContext(rows: readonly FieldLine[]) {
  const near = rows.map(() => false);
  rows.forEach((row, at) => {
    if (row.kind === 'context') return;
    for (let k = Math.max(0, at - CONTEXT_LINES); k <= Math.min(rows.length - 1, at + CONTEXT_LINES); k++) near[k] = true;
  });
  const kept: FieldLine[] = [];
  let skipped = 0;
  const hunk = () => ({ kind: 'hunk', was: null, now: null, words: [{ text: leftOut(skipped), changed: false }] }) satisfies FieldLine;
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
export const setChange: SetChangeOf = (was: readonly string[], now: readonly string[]) => ({
  entered: now.filter((item, at) => !was.includes(item) && !now.slice(0, at).includes(item)),
  left: was.filter((item, at) => !now.includes(item) && !was.slice(0, at).includes(item)),
  kept: now.filter((item, at) => was.includes(item) && !now.slice(0, at).includes(item)).length,
});

/** The rows that say a set changed: an added row for each tool that entered, a removed row for each that left, none numbered. */
const setRows = (change: SetChange) =>
  [
    ...change.entered.map((text) => ({ kind: 'added', was: null, now: null, words: [{ text, changed: false }] }) satisfies FieldLine),
    ...change.left.map((text) => ({ kind: 'removed', was: null, now: null, words: [{ text, changed: false }] }) satisfies FieldLine),
  ] satisfies FieldLine[];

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
    const lines = withContext(numbered(lineOps(linesOf(a?.text), linesOf(b?.text))));
    return [{ path, lines, ...(set ? { set } : {}) } satisfies FieldChange];
  });
}

/**
 * A factory's settings once a proposal's `asked` are applied over those it `held`: each name asked set, one asked null taken off, and
 * every other as it was.
 * @param held The settings the factory holds, by name; undefined where it holds none.
 * @param asked The settings the proposal names, each with its value or null.
 */
export const settingsMerged = <A>(held: Readonly<Record<string, A | null>> | undefined, asked: Readonly<Record<string, A | null>>) =>
  Object.fromEntries(Object.entries({ ...held, ...asked }).flatMap(([name, value]) => (value === null ? [] : [[name, value] as const])));

/** The parts of each kind's spec that stay as they were where a proposal leaves them out. */
const KEPT_WHERE_LEFT_OUT: Readonly<Record<string, readonly string[]>> = {
  Workflow: ['description', 'needs', 'body', 'files'],
  Agent: ['overridable'],
  Skill: ['storedIn'],
};

/**
 * The spec the definition `kind` will hold once a proposal's `spec` is applied over `before`, as apply merges it: a Factory's parts it
 * names over those it holds, its settings name by name and its home's files path by path (`settingsMerged`), one sent null taken away; a
 * Skill's place, and a Workflow's description, needs, body and other files, and an
 * Agent's `overridable:`, kept where the proposal leaves them out, as is each file beside an Agent its line still names
 * (`besideKept`); any other spec as proposed. Undefined where the proposal removes the
 * definition.
 * @param kind The definition's kind.
 * @param before Its spec as it stood; undefined where there was none.
 * @param spec Its spec as the proposal carries it; undefined where it removes the definition.
 */
export function proposedOf(kind: string, before: unknown, spec: unknown) {
  const now = recordOf(spec);
  const was = recordOf(before);
  if (now === undefined || was === undefined) return spec;
  if (kind === 'Factory') {
    const merged = ['settings', 'homeFiles'].flatMap((key) => {
      const asked = recordOf(now[key]);
      return asked === undefined ? [] : [[key, settingsMerged(recordOf(was[key]), asked)] as const];
    });
    return { ...was, ...now, ...Object.fromEntries(merged) };
  }
  const keptOut = KEPT_WHERE_LEFT_OUT[kind] ?? [];
  const kept = Object.fromEntries(keptOut.filter((k) => now[k] === undefined && was[k] !== undefined).map((k) => [k, was[k]]));
  return { ...now, ...kept, ...(kind === 'Agent' && besideKept(was, now)) };
}

/** The keys of an Agent that name a file beside it. */
const BESIDE_KEYS = ['output', 'view', 'gateView'];

/**
 * The files beside an Agent that stood in `was` and stay once `now` is written over it: each `now` leaves out, or says null, while its
 * key still names the file.
 */
const besideKept = (was: Readonly<Record<string, unknown>>, now: Readonly<Record<string, unknown>>) => {
  const lines = recordOf(now.keys);
  return Object.fromEntries(
    BESIDE_KEYS.flatMap((key) => {
      const file = recordOf(was[key])?.file;
      return (now[key] ?? null) === null && typeof file === 'string' && lines?.[key] === file ? [[key, was[key]] as const] : [];
    }),
  );
};

/** The lines an object's proposed spec adds and removes, as its page counts them. */
export type ObjectLines = { readonly added: number; readonly removed: number };

/**
 * The lines the proposal adds and removes of one object, its page's total over each changed field: a field's added and removed lines,
 * or for a list of tools read as a set the tools that entered and left; lines kept for context count nothing.
 * @param kind The definition's kind, as a proposal's object names it.
 * @param name The definition's name.
 * @param verb What the proposal does to it: a removal counts every line of `before` as removed.
 * @param before Its spec as it stood or stands; undefined where there was none.
 * @param spec The spec the proposal carries; undefined where it removes the object.
 */
export function objectLines(kind: string, name: string, verb: ChangeVerb, before: unknown, spec: unknown) {
  const after = verb === 'delete' ? undefined : proposedOf(kind, before, spec);
  let added = 0;
  let removed = 0;
  for (const field of fieldChanges(kind, name, before, after)) {
    const lines = fieldLines(field);
    added += lines.added;
    removed += lines.removed;
  }
  return { added, removed } satisfies ObjectLines;
}

/**
 * How many lines one field of a diff adds and removes, as the page, its contents and the list count them: a list of tools, what entered
 * and what left; any other field, its added and removed lines.
 * @param field The field, as `fieldChanges` gives it.
 */
export function fieldLines(field: FieldChange) {
  if (field.set) return { added: field.set.entered.length, removed: field.set.left.length } satisfies ObjectLines;
  let added = 0;
  let removed = 0;
  for (const line of field.lines) {
    if (line.kind === 'added') added++;
    else if (line.kind === 'removed') removed++;
  }
  return { added, removed } satisfies ObjectLines;
}

/**
 * What a listed proposal's counts are set against, by its phase and whether it kept the objects as they stood before it applied: those
 * (`before`), the definitions as they stand now (`now`), or none. Proved by `contracts/proposal-lines.contract.ts`.
 * @param facts The proposal's phase and whether its status holds `before`.
 */
export const countedAgainst: CountedAgainst = (facts) => {
  if (PROPOSAL_PUT_ASIDE.includes(facts.phase)) return 'none';
  if (facts.beforeKept) return 'before';
  return PROPOSAL_NOT_YET_APPLIED.includes(facts.phase) ? 'now' : 'none';
};
