/**
 * A frontmatter block read and written as YAML 1.2, by the `yaml` package: the one reader every step, agent, skill and card goes
 * through (`readFrontmatter`), the one writer (`renderFrontmatter`), a key set or taken out of a block (`withKey`), a block written over
 * another with the keys nobody changed as they were (`blockKept`), and the rewrite of a file still in the former line form
 * (`rewriteFormer`). Pure.
 *
 * Every scalar reads as the string written (the failsafe schema): `budget: 1.50` reads `1.50`, `preload: true` reads `true`, as the
 * former reader read them, and a key's own reader judges the words. A key keeps its meaning where it is read; this file knows only which
 * keys may hold a list (`LIST_KEYS`, `step.ts`).
 *
 * **The former form.** Before this reader, a line was `key: the rest of the line`, split at its first colon, and a value was never quoted.
 * It is no longer read: a block YAML refuses, or reads as a flow collection on a key that holds none, whose every line is `key: rest`, is
 * refused at load naming its first line YAML reads otherwise and that line written as YAML (`formerRefusal`), or the command that rewrites
 * the folder. `nemia frontmatter rewrite` still recognises it (`inFormerForm`), for a person's folder written before, and turns it into
 * YAML with every value the same, byte for byte. A block in neither form is refused, naming its line and the fix.
 */
import {
  CST,
  Document,
  isMap,
  isScalar,
  isSeq,
  Lexer,
  LineCounter,
  parseDocument,
  Scalar,
  stringify,
  YAMLSeq,
  type Node,
  type Pair,
} from 'yaml';
import type { NODE_KEY_FORM } from 'objects';
import { firstPiece } from '../piece/piece.ts';
import { LIST_KEYS, refuse, NODE_KEYS, splitFrontmatter, WorkflowError } from '../step/step.ts';

/** A value a frontmatter key holds: text, a list, or a map, each scalar the string written. */
export type FrontmatterValue = string | readonly FrontmatterValue[] | { readonly [key: string]: FrontmatterValue };

/** One key of a block, in the order written, with the line of the file it opens on (the block opens on line 2, after `---`). */
export type FrontmatterEntry = { key: string; value: FrontmatterValue; line: number; column?: number };

/** A block read: its keys in order, a key set twice listed twice. */
export type Frontmatter = { entries: FrontmatterEntry[] };

/** A key and the value to write under it, in the order a file says them. */
export type FrontmatterPair = readonly [key: string, value: FrontmatterValue];

/** The line of the file a block's own line is: the block opens after the `---` on line 1. */
const FIRST_LINE = 2;

/** A value longer than this that cannot be written plain is written as a literal block (`|-`), where a person can read it. */
const BLOCK_PAST = 120;

/** A former line: a word, then a colon, the rest its value. Indented or not, as the former reader trimmed every line. */
const FORMER_LINE = /^[A-Za-z_][\w.-]*[ \t]*:/;

/**
 * A step's keys that hold one value: a flow collection YAML reads on one of them, `check: [ -f x ]` or `check: { a; b; }`, is the shell
 * the former form wrote, never a list or a map the key could take. Not the keys that hold a map (`MAP_KEYS`).
 */
/**
 * The step keys whose value is a map: `routes:`, where a condition's answers go, `route:`, a condition's eval,
 * `checkFailurePolicy:`, a check's failure policy, `checks:`, a list of maps, the step's named checks, `env:`, the step's variables, and
 * `gate:`, where it names the role that answers it (`gate: true` stays the text).
 */
export const MAP_KEYS: readonly string[] = ['routes', 'route', 'checkFailurePolicy', 'checks', 'gate', 'env'];

/** The step keys a Workflow's spec carries as a number, a flag or a map, by their form in objects' `NODE_KEY_FORM`. */
type ValueKey = {
  [K in keyof typeof NODE_KEY_FORM]: (typeof NODE_KEY_FORM)[K] extends 'flag' | 'count' | 'dollars' | 'tokens' | 'gate' ? K : never;
}[keyof typeof NODE_KEY_FORM];

/** Each `ValueKey`, one left out or one too many not compiling: any other step key is text, or names. */
const VALUE_KEYS: Readonly<Record<ValueKey, true>> = {
  context: true,
  codeMode: true,
  tracing: true,
  remote: true,
  deadlineSeconds: true,
  budget: true,
  retries: true,
  gate: true,
  rounds: true,
};

/**
 * Whether `key` is a step's key whose value is text or a list of names (objects' `NODE_KEY_FORM`), so a word YAML's core schema reads as
 * a boolean, a number or null, `run: "true"`, is that word: written quoted (`quoteWords`), and read so into a spec (`workflowSpecOf`).
 * @param key The key, as a file writes it.
 */
