/**
 * A volume written or taken off (`nemia apply`, `nemia delete` of a Volume): a folder of the person's machine, or a git URL
 * cloned under the store, given to
 * a factory as a volume, marked `:ro` or `:rw`, and taken back. A writable one is a git repository the factory works on, trusted as it is
 * added unless `noTrust`; a read-only one is mounted for every local step of its runs. Written into the factory's own file through the
 * Factory door, whether or not it is made from a template: a volume is the person's, never the template's. A second write of one sets its
 * switches, by its stored name, without giving it again.
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { DRY_RUN_ALL } from 'objects';
import type { Args } from '../../command/command.ts';
import { type Handled } from '../../command/entry.verb.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { clonesOf, FactoryDoor, filedFactory, refuseName } from '../door/factories.store.ts';
import { tried } from '../../runtime-client.ts';
import { Conflict, Invalid, NotFound } from '../../refusal/refusal.ts';
import { isDirectory } from '../../record/record.store.ts';
import { factoryVolumes, folderName, volumeEntry, workedOn, type Factory, type Volume } from '../factory.ts';
import { originSetsAt } from '../applied/declared.verb.ts';
import { settingsInstruct } from '../settings/judged.verb.ts';
import { dependencyPathsRefusal, factoryVolumesNamed, volumeOf, volumeRefusal, volumeSwitched, withVolume } from './volume.ts';
import { cloned } from '../clones/clones.verb.ts';
import { PlaceService } from '../../place/place.store.ts';
import { rootOf } from '../../trust/untrusted.verb.ts';
import { trustPlaces } from '../../trust/trust.verb.ts';
import { keptJudged } from '../../role/kept.verb.ts';
import { harnessFolderFor } from '../harness-folder/harness-folder.ts';
import { EngineService } from '../../runtime-client.ts';
import { howOf } from '../../summary/how.verb.ts';
import { runsWorkingOn } from '../../summary/summary.verb.ts';
import type { Kept } from '../../command/entry.verb.ts';
import type { PlaceTrust } from '../../trust/trust.ts';

/** The text under `key`, as the spec read it. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : '');

/**
 * A volume's switch under `key` as given: true for `on` (or true, over the api), false for `off` (or false), undefined where it is not
 * given, or why it is neither, a string.
 * @param args The command's arguments.
 * @param key The switch's key, `claudeMd` or `skills`.
 * @param flag The switch's flag, said in the refusal.
 */
const switchOf = (args: Args | VolumeSetInput, key: 'claudeMd' | 'skills', flag: string) => {
  const given: unknown = args[key];
  if (given === undefined || typeof given === 'boolean') return given;
  return `${flag} takes true or false, not ${JSON.stringify(given)}. Nothing was changed.`;
};

/**
 * The dependency skill paths of a volume as given: undefined where not given, the list where it is one the walk may read
 * (`dependencyPathsRefusal`), or why it is not, a string.
 * @param args The command's arguments, or the api's input.
 */
const pathsOf = (args: Args | VolumeSetInput) => {
  const given: unknown = args['dependencySkills'];
  if (given === undefined) return undefined;
  if (!Array.isArray(given) || given.some((p) => typeof p !== 'string'))
    return `dependencySkills takes a list of paths from the volume's folder, as node_modules/*/skills/*, not ${JSON.stringify(given)}. Nothing was changed.`;
  const refused = dependencyPathsRefusal(given as string[]);
  return refused === undefined ? (given as string[]) : `${refused} Nothing was changed.`;
};

/**
 * `Invalid` where `asked` is a name other than the one the volume at `at` would be stored under among `volumes`; undefined where none
 * is asked, or it is the one.
 * @param at The volume's whole path.
 * @param volumes The factory's volumes as they would be written.
 * @param asked The name the request gives, where it gives one.
 */
