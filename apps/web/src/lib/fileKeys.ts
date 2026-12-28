/**
 * What the file reader (`FileView`, the look) is handed of a file's frontmatter: a row for each key the file sets, its value typed
 * (`FileValue`) so the part draws a kind, chips, a file link or text, and the mappers each page builds its rows with. The board has no
 * YAML parser, and splitting a list is the package's rule (a comma, never inside an entry), so the pages work out the rows and the part
 * draws what it is given.
 */
import { NODE_KEY_FORM, NODE_KEYS, NODE_KINDS, type KeyForm, type NodeKind } from 'objects';
import type { AgentListing } from './api/agents.ts';
import type { SkillDraft } from './api/skills.ts';
import type { WorkflowListing } from './api/workflows.ts';

/**
 * A value as a key's row draws it: `text`, in mono or not; `mark`, a node's kind as its word with its outline; `chips`, a list of names,
 * folded behind its count and its `many` word where long; `file`, a file beside this one, named with its glyph.
 */
export type FileValue =
  | { type: 'text'; text: string; mono?: boolean }
  | { type: 'mark'; word: string; kind: NodeKind }
  | { type: 'chips'; items: readonly string[]; many?: string }
  | { type: 'file'; name: string };

/** One key a file sets: the key, what it means (null where none is served) and its value. */
export type FileKey = { key: string; meaning: string | null; value: FileValue };

/**
 * A list written on one line as its items: split on commas, each trimmed, none empty.
 * @param line The list as the file writes it, `a, b, c`.
 */
export const listItems = (line: string) =>
  line
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');

/**
 * A meaning as a hover says it: the package's line with its code ticks taken off.
 * @param meaning The key's meaning as served.
 */
export const meaningLine = (meaning: string) => meaning.replaceAll('`', '');

/** The words a long list counts in: its key's own, `some camelCase` read as `some camel case`. */
const manyOf = (key: string) => key.replace(/([A-Z])/g, (letter) => ` ${letter.toLowerCase()}`);

const isKind = (word: string): word is NodeKind => NODE_KINDS.some((kind) => kind === word);

/** A value as a list's items: an array of names, or a line of them. */
const itemsOf = (value: unknown) =>
  Array.isArray(value) ? value.map((item) => lineOf(item)) : typeof value === 'string' ? listItems(value) : [lineOf(value)];

/** A value as one line: a string whole, a number or flag in its words, anything else as JSON on one line. */
const lineOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/**
 * The row of a key set in a step's file, typed by the form the package gives the key (`NODE_KEY_FORM`).
 * @param key The key.
 * @param value The key's value as the file writes it.
 */
const stepValue = (key: string, value: unknown) => {
  const form = (NODE_KEY_FORM as Readonly<Record<string, string>>)[key];
  if (key === 'kind' && typeof value === 'string' && isKind(value)) return { type: 'mark', word: value, kind: value } satisfies FileValue;
  if (form === 'tokens' && typeof value === 'number')
    return { type: 'text', text: value % 1000 === 0 ? `${value / 1000}k` : String(value), mono: true } satisfies FileValue;
  if (form === 'schema' && typeof value === 'string') return { type: 'file', name: value } satisfies FileValue;
  if (form === 'list' || form === 'skills' || form === 'steps') {
    return { type: 'chips', items: itemsOf(value), many: manyOf(key) } satisfies FileValue;
  }
  return { type: 'text', text: lineOf(value), mono: true } satisfies FileValue;
};

/**
 * The rows of a step's file: a row for each key its file sets, in the package's order, none for a key it leaves out. A key's meaning is the
 * one the step's page serves.
 * @param nodeKeys The keys the file writes, as it writes them (the Workflow's `spec.nodes[].keys`).
 * @param meanings The step page's rows, whose meanings are served for every key.
 */