export const isTextKey = (key: string) => (NODE_KEYS as readonly string[]).includes(key) && !Object.hasOwn(VALUE_KEYS, key);

const ONE_VALUE: readonly string[] = NODE_KEYS.filter((key) => !LIST_KEYS.includes(key) && !MAP_KEYS.includes(key));

/** The options every parse here is read with. */
const parsed = (block: string, lineCounter?: LineCounter) =>
  parseDocument(block, { schema: 'failsafe', version: '1.2', uniqueKeys: false, prettyErrors: false, ...(lineCounter && { lineCounter }) });

/** A node as its value: a scalar's string (`''` for an empty one), a list's items, a map's keys. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function valueOf(node: unknown): FrontmatterValue {
  if (node === null || node === undefined) return '';
  if (isScalar(node))
    return typeof node.value === 'string' ? node.value : node.value === null || node.value === undefined ? '' : JSON.stringify(node.value);
  if (isSeq(node)) return node.items.map(valueOf);
  if (isMap(node))
    return Object.fromEntries(node.items.map((pair) => [String(isScalar(pair.key) ? pair.key.value : pair.key), valueOf(pair.value)]));
  return '';
}

/** Whether a block's every line is a former line, a comment or blank: what the former reader read without refusing. For the rewrite. */
const formerShaped = (block: string) =>
  block.split('\n').every((raw) => {
    const line = raw.trim();
    return !line || line.startsWith('#') || FORMER_LINE.test(line);
  });

/** A block as the former reader read it, each line trimmed, split at its first colon: what the rewrite keeps every value of. */
function formerEntries(block: string) {
  return block.split('\n').flatMap((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return [];
    const at = line.indexOf(':');
    return [{ key: line.slice(0, at).trim(), value: line.slice(at + 1).trim(), line: i + FIRST_LINE }];
  });
}

/** The fix every refusal of a block's YAML names. */
const YAML_FIX =
  'The frontmatter is YAML: quote a value that holds `: ` or ` #`, or opens on one of `{ [ * & ! % @ | > - ? ` and a backtick — `check: "a: b"` — or write a long or multi-line one as a literal block, `check: |-` and the value on the lines below it, indented';

/**
 * Whether a parsed block is in the former line form: YAML refuses it, reads it as no map, or reads a flow collection on a step's key that
 * holds one value (`ONE_VALUE`), and its every line is a former one. What the former reader read and YAML reads otherwise.
 */
function formerForm(doc: ReturnType<typeof parsed>, block: string) {
  if (!formerShaped(block)) return false;
  if (doc.errors.length) return true;
  const root = doc.contents;
  if (root === null || (isScalar(root) && (root.value === null || root.value === ''))) return false;
  if (!isMap(root)) return true;
  return (root.items as Pair[]).some(
    ({ key, value }) =>
      (isMap(value) || isSeq(value)) && (value as YAMLSeq).flow && ONE_VALUE.includes(String(isScalar(key) ? key.value : key)),
  );
}

/**
 * Whether a block (a file's lines between its two `---`) is in the former line form: refused at load, written as YAML by the rewrite.
 * @param block The frontmatter's lines between its two `---`.
 */
export const inFormerForm = (block: string) => formerForm(parsed(block), block);

/**
 * What the load says of a block in the former line form: the first line YAML reads otherwise than the former reader did, or that sits
 * indented, and that line written as YAML, every value the same; or the rewrite of the whole folder, which writes every file so.
 */
function formerRefusal(name: string, block: string) {
  const entries = formerEntries(block);
  const lines = block.split('\n');
  const first =
    entries.find(({ key, value, line }) => {
      const raw = lines[line - FIRST_LINE] ?? '';
      return raw !== raw.trim() || !lineReadsSame(raw, key, value);
    }) ?? entries[0];
  const yaml = first === undefined ? '' : writtenPair(first.key, first.value).replace(/\n$/, '');
  const write = yaml.includes('\n') ? `as YAML, on its lines:\n${yaml}\n` : `as YAML, \`${yaml}\`, `;
  const line = first?.line ?? FIRST_LINE;
  const message = `${name}:${line}: the frontmatter is in the former line form, \`key: the rest of the line\`, which is no longer read. Write this line ${write}or rewrite every file of the folder as YAML, every value the same: nemia frontmatter rewrite <folder>.`;
  return { line, message };
}

/** A word a file writes plainly: whether it is a key or in a key's value, and where it starts in the file, counted from 1. */
type WrittenWord = { key: string; of: 'key' | 'value'; word: string; line: number; column: number };

/** A plain word: what a cause's place starts and a fix replaces, as objects' `wordAt` cuts it (`test/file-causes.test.ts`). */
const PLAIN_WORD = /[^\s:,[\]{}]+/g;

