/**
 * What the file reader (`FileView`, the look) is handed of a file's frontmatter: a row for each key the file sets, its value typed
 * (`FileValue`) so the part draws a kind, chips, a file link or text, and the mappers each page builds its rows with. The board has no
 * YAML parser, and splitting a list is the package's rule (a comma, never inside an entry), so the pages work out the rows and the part
 * draws what it is given.
 */
import { NODE_KEY_FORM, NODE_KEYS, NODE_KINDS, type KeyForm, type NodeKind } from 'objects';
import type { AgentListing } from './api/agents.ts';
import type { KeyRow } from './api/library.ts';

/**
 * A value as a key's row draws it: `text`, in mono or not; `mark`, a node's kind as its word with its outline; `chips`, a list of names,
 * folded behind its count and its `many` word where long; `file`, a file beside this one, a link where `open` is given.
 */
export type FileValue =
  | { type: 'text'; text: string; mono?: boolean }
  | { type: 'mark'; word: string; kind: NodeKind }
  | { type: 'chips'; items: readonly string[]; many?: string }
  | { type: 'file'; name: string; open?: () => void };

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

/** The word a long list of each fence key counts in. */
const MANY: Readonly<Record<string, string>> = { disallowedTools: 'calls refused', allowedTools: 'calls allowed' };

const isKind = (word: string): word is NodeKind => NODE_KINDS.some((kind) => kind === word);

/** A value as a list's items: an array of names, or a line of them. */
const itemsOf = (value: unknown) =>
  Array.isArray(value) ? value.map((item) => String(item)) : typeof value === 'string' ? listItems(value) : [String(value)];

/** A value as one line: a string whole, a number or flag in its words, anything else as JSON on one line. */
const lineOf = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value));

/**
 * The row of a key set in a step's file, typed by the form the package gives the key (`NODE_KEY_FORM`).
 * @param key The key.
 * @param value The key's value as the file writes it.
 * @param open What opening a file the key names does, where the page can.
 */
const stepValue = (key: string, value: unknown, open: ((file: string) => void) | undefined) => {
  const form = (NODE_KEY_FORM as Readonly<Record<string, string>>)[key];
  if (key === 'kind' && typeof value === 'string' && isKind(value)) return { type: 'mark', word: value, kind: value } satisfies FileValue;
  if (form === 'schema' && typeof value === 'string')
    return { type: 'file', name: value, open: open && (() => open(value)) } satisfies FileValue;
  if (form === 'list' || form === 'skills' || form === 'steps') {
    const many = MANY[key];
    return { type: 'chips', items: itemsOf(value), ...(many === undefined ? {} : { many }) } satisfies FileValue;
  }
  return { type: 'text', text: lineOf(value), mono: true } satisfies FileValue;
};

/**
 * The rows of a step's file: a row for each key its file sets, in the package's order, none for a key it leaves out. A key's meaning is the
 * one the step's page serves.
 * @param nodeKeys The keys the file writes, as it writes them (the Workflow's `spec.nodes[].keys`).
 * @param meanings The step page's rows, whose meanings are served for every key.
 * @param open What opening a schema file the step names does.
 */
export const stepFileKeys = (nodeKeys: Readonly<Record<string, unknown>>, meanings: readonly KeyRow[], open?: (file: string) => void) =>
  NODE_KEYS.flatMap((key) => {
    const value = nodeKeys[key];
    if (value === undefined || value === null) return [];
    const meaning = meanings.find((row) => row.key === key)?.meaning;
    const row: FileKey = { key, meaning: meaning === undefined ? null : meaningLine(meaning), value: stepValue(key, value, open) };
    return [row];
  });

/** The keys of an agent's file that are lists, as it writes them on one line. */
const AGENT_LISTS: readonly string[] = ['skills', 'mcp', 'tools', 'disallowedTools', 'allowedTools'];

/**
 * The rows of an agent's file: each key it sets, in the order its file is written, none for one it leaves out. A list is split on its
 * commas.
 * @param agent The agent as the board reads it.
 * @param keyForm The step's form, whose key lines say what a key means; none yet while it is read.
 * @param open What opening the schema file its `output` names does.
 */
export const agentFileKeys = (
  agent: Pick<AgentListing, 'role' | 'description' | 'keys' | 'skills' | 'mcp' | 'harnessPrompt'>,
  keyForm: Pick<KeyForm, 'keys'> | undefined,
  open?: (file: string) => void,
) => {
  const meaningOf = (key: string) => {
    const line = keyForm?.keys.find((field) => field.key === key)?.meaning;
    return line === undefined ? null : meaningLine(line);
  };
  const set: Array<[string, string | null | undefined]> = [
    ['role', agent.role],
    ['description', agent.description],
    ['harness', agent.keys.harness],
    ['model', agent.keys.model],
    ['effort', agent.keys.effort],
    ['context', agent.keys.context],
    ['permissionMode', agent.keys.permissionMode],
    ['sandbox', agent.keys.sandbox],
    ['tools', agent.keys.tools],
    ['disallowedTools', agent.keys.disallowedTools],
    ['allowedTools', agent.keys.allowedTools],
    ['remote', agent.keys.remote],
    ['skills', agent.skills],
    ['mcp', agent.mcp],
    ['harnessPrompt', agent.harnessPrompt],
    ['output', agent.keys.output],
  ];
  return set.flatMap(([key, line]) => {
    if (line === undefined || line === null || line === '') return [];
    const many = MANY[key];
    const value: FileValue =
      key === 'output'
        ? { type: 'file', name: line, open: open && (() => open(line)) }
        : AGENT_LISTS.includes(key)
          ? { type: 'chips', items: listItems(line), ...(many === undefined ? {} : { many }) }
          : { type: 'text', text: line, mono: key !== 'role' && key !== 'description' };
    const row: FileKey = { key, meaning: meaningOf(key), value };
    return [row];
  });
};
