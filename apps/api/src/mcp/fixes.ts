/**
 * The ways out of a refusal as a coding agent reads them on the port: each fix the `Status` carries (`details.remedies`) as the tools to
 * call with their arguments, then the refused tool called again with the keys that change, everything else as it was sent. A command no
 * tool does is its line, for a person's shell. Pure.
 */
import { Option, Schema } from 'effect';
import { ACT_WORDS, type ActArgument, type ActCall, type Again, type RefusalRemedy, type ServedAct, Status, wordKeysOf } from 'objects';
import type { CalledTool } from './tools.ts';

/** The most characters the ways out take of an answer, so the refusal's own words keep the rest. */
export const FIXES_MOST = 8_000;

/** What a key is given: a value as JSON, one of a few, or what to write there. */
const givenWords = (key: string, argument: ActArgument) => {
  if ('value' in argument) return `${key} ${JSON.stringify(argument.value)}`;
  return 'choice' in argument
    ? `${key} one of ${argument.choice.map((one) => JSON.stringify(one)).join(', ')}`
    : `${key} <${argument.open}>`;
};

/** One key of a tool call left to give, in the words of `givenWords`. */
const fillWords = ({ key, choice, open }: ActCall['fill'][number]) =>
  givenWords(key, choice === undefined ? { open: open ?? key } : { choice: [...choice] });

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

/** `value` short enough to name what is replaced, which whoever made the call holds whole. */
const shortened = (value: string) => (value.length <= 100 ? value : `${value.slice(0, 99)}…`);

/** The refused call made again: the keys to change, and what each takes the place of. */
const againWords = (tool: CalledTool, sent: Readonly<Record<string, unknown>>, { command, args, was }: Again) => {
  const changed = Object.entries(args)
    .filter(([, argument]) => !isSent(argument, sent))
    .map(([key, argument]) => {
      const replaced = was?.[key];
      const words = givenWords(toolKeys(tool, command, key).join(' or '), argument);
      return replaced === undefined ? words : `${words} in place of ${JSON.stringify(shortened(replaced))}`;
    });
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

/** The ways out `status` carries, none where it carries none. */
const remediesIn = (status: unknown) => Option.getOrUndefined(Schema.decodeUnknownOption(Status)(status))?.details?.remedies ?? [];

/**
 * The ways out of a refused call, a line each after the refusal's words, the recommended one first, those past `FIXES_MOST` characters
 * left out; empty where the refusal has none.
 * @param tool The tool refused.
 * @param sent The arguments it was sent with.
 * @param status The `Status` the api answered, where it did.
 */
export const fixesText = (
  tool: CalledTool,
  sent: Readonly<Record<string, unknown>>,
  status: Readonly<Record<string, unknown>> | undefined,
) => {
  let text = '';
  for (const [at, remedy] of remediesIn(status).entries()) {
    const line = `\n- ${remedy.name}${at === 0 ? ' (recommended)' : ''}: ${remedyWords(tool, sent, remedy)}`;
    if (text.length + line.length > FIXES_MOST) break;
    text += line;
  }
  return text;
};
