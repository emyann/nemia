/**
 * A command run onto its entry's handler, as the api calls it, for a test of what a verb does to the store: the client (`apps/cli`)
 * parses, words and prints a store verb, and its tests hold those; here a test reads what the handler answers and what it wrote.
 *
 * - `handled(ENTRY, input, …)` runs the entry's handler on the input its Schema types, over the engine, place and store the test names.
 * - `typed(argv, …)` runs a write the table no longer names (`removedVerb`, `test/removed-verbs.ts`) as the handler it stands
 * for, else reads a command line by the entry's own words first (`objects`' spec and `check`, a former name as the name it
 *   became), decodes what it parsed through the entry's `input`, and runs the handler: for a verb whose handler takes what its words
 *   parse. It takes what `main` took (`argv, engine, demand, place, env`), so a story's stage is given it as its `main`
 *   (`staged({ runWith, main: typed, engineOf, env })`). A verb whose input the client shapes before it asks (a file read where it is
 *   typed, a card resolved, a person's yes) is called by `handled` with that input said.
 *
 * - `listedRow(listed, id)` and `stepRow(listing, name)` read a run's listing out of what an `ls` answers (`RunsListed`), and one step's
 *   row out of it: a story asserts what `nemia get runs` reads there, the client's tests the lines it prints of it.
 * - `told(argv, …)` is `main` for a story typed before the move: a verb the client holds on `typed`, any other on `main`.
 * - A `start` through either answers what its handler answered and, as `facts`, what the api words of it (`startedFacts`, `objects`'
 *   `RunStartedFacts`): a test asserts a start's facts there, and the client's tests hold the words it prints of them.
 *
 * Each answers the handler's data and throws its refusal as it is; none starts a daemon nor reads `--help`, and `told` alone prints.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { COMMAND_WORDS } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { cardText } from '../testing.ts';
import { testPlace } from '../place/memory/index.ts';
import { engineOf } from '../src/runtime-client.ts';
import { Invalid, TABLE, parseArgv, renamedIn, runWith, type Command, type Env, type Place } from '../src/runner.ts';
import { placedIn, type Engine } from '../src/cli/flags.ts';
import { main } from '../src/cli/main.ts';
import type { Listing, RunsListed } from '../src/list/list.ts';
import { readFactoriesAt } from '../testing.ts';
import { workedOn } from '../src/factory/factory.ts';
import { removedVerb } from './removed-verbs.ts';
import { START, StartInput, startedFacts, type Started } from '../src/start/commands.verb.ts';
import type { RunStartedFacts } from 'objects';

/** What a handler answers. */
type Data = Readonly<Record<string, unknown>>;

/** What a `start` answers here: what its handler answered, and the facts the api answers of the run (`startedFacts`). */
export type StartedAnswer = Started & { readonly facts: RunStartedFacts };

/** `started`, what a start's handler answered, with the facts the api answers of its run beside it (`startedFacts`). */
export const factsOf = (started: Started) => ({ ...started, facts: startedFacts(started) }) satisfies StartedAnswer;

/**
 * The engine, place and store a call is made over: the store `env` names, and the engine and place the test gives, each a fresh
 * stand-in where it gives none (`testEngine`, `testPlace`), so a test reaches nothing real through this helper (`test/stand-ins.ts`);
 * a boundary test that means the real ones gives them.
 */
export type Over = { readonly e?: Engine; readonly place?: Place; readonly env?: Env };

/** `entry`'s handler run on `input`, over what `over` names: its data, or its refusal thrown. */
export function handled<D extends object, I>(entry: Pick<Command<D, I>, 'handler'>, input: I, over: Over = {}) {
  const env = over.env ?? process.env;
  return runWith(
    over.e ?? engineOf(testEngine().layer),
    placedIn(env, over.place ?? testPlace().place, entry.handler(input)),
  ) satisfies Promise<D>;
}

