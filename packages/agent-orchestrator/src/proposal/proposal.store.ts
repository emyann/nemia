/**
 * The Proposal door: the one way a program reads and writes a factory's proposals, each a record of the keyspace
 * (`src/keyspace/keyspace.store.ts`, `<store>/db/state.db`) under Kubernetes' registry layout, `/registry/proposals/<factory>/<name>`,
 * holding the object as objects' `Proposal` says it, its `metadata.resourceVersion` the revision of its record. An Effect service,
 * `ProposalDoor`, its default rooted (`rootedDoor`) as the Factory door's is; a test gives it `proposalDoorMemory()` (`memory.store.ts`),
 * the same code over an in-memory keyspace. Both are built by `proposalDoorOver`, so a write is checked one way on both: the object as
 * `Proposal` decodes it, its namespace a factory's name and its name a proposal's. A proposal made at a name taken is `Conflict`, one
 * written back that is not there `Missing`, one written back from a revision it is no longer at `Conflict` (its `resourceVersion` is the
 * revision the writer read), one over the keyspace's ceiling `Invalid`. A proposal's phase is written by the door alone: `create` makes it
 * `waiting`, and `move` asks `proposalMove` (`machine.ts`) what an event does to the phase read, refuses (`Conflict`) where it does
 * nothing, and writes the phase it answers at the revision read, so a phase that changed since is the keyspace's own `Conflict`; a claim
 * (`applying`) writes this process as `applyingBy`, and a move out of it drops it. The walks of `test/proposal-walks.ts` hold both
 * doors to one table.
 *
 * A store's proposal files from before the keyspace (`<store>/factories/<factory>/proposals/<name>.json`) are imported the first time a
 * process opens the store's keyspace through this door, then moved aside to `<store>/imported/proposals/<factory>/<name>.json`, never
 * deleted; a file whose key the keyspace holds already is moved aside too, a file that does not read stays where it is, said in the log,
 * and a file over the ceiling stops the import before anything moves.
 *
 * A record of before titles (its `spec.why`, no `spec.title`) is rewritten the same first time (`proposalsRewritten`, `rewrite.ts`), one
 * transaction a factory, each record at the revision it was read at; a record that already has a title is not written, so a second open
 * writes nothing. A `decline` is refused (`Invalid`) where its status names no `declinedBy`.
 *
 * Every function here takes the store's root as a required `home: string`, as `src/factory/servers/` does.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer, Option, Result, Schema, Semaphore } from 'effect';
import { Proposal, type ProposalPhase, type ProposalStatus } from 'objects';
import { PROPOSAL_INITIAL, proposalMove, type ProposalEvent } from './machine.ts';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { factoryNameRefusal } from '../factory/factory.ts';
import { firstPiece } from '../piece/piece.ts';
import { proposalRewritten } from './rewrite.ts';
import { firstRefusal } from '../record/record.store.ts';
import { Conflict, Invalid, Missing, type Refusal } from '../refusal/refusal.ts';
import {
  keyspaceAt,
  keyspaceFile,
  RECORD_CEILING,
  type KeyRecord,
  type KeyRefused,
  type KeyWriteOf,
  type Keyspace,
} from '../keyspace/keyspace.store.ts';

/** What a process keeps of a proposal's record (`ProposalPhases`): the revision it was read at, its phase and the proposal where wanted. */
type PhaseRow = { readonly revision: number; readonly phase: ProposalPhase; readonly proposal?: Proposal };

/**
 * The index of the proposals' phases this process keeps, a `Context.Reference` whose default is none: each proposal's record by its key,
 * as it stood at the revision it was read at, so a read by phase (`inPhases`) decodes only the records whose revision moved. A row is
 * checked against its key's current revision on every read, so the index never answers for a write it did not see; in memory alone, empty
 * after a restart. A process given none decodes each record it reads.
 */
export const ProposalPhases = Context.Reference<Map<string, PhaseRow> | undefined>('agent-orchestrator/ProposalPhases', {
  defaultValue: () => undefined,
});

/** One index of the proposals' phases for a process, made by its layer: the api gives one per app. */
export const proposalPhasesLayer = () => Layer.sync(ProposalPhases, () => new Map<string, PhaseRow>());

/** The process that applies a proposal: its pid, and when it started where the machine says, as `thisProcess` names it. */
export type ProposalHolder = { readonly pid: number; readonly procStart?: number };

