/**
 * The ways out of a refusal as a coding agent reads them on the port: what each cause suggests writing in the file sent, then each fix the
 * `Status` carries (`details.remedies`) as the tools to call with their arguments, then the refused tool called again with the keys that
 * change, everything else as it was sent. A command no tool does is its line, for a person's shell. Pure.
 */
import { Option, Schema } from 'effect';
import {
  ACT_WORDS,
  type ActArgument,
  type ActCall,
  type ActValue,
  type Again,
  type RefusalRemedy,
  type ServedAct,
  type StatusCause,
  Status,
  suggestionLine,
  wordKeysOf,
} from 'objects';
import type { CalledTool } from './tools.ts';

/** The most characters the ways out take of an answer, so the refusal's own words keep the rest. */
export const FIXES_MOST = 8_000;

/** What a key is given: a value as JSON, one of a few, or what to write there, after what is written ahead of it. */
const givenWords = (key: string, argument: ActArgument) => {
  if ('value' in argument) return `${key} ${JSON.stringify(argument.value)}`;
  return 'choice' in argument
    ? `${key} one of ${argument.choice.map((one) => JSON.stringify(argument.before === undefined ? one : `${argument.before}${one}`)).join(', ')}`
    : `${key} ${argument.before ?? ''}<${argument.open}>`;
};

/** One key of a tool call left to give, in the words of `givenWords`. */
const fillWords = ({ key, choice, open, before }: ActCall['fill'][number]) =>
  givenWords(key, {
    ...(choice === undefined ? { open: open ?? key } : { choice: [...choice] }),
    ...(before === undefined ? {} : { before }),
  });

/** The fields the objects of a schema hold, those of each of its alternatives, or of a list's items; none where it takes no object. */
const FieldsOf = Schema.Struct({
  properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  anyOf: Schema.optionalKey(Schema.Array(Schema.Struct({ properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)) }))),
});

/** Whether `tool` takes under `key` a package as an object that says its name or its path. */
const takesGiven = (tool: CalledTool, key: string) => {
  const schema = tool.inputSchema.properties[key];
  const held = Option.getOrUndefined(Schema.decodeUnknownOption(FieldsOf)(schema?.items ?? schema));
  const fields = [held?.properties, ...(held?.anyOf ?? []).map((one) => one.properties)].flatMap((one) => Object.keys(one ?? {}));
  return fields.includes('name') && fields.includes('path');
};

/** A package's source as the object a tool takes: a whole path of the api's machine by its path, any other by its name. */
const givenAs = (source: ActValue) => (typeof source === 'string' && source.startsWith('/') ? { path: source } : { name: source });

/** The list of objects a key takes, by the fields each owes; nothing of a key that takes anything else. */
const ListOf = Schema.Struct({
  items: Schema.Struct({ properties: Schema.Record(Schema.String, Schema.Unknown), required: Schema.NonEmptyArray(Schema.String) }),
});

/** An open argument of `key` as the list of objects `tool` takes there, each field an object owes named; undefined where it takes none. */
const listWords = (tool: CalledTool, key: string) => {
  const list = Option.getOrUndefined(Schema.decodeUnknownOption(ListOf)(tool.inputSchema.properties[key]));
  return list && `${key} [{${list.items.required.map((field) => `"${field}": <${field}>`).join(', ')}}, …]`;
};

/** What `key` of `tool` is given, in the words of `givenWords`, each word the object it takes there where it takes one. */
const keyWords = (tool: CalledTool, key: string, argument: ActArgument) => {
  if (!takesGiven(tool, key)) return ('open' in argument ? listWords(tool, key) : undefined) ?? givenWords(key, argument);
  if ('open' in argument) return `${key} {"name": <${argument.open}>}`;
  if ('choice' in argument) return `${key} one of ${argument.choice.map((one) => JSON.stringify(givenAs(one))).join(', ')}`;
  const { value } = argument;
  return `${key} ${JSON.stringify(Array.isArray(value) ? value.map(givenAs) : givenAs(value))}`;
};

/** An act as the tool that does it, with its arguments and those to give; its command line where no tool does. */
const actWords = ({ call, line }: ServedAct) => {
  if (call === null) return `have a person run ${line}`;
  const fill = call.fill.length === 0 ? '' : `, giving ${call.fill.map(fillWords).join(' and ')}`;
  return `call ${call.tool} with ${JSON.stringify(call.arguments)}${fill}`;
};

/** The keys of `tool` that give the argument `key` of `command`; the key itself where the command's words name none the tool takes. */
const toolKeys = (tool: CalledTool, command: string, key: string) => {
  const spec = ACT_WORDS.find(({ name }) => name === command)?.spec;
  const word = [...(spec?.positionals ?? []), ...(spec?.flags ?? [])].find((one) => one.key === key);
  const taken = (word === undefined ? [] : wordKeysOf(word)).filter((one) => one in tool.inputSchema.properties);
  return taken.length === 0 ? [key] : taken;
};

