/**
 * The two shapes of an entry of the command table: a command whole, which a handler serves on either side (`Command`), and one the CLI
 * serves alone and runs itself, with no handler (`Ran`); and what the entries share, defined in their features' folders: their check
 * (`checked`), and the flags that select runs and show their labels (`-l <selector>`, `--show-labels`, `-L <key>`).
 */
import { Effect, type Schema } from 'effect';
import type { PlaceService } from '../place/place.store.ts';
import type { EngineService } from '../runtime-client.ts';
import type { StoreRoot } from '../config/root.store.ts';
import type { StoreConfig } from '../config/config.store.ts';
import { Invalid, type Refusal } from '../refusal/refusal.ts';
import type { InformerMemo } from '../rest/informer.verb.ts';
import type { ChangedMemo } from '../changed-file/changed-lists.verb.ts';
import type { FetchMemo } from '../repository/fetched.store.ts';
import type { PauseRuns } from '../pause/pause.ts';
import type { SeriesMemo } from '../series/series.ts';
import type { Args, CommandSpec } from './command.ts';
import { parseSelectors, selectorsRefusal, type Selectors } from '../watch/selector.ts';

/**
 * What a caller that lives long keeps between its calls of the table's handlers: the
 * informer of each run's judgement (`runs`), the series' days read (`series`), and `records`, a memo per read that wants a little of
 * every run (`keptRecords`), each keyed by the run's stamp alone; and when each repository's base branch was last fetched (`fetches`),
 * and the pictures the runs read last changed (`changed`).
 */
export type Kept = {
  readonly series?: SeriesMemo;
  readonly runs?: InformerMemo;
  readonly records?: KeptRecords;
  readonly fetches?: FetchMemo;
  readonly changed?: ChangedMemo;
};

/**
 * A memo of a projection of every run's record, one per read that polls (`keptRecords`): the pause's current tasks. A read handed none
 * reads every record, as the command line does.
 */
type KeptRecords = {
  readonly pause?: PauseRuns;
};

/**
 * What an entry's handler takes: where it is the CLI's parsed `Args` themselves, an entry may say nothing of it (`input` left out); where
 * it is a shape of its own (`I`), the entry carries `input`, the effect Schema of exactly the keys its handler takes, which the CLI decodes
 * its parsed `Args` through before it calls the handler, and the api calls the handler with the keys typed: a key renamed or reshaped is a
 * type error at the api's call, never a request that fails. An entry read as the table's (`Command` with `Args`) may carry any `input`, so
 * a typed entry joins the table as it is.
 */
type InputOf<I> = [Args] extends [I] ? { readonly input?: Schema.Decoder<unknown> } : { readonly input: Schema.Decoder<I> };

/**
 * A command whole: its spec, `input`, the keys its handler takes where they are its own (`InputOf`), `handler`, which is the Effect of
 * calling one package verb with the arguments, answering data — never printed lines — and requiring the engine as a service
 * (`EngineService`), run by a caller with `runWith`, and `print`, the lines this CLI prints of that data: a command the client holds is
 * a `Served`, with none. The api answers the data in the
 * shape its endpoint's success Schema says. A handler
 * reads its settings (`WF_MAX_RUNS`) from `env`, and a person's own files from the store `home`: the process's own at the command line, the
 * app's on the api; and what a caller that lives long keeps between its calls from `kept` — the api's memos of the stats and of the runs at
 * rest — which the command line, calling once, hands none of. `note` is what the CLI says of the data
 * on stderr, beside what it prints.
 */
export type Command<D extends object = Readonly<Record<string, unknown>>, I = Args> = Served<D, I> & {
  print(data: D, args: I): readonly string[];
  note?(data: D, args: I): readonly string[];
};

/**
 * A command the client holds (`objects`' `COMMAND_WORDS`), as the table keeps it: its words spread, `input` and `handler`, which the api
 * calls, and no `print`: the client (`apps/cli`) parses, words and prints it, from what the api answers.
 */
export type Served<D extends object = Readonly<Record<string, unknown>>, I = Args> = CommandSpec & Handled<D, I>;