const nameRefusal = (at: string, volumes: readonly Volume[], asked: unknown) => {
  const stored = volumes.find((v) => path.resolve(v.path) === at)?.name;
  if (typeof asked !== 'string' || stored === undefined || asked === stored) return undefined;
  return new Invalid({
    message: `a volume is named by its folder, and ${at} is stored as ${stored}, not ${asked}: set metadata.name to ${stored} in the file, and nemia apply it again. Nothing was changed.`,
    details: { kind: 'Volume', name: asked, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
  });
};

/**
 * A volume added: the factory's file written, the volume, what one of its path was marked before (`null` for none), and what was asked
 * of its trust.
 */
type Added = { file: string; volume: Volume; was: boolean | null; trusts: readonly PlaceTrust[]; params?: readonly string[] };

/**
 * The template settings of `factory` the volume `volume` sets (`originSetsAt`): where it is the factory's first writable volume and the
 * factory is made from a template, each boolean that follows a host; none otherwise.
 */
const originSets = Effect.fn('originSets')(function* (factory: Factory, volume: Volume) {
  if (factory.template === undefined || volume.readOnly || factory.volumes.some((v) => !v.readOnly)) return [];
  return yield* originSetsAt(factory.template, [volume]);
});

/** The boolean each `--set` word of `sets` gives its setting. */
const settingsOf = (sets: readonly string[]) =>
  Object.fromEntries(sets.map((set) => [set.slice(0, set.indexOf('=')), set.slice(set.indexOf('=') + 1) === 'true']));

/**
 * Each writable one of `volumes` that the place answers is in no git repository, refused `Invalid` naming the read-only spelling that
 * mounts it instead: a factory works on a repository, and a folder that is none is read-only alone. A place that does not answer refuses
 * nothing here; its trust says why.
 * @param volumes The volumes given, each cloned already where it is a clone.
 * @param notDone What was not done, said last.
 */
export const writableRooted = Effect.fn('writableRooted')(function* (volumes: readonly Volume[], notDone: string) {
  const place = yield* PlaceService;
  for (const v of volumes.filter((w) => !w.readOnly)) {
    const rooted = yield* rootOf(place, v.path);
    if ('root' in rooted && rooted.root === undefined)
      return yield* Effect.fail(
        new Invalid({
          message: `${v.path} is in no git repository, and a writable volume is a repository the factory works on: give it read-only — ${v.path}:ro — or make it a repository first (git init). ${notDone}`,
          details: { kind: 'Volume', name: v.name ?? v.path, causes: [{ reason: 'FieldValueInvalid', field: 'spec.path' }] },
        }),
      );
  }
});

/**
 * The trust of each writable one of `volumes`, as `nemia factory add` asks it (`trustPlaces`); none under `noTrust`, and none for a
 * read-only one, which no session of a step runs in.
 * @param volumes The volumes given.
 * @param noTrust Whether the person asked to leave them untrusted.
 * @param factory The factory the volumes are of, whose harness folder the trust is kept in.
 */
export const volumesTrusted = Effect.fn('volumesTrusted')(function* (volumes: readonly Volume[], noTrust: boolean, factory: string) {
  if (noTrust) return [] as PlaceTrust[];
  const home = yield* StoreRoot;
  return yield* trustPlaces(workedOn({ volumes }), (harness) => harnessFolderFor(home, factory, harness));
});

/**
 * Why the repository `at` of the factory `factory` may not stop being worked on — taken off, or given again read-only — or undefined: the
 * wiring names it for a workflow (`wiredOn`), or a run of the factory still in play works on it (`runsWorkingOn`), each `Conflict` naming
 * what frees it: the attach that places the workflow elsewhere, or the cancel of the run, or its end. A read-only volume is no repository,
 * and none of this is asked of it.
 * @param factory The factory, as its file reads.
 * @param at The repository, by its whole path.
 * @param kept What the request keeps between reads: the informer the runs are judged through.
 * @param done What would have been done, said as not done.
 */
const workedOnStill = Effect.fn('workedOnStill')(function* (factory: Factory, at: string, kept: Kept | undefined, done: string) {
  const wired = wiredOn(factory, at);
  if (wired.length)
    return yield* Effect.fail(
      new Conflict({
        message: `${at} is the repository the factory ${factory.name}'s wiring names for ${wired.join(', ')}: place ${wired.length > 1 ? 'each' : 'it'} on another first — nemia edit factories/${factory.name}, with workflowRepos.${wired[0]} set to another repository. Nothing was ${done}.`,
        details: { kind: 'Volume', name: at, users: wired },
      }),
    );
  const runs = yield* runsWorkingOn(yield* EngineService, yield* howOf(kept), factory.name, at);
  if (runs.length)
    return yield* Effect.fail(
      new Conflict({
        message: `${at} is the repository ${runs.length > 1 ? 'runs' : 'the run'} ${runs.join(', ')} of the factory ${factory.name} ${runs.length > 1 ? 'work' : 'works'} on, not ended: wait for ${runs.length > 1 ? 'them' : 'it'} to end, or stop ${runs.length > 1 ? 'each' : 'it'} — ${runs.map((r) => `nemia cancel ${r}`).join(', ')} — then again. Nothing was ${done}.`,
        details: { kind: 'Volume', name: at, users: runs },
      }),
    );
});

/** The repository `factory` reads its instruction in, undefined where the store keeps it or it works on none. */
const instructionRepo = (factory: Factory) =>
  factory.tree !== undefined || (factory.instruction !== undefined && 'store' in factory.instruction) ? undefined : workedOn(factory)[0];

/**
 * A change of `factory`'s volumes to `volumes` refused to who does not hold `factory-instruction` where it changes which repository the
 * instruction is read in: the first it works on.
 */
const instructionJudged = (factory: Factory, volumes: Factory['volumes'], name: string, notDone: string) =>
  instructionRepo(factory) === instructionRepo({ ...factory, volumes })
    ? Effect.void
    : keptJudged('factory-instruction', factory.name, {
        object: { kind: 'Volume', name },
        field: 'spec.path',
        does: 'changing the first repository of a factory, which its instruction is read in,',
        notDone,
      });

/**
 * The settings `followed` a first writable volume gives `factory` (`originSets`) refused to who does not hold `factory-instruction` where
 * they change its instruction, which its template writes from one (`settingsInstruct`), as a write of the setting itself is.
 */
const followedJudged = Effect.fnUntraced(function* (factory: Factory, followed: ReturnType<typeof settingsOf>, name: string) {
  if (!Object.keys(followed).length || !(yield* settingsInstruct(yield* StoreRoot, factory, followed))) return;
  yield* keptJudged('factory-instruction', factory.name, {
    object: { kind: 'Volume', name },
    field: 'spec.path',
    does: `giving a factory its first writable volume, which sets ${Object.keys(followed).join(', ')} and so changes its instruction,`,
    notDone: 'Nothing was changed.',
  });
});

/**
 * `nemia apply -f volume.yaml -n <factory>`: a folder, or a git URL cloned under the store, given to the factory, read-only
 * (`:ro`) or writable (`:rw`), a
 * second of one path replacing the first in its place; a writable one is then trusted unless `noTrust`. Refused before anything is
 * written: a spelling with no mark or another, or a URL `cloneTarget` refuses (`volumeOf`), the default factory and a name with no
 * factory, each `Invalid`; a writable one given again read-only while it is still worked on (`workedOnStill`, `Conflict`); a folder that
 * is no directory, a writable one inside another or holding one, or one that reaches the store (`volumeRefusal`, `Invalid`); a `name` the
 * volume would not be stored under, a writable folder in no git repository, and the factory's own refusals of the file it would write
 * (`factories.preview`): every refusal comes before the clone, the write and the trust, so none is taken back. With `dryRun` (`All`, run
 * in `inDryRun`) the clone and the trust are skipped too, and the file is held, not written; a clone the place does not make is then not
 * seen. A templated factory's first writable volume also sets the
 * template's booleans that follow a host (`originSets`), filed as its settings at the same version, which the controller renders; where
 * they change its instruction, it asks for `factory-instruction` (`followedJudged`, `Forbidden`).
 */
export const FACTORY_VOLUME_ADD: Handled<Added> = {
  handler: (args, kept) => {
    const name = textOf(args, 'factory');
    return Effect.gen(function* () {
      const home = yield* StoreRoot;
      const spelled = volumeOf(textOf(args, 'volume'), process.cwd(), home);
      const given = textOf(args, 'volume');
      if (typeof spelled === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: spelled,
            details: { kind: 'Volume', name: given, causes: [{ reason: 'FieldValueInvalid', field: 'spec.path' }] },
          }),
        );
      const claudeMd = switchOf(args, 'claudeMd', 'claudeMd');
      if (typeof claudeMd === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: claudeMd,
            details: { kind: 'Volume', name: given, causes: [{ reason: 'FieldValueInvalid', field: 'spec.claudeMd' }] },
          }),
        );
      const skills = switchOf(args, 'skills', 'skills');
      if (typeof skills === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: skills,
            details: { kind: 'Volume', name: given, causes: [{ reason: 'FieldValueInvalid', field: 'spec.skills' }] },
          }),
        );
      const dependencySkills = pathsOf(args);
      if (typeof dependencySkills === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: dependencySkills,
            details: { kind: 'Volume', name: given, causes: [{ reason: 'FieldValueInvalid', field: 'spec.dependencySkills' }] },
          }),
        );
      const volume: Volume = {
        ...spelled,
        ...(claudeMd === undefined ? {} : { claudeMd }),
        ...(skills === undefined ? {} : { skills }),
        ...(dependencySkills === undefined ? {} : { dependencySkills }),
      };
      yield* tried(() => refuseName(name, 'volume'));
      const door = yield* FactoryDoor;
      const factory = yield* filedFactory(name, 'volume');
      const over = factory.volumes.find((v) => path.resolve(v.path) === volume.path);
      if (volume.readOnly && over !== undefined && !over.readOnly) yield* workedOnStill(factory, volume.path, kept, 'changed');
      const refused = volumeRefusal(factory, volume, home, isDirectory);
      if (refused)
        return yield* Effect.fail(
          new Invalid({
            message: refused,
            details: { kind: 'Volume', name: given, causes: [{ reason: 'FieldValueInvalid', field: 'spec.path' }] },
          }),
        );
      const { volumes, was } = withVolume(factory, volume);
      const named = nameRefusal(volume.path, volumes, args['name']);
      if (named !== undefined) return yield* Effect.fail(named);
      yield* instructionJudged(factory, volumes, given, 'Nothing was changed.');
      const sets = yield* originSets(factory, volume);
      const followed = settingsOf(sets);
      yield* followedJudged(factory, followed, given);
      if (volume.origin === undefined) yield* writableRooted([volume], 'Nothing was changed.');
      const settings = sets.length ? { settings: { ...factory.settings, ...followed } } : {};
      const next = { ...factory, volumes, ...settings };
      yield* door.factories.preview(next);
      const dry = args.dryRun === DRY_RUN_ALL;
      if (!dry) yield* cloned(clonesOf([volume]), name);
      const file = yield* door.factories.rewrite(next);
      const trusts = yield* volumesTrusted([volume], dry || args.noTrust === true, factory.name);
      const stored = volumes.find((v) => path.resolve(v.path) === volume.path) ?? volume;
      return { file, volume: volumeEntry(stored), was, trusts, ...(sets.length ? { params: sets } : {}) };
    });
  },
};

