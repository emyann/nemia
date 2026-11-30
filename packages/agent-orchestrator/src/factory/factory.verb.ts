/**
 * `nemia factory`, each of its forms an entry of the command table, its words `objects`' (`FACTORY_WORDS`), which the client (`apps/cli`)
 * parses, words and prints: the store's factories listed — bare, which the api serves as the Factory's list of `objects`, and `ls` —
 * then filed, which the api serves as the Factory's `create`; and its instruction's two verbs (instruction.verb.ts), which the api serves.
 * Beside them the handlers the api calls where no command's words say them (`Handled`): a factory written whole (`FACTORY_PUT`, the
 * Factory's `put`), removed (`FACTORY_RM`), and hired into and fired from (a Hire's writes,
 * `/api/namespaces/:namespace/hires/<workflow>.<step>`).
 * Their handlers answer data, which the api encodes.
 */
import { setting } from '../config/config.store.ts';
import { Effect, Schema } from 'effect';
import { FACTORY_ADD_WORDS, FACTORY_LIST_WORDS, FACTORY_LS_WORDS, HireWrite } from 'objects';
import { tried } from '../runtime-client.ts';
import { Missing } from '../refusal/refusal.ts';
import type { Args } from '../command/command.ts';
import { tableEntry, type Handled, type Served } from '../command/entry.verb.ts';
import { unhiredFireRefusal, workedOn, type Factory, type FactoryListing, type Volume } from './factory.ts';
import { clonesOf, factoriesDirAt, FactoryDoor, refuseName, volumesGiven } from './door/factories.store.ts';
import { cloned } from './clones/clones.verb.ts';
import { volumesTrusted, writableRooted } from './volume/volume.verb.ts';
import { ownAgentRefusal } from './wiring/own-agent.store.ts';
import { FactoryName } from './factory.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { wire } from './wiring/wire.verb.ts';
import { removeInstructionFolder } from './instruction.store.ts';
import { FACTORY_INSTRUCT, FACTORY_INSTRUCTION } from './instruction.verb.ts';
import { FACTORY_RULES } from './rules/rules.verb.ts';
import { TEMPLATED_FACTORY_VERBS } from '../adopt/templated.verb.ts';
import { scheduleRun, schedulesListed, type ScheduleRuns } from './schedule/listed.store.ts';
import type { ScheduleListed } from './schedule/schedule.ts';
import { keptRuns } from '../runs/runs.store.ts';
import type { PlaceTrust, Untrusted } from '../trust/trust.ts';
import { FACTORY_TRUST, untrustedPlaces } from '../trust/trust.verb.ts';

/**
 * A factory's own MCP servers, kept beside it as the record `/registry/servers/<name>`, not in its own: one entry per server, with the
 * server's wire facts and the facts of the OAuth client it signs in through, and never a secret. An agent's `mcp:` line resolves a name
 * against that record before the checkout's `.mcp.json`, and the record's servers are handed to a step's session inline, byte for byte as
 * `mcpServerOf` spells them, so the sign-in the harness filed is found. `nemia get mcpservers -n <factory>` lists them with the state the
 * harness reports; `server add` records a remote one and `server rm` takes one off (`servers/servers.verb.ts`).
 */

/** The text under `key`: what the spec read there. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : '');

/**
 * The listing every factory shares: those of the store, as the door lists them, their schedules as `schedulesListed` does, and
 * their places a harness does not trust now, as `untrustedPlaces` reads them.
 */
type Listed = { factories: FactoryListing[]; schedules: ScheduleListed[]; untrusted: Untrusted[]; dir: string };

/**
 * The store's factories, their schedules with the runs they started, and their places not trusted, each read now. A schedule reads of a
 * run only which fire started it and when (`scheduleRun`), so the records are read through `memo` where a caller that polls hands one
 * (`keptRuns`): a warm read of the board's factories reads no finished run's record. With none — the command line's — every record is
 * read, and the answer is the same.
 */
const listedNow = Effect.fn('listedNow')(function* (memo?: ScheduleRuns) {
  const home = yield* StoreRoot;
  const factories = [...(yield* (yield* FactoryDoor).factories.listed())];
  const verify = yield* setting('verifyRest');
  const schedules = yield* Effect.flatMap(keptRuns(memo, scheduleRun, verify), (runs) => schedulesListed(home, runs));
  return { factories, schedules, untrusted: yield* untrustedPlaces(factories), dir: factoriesDirAt(yield* StoreRoot) } satisfies Listed;
});

/** `nemia factory`: the default factory, then each in the store. */
export const FACTORY: Served<Listed> = {
  ...FACTORY_LIST_WORDS,
  handler: (_args, kept) => listedNow(kept?.records?.factories),
};

/** `nemia factory ls`: the same listing, by its name. */
const FACTORY_LS: Served<Listed> = {
  ...FACTORY_LS_WORDS,
  handler: (_args, kept) => listedNow(kept?.records?.factories),
};