/** A proposal as a program makes it: its status without the phase and the claim, which the door writes. */
export type ProposalMade = Omit<Proposal, 'status'> & { readonly status: Omit<ProposalStatus, 'phase' | 'applyingBy'> };

/** The proposals of a keyspace as records: each written whole, its phase as given. Private to this file's door. */
type ProposalRecordsShape = {
  readonly proposals: {
    readonly factories: () => Effect.Effect<readonly string[], Refusal>;
    readonly list: (factory: string) => Effect.Effect<readonly Proposal[], Refusal>;
    readonly listed: (factory: string) => Effect.Effect<{ readonly items: readonly Proposal[]; readonly revision: number }, Refusal>;
    readonly inPhases: (factory: string, phases: readonly ProposalPhase[]) => Effect.Effect<readonly Proposal[], Refusal>;
    readonly read: (factory: string, name: string) => Effect.Effect<Proposal | undefined, Refusal>;
    readonly create: (proposal: Proposal) => Effect.Effect<Proposal, Refusal>;
    readonly update: (proposal: Proposal) => Effect.Effect<Proposal, Refusal>;
  };
};

/**
 * The Proposal door's shape: a factory's proposals listed (with the revision they were read at), one read, one made (`waiting`), one
 * moved by an event: `move` takes the proposal as it was read, the event, its status as it is to stand but for the phase and the claim,
 * and, for a claim, the process that applies it.
 */
export type ProposalDoorShape = {
  readonly proposals: {
    readonly factories: ProposalRecordsShape['proposals']['factories'];
    readonly list: ProposalRecordsShape['proposals']['list'];
    readonly listed: ProposalRecordsShape['proposals']['listed'];
    readonly inPhases: ProposalRecordsShape['proposals']['inPhases'];
    readonly read: ProposalRecordsShape['proposals']['read'];
    readonly create: (proposal: ProposalMade) => Effect.Effect<Proposal, Refusal>;
    readonly move: (
      proposal: Proposal,
      event: ProposalEvent,
      status: Omit<ProposalStatus, 'phase' | 'applyingBy'>,
      holder?: ProposalHolder,
    ) => Effect.Effect<Proposal, Refusal>;
  };
};

/** What to do where an event does nothing in the phase a proposal is read at, by the event. */
const REFUSED_FIX: Readonly<Record<ProposalEvent, string>> = {
  approve: 'only a waiting proposal is approved',
  decline:
    'only a proposal that waits or stands approved is declined; one that is applying is undone once it applies: nemia propose --undo <name> -n <factory>',
  claim: 'only an approved proposal is claimed to apply: read it again',
  apply: 'only a proposal claimed to apply is applied: read it again',
  fail: 'only a proposal claimed to apply fails midway: read it again',
  interrupt: 'only a claimed proposal is interrupted: read it again',
  stale: 'only an approved proposal goes stale: read it again',
  lapse: 'only an approved proposal goes back to the person: read it again',
  drop: 'only an approved proposal is dropped: read it again',
};

/**
 * Why `name` is no proposal's name, or undefined where it is one: lowercase letters, digits and dashes, as the machinery mints them.
 * @param name The name judged.
 */
const proposalNameRefusal = (name: string) =>
  /^[a-z0-9][a-z0-9-]*$/.test(name)
    ? undefined
    : `${JSON.stringify(name)} is no proposal's name: a proposal is named <proposer>-<five letters or digits>, as nemia get proposals -n <factory> lists them.`;

/**
 * The factory's and proposal's names, refused (`Invalid`) where either is no name; what the door checks before it touches a record.
 * @param factory The factory's name.
 * @param name The proposal's name.
 */
function proposalNamed(factory: string, name: string) {
  const bad = factoryNameRefusal(factory) ?? proposalNameRefusal(name);
  if (bad !== undefined) throw new Invalid({ message: bad });
}

/**
 * The factory a proposal is in: its namespace, refused (`Invalid`) where it names none.
 * @param proposal The proposal, whose `metadata.namespace` names its factory.
 */
function factoryOf(proposal: Proposal) {
  const factory = proposal.metadata.namespace;
  if (factory === undefined)
    throw new Invalid({ message: `the proposal ${proposal.metadata.name} names no namespace: give it its factory's.` });
  proposalNamed(factory, proposal.metadata.name);
  return factory;
}

/**
 * The refusal of a proposal made at a name taken.
 * @param factory The factory the proposal was made in.
 * @param name The name already taken there.
 */
const takenProposal = (factory: string, name: string) =>
  new Conflict({ message: `${factory} has a proposal ${name} already: propose again, and the machinery names it anew.` });