/**
 * The workflows `factory`'s wiring places on the repository at `at` by its folder name (`workflowRepos`), where it is the only one of
 * that name: taking it off would leave each with none.
 */
const wiredOn = (factory: Pick<Factory, 'volumes' | 'workflowRepos'>, at: string) => {
  const name = folderName(at);
  if (workedOn(factory).filter((r) => folderName(r) === name).length !== 1) return [];
  return Object.entries(factory.workflowRepos ?? {})
    .filter(([, repo]) => repo === name)
    .map(([workflow]) => workflow)
    .sort();
};

/**
 * `nemia delete volumes/<name> -n <factory>`: a volume taken off a factory, by its path, or the URL it was cloned from; runs
 * started after mount it no
 * more, and a run in flight keeps what it began with. Refused: a path it does not reach (`NotFound`), and a writable one the wiring names
 * for a workflow or a run in play works on (`workedOnStill`, `Conflict`).
 */
export const FACTORY_VOLUME_RM: Handled<{ file: string; removed: string }> = {
  handler: (args, kept) => {
    const name = textOf(args, 'factory');
    return Effect.gen(function* () {
      yield* tried(() => refuseName(name, 'volume'));
      const door = yield* FactoryDoor;
      const factory = yield* filedFactory(name, 'volume');
      const spelled = textOf(args, 'path');
      const unmarked = spelled.replace(/:(ro|rw)$/, '');
      const byOrigin = factory.volumes.find((v) => v.origin === unmarked);
      const at = path.resolve(byOrigin?.path ?? unmarked);
      const volumes = factoryVolumes(factory);
      if (!volumes.some((v) => v.path === at)) {
        const named = volumes.map((v) => v.path);
        return yield* Effect.fail(
          new NotFound({
            message: `${name} reaches no volume ${at}: ${named.length ? `its volumes are ${named.join(', ')}` : 'it has none'}. Nothing was removed.`,
            details: { kind: 'Volume', name: spelled },
          }),
        );
      }
      if (volumes.some((v) => v.path === at && !v.readOnly)) yield* workedOnStill(factory, at, kept, 'removed');
      const left = factory.volumes.filter((v) => path.resolve(v.path) !== at);
      yield* instructionJudged(factory, left, spelled, 'Nothing was removed.');
      const file = yield* door.factories.rewrite({ ...factory, volumes: left });
      return { file, removed: at };
    });
  },
};