/** The scalars `node` holds that are written with no quotes: itself, a list's items, a map's values. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function plainScalars(node: unknown): readonly Scalar[] {
  if (isScalar(node)) return node.type === 'PLAIN' ? [node] : [];
  if (isSeq(node)) return node.items.flatMap(plainScalars);
  return isMap(node) ? node.items.flatMap((pair) => plainScalars(pair.value)) : [];
}

/** The plain words of each pair of a block's map, its key's then its value's, each with its place in the file. */
const wordsWritten = (block: string, counter: LineCounter, pairs: readonly Pair[]) =>
  pairs.flatMap(({ key, value }) =>
    (
      [
        ['key', key],
        ['value', value],
      ] as const
    ).flatMap(([of, node]) =>
      plainScalars(node).flatMap((scalar) => {
        const [from, to] = scalar.range ?? [0, 0];
        return [...block.slice(from, to).matchAll(PLAIN_WORD)].map((found) => {
          const at = counter.linePos(from + found.index);
          return {
            key: String(isScalar(key) ? key.value : key),
            of,
            word: found[0],
            line: at.line + FIRST_LINE - 1,
            column: at.col,
          } satisfies WrittenWord;
        });
      }),
    ),
  );

/**
 * A frontmatter block (the lines between the two `---`, as `splitFrontmatter` hands it) as its keys, in order, each with its line. Read as
 * YAML 1.2. Refused, as `WorkflowError`, naming the file's line and the fix: a block in the former line form (`formerForm`), named with
 * the line to write as YAML (`formerRefusal`); a block YAML refuses, one that is not a map of keys (a line of prose), a key that is not a
 * word of text, and a line that is a YAML document's marker (`---`, `...`), which would end the block.
 * @param name The file's name, as a refusal names it.
 * @param block The frontmatter's lines between its two `---`.
 */
export const readFrontmatter = (name: string, block: string) => ({ entries: blockRead(name, block).entries }) satisfies Frontmatter;

/** `readFrontmatter`'s reading, with the words the block writes plainly beside its keys (`filePlacesOf`). */
function blockRead(name: string, block: string) {
  const counter = new LineCounter();
  const doc = parsed(block, counter);
  const lineAt = (offset: number | undefined) => (offset === undefined ? FIRST_LINE : counter.linePos(offset).line + FIRST_LINE - 1);
  const marker = block.split('\n').findIndex((line) => /^(---|\.\.\.)[ \t]*$/.test(line));
  if (marker >= 0) {
    refuse({
      reason: 'FieldValueInvalid',
      line: marker + FIRST_LINE,
      column: 1,
      message: `${name}:${marker + FIRST_LINE}: a line of \`${block.split('\n')[marker]}\` inside the frontmatter would end it, and every line after it be lost. The frontmatter ends at the first line that is just \`---\`: delete this one, or put the rule in the body.`,
    });
  }
  if (formerForm(doc, block)) refuse({ reason: 'FieldValueInvalid', column: 1, ...formerRefusal(name, block) });
  const [error] = doc.errors;
  if (error !== undefined) {
    const at = counter.linePos(error.pos[0]);
    refuse({
      reason: 'FieldValueInvalid',
      line: lineAt(error.pos[0]),
      column: at.col,
      message: `${name}:${lineAt(error.pos[0])}: ${firstPiece(error.message, '\n')}. ${YAML_FIX}.`,
    });
  }
  const root = doc.contents;
  if (root === null || (isScalar(root) && (root.value === null || root.value === ''))) return { entries: [], words: [] };
  if (!isMap(root)) {
    refuse({
      reason: 'FieldValueInvalid',
      line: lineAt(root.range?.[0]),
      column: 1,
      message: `${name}:${lineAt(root.range?.[0])}: the frontmatter is not a map of keys, and every line of it is a key, a colon and its value: \`after: a, b\`. ${YAML_FIX}.`,
    });
  }
  const entries = (root.items as Pair[]).map(({ key, value }) => {
    if (!isScalar(key) || typeof key.value !== 'string' || !key.value) {
      refuse({
        reason: 'FieldValueInvalid',
        line: lineAt((key as Node | null)?.range?.[0]),
        column: 1,
        message: `${name}:${lineAt((key as Node | null)?.range?.[0])}: a frontmatter key is a word, written plain: \`after: a, b\`. ${YAML_FIX}.`,
      });
    }
    const line = lineAt(key.range?.[0]);
    const valueRange = (value as Node | null)?.range;
    const valueStart = valueRange === undefined || valueRange === null ? undefined : counter.linePos(valueRange[0]);
    const keyEnd = key.range === undefined || key.range === null ? undefined : counter.linePos(key.range[1]);
    const column = valueStart !== undefined && valueStart.line + FIRST_LINE - 1 === line ? valueStart.col : (keyEnd?.col ?? 1) + 1;
    return { key: key.value, value: valueOf(value), line, column };
  });
  return { entries, words: wordsWritten(block, counter, root.items) };
}