/**
 * The refusal of a proposal written back that is not there.
 * @param factory The factory the proposal was written back in.
 * @param name The name of the proposal it does not have.
 */
const noProposal = (factory: string, name: string) =>
  new Missing({ message: `${factory} has no proposal ${name}: list them with nemia get proposals -n ${factory}.` });

/** The keyspace's prefix of every proposal, and of the factory `factory`'s. */
const PREFIX = '/registry/proposals/';
const factoryPrefix = (factory: string) => `${PREFIX}${factory}/`;

/** The key of the proposal `name` of `factory`. */
const keyOf = (factory: string, name: string) => `${factoryPrefix(factory)}${name}`;

/** A proposal written: as objects' `Proposal` decodes it. */
const proposalChecked = checked(Proposal, (proposal: Proposal) => `the proposal ${proposal.metadata.name}`);

/** What a record holds of `proposal`: its JSON, but its `resourceVersion`, which the record's revision says. */
function valueOf(proposal: Proposal) {
  const { resourceVersion: _revision, ...metadata } = proposal.metadata;
  return JSON.stringify({ ...proposal, metadata });
}

/** Why `raw` is no proposal, naming `where` it was read and the fix, or the proposal it decodes to. */
function decoded(raw: unknown, where: string, fix: string) {
  const read = Schema.decodeUnknownResult(Proposal)(raw);
  if (Result.isSuccess(read)) return read.success;
  const { path: at, words } = firstRefusal(Proposal, raw);
  throw new Invalid({ message: `${where}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.` });
}

/** JSON's value of `text`, or `Invalid` naming `where` it was read and the fix. */
function parsed(text: string, where: string, fix: string) {
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isNone(json)) throw new Invalid({ message: `${where} is not JSON: ${fix}.` });
  return json.value;
}

/** The proposal a record holds, its `resourceVersion` the record's revision; `Invalid`, naming the key, where it does not read. */
function proposalOf(record: KeyRecord) {
  const fix = 'the machinery writes it alone: say so to whoever keeps this nemia';
  const raw = parsed(record.value, `the record ${record.key}`, fix);
  const withRevision =
    typeof raw === 'object' && raw !== null && 'metadata' in raw && typeof raw.metadata === 'object' && raw.metadata !== null
      ? { ...raw, metadata: { ...raw.metadata, resourceVersion: String(record.revision) } }
      : raw;
  return decoded(withRevision, `the record ${record.key}`, fix);
}

/**
 * The revision a write back of `proposal` names: its `resourceVersion` where it is a revision, none where it is empty (the write
 * overwrites), and `Conflict` where it is a version of before the keyspace, which no record is at.
 */
function expectedOf(proposal: Proposal) {
  const version = proposal.metadata.resourceVersion;
  if (version === '') return null;
  if (/^[0-9]+$/.test(version)) return Number(version);
  throw new Conflict({
    message: `the proposal ${proposal.metadata.name} carries the version ${version}, which no record of it is at: read it again (nemia get proposals ${proposal.metadata.name} -n ${proposal.metadata.namespace ?? '<factory>'}) and write from what you read.`,
  });
}

/** The refusal a proposal's write is answered with, by why the keyspace refused it. */
function refusedAs(err: KeyRefused, proposal: Proposal, factory: string) {
  const name = proposal.metadata.name;
  if (err.refusal === 'exists') return takenProposal(factory, name);
  if (err.refusal === 'missing') return noProposal(factory, name);
  if (err.refusal === 'too-large')
    return new Invalid({
      message: `the proposal ${name} is larger than a record holds (${RECORD_CEILING} bytes): propose fewer objects at once.`,
    });
  return new Conflict({
    message: `the proposal ${name} of ${factory} changed since it was read (it is at ${err.at ?? 'none'}, not ${proposal.metadata.resourceVersion}): read it again and write from what you read.`,
  });
}

/**
 * The proposal at `key` read and decoded, its row of the index made again: the proposal where its phase is among `phases`, none where
 * it is not or the record is gone.
 * @param keyspace The keyspace the proposals are held in.
 * @param index The process's index of the proposals' phases.
 * @param key The proposal's key.
 * @param phases The phases wanted.
 */
const phaseRead = (keyspace: Keyspace, index: Map<string, PhaseRow>, key: string, phases: readonly ProposalPhase[]) =>
  Effect.gen(function* () {
    const record = yield* keyspace.get(key);
    if (record === undefined) {
      index.delete(key);
      return undefined;
    }
    const proposal = yield* fromThrow(() => proposalOf(record));
    const acts = phases.includes(proposal.status.phase);
    index.set(key, { revision: record.revision, phase: proposal.status.phase, ...(acts ? { proposal } : {}) });
    return acts ? proposal : undefined;
  });