/**
 * `nemia factory add`: one factory filed, with its volumes, none or several (`volumesGiven`), each URL cloned and each writable one a git
 * repository (`writableRooted`), and where; then, unless `--no-trust`, each writable one trusted for the harnesses that keep a trust
 * (`volumesTrusted`), and what was done of it. A factory that works on no repository keeps its instruction in the store, so a volume
 * given it later does not move where it is read.
 */
export const FACTORY_ADD: Served<{ name: string; volumes: readonly Volume[]; file: string; trusts: readonly PlaceTrust[] }> = {
  ...FACTORY_ADD_WORDS,
  handler: (args) =>
    Effect.gen(function* () {
      const name = textOf(args, 'name');
      const given = Array.isArray(args.volumes) ? args.volumes : [];
      const home = yield* StoreRoot;
      const volumes = yield* tried(() => {
        refuseName(name, 'add');
        return volumesGiven(home, name, given, process.cwd());
      });
      yield* cloned(clonesOf(volumes));
      yield* writableRooted(volumes, 'Nothing was filed.');
      const stored = workedOn({ volumes }).length ? {} : { instruction: { store: true as const } };
      const factory: Factory = { name, volumes, workflows: [], hires: {}, schedules: {}, ...stored };
      const file = yield* Effect.gen(function* () {
        const door = yield* FactoryDoor;
        return yield* door.factories.create(factory);
      });
      const trusts = yield* volumesTrusted(volumes, args.noTrust === true);
      return { name: factory.name, volumes: factory.volumes, file, trusts };
    }),
};

/**
 * What `nemia apply -f hire.yaml -n <factory>` takes: the factory, the agent (the Hire's write, `objects`' `HireWrite`), and
 * the step it is hired into.
 */
export const HireInput = Schema.Struct({ ...HireWrite.fields, factory: Schema.String, step: Schema.String });
export type HireInput = typeof HireInput.Type;

/** What `nemia delete hires/<workflow>.<step> -n <factory>` takes: the factory, and the step whose hire is taken back. */
export const FireInput = Schema.Struct({ factory: Schema.String, step: Schema.String });
export type FireInput = typeof FireInput.Type;

/** `nemia apply -f hire.yaml -n <factory>`: one agent hired into one step, and the agent it replaced, if any. */
export const FACTORY_HIRE: Handled<{ file: string; replaced: string | null }, HireInput> = {
  input: HireInput,
  handler: ({ factory: named, agent, step }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const { was, file } = yield* wire(named, { verb: 'hire', step, agent }, (factory) => ownAgentRefusal(root, factory, step));
      const replaced = was.hires[step];
      return { file, replaced: replaced !== undefined && replaced !== agent ? replaced : null };
    }),
};

/** `nemia delete hires/<workflow>.<step> -n <factory>`: one step's hire taken back. */
export const FACTORY_FIRE: Handled<{ file: string; fired: string }, FireInput> = {
  input: FireInput,
  handler: ({ factory, step }) =>
    Effect.gen(function* () {
      const { was, file } = yield* wire(factory, { verb: 'fire', step });
      const fired = was.hires[step];
      if (fired === undefined) return yield* Effect.fail(new Missing({ message: unhiredFireRefusal(factory, step, was.hires) }));
      return { file, fired };
    }),
};

/** What `nemia delete factories/<name>` takes: the factory, by its name. */
export const FactoryRmInput = Schema.Struct({ factory: Schema.String });
export type FactoryRmInput = typeof FactoryRmInput.Type;

/**
 * `nemia delete factories/<name>`: one factory's file removed, then the instruction the store keeps for it, its folder whole
 * (`instruction`, null for
 * none). Refused as `removeFactory` refuses, before the folder is touched.
 */
export const FACTORY_RM: Handled<{ file: string; instruction: string | null }, FactoryRmInput> = {
  input: FactoryRmInput,
  handler: ({ factory: name }) =>
    Effect.gen(function* () {
      const home = yield* StoreRoot;
      yield* tried(() => refuseName(name, 'rm'));
      const door = yield* FactoryDoor;
      const file = yield* door.factories.remove(FactoryName.read(name));
      return { file, instruction: yield* tried(() => removeInstructionFolder(home, name)) };
    }),
};

/** `nemia factory`'s entries, in the order `nemia`'s help lists them. */
export const FACTORIES: readonly Served[] = [
  tableEntry(FACTORY),
  tableEntry(FACTORY_LS),
  tableEntry(FACTORY_ADD),
  ...TEMPLATED_FACTORY_VERBS,
  tableEntry(FACTORY_RULES),
  tableEntry(FACTORY_INSTRUCTION),
  tableEntry(FACTORY_INSTRUCT),
  tableEntry(FACTORY_TRUST),
];