/**
 * Where a step file's frontmatter writes what a cause can be about: where each top-level key starts its value (`keys`), and every word
 * written with no quotes (`words`), a key or a word of a key's value; lines and columns of the file, counted from 1. None for a file with
 * no frontmatter or whose frontmatter does not read, which the reader refuses with a line of its own.
 * @param name What a refusal calls the file.
 * @param text The step file's text.
 */
export function filePlacesOf(name: string, text: string) {
  try {
    const { block } = splitFrontmatter(name, text);
    if (block === null) return { keys: [], words: [] };
    const { entries, words } = blockRead(name, block);
    return { keys: entries.map(({ key, line, column }) => ({ key, line, column })), words };
  } catch (err) {
    if (err instanceof WorkflowError) return { keys: [], words: [] };
    throw err;
  }
}

/**
 * A block as YAML's own values, a number a number and a list a list, where `readFrontmatter` reads every scalar as its text: for a
 * reader that serves a file's keys as the objects type them (`currentOf`, a Workflow's spec as its files write it). Throws YAML's own
 * error on a block YAML refuses, as the loader's `readFrontmatter` refuses it with the fix.
 * @param block The frontmatter's lines between its two `---`.
 */
export function frontmatterValues(block: string) {
  const doc = parseDocument(block);
  const [error] = doc.errors;
  if (error !== undefined) throw error;
  return doc.toJS() as unknown;
}

/** The lexer's types of a scalar written: it gives a plain or block one's type first, then its text. */
const SCALARS: ReadonlySet<string | null> = new Set(['scalar', 'single-quoted-scalar', 'double-quoted-scalar', 'alias']);

/**
 * The comments of a block, in order, each with how many scalars, keys included, are written before it: its place, which neither quotes
 * nor indentation move. For a reader that compares two blocks, since no value read holds a comment.
 * @param block The frontmatter's lines, or some of them.
 */
export function commentsPlaced(block: string) {
  const comments: { text: string; after: number }[] = [];
  let after = 0;
  let inText = false;
  for (const lexeme of new Lexer().lex(block)) {
    const type: CST.TokenType | null = inText ? null : CST.tokenType(lexeme);
    inText = type === 'scalar';
    if (type === 'comment') comments.push({ text: lexeme, after });
    else if (SCALARS.has(type)) after += 1;
  }
  return comments;
}

/**
 * The block for `values`, YAML's own values written as YAML writes them, no line folded, every line ending in a line break, with no `---`
 * around it: the writer beside `frontmatterValues`, for a block whose keys hold maps and lists of maps (a workflow README's `needs:`),
 * which `renderFrontmatter`'s pairs do not.
 * @param values The keys and their values, in the order they are written.
 */
export function frontmatterOfValues(values: Readonly<Record<string, unknown>>) {
  return stringify(values, { lineWidth: 0 });
}

/**
 * The YAML `text` with each value of `set` at its keys, the maps on the way made where they are missing; every other key, its comments and
 * its quotes as written. For a file whose keys hold maps of values of YAML's own types: a manifest, a workflow page's settings.
 * @param text The YAML document's text.
 * @param set Each value set, with the keys that lead to it.
 */
export function withValuesAt(text: string, set: ReadonlyArray<readonly [at: readonly string[], value: unknown]>) {
  const doc = parseDocument(text);
  for (const [at, value] of set) doc.setIn(at, doc.createNode(value));
  return doc.toString({ lineWidth: 0 });
}

/** The text `value` as YAML writes it in place of `was`, in the quotes `was` has. */
const inQuotesOf = (was: string, value: string) => {
  if (was.startsWith('"')) return JSON.stringify(value);
  return was.startsWith("'") ? `'${value.replaceAll("'", "''")}'` : stringify(value).trimEnd();
};

/** `text` without the item `at` of the list its keys lead to: its lines where the list has a line an item, else the item and its comma. */
function withoutItem(text: string, at: readonly (string | number)[]) {
  const doc = parseDocument(text);
  const list = doc.getIn(at.slice(0, -1), true);
  if (!isSeq(list)) return text;
  const place = Number(at.at(-1));
  const rangeOf = (i: number) => (list.items[i] as Node | undefined)?.range;
  const own = rangeOf(place);
  if (!own || !list.range) return text;
  if (list.flow) {
    const before = rangeOf(place - 1);
    const from = before ? before[1] : own[0];
    return text.slice(0, from) + text.slice(before ? own[1] : (rangeOf(place + 1)?.[0] ?? own[1]));
  }
  const [first] = list.range;
  const dash = text.slice(text.lastIndexOf('\n', first - 1) + 1, first);
  const lineEnd = text.indexOf('\n', own[1] - 1) + 1 || text.length;
  return text.slice(0, text.lastIndexOf(`\n${dash}-`, own[0]) + 1) + text.slice(lineEnd);
}