/**
 * The proposals of `factory` in `phases`, off the process's index: each key's revision read without its value, a record read and decoded
 * only where its revision is not the one the index holds, and the index swept of the keys the factory no longer has.
 * @param keyspace The keyspace the proposals are held in.
 * @param index The process's index of the proposals' phases, filled as it reads.
 * @param factory The factory whose proposals are read.
 * @param phases The phases wanted.
 */
const phasesIndexed = (keyspace: Keyspace, index: Map<string, PhaseRow>, factory: string, phases: readonly ProposalPhase[]) =>
  Effect.gen(function* () {
    const prefix = factoryPrefix(factory);
    const revisions = yield* keyspace.revisions(prefix);
    for (const key of index.keys()) if (key.startsWith(prefix) && !revisions.has(key)) index.delete(key);
    const found: Proposal[] = [];
    for (const [key, revision] of revisions) {
      const row = index.get(key);
      const held = row?.revision === revision && (row.proposal !== undefined || !phases.includes(row.phase));
      const proposal = held ? row.proposal : yield* phaseRead(keyspace, index, key, phases);
      if (proposal !== undefined && phases.includes(proposal.status.phase)) found.push(proposal);
    }
    return found;
  });

/**
 * The proposals of the keyspace `open` opens when a method runs, as records: each read decoded, each write the record of the
 * proposal at its key, made (`create`) or changed from the revision its `resourceVersion` names (`update`). A read asks `held`, and
 * answers no proposal where it answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the proposals are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
export function proposalRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  const listed = (factory: string) =>
    Effect.gen(function* () {
      yield* fromThrow(() => {
        const bad = factoryNameRefusal(factory);
        if (bad !== undefined) throw new Invalid({ message: bad });
      });
      const keyspace = yield* held;
      if (keyspace === undefined) return { items: [] as Proposal[], revision: 0 };
      const { records, revision } = yield* keyspace.list(factoryPrefix(factory));
      const items: Proposal[] = [];
      for (const record of records) items.push(yield* fromThrow(() => proposalOf(record)));
      return { items, revision };
    });
  const inPhases = (factory: string, phases: readonly ProposalPhase[]) =>
    Effect.gen(function* () {
      yield* fromThrow(() => {
        const bad = factoryNameRefusal(factory);
        if (bad !== undefined) throw new Invalid({ message: bad });
      });
      const keyspace = yield* held;
      if (keyspace === undefined) return [] as Proposal[];
      const index = yield* ProposalPhases;
      if (index === undefined) return (yield* listed(factory)).items.filter((p) => phases.includes(p.status.phase));
      return yield* phasesIndexed(keyspace, index, factory, phases);
    });
  const written = (proposal: Proposal, verb: 'create' | 'update') =>
    Effect.gen(function* () {
      const factory = yield* fromThrow(() => factoryOf(proposal));
      const expected = verb === 'create' ? null : yield* fromThrow(() => expectedOf(proposal));
      const keyspace = yield* open;
      const record = yield* keyspace
        .write(keyOf(factory, proposal.metadata.name), { verb, expected, value: valueOf(proposal) })
        .pipe(Effect.mapError((err) => refusedAs(err, proposal, factory)));
      return { ...proposal, metadata: { ...proposal.metadata, resourceVersion: String(record.revision) } } satisfies Proposal;
    });
  return {
    proposals: {
      factories: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          const keys = yield* keyspace.keys(PREFIX);
          return [...new Set(keys.map((key) => firstPiece(key.slice(PREFIX.length), '/')))].sort();
        }),
      list: (factory) => Effect.map(listed(factory), (l) => l.items),
      listed,
      inPhases,
      read: (factory, name) =>
        Effect.gen(function* () {
          yield* fromThrow(() => proposalNamed(factory, name));
          const keyspace = yield* held;
          const record = keyspace === undefined ? undefined : yield* keyspace.get(keyOf(factory, name));
          return record === undefined ? undefined : yield* fromThrow(() => proposalOf(record));
        }),
      create: (proposal) => written(proposal, 'create'),
      update: (proposal) => written(proposal, 'update'),
    },
  } satisfies ProposalRecordsShape;
}

/**
 * The door over `records`: a proposal made `waiting`, a proposal moved by what `proposalMove` answers, each checked by objects'
 * `Proposal` before it is written.
 * @param records The proposals as records, read and written through.
 */