/**
 * What `nemia apply -f volume.yaml -n <factory>` takes: the factory, the volume's name, and each switch set, as the command
 * line types it (`on`, `off`)
 * or as the api sends it (a boolean); a switch that is neither is refused by the handler, naming its flag.
 */
export const VolumeSetInput = Schema.Struct({
  factory: Schema.String,
  volume: Schema.String,
  claudeMd: Schema.optionalKey(Schema.Union([Schema.Boolean, Schema.String])),
  skills: Schema.optionalKey(Schema.Union([Schema.Boolean, Schema.String])),
  dependencySkills: Schema.optionalKey(Schema.Array(Schema.String)),
});
export type VolumeSetInput = typeof VolumeSetInput.Type;

/**
 * `nemia apply -f volume.yaml -n <factory>`: one volume of a factory, by its stored name (`factoryVolumesNamed`), given the
 * switches the person sets
 * (`volumeSwitched`), each one not given kept, its folder, mark, origin and name unmoved; a volume whose file stores no name has the one
 * it reads by stored, so no link to it moves (`withVolume`). Runs started after take it; a run in flight keeps what it began with.
 * Refused, and nothing written: a switch neither `on` nor `off` and neither switch given (`Invalid`), the default factory and a name with
 * no factory, and a name no volume of the factory holds (`NotFound`, naming each it holds).
 */