/**
 * The YAML `text` with each text of `set` in place of the one at its keys, in its quotes, then each list item of `dropped` taken out;
 * every other character is kept, comments and indentation with them. For a name changed in a file a person keeps, and merged by its lines.
 * @param text The YAML document's text.
 * @param set Each text set, with the keys and the places in a list that lead to the text it replaces, in the text's order.
 * @param dropped Each item taken out, by the keys and the place in a list that lead to it, before any is, in the list's order.
 */
export function withTextAt(
  text: string,
  set: ReadonlyArray<readonly [at: readonly (string | number)[], value: string]>,
  dropped: ReadonlyArray<readonly (string | number)[]>,
) {
  const doc = parseDocument(text);
  const cuts = set.flatMap(([at, value]) => {
    const node = doc.getIn(at, true);
    return isScalar(node) && node.range ? [{ from: node.range[0], to: node.range[1], value }] : [];
  });
  const named = cuts.reduceRight(
    (now, { from, to, value }) => now.slice(0, from) + inQuotesOf(now.slice(from, to), value) + now.slice(to),
    text,
  );
  return dropped.reduceRight<string>(withoutItem, named);
}

/**
 * A block read as `readFrontmatter` reads it, or null where it refuses it: for a reader that never refuses, as a file's one key is read
 * for a listing (`frontmatterKey`), or a file that is a card only when its block reads as one (`cardToStart`).
 * @param block The frontmatter's lines between its two `---`.
 */
export function frontmatterOrNull(block: string) {
  try {
    return readFrontmatter('', block);
  } catch {
    return null;
  }
}

/**
 * An entry's value as the one string its key's reader reads: text as it is, and a list on a key that holds one (`list`) as the comma
 * string the former form wrote, `tools: [Read, Grep]` as `Read, Grep`. Refused, naming the line: a list on a key that holds one value, a
 * list item that is not text or holds a comma (the comma form cannot carry it), and a map.
 * @param name The file's name, as a refusal names it.
 * @param entry The entry read: its key, its value and its line.
 * @param list Whether the entry's key holds a list.
 */
export function flatValue(name: string, entry: FrontmatterEntry, list: boolean) {
  const { key, value, line } = entry;
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) {
    refuse({
      reason: 'FieldValueInvalid',
      field: key,
      message: `${name}:${line}: \`${key}\` holds a map, and it is one line of text${list ? ' or a list' : ''}: \`${key}: <value>\`.`,
    });
  }
  if (!list)
    refuse({
      reason: 'FieldValueInvalid',
      field: key,
      message: `${name}:${line}: \`${key}\` is one value, not a list. Write it on one line: \`${key}: <value>\`.`,
    });
  const items = value as readonly FrontmatterValue[];
  for (const item of items) {
    if (typeof item !== 'string')
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${name}:${line}: \`${key}\` is a list of words, and an item of it is not one: \`${key}: [a, b]\`.`,
      });
    if (item.includes(',')) {
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${name}:${line}: \`${key}\` has the item ${JSON.stringify(item)}, which holds a comma, and a list item never does: a comma parts the items of \`${key}: a, b\`. Split it into two items.`,
      });
    }
  }
  return (items as readonly string[]).join(', ');
}

/** A scalar node for `value`, in `type`. */
const scalarOf = (value: string, type?: Scalar.Type) => {
  const node = new Scalar(value);
  if (type) node.type = type;
  return node;
};

/** A node for `value`: a scalar, a flow list of scalars, or a map. */
function nodeOf(doc: Document, value: FrontmatterValue, type?: Scalar.Type) {
  if (typeof value === 'string') return scalarOf(value, type) as unknown;
  if (Array.isArray(value)) {
    const seq = new YAMLSeq();
    seq.flow = true;
    seq.items = value.map((item) => nodeOf(doc, item as FrontmatterValue));
    return seq as unknown;
  }
  return doc.createNode(value) as unknown;
}

/** Whether YAML's core schema reads `scalar`, written plain, as a boolean, a number or null. */
const isCoreWord = (scalar: string) => {
  if (!/^\S+$/.test(scalar)) return false;
  const read = parseDocument(scalar).contents;
  return isScalar(read) && typeof read.value !== 'string';
};

/** The key inside a text key's map that holds a flag or numbers, which stay plain: a named check's switch, a policy's exit codes. */
const PLAIN_INSIDE: Readonly<Record<string, string>> = { checks: 'enabled', checkFailurePolicy: 'values' };

/**
 * Quote each core word (`isCoreWord`) of the text `key` holds in `node`: all of a text key's (`isTextKey`) or of a gate's map, at any
 * depth but under its `PLAIN_INSIDE`; and, in a map of any other key, a text key's, as a harness's fence holds them.
 */