export const stepFileKeys = (nodeKeys: Readonly<Record<string, unknown>>, meanings: readonly { key: string; meaning: string }[]) =>
  NODE_KEYS.flatMap((key) => {
    const value = nodeKeys[key];
    if (value === undefined || value === null) return [];
    const meaning = meanings.find((row) => row.key === key)?.meaning;
    const row: FileKey = { key, meaning: meaning === undefined ? null : meaningLine(meaning), value: stepValue(key, value) };
    return [row];
  });

/**
 * The rows of a workflow's page, WORKFLOW.md: a row for each of what it describes, needs, takes and hands back that it sets. Their
 * meaning is not served.
 * @param workflow The workflow as the board reads it whole.
 */
export const pageFileKeys = (workflow: Pick<WorkflowListing, 'description' | 'needs' | 'takes' | 'handsBack'>) => {
  const rows: FileKey[] = [];
  if (workflow.description) rows.push({ key: 'description', meaning: null, value: { type: 'text', text: workflow.description } });
  const lists = [
    ['needs', (workflow.needs ?? []).map(({ name }) => name)],
    ['takes', (workflow.takes ?? []).map(({ name }) => name)],
    ['handsBack', workflow.handsBack ?? []],
  ] as const;
  for (const [key, items] of lists) {
    if (items.length > 0) rows.push({ key, meaning: null, value: { type: 'chips', items, many: manyOf(key) } });
  }
  return rows;
};

/**
 * The rows of an agent's file: each key it sets, its own keys first (`role`, `description`), then the package's in its order, then
 * `harnessPrompt`; none for a key it leaves out. A list is split on its commas.
 * @param agent The agent as the board reads it.
 * @param keyForm The step's form, whose key lines say what a key means; none yet while it is read.
 */
export const agentFileKeys = (
  agent: Pick<AgentListing, 'role' | 'description' | 'keys' | 'skills' | 'mcp' | 'harnessPrompt'>,
  keyForm: Pick<KeyForm, 'keys'> | undefined,
) => {
  const lines: Readonly<Record<string, string | null | undefined>> = {
    ...agent.keys,
    role: agent.role,
    description: agent.description,
    skills: agent.skills,
    mcp: agent.mcp,
    harnessPrompt: agent.harnessPrompt,
  };
  return ['role', 'description', ...NODE_KEYS, 'harnessPrompt'].flatMap((key) => {
    const line = lines[key];
    if (line === undefined || line === null || line === '') return [];
    const form = (NODE_KEY_FORM as Readonly<Record<string, string>>)[key];
    const value: FileValue =
      form === 'schema'
        ? { type: 'file', name: line }
        : form === 'list' || form === 'skills'
          ? { type: 'chips', items: listItems(line), many: manyOf(key) }
          : { type: 'text', text: line, mono: form !== undefined || key === 'harnessPrompt' };
    const meaning = keyForm?.keys.find((field) => field.key === key)?.meaning;
    const row: FileKey = { key, meaning: meaning === undefined ? null : meaningLine(meaning), value };
    return [row];
  });
};

/**
 * The rows of a skill's SKILL.md: its title, description, tags and examples, each where it sets it, and `preload` where it is on. Their
 * meaning is not served, nor a key Nemia does not read, which the file as written shows.
 * @param draft What its SKILL.md says; null where it does not read, which has no row.
 */
export const skillFileKeys = (draft: SkillDraft | null) => {
  const rows: FileKey[] = [];
  if (draft?.title) rows.push({ key: 'title', meaning: null, value: { type: 'text', text: draft.title } });
  if (draft?.description) rows.push({ key: 'description', meaning: null, value: { type: 'text', text: draft.description } });
  if (draft?.tags?.length) rows.push({ key: 'tags', meaning: null, value: { type: 'chips', items: draft.tags, many: 'tags' } });
  if (draft?.examples?.length)
    rows.push({ key: 'examples', meaning: null, value: { type: 'chips', items: draft.examples, many: 'examples' } });
  if (draft?.preload) rows.push({ key: 'preload', meaning: null, value: { type: 'text', text: 'true', mono: true } });
  return rows;
};