export const FACTORY_VOLUME_SET: Handled<{ file: string; name: string }, VolumeSetInput> = {
  input: VolumeSetInput,
  handler: (args) => {
    const { factory: name, volume } = args;
    return Effect.gen(function* () {
      const claudeMd = switchOf(args, 'claudeMd', 'claudeMd');
      if (typeof claudeMd === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: claudeMd,
            details: { kind: 'Volume', name: volume, causes: [{ reason: 'FieldValueInvalid', field: 'spec.claudeMd' }] },
          }),
        );
      const skills = switchOf(args, 'skills', 'skills');
      if (typeof skills === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: skills,
            details: { kind: 'Volume', name: volume, causes: [{ reason: 'FieldValueInvalid', field: 'spec.skills' }] },
          }),
        );
      const dependencySkills = pathsOf(args);
      if (typeof dependencySkills === 'string')
        return yield* Effect.fail(
          new Invalid({
            message: dependencySkills,
            details: { kind: 'Volume', name: volume, causes: [{ reason: 'FieldValueInvalid', field: 'spec.dependencySkills' }] },
          }),
        );
      yield* tried(() => refuseName(name, 'volume'));
      const door = yield* FactoryDoor;
      const factory = yield* filedFactory(name, 'volume');
      const named = factoryVolumesNamed(factory);
      const switched = volumeSwitched(named, volume, {
        ...(claudeMd === undefined ? {} : { claudeMd }),
        ...(skills === undefined ? {} : { skills }),
        ...(dependencySkills === undefined ? {} : { dependencySkills }),
      });
      if (switched.kind === 'unasked')
        return yield* Effect.fail(
          new Invalid({
            message: `a write of the volume ${volume} of ${name} sets a switch, and was given neither: claudeMd on|off, skills on|off or dependencySkills, in nemia apply -f volume.yaml -n ${name}. Nothing was changed.`,
            details: { kind: 'Volume', name: volume, causes: [{ reason: 'FieldValueRequired', field: 'spec.claudeMd' }] },
          }),
        );
      if (switched.kind === 'missing')
        return yield* Effect.fail(
          new NotFound({
            message: `${name} holds no volume named ${volume}: ${named.length ? `its volumes are ${named.map((v) => `${v.name} (${v.path})`).join(', ')}` : 'it has none, and nemia apply of a Volume gives it one'}; nemia get volumes -n ${name} lists them. Nothing was changed.`,
            details: { kind: 'Volume', name: volume },
          }),
        );
      const { name: _named, ...given } = switched.volume;
      const { volumes } = withVolume(factory, given);
      const file = yield* door.factories.rewrite({ ...factory, volumes });
      return { file, name: volume };
    });
  },
};