export function proposalDoorOver(records: ProposalRecordsShape) {
  const { update, ...read } = records.proposals;
  return {
    proposals: {
      ...read,
      create: (proposal) =>
        Effect.flatMap(proposalChecked({ ...proposal, status: { ...proposal.status, phase: PROPOSAL_INITIAL } }), (p) =>
          records.proposals.create(p),
        ),
      move: (proposal, event, status, holder) =>
        Effect.gen(function* () {
          yield* fromThrow(() => {
            if (proposal.metadata.resourceVersion === '')
              throw new Invalid({
                message: `the proposal ${proposal.metadata.name} was given with no revision: read it first (nemia get proposals ${proposal.metadata.name} -n ${proposal.metadata.namespace ?? '<factory>'}) and move what you read.`,
              });
          });
          const move = proposalMove(proposal.status.phase, event);
          if (move.kind === 'refused')
            return yield* Effect.fail(
              new Conflict({
                message: `the proposal ${proposal.metadata.name} is ${proposal.status.phase}, and ${event} does nothing to it: ${REFUSED_FIX[event]}.`,
              }),
            );
          if (event === 'decline' && status.declinedBy === undefined)
            return yield* Effect.fail(
              new Invalid({
                message: `a decline of the proposal ${proposal.metadata.name} names no one: give the status a declinedBy (the caller and the time).`,
              }),
            );
          const { applyingBy: _held, ...kept }: Omit<ProposalStatus, 'phase'> = { ...status };
          if (move.to === 'applying' && holder === undefined)
            return yield* Effect.fail(
              new Invalid({
                message: `a claim of the proposal ${proposal.metadata.name} names no process: give the process that applies it (thisProcess()).`,
              }),
            );
          const claim = move.to === 'applying' && holder !== undefined ? { applyingBy: holder } : {};
          const next = yield* proposalChecked({ ...proposal, status: { ...kept, ...claim, phase: move.to } });
          return yield* update(next);
        }),
    },
  } satisfies ProposalDoorShape;
}

/** The folder of the factory `factory`'s proposal files, under the store `home`: what the keyspace imports. */
const proposalsDir = (home: string, factory: string) => path.join(home, 'factories', factory, 'proposals');

/** The names of the entries of `dir`, none where it is not there. */
const entriesOf = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/** Each proposal file of the store `home`, by its factory and its name: every one the import reads. */
const proposalFilesOf = (home: string) =>
  entriesOf(path.join(home, 'factories'))
    .filter((f) => factoryNameRefusal(f) === undefined)
    .sort()
    .flatMap((factory) =>
      entriesOf(proposalsDir(home, factory))
        .filter((n) => n.endsWith('.json'))
        .map((n) => n.slice(0, -'.json'.length))
        .filter((name) => proposalNameRefusal(name) === undefined)
        .sort()
        .map((name) => ({ factory, name, file: path.join(proposalsDir(home, factory), `${name}.json`) })),
    );

/**
 * The proposal a file of before the keyspace holds, or undefined where none is. Refused (`Invalid`), naming the file, where it does not
 * read.
 * @param file The proposal's file.
 */
function readProposal(file: string) {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const fix = 'the machinery writes it alone: move it aside, and propose again';
  const raw = parsed(text, file, fix);
  return decoded(proposalRewritten(raw) ?? raw, file, fix);
}

/** Where the import moves the file of the proposal `name` of `factory`, under the store `home`. */
const importedFile = (home: string, factory: string, name: string) => path.join(home, 'imported', 'proposals', factory, `${name}.json`);

/**
 * The store `home`'s proposal files imported into `keyspace`: each factory's whose key it does not hold made in one transaction, then
 * every file read moved aside under `imported/proposals/`; one that does not read stays, said in the log. Refused `Invalid` before
 * anything moves where a file is over the keyspace's ceiling. Safe to run again: what was moved is not read again, and a key held is
 * not written.
 * @param home The store's root folder.
 * @param keyspace The store's keyspace.
 */