function quoteWords(key: string, node: unknown) {
  if (isTextKey(key) || (key === 'gate' && isMap(node))) quoteText(node, PLAIN_INSIDE[key]);
  else if (isMap(node)) for (const pair of node.items) quoteWords(String(isScalar(pair.key) ? pair.key.value : pair.key), pair.value);
}

/** Quote each core word of `node`, at any depth but under the key `plain`. */
function quoteText(node: unknown, plain: string | undefined) {
  if (isScalar(node)) {
    if (typeof node.value === 'string' && isCoreWord(node.value)) node.type = 'QUOTE_DOUBLE';
  } else if (isSeq(node)) for (const item of node.items) quoteText(item, plain);
  else if (isMap(node)) for (const { key, value } of node.items) if (!isScalar(key) || key.value !== plain) quoteText(value, plain);
}

/** One `key: value` written in `type`, or, with none, plain with each core word of its text quoted (`quoteWords`), as lines. */
function pairText(key: string, value: FrontmatterValue, type?: Scalar.Type) {
  const doc = new Document({}, { schema: 'failsafe', version: '1.2' });
  const node = nodeOf(doc, value, type);
  if (type === undefined) quoteWords(key, node);
  doc.set(scalarOf(key), node);
  return doc.toString({ lineWidth: 0, minContentWidth: 0 });
}

/** Whether `text` reads back as `key` holding `value`, and nothing else. */
function readsBack(text: string, key: string, value: FrontmatterValue) {
  const only = onlyEntry(frontmatterOrNull(text));
  return only !== undefined && only.key === key && same(only.value, value);
}

/** The one entry of a block read as YAML, or undefined for a block that did not read, or holds more or fewer. */
function onlyEntry(read: Frontmatter | null) {
  if (read === null || read.entries.length !== 1) return undefined;
  return read.entries[0];
}

/** Whether two values are the same, item by item. */
const same = (a: FrontmatterValue, b: FrontmatterValue) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `key: value` as YAML, the lines it takes: plain where a plain value reads back the same, quoted where it would not, and a literal block
 * (`|-`) for a value with a line break, or one longer than `BLOCK_PAST` that cannot be plain. Each is read back, and written in double
 * quotes, which hold anything, where the first form would read otherwise, and so is a word of a text key, at any depth of a list or a
 * map, that YAML's core schema reads as no string (`quoteWords`).
 */
function writtenPair(key: string, value: FrontmatterValue) {
  const first = pairText(key, value);
  if (typeof value === 'string') {
    const plain = first === `${key}: ${value}\n`;
    const block = value.includes('\n') || (!plain && value.length > BLOCK_PAST) ? pairText(key, value, 'BLOCK_LITERAL') : first;
    if (readsBack(block, key, value)) return block;
    if (readsBack(first, key, value)) return first;
  } else if (readsBack(first, key, value)) return first;
  const quoted = pairText(key, value, 'QUOTE_DOUBLE');
  if (!readsBack(quoted, key, value))
    refuse({
      reason: 'FieldValueInvalid',
      field: key,
      message: `\`${key}\` could not be written so it reads back as it was given: send it as text.`,
    });
  return quoted;
}

/**
 * The block for `pairs`, in their order: each `key: value` written as `writtenPair` writes it, every line ending in a line break, with no
 * `---` around it. What every writer of a step, an agent, a skill or a card writes through, so a file written and read back
 * (`readFrontmatter`) gives the values it was written with. A comment line a writer keeps goes before or after it, as it is.
 * @param pairs The keys and their values, in the order they are written.
 */
export function renderFrontmatter(pairs: readonly FrontmatterPair[]) {
  return pairs.map(([key, value]) => writtenPair(key, value)).join('');
}

/**
 * `block` with `key` set to `value`, or taken out where `value` is undefined, each other key, its comment and its form as written: what a
 * switch writes into a file whose other keys no render keeps (`withPreload`). A key set twice is set or taken out each time. A block
 * `readFrontmatter` refuses, the former form among them, is refused so. Returns the block's lines, as `renderFrontmatter` does.
 * @param name The file's name, as a refusal names it.
 * @param block The frontmatter's lines between its two `---`.
 * @param key The key to set or take out.
 * @param value The value to set it to, or undefined to take it out.
 */
