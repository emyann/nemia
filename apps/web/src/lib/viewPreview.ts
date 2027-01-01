/**
 * A view drawn before it is saved, the pure half: which drawing stands beside its box (`previewStandOf`, proved by
 * contracts/preview-stand.contract.ts), the schema the api's preview is asked with (`schemaAsked`), and the JSON a person types, read
 * (`jsonRead`).
 */
import { Option, Schema } from 'effect';
import type { StepOutputServed } from 'objects';
import type { PreviewAsked, PreviewStand, PreviewStandOf } from '../../contracts/preview-stand.contract.ts';

export type { PreviewAsked, PreviewStand };

/**
 * What is drawn beside a view's box: the drawing of the text as it is now, the last good one, a wait for the first, or nothing.
 * @param asked Whether the box holds a view, where its dry run and its preview stand, and whether an earlier preview left a drawing.
 */
export const previewStandOf: PreviewStandOf = (asked) => {
  const { written, check, preview, kept } = asked;
  if (!written) return 'none';
  if (check === 'clean' && preview === 'drawn') return 'now';
  const coming = check === 'out' || (check === 'clean' && preview === 'out');
  if (!kept) return coming ? 'first' : 'none';
  return coming ? 'kept' : 'old';
};

/** A JSON object whose keys its author decides. */
export type JsonObject = Readonly<Record<string, unknown>>;

/**
 * Whether a value read of JSON is an object, no list and no null.
 * @param value The value.
 */
export const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A step's output as the preview takes it: its schema with the marker of each shaped field put back. The api serves a marked field
 * expanded, and a link or a commit would then read as plain text.
 * @param output The output a step signs off with, as the api serves it.
 */
export const schemaAsked = (output: Pick<StepOutputServed, 'schema' | 'shapes'>) => {
  const { schema, shapes = {} } = output;
  const { properties } = schema;
  if (!isObject(properties)) return schema satisfies JsonObject as JsonObject;
  const marked = Object.entries(properties).map(([name, field]) => {
    const shape = shapes[name];
    if (shape === undefined) return [name, field] as const;
    const said = isObject(field) ? Object.entries(field).filter(([key]) => key === 'title' || key === 'description') : [];
    return [name, { 'x-shape': shape, ...Object.fromEntries(said) }] as const;
  });
  return { ...schema, properties: Object.fromEntries(marked) } satisfies JsonObject as JsonObject;
};

/** What a JSON text may hold next: the kinds of token that may follow, each with what is then waited for. */
const NEXT = {
  value: { '{': 'keyOrEnd', '[': 'valueOrEnd', text: 'after', word: 'after' },
  valueOrEnd: { '{': 'keyOrEnd', '[': 'valueOrEnd', text: 'after', word: 'after', ']': 'after' },
  key: { text: 'colon' },
  keyOrEnd: { text: 'colon', '}': 'after' },
  colon: { ':': 'value' },
  after: { ',': 'value', '}': 'after', ']': 'after' },
} as const satisfies Record<string, Readonly<Record<string, string>>>;

/** One token of JSON after any space: a mark, a text, or a number or a word. */
const TOKEN =
  /\s*(?:([{}[\],:])|("(?:[^"\\\n\r\t]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*")|((?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)(?![\w.])))/y;

/** What a text may hold next, as `NEXT` names it. */
type Wants = keyof typeof NEXT;

/**
 * Whether a token of `kind` may stand where `wants` is waited for, inside `open` (the mark that closes what it is in): what is waited for
 * after it, or undefined where it may not.
 */
const wantsAfter = (wants: Wants, kind: string, open: string | undefined) => {
  const then = (NEXT[wants] as Readonly<Record<string, Wants | undefined>>)[kind];
  if (kind === '}' || kind === ']') return open === kind ? then : undefined;
  if (kind !== ',') return then;
  return open === '}' ? 'key' : open && then;
};

/** Where a text that is no JSON stops reading as it: the offset of the first thing that may not stand there, the text's end among it. */
const faultAt = (text: string) => {
  const open: string[] = [];
  let wants: Wants = 'value';
  let at = 0;
  for (;;) {
    const start = at + (/^\s*/.exec(text.slice(at))?.[0].length ?? 0);
    TOKEN.lastIndex = at;
    const token = TOKEN.exec(text);
    const kind: string = token?.[1] ?? (token?.[2] === undefined ? 'word' : 'text');
    const then: Wants | '' | undefined = token === null ? undefined : wantsAfter(wants, kind, open.at(-1));
    if (!then) return start;
    if (kind === '{') open.push('}');
    else if (kind === '[') open.push(']');
    else if (kind === '}' || kind === ']') open.pop();
    wants = then;
    at = TOKEN.lastIndex;
  }
};

/** A JSON object as typed: read, or what is wrong with it, where there is a place to name. */
type JsonRead = { readonly value: JsonObject } | { readonly trouble: string };

/**
 * The JSON object a text holds, or what is wrong with it: the line and the column where it stops reading as JSON, or that it holds no
 * object.
 * @param text The text as typed.
 */
export const jsonRead = (text: string) => {
  const read = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isSome(read))
    return (isObject(read.value)
      ? { value: read.value }
      : { trouble: 'Not a JSON object: start it with {.' }) satisfies JsonRead as JsonRead;
  const before = text.slice(0, faultAt(text)).split('\n');
  return { trouble: `Not JSON: line ${before.length}, column ${(before.at(-1)?.length ?? 0) + 1}.` } satisfies JsonRead as JsonRead;
};

/**
 * What a preview refuses, as lines to draw: each led by the place it is about, where its words do not name it already.
 * @param refusals What the preview refused.
 */
export const refusalLinesOf = (refusals: readonly { readonly node: string | null; readonly message: string }[]) =>
  refusals.map(({ node, message }) => ({ about: node === null || message.includes(`\`${node}\``) ? null : node, message }));
