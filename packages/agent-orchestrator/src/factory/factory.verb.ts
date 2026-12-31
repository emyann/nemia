/**
 * `nemia factory <verb>`, each of its forms an entry of the command table, its words `objects`' (`FACTORY_WORDS`), which the client
 * (`apps/cli`)
 * parses, words and prints: a factory filed, which the api serves as the Factory's `create`; and its rules and instruction
 * (words.verb.ts), which the api serves.
 * Beside them the handlers the api calls where no command's words say them (`Handled`): a factory written whole (`FACTORY_PUT`, the
 * Factory's `put`), removed (`FACTORY_RM`), and hired into and fired from (a Hire's writes,
 * `/api/namespaces/:namespace/hires/<workflow>.<step>`).
 * Their handlers answer data, which the api encodes.
 */
import { Effect, Schema } from 'effect';
import { DRY_RUN_ALL, FACTORY_ADD_WORDS, HireWrite } from 'objects';
import { tried } from '../runtime-client.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import type { Args } from '../command/command.ts';
import { tableEntry, type Handled, type Served } from '../command/entry.verb.ts';
import { unhiredFireRefusal, workedOn, type Factory, type FactoryTemplate, type Volume } from './factory.ts';
import { filedFromTemplate, type AddPlanned } from './applied/applied.verb.ts';
import { clonesOf, FactoryDoor, refuseName, volumesGiven, wiringPart } from './door/factories.store.ts';
import { cloned } from './clones/clones.verb.ts';
import { volumesTrusted, writableRooted } from './volume/volume.verb.ts';
import { ownAgentRefusal } from './wiring/own-agent.store.ts';
import { FactoryName } from './factory.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { skillListsWritten } from '../skills/skill-list.verb.ts';
import { leftSecretsCleared } from '../secret/object.verb.ts';
import { SecretDoor } from '../secret/secret.store.ts';
import { wire } from './wiring/wire.verb.ts';
import { objectServersJudged } from '../workflows/named-servers.verb.ts';
import { removeInstructionFolder } from './instruction.store.ts';
import { nemiaWrites } from '../audit/ledger.store.ts';
import { FACTORY_WORDS } from './words.verb.ts';
import { TEMPLATED_FACTORY_VERBS } from '../adopt/templated.verb.ts';
import type { PlaceTrust } from '../trust/trust.ts';
import { FACTORY_TRUST } from '../trust/trust.verb.ts';
import { BUILTIN_WORKFLOW_NAMES } from '../folder/folder.store.ts';

/**
 * A factory's own MCP servers, kept beside it as its row of the `servers` table, not in its own: one entry per server, with the
 * server's wire facts and the facts of the OAuth client it signs in through, and never a secret. An agent's `mcp:` line resolves a name
 * against that record and the library servers added, and the record's servers are handed to a step's session inline, byte for byte as
 * `mcpServerOf` spells them, so the sign-in the harness filed is found. `nemia get mcpservers -n <factory>` lists them with the state the
 * harness reports; `server add` records a remote one and `server rm` takes one off (`servers/servers.verb.ts`).
 */

/** The text under `key`: what the spec read there. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : '');

/**
 * What `nemia factory add` filed: the factory, its volumes, its file and what was asked of each place's trust; where it was made from a
 * template, the template, where it is read and the tree it runs from.
 */
type Filed = {
  name: string;
  volumes: readonly Volume[];
  file: string;
  trusts: readonly PlaceTrust[];
  template?: FactoryTemplate;
  place?: string;
  tree?: string;
};

/**
 * `nemia factory add`: one factory filed, with its volumes, none or several (`volumesGiven`), each URL cloned and each writable one a git
 * repository (`writableRooted`), and where; then, unless `--no-trust`, each writable one trusted for the harnesses that keep a trust
 * (`volumesTrusted`), and what was done of it. A factory that works on no repository keeps its instruction in the store, so a volume
 * given it later does not move where it is read. With `--template` it is made from that template (`filedFromTemplate`), its settings
 * given with `--set`, which a factory filed by hand has none of (`Invalid`).
 */
export const FACTORY_ADD: Served<Filed | AddPlanned> = {
  ...FACTORY_ADD_WORDS,
  handler: (args) =>
    Effect.gen(function* () {
      const name = textOf(args, 'name');
      const template = args.template;
      if (typeof template === 'string') return yield* filedFromTemplate(args, template);
      if (args.dryRun === DRY_RUN_ALL || args.plan !== undefined)
        return yield* Effect.fail(
          new Invalid({
            message: `nemia factory add takes --dry-run and --plan for a template: nemia factory add ${name} --template <name|folder|archive|name@catalog> --dry-run. Nothing was filed.`,
            details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'template' }] },
          }),
        );
      if (Array.isArray(args.sets) && args.sets.length > 0)
        return yield* Effect.fail(
          new Invalid({
            message: `nemia factory add takes --set for the settings of a template: nemia factory add ${name} --template <name|folder|archive> --set <key>=<value>. Nothing was filed.`,
            details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.settings' }] },
          }),
        );
      const given = Array.isArray(args.volumes) ? args.volumes : [];
      const home = yield* StoreRoot;
      const volumes = yield* tried(() => {
        refuseName(name, 'add');
        return volumesGiven(home, name, given, process.cwd());
      });
      yield* cloned(clonesOf(volumes), name);
      yield* writableRooted(volumes, 'Nothing was filed.');
      const stored = workedOn({ volumes }).length ? {} : { instruction: { store: true as const } };
      const factory: Factory = { name, volumes, workflows: [...BUILTIN_WORKFLOW_NAMES], hires: {}, schedules: {}, ...stored };
      const file = yield* Effect.gen(function* () {
        const door = yield* FactoryDoor;
        yield* leftSecretsCleared(name);
        return yield* door.factories.create(factory);
      });
      yield* skillListsWritten(home, name);
      const trusts = yield* volumesTrusted(volumes, args.noTrust === true, name);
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
      yield* objectServersJudged(named, { kind: 'Hire', metadata: { name: step.replace('/', '.') }, spec: { agent } });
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
      if (fired === undefined)
        return yield* Effect.fail(
          new NotFound({ message: unhiredFireRefusal(factory, step, was.hires), details: wiringPart(factory, { verb: 'fire', step }) }),
        );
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
      yield* (yield* SecretDoor).secrets.removeAll(name);
      const removed = nemiaWrites(
        home,
        name,
        tried(() => removeInstructionFolder(home, name)),
      );
      return { file, instruction: yield* removed };
    }),
};

/** `nemia factory <verb>`'s entries, in the order `nemia`'s help lists them. */
export const FACTORIES: readonly Served[] = [
  tableEntry(FACTORY_ADD),
  ...TEMPLATED_FACTORY_VERBS,
  tableEntry(FACTORY_WORDS),
  tableEntry(FACTORY_TRUST),
];