/** The entry `words` name, the longest whose name they open with, and the words after it; refused where no entry is named. */
function namedIn(words: readonly string[]) {
  const opens = (name: string) => name.split(' ').every((word, i) => words[i] === word);
  const entry = TABLE.filter((c) => opens(c.name)).sort((a, b) => b.name.length - a.name.length)[0];
  if (entry === undefined) throw new Invalid({ message: `${words.join(' ')} names no entry of the command table: name one of TABLE` });
  return { entry, rest: words.slice(entry.name.split(' ').length) } satisfies { entry: (typeof TABLE)[number]; rest: string[] };
}

/**
 * `argv` read by the words of the entry it names and run on its handler (`handled`): refused, `Invalid`, as the entry's spec and `check`
 * refuse it, where it is given too little to act on, and where what it parsed is not what the handler takes. `_demand` is unread: no
 * daemon is started.
 */
export async function typed(argv: readonly string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) {
  const removed = removedVerb(renamedIn(argv).words);
  if (removed !== undefined)
    return handled(removed as unknown as Command, {}, { ...(e && { e }), ...(place && { place }), ...(env && { env }) });
  const { entry, rest } = namedIn(renamedIn(argv).words);
  if (entry.handler === undefined)
    throw new Invalid({ message: `${entry.name} has no handler: it is a runner of the CLI's own, driven through main` });
  const args = parseArgv(entry.spec, rest);
  if (args === undefined)
    throw new Invalid({ message: `nemia ${entry.name} was given too little to act on: nemia ${entry.name} ${entry.usage}` });
  const wrong = entry.check?.(args);
  if (wrong) throw new Invalid({ message: wrong, details: { causes: [{ reason: 'FieldValueInvalid' }] } });
  const decoded = entry.input === undefined ? undefined : Schema.decodeUnknownExit(entry.input)(args);
  if (decoded !== undefined && decoded._tag !== 'Success')
    throw new Invalid({ message: `nemia ${entry.name} was given arguments its handler does not take: nemia ${entry.name} ${entry.usage}` });
  const given = decoded === undefined ? args : (decoded.value as typeof args);
  return handled(entry as Command, given, { ...(e && { e }), ...(place && { place }), ...(env && { env }) });
}

/**
 * What `argv` answers, run as `typed` runs it: a `start` of a card by its card, of a workflow's name by its folder (`foldered`), with its
 * facts beside it (`factsOf`).
 */
async function answered(argv: readonly string[], e?: Engine, demand?: unknown, place?: Place, env?: Env) {
  if (argv[0] !== 'start') return typed(argv, e, demand, place, env);
  const card = cardNamed(argv[1] ?? '', env ?? process.env);
  const over = { ...(e && { e }), ...(place && { place }), ...(env && { env }) };
  const started =
    card === undefined
      ? await typed(foldered(argv, env ?? process.env), e, demand, place, env)
      : await handled(START, { card, at: process.cwd(), ...cardFlags(argv.slice(2)) }, over);
  return factsOf(started as unknown as Started);
}

/**
 * Run `id`'s listing in what an `ls` answered (`RunsListed`): its steps' rows, what waits on a person, its hold and its ending. Fails the
 * test where the answer has no run `id`, or holds it unjudged.
 */
export function listedRow(listed: RunsListed, id: string) {
  const row = listed.runs.find((r) => r.run.id === id);
  if (row === undefined)
    throw new Error(`nemia get runs answered no run ${id}: it answered ${listed.runs.map((r) => r.run.id).join(', ')}`);
  if ('said' in row.listed) throw new Error(`nemia get runs answered run ${id} unjudged: ${row.listed.said}`);
  return row.listed satisfies Listing;
}

/** Step `name`'s row in a run's listing (`listedRow`). Fails the test where it has none. */
export function stepRow(listing: Listing, name: string) {
  const row = listing.steps.find((s) => s.name === name);
  if (row === undefined) throw new Error(`the listing has no step ${name}: it has ${listing.steps.map((s) => s.name).join(', ')}`);
  return row satisfies Listing['steps'][number];
}