/**
 * What an api endpoint calls by its exported name where no command of the table says the words: `input`, the keys its handler takes
 * (`InputOf`), and `handler`, which answers data. A write or a read the general verbs reach (`get`, `apply`, `delete`, `label`, `copy`)
 * is one of these, never an entry of the table.
 */
export type Handled<D extends object = Readonly<Record<string, unknown>>, I = Args> = InputOf<I> & {
  handler(args: I, kept?: Kept): Effect.Effect<D, Refusal, EngineService | PlaceService | StoreRoot | StoreConfig>;
};

/**
 * A command the CLI serves alone and runs itself, by its runner (`RUNS` in `cli/main.ts`): its spec, and no handler. A runner may run a
 * `Command` too, where the CLI's form spans more than the one call its handler makes: many runs, a person's yes.
 */
export type Ran = CommandSpec & { readonly only: { readonly side: 'cli'; readonly why: string }; readonly handler?: undefined };

/**
 * A typed entry (`Command<D, I>`) as the table holds it, beside the entries that take the CLI's `Args`: its input erased, as the table's
 * callers never hand it what it does not take — the CLI decodes its parsed `Args` through the entry's `input` first (`inputOf`), and the
 * api calls the typed entry itself, by its exported name.
 * @param command The typed entry.
 */
export function tableEntry<D extends object, I>(command: Command<D, I>): Command;
/**
 * A served typed entry (`Served<D, I>`) as the table holds it, its input erased (`tableEntry`).
 * @param command The served typed entry.
 */
export function tableEntry<D extends object, I>(command: Served<D, I>): Served;
/**
 * A typed entry as the table holds it, its input erased: the one body of both forms of `tableEntry`.
 * @param command The typed entry.
 */
export function tableEntry<D extends object, I>(command: Served<D, I>) {
  return command as unknown as Served;
}

/**
 * A typed entry's own check of what it was handed: the refusal its spec's `check` words, said before anything is read — nothing where
 * `wrong` is none, else `Invalid` in its words. The CLI runs the `check` on what it parsed first; the api hands the entry's `input`
 * straight to its handler, which runs the same words through this, so a request is refused as the command line is.
 * @param wrong What the spec's `check` said was wrong, or null or undefined where nothing was.
 * @param field The flag or key it is about, where the caller knows it.
 */
export const checked = (wrong: string | null | undefined, field?: string) =>
  wrong
    ? Effect.fail(
        new Invalid({ message: wrong, details: { causes: [{ reason: 'FieldValueInvalid', ...(field === undefined ? {} : { field }) }] } }),
      )
    : Effect.void;

/**
 * The selectors an entry of the table is given under `selector`, in the order given — `-l` at the command line, each given again for
 * another, and the api's `?selector=`, one or many — none where unset: a list's read takes the runs whose labels one of them takes.
 * @param args The arguments the entry was given, parsed by the command line or sent to the api.
 */
const selectorTexts = (args: Args) => {
  const value = args['selector'];
  return (typeof value === 'string' ? [value] : Array.isArray(value) ? value : []) satisfies readonly string[] as readonly string[];
};

/**
 * Why the selectors under `selector` are refused, or null where each is one: an entry's `check`.
 * @param args The arguments the entry was given, parsed by the command line or sent to the api.
 */
const selectorCheck = (args: Args) => selectorsRefusal(selectorTexts(args)) ?? null;

/**
 * The selectors under `selector`, parsed (`parseSelectors`); refused as `Invalid` (exit 2, 422 on the api) where one is no selector, in
 * the grammar's own words (`selectorsRefusal`), which end on the form it takes. None where none was given.
 * @param args The arguments the entry was given, parsed by the command line or sent to the api.
 */
export const selectorsIn = (args: Args) => {
  const refusal = selectorCheck(args);
  return Effect.map(checked(refusal, 'query.selector'), () => parseSelectors(selectorTexts(args))) satisfies Effect.Effect<
    Selectors,
    Invalid
  >;
};