export function withKey(name: string, block: string, key: string, value: FrontmatterValue | undefined) {
  readFrontmatter(name, block);
  const doc = parsed(block);
  if (doc.contents === null || isScalar(doc.contents)) doc.contents = doc.createNode({}) as never;
  if (!isMap(doc.contents))
    refuse({
      reason: 'FieldValueInvalid',
      field: key,
      message: `${name}: the frontmatter is not a map of keys, and \`${key}\` is a key of it. ${YAML_FIX}.`,
    });
  const map = doc.contents;
  const at = map.items.filter((pair) => isScalar(pair.key) && pair.key.value === key);
  if (value === undefined) {
    map.items = map.items.filter((pair) => !at.includes(pair));
    return map.items.length ? doc.toString({ lineWidth: 0, minContentWidth: 0 }) : commentsOf(block);
  }
  const node = parsed(writtenPair(key, value)).contents;
  const first = isMap(node) ? node.items[0] : undefined;
  const written = first === undefined ? null : first.value;
  if (at.length) for (const pair of at) pair.value = written;
  else map.items.push(first ?? (null as never));
  return doc.toString({ lineWidth: 0, minContentWidth: 0 });
}

/** The places, from 0, of a block's lines that hold a comment alone, at any indentation: a line of a literal block's text is none. */
function commentLines(block: string) {
  const places = new Set<number>();
  let at = 0;
  let inText = false;
  for (const lexeme of new Lexer().lex(block)) {
    const type: CST.TokenType | null = inText ? null : CST.tokenType(lexeme);
    inText = type === 'scalar';
    if (type === 'scalar' || type === 'doc-mode' || type === 'flow-error-end') continue;
    const above = block.slice(0, at);
    if (type === 'comment' && above.slice(above.lastIndexOf('\n') + 1).trim() === '') places.add(above.split('\n').length - 1);
    at += lexeme.length;
  }
  return places;
}

/** Lines of a block: a key's own, and the blank and comment lines under it, which stand on their own and go with no key. */
type KeyLines = { key: string; own: string; loose: string };

/**
 * A block cut at its top-level keys, in order, after the lines above the first, under no key (`''`); undefined for a block that does not
 * read, one with a key set twice, and one whose keys do not each open a line, as a flow map's.
 */