/**
 * `argv` as a story typed it at `main` before the client held its verb: a verb the client holds (`objects`' `COMMAND_WORDS`) run as
 * `typed` runs it, its answer answered (a `start`'s with its `facts`, an `ls`'s as its `RunsListed`) and, of a `logs`, its output
 * printed; a verb of this machine on `main`. It takes what `main` takes, so a story's stage is given it as its `main`.
 */
export async function told(argv: string[], e?: Engine, demand?: unknown, place?: Place, env?: Env) {
  const words = renamedIn(argv).words;
  if (removedVerb(words) === undefined && !MOVED.some((name) => name.split(' ').every((word, i) => words[i] === word))) {
    await main(argv, e, demand as Parameters<typeof main>[2], place, env);
    return undefined;
  }
  const data: Data = await answered(argv, e, demand, place, env);
  if (argv[0] === 'logs') for (const line of String(data.output ?? '').split('\n')) console.log(line);
  return data;
}

/** The names of the commands the client holds. */
const MOVED: readonly string[] = COMMAND_WORDS.map((w) => w.name);

/**
 * A `start`'s `--workflows <name>` given as the folder the api finds it in (`apps/api/src/workflows/workflows.ts`, `folderOf`): the
 * `--factory`'s tree's `workflows/<name>`, then the repository's (`--repo`, else the factory's, else where it is typed), else the
 * store's; a path, or a name in none, left as typed. A factory with one repository gives the run its `--repo`, as the api does.
 */
function foldered(argv: readonly string[], env: Env) {
  const at = argv.findIndex((word) => word === '--workflows');
  const name = at < 0 ? undefined : argv[at + 1];
  if (name === undefined || name.includes('/')) return argv satisfies readonly string[];
  const repoAt = argv.indexOf('--repo');
  const factoryAt = argv.indexOf('--factory');
  const factory = factoryAt < 0 ? undefined : readFactoriesAt(env.WF_ROOT ?? '').find((f) => f.name === argv[factoryAt + 1]);
  const filed = factory && 'volumes' in factory ? factory : undefined;
  const worked = filed === undefined ? [] : workedOn(filed);
  const repos = [...(filed?.tree === undefined ? [] : [filed.tree]), ...(repoAt < 0 ? [...worked, '.'] : [argv[repoAt + 1] ?? '.'])];
  const found = [
    ...repos.map((repo) => path.join(path.resolve(repo), 'workflows', name)),
    path.join(env.WF_ROOT ?? '', 'workflows', name),
  ].find((dir) => fs.existsSync(dir));
  const named = found === undefined ? argv : argv.map((word, i) => (i === at + 1 ? found : word));
  const [only, ...more] = worked;
  return (repoAt < 0 && only !== undefined && more.length === 0 ? [...named, '--repo', only] : named) satisfies readonly string[];
}

/** The card of the store's inbox `given` names, by its file or its name, as the client sends a card it names; else none. */
function cardNamed(given: string, env: Env) {
  const inbox = path.join(env.WF_ROOT ?? '', 'inbox');
  const named = !given.includes('/') && cardText(env.WF_ROOT ?? '', given.replace(/\.md$/, '')) !== null;
  const inInbox = named ? given : path.relative(inbox, path.resolve(given));
  return (inInbox.startsWith('..') || path.isAbsolute(inInbox) || inInbox === '' ? undefined : inInbox.replace(/\.md$/, '')) satisfies
    | string
    | undefined;
}

/**
 * The flags of a card's `start`, read by its words: `--brief` its `instead`, a file's text where it names one here, as the client reads
 * it.
 */
function cardFlags(rest: readonly string[]) {
  const { brief: _card, instead, ...flags } = Schema.decodeUnknownSync(StartInput)(parseArgv(START.spec, ['card', ...rest]) ?? {});
  if (instead === undefined) return flags satisfies StartInput;
  return {
    ...flags,
    instead: fs.existsSync(instead) && fs.statSync(instead).isFile() ? fs.readFileSync(instead, 'utf8') : instead,
  } satisfies StartInput;
}