/** Whether a call sent with `sent` gave `argument` already, as the name of the card a start is of. */
const isSent = (argument: ActArgument, sent: Readonly<Record<string, unknown>>) =>
  'value' in argument && Object.values(sent).some((one) => JSON.stringify(one) === JSON.stringify(argument.value));

/** What changes, by the keys of the tool that give it: lists that several words of the command give under one key are one list there. */
const byToolKey = (tool: CalledTool, { command, args, was }: Again) => {
  const held = new Map<string, { readonly argument: ActArgument; readonly replaced: string | undefined }>();
  for (const [key, argument] of Object.entries(args)) {
    const at = toolKeys(tool, command, key).join(' or ');
    const before = held.get(at)?.argument;
    const lists = before !== undefined && 'value' in before && 'value' in argument ? [before.value, argument.value].flat() : undefined;
    const several = lists?.filter((one) => typeof one === 'string');
    held.set(at, { argument: several === undefined ? argument : { value: several }, replaced: was?.[key] });
  }
  return [...held];
};

/** `value` short enough to name what is replaced, which whoever made the call holds whole. */
const shortened = (value: string) => (value.length <= 100 ? value : `${value.slice(0, 99)}…`);

/** The items `sent` gave of `key`; none where it gave no list there. */
const itemsSent = (sent: Readonly<Record<string, unknown>>, key: string) => {
  const given: unknown = sent[key];
  const items: readonly unknown[] = Array.isArray(given) ? given : [];
  return items;
};

/** What `key` is given again: a list the call sent is said whole, with what a fix adds; what is left to give is said to be added to it. */
const changedWords = (tool: CalledTool, items: readonly unknown[], key: string, argument: ActArgument, replaced: string | undefined) => {
  const words = keyWords(tool, key, argument);
  if (replaced !== undefined) return `${words} in place of ${JSON.stringify(shortened(replaced))}`;
  if (items.length === 0) return words;
  if (!('value' in argument)) return `${words} added to those sent`;
  const added = [argument.value].flat().map((one) => (takesGiven(tool, key) ? givenAs(one) : one));
  const held = new Set(items.map((one) => JSON.stringify(one)));
  return `${key} ${JSON.stringify([...items, ...added.filter((one) => !held.has(JSON.stringify(one)))])}`;
};

/** The refused call made again: the keys to change, and what each takes the place of. */
const againWords = (tool: CalledTool, sent: Readonly<Record<string, unknown>>, again: Again) => {
  const changed = byToolKey(tool, again)
    .filter(([, { argument }]) => !isSent(argument, sent))
    .map(([key, { argument, replaced }]) => changedWords(tool, itemsSent(sent, key), key, argument, replaced));
  return changed.length === 0
    ? `call ${tool.name} again as it was`
    : `call ${tool.name} again with ${changed.join(' and ')}, everything else as it was`;
};

/** One way out, on one line. */
const remedyWords = (tool: CalledTool, sent: Readonly<Record<string, unknown>>, remedy: RefusalRemedy) => {
  if ('hint' in remedy) return [remedy.hint, remedy.link].filter((part) => part !== undefined).join(' ');
  const again = remedy.again === undefined ? [] : [againWords(tool, sent, remedy.again)];
  return [...remedy.acts.map(actWords), ...again].join(', then ');
};

/** What `status` says of what it refused; undefined where it is no Status, or says none. */
const detailsIn = (status: unknown) => Option.getOrUndefined(Schema.decodeUnknownOption(Status)(status))?.details;

/** What a cause suggests, after the key it is about; none where it suggests nothing. */
const suggestedWords = (cause: StatusCause) => {
  const suggested = suggestionLine(cause);
  return suggested === undefined ? [] : [[cause.field, suggested].filter((part) => part !== undefined).join(', ')];
};

/**
 * The ways out of a refused call, a line each after the refusal's words: what each cause suggests, then the remedies, the recommended one
 * first, those past `FIXES_MOST` characters left out; empty where the refusal has none.
 * @param tool The tool refused.
 * @param sent The arguments it was sent with.
 * @param status The `Status` the api answered, where it did.
 */
export const fixesText = (
  tool: CalledTool,
  sent: Readonly<Record<string, unknown>>,
  status: Readonly<Record<string, unknown>> | undefined,
) => {
  const details = detailsIn(status);
  const ways = [
    ...(details?.causes ?? []).flatMap(suggestedWords),
    ...(details?.remedies ?? []).map(
      (remedy, at) => `${remedy.name}${at === 0 ? ' (recommended)' : ''}: ${remedyWords(tool, sent, remedy)}`,
    ),
  ];
  let text = '';
  for (const way of ways) {
    const line = `\n- ${way}`;
    if (text.length + line.length > FIXES_MOST) break;
    text += line;
  }
  return text;
};