function keyLines(block: string) {
  const entries = frontmatterOrNull(block)?.entries;
  if (entries === undefined || new Set(entries.map(({ key }) => key)).size < entries.length) return undefined;
  const lines = block.replace(/\n$/, '').split('\n');
  const comments = commentLines(block);
  const starts = entries.map(({ line }) => line - FIRST_LINE);
  if (starts.some((start, i) => start === starts[i - 1] || !/^[^\s{]/.test(lines[start] ?? ''))) return undefined;
  const textOf = (from: number, to: number) =>
    lines
      .slice(from, to)
      .map((line) => `${line}\n`)
      .join('');
  const keys = entries.map(({ key }, i) => {
    const start = starts[i] ?? 0;
    const end = starts[i + 1] ?? lines.length;
    const own = lines.slice(start, end).map((line, at) => (line.trim() !== '' && !comments.has(start + at) ? at : 0));
    const close = start + Math.max(...own) + 1;
    return { key, own: textOf(start, close), loose: textOf(close, end) } satisfies KeyLines;
  });
  const lead = { key: '', own: '', loose: block === '' ? '' : textOf(0, starts[0] ?? lines.length) } satisfies KeyLines;
  return [lead, ...keys];
}

/**
 * The block `was` with the keys and values of `now`, each key `kept` names left as `was` writes it, byte for byte and where it is, with
 * every comment that stands on its own line between two keys: what a write of a file whose other keys nobody changed goes through, where
 * `withKey` and `withValuesAt` write the block again and keep its comments but not each quote and space. A key `now` changes is written as
 * `now` writes it, in its place, one `now` has not is taken out, and one `was` has not goes after the key it follows in `now`, but
 * where `kept` says `was` says it already. Undefined where either block cannot be cut at its keys (`keyLines`), for the caller to write
 * `now` whole.
 * @param was The block as the file holds it.
 * @param now The block as a writer writes it whole.
 * @param kept Whether a key stays as `was` has it, its text or its absence, since that says what the write asks for.
 */
export function blockKept(was: string, now: string, kept: (key: string) => boolean) {
  const [old, next] = [keyLines(was), keyLines(now)];
  if (old === undefined || next === undefined) return undefined;
  const written = next.slice(1).map(({ key, own, loose }) => ({ key, own: own + loose, loose: '' }));
  const out = old.map((lines) =>
    lines.key === '' || kept(lines.key) ? lines : { ...lines, own: written.find(({ key }) => key === lines.key)?.own ?? '' },
  );
  let after = 0;
  for (const lines of written) {
    const there = out.findIndex(({ key }) => key === lines.key);
    const above = out[after];
    if (there < 0 && kept(lines.key)) continue;
    if (there < 0 && above !== undefined) out.splice(after, 1, { ...above, loose: '' }, { ...lines, loose: above.loose });
    after = there < 0 ? after + 1 : there;
  }
  return out.map(({ own, loose }) => own + loose).join('');
}

/** A block's comment lines alone, what is left of it once its last key is taken out. */
const commentsOf = (block: string) =>
  block
    .split('\n')
    .filter((line) => line.trim().startsWith('#'))
    .map((line) => `${line}\n`)
    .join('');

/**
 * Whether one former line `key: value` reads, as YAML on its own, as the former reader read it. A line still in the former form on its own
 * does not, and is answered before it is read: the load refuses it by naming a line this picks (`formerRefusal`).
 */
const lineReadsSame = (line: string, key: string, value: string) => {
  if (formerForm(parsed(line), line)) return false;
  const only = onlyEntry(frontmatterOrNull(line));
  return only !== undefined && only.key === key && only.value === value;
};

/**
 * A former block (`inFormerForm`) as YAML: each line that YAML reads otherwise, or that sits indented, written again
 * as `writtenPair` writes it, every other line, comment and blank left byte for byte. Refused, naming the line, where YAML would not read
 * the result as the former reader read the block: a key's value, its order or its count.
 */
function rewriteBlock(name: string, block: string, eol = '\n') {
  const lines = block.split('\n');
  const tail = lines.pop() ?? '';
  const written = lines.map((raw) => {
    const line = raw.replace(/\r$/, '');
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;
    const at = trimmed.indexOf(':');
    const key = trimmed.slice(0, at).trim();
    const value = trimmed.slice(at + 1).trim();
    if (line === trimmed && lineReadsSame(line, key, value)) return line;
    return writtenPair(key, value).replace(/\n$/, '').split('\n').join(eol);
  });
  const text = [...written, tail].join(eol);
  const before = formerEntries(block.replace(/\r\n/g, '\n'));
  const after = frontmatterOrNull(text.replace(/\r\n/g, '\n'));
  const wrong =
    after === null
      ? before[0]
      : before.find((entry, i) => !same(after.entries[i]?.value ?? '\0', entry.value) || after.entries[i]?.key !== entry.key);
  if (wrong !== undefined || (after && after.entries.length !== before.length)) {
    refuse({
      reason: 'FieldValueInvalid',
      message: `${name}:${wrong?.line ?? FIRST_LINE}: the former line form could not be written as YAML that reads the same: rewrite this line by hand, quoting its value or writing it as a literal block (\`|-\`).`,
    });
  }
  return text;
}

/**
 * A file's frontmatter where its bytes are (exported for a render that fills a file's block and body apart): an optional byte order
 * mark, the opening `---` and its line break, the block, the close.
 */
export const FRONTMATTER_AT = /^(﻿?---[ \t]*(\r?\n))([\s\S]*?\r?\n)?(---[ \t]*(?:\r?\n|$))/;

/**
 * A file's text with its frontmatter in YAML, where it is in the former line form (`inFormerForm`), and `changed`: each
 * line YAML would read otherwise written again (quoted, or as a literal block), every other byte of the file — its other lines, its
 * line breaks, its body — as it was. A file with no frontmatter, or one already in YAML, is returned as it is. Refused, naming the line,
 * where the result would not read as the former reader read it, and where the block is in neither form (`readFrontmatter`). Pure: the
 * walk over folders is `nemia frontmatter rewrite`'s.
 * @param name The file's name, as a refusal names it.
 * @param text The file's whole text.
 */
export function rewriteFormer(name: string, text: string) {
  const m = FRONTMATTER_AT.exec(text);
  if (!m) return { text, changed: false };
  const block = m[3] ?? '';
  const lf = block.replace(/\r\n/g, '\n');
  if (!inFormerForm(lf)) {
    readFrontmatter(name, lf);
    return { text, changed: false };
  }
  const written = rewriteBlock(name, block, m[2]);
  return { text: `${m[1]}${written}${m[4]}${text.slice(m[0].length)}`, changed: written !== block };
}

/**
 * The lines of a block in YAML where a plain value goes on past ` #`, which YAML reads as a comment and the former reader read as part
 * of the value, each by its line in the file. What `nemia frontmatter rewrite` lists rather than guesses: whether the tail was meant
 * is the author's to say. None for a block in the former form, whose rewrite keeps the tail in the value, nor one that does not read.
 * @param block The frontmatter's lines between its two `---`.
 */
export function commentTails(block: string) {
  const read = frontmatterOrNull(block);
  if (read === null) return [];
  const lines = block.split('\n');
  return read.entries.flatMap(({ key, value, line }) => {
    const raw = lines[line - FIRST_LINE]?.trim() ?? '';
    const at = raw.indexOf(':');
    if (typeof value !== 'string' || at < 0 || raw.slice(0, at).trim() !== key) return [];
    const former = raw.slice(at + 1).trim();
    return former !== value && /\s#/.test(former) && former.startsWith(value) ? [line] : [];
  });
}