export const proposalsImported = Effect.fnUntraced(function* (home: string, keyspace: Keyspace) {
  const files = proposalFilesOf(home);
  if (files.length === 0) return 0;
  const over = files.find((f) => (fs.statSync(f.file, { throwIfNoEntry: false })?.size ?? 0) > RECORD_CEILING);
  if (over !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${over.file} is larger than a record of the keyspace holds (${RECORD_CEILING} bytes): nothing was imported or moved; move it aside and run again.`,
      }),
    );
  let made = 0;
  for (const factory of new Set(files.map((f) => f.factory))) {
    const read: { name: string; file: string; proposal: Proposal }[] = [];
    for (const f of files.filter((one) => one.factory === factory)) {
      const proposal = yield* Effect.result(fromThrow(() => readProposal(f.file)));
      if (proposal._tag === 'Failure') yield* Effect.logWarning(`${f.file} was not imported: ${proposal.failure.message}`);
      else if (proposal.success !== undefined) read.push({ name: f.name, file: f.file, proposal: proposal.success });
    }
    const absent: typeof read = [];
    for (const one of read) if ((yield* keyspace.get(keyOf(factory, one.name))) === undefined) absent.push(one);
    yield* keyspace
      .txn(absent.map((one) => [keyOf(factory, one.name), { verb: 'create', expected: null, value: valueOf(one.proposal) }] as const))
      .pipe(Effect.mapError((err) => new Conflict({ message: `${err.key} was written while it was imported: run again.` })));
    made += absent.length;
    yield* fromThrow(() => {
      for (const one of read) {
        const to = importedFile(home, factory, one.name);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(one.file, to);
      }
    });
  }
  return made;
});

/**
 * Every record of the keyspace of before titles rewritten (`proposalRewritten`): one transaction a factory, each record updated at the
 * revision it was read at, so a record written in the meantime is a `Conflict` and nothing of that factory is written. A record with a
 * title, or one that is no proposal's, is left alone. Safe to run again.
 * @param keyspace The store's keyspace.
 */
export const proposalsRewritten = Effect.fnUntraced(function* (keyspace: Keyspace) {
  const { records } = yield* keyspace.list(PREFIX);
  const writes = new Map<string, (readonly [string, KeyWriteOf])[]>();
  for (const record of records) {
    const raw = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(record.value);
    const next = Option.isSome(raw) ? proposalRewritten(raw.value) : undefined;
    if (next === undefined) continue;
    const factory = firstPiece(record.key.slice(PREFIX.length), '/');
    const held = writes.get(factory) ?? [];
    held.push([record.key, { verb: 'update', expected: record.revision, value: JSON.stringify(next) }]);
    writes.set(factory, held);
  }
  let rewritten = 0;
  for (const [, batch] of writes) {
    yield* keyspace
      .txn(batch)
      .pipe(
        Effect.mapError(
          (err) => new Conflict({ message: `${err.key} was written while the proposals were rewritten: open the store again.` }),
        ),
      );
    rewritten += batch.length;
  }
  return rewritten;
});

/** The stores whose proposal files this process has imported, by root. */
const IMPORTED = new Set<string>();

/** One import at a time, so two fibers opening one store import it once. */
const IMPORTING = Semaphore.makeUnsafe(1);

/**
 * The keyspace of the store `home`, its proposal files imported the first time this process opens it (`proposalsImported`); a failed
 * import is not kept, so the next open imports again.
 * @param home The store's root folder.
 */
export const proposalKeyspace = (home: string) =>
  Effect.flatMap(keyspaceAt(keyspaceFile(home)), (keyspace) =>
    IMPORTED.has(home)
      ? Effect.succeed(keyspace)
      : IMPORTING.withPermits(1)(
          Effect.suspend(() =>
            IMPORTED.has(home)
              ? Effect.succeed(keyspace)
              : Effect.flatMap(proposalsImported(home, keyspace), () =>
                  Effect.map(proposalsRewritten(keyspace), () => {
                    IMPORTED.add(home);
                    return keyspace;
                  }),
                ),
          ),
        ),
  );

/**
 * The keyspace of the store `home` a read reads: undefined where the store has no keyspace file and no proposal file to import, so a
 * read makes no file; else `proposalKeyspace`'s.
 * @param home The store's root folder.
 */
const proposalKeyspaceHeld = (home: string) =>
  Effect.suspend(() =>
    !fs.existsSync(keyspaceFile(home)) && proposalFilesOf(home).length === 0 ? Effect.succeed(undefined) : proposalKeyspace(home),
  );

/** The Proposal door, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const ProposalDoor = Context.Reference<ProposalDoorShape>('agent-orchestrator/ProposalDoor', {
  defaultValue: () =>
    rootedDoor((root) => proposalDoorOver(proposalRecords(proposalKeyspace(root), proposalKeyspaceHeld(root))), 'Proposal door'),
});
