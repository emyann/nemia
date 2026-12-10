/**
 * The Proposal door: the one way a program reads and writes a factory's proposals, each a row of the keyspace's `proposals` table
 * (`src/keyspace/keyspace.store.ts`, `<store>/db/state.db`) at its factory and name, its `metadata.resourceVersion` the revision of its
 * row. The row holds the object as objects' `Proposal` says it but for what is larger than a row: the objects it applies
 * (`spec.objects`) and the objects as they stood before it applied (`status.before`) are Files of its factory (`bytesKept`), named by
 * its columns `objects_file` and `result_file`, which are foreign keys to `files`; the rows of `proposal_objects` list each object
 * without its spec, with the lines an applied proposal added and removed, counted once when it applied. A list reads rows alone, a read of
 * one proposal reads its row and its two Files. An Effect service,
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
 * A store's proposal records from before the tables (`/registry/proposals/<factory>/<name>` of Kine's table) are moved into them at each
 * open of the keyspace through this door until Kine holds none (`proposalsMoved`), each in a transaction of its own at the revisions it
 * held, so a restart finishes the move and moves nothing twice; nothing reads Kine's proposal rows after they moved.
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
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Option, Result, Schema, Semaphore } from 'effect';
import {
  countedAgainst,
  objectLines,
  Proposal,
  RESOURCE_PLURALS,
  type ProposalPhase,
  type ProposalStatus,
  type ProposedObject,
} from 'objects';
import { PROPOSAL_INITIAL, proposalMove, type ProposalEvent } from './machine.ts';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { factoryNameRefusal } from '../factory/factory.ts';
import { firstPiece } from '../piece/piece.ts';
import { bytesKept, bytesRead } from '../start/files.store.ts';
import { proposalRewritten } from './rewrite.ts';
import { firstRefusal } from '../record/record.store.ts';
import { Conflict, Invalid, Missing, type Refusal } from '../refusal/refusal.ts';
import {
  keyspaceAt,
  keyspaceFile,
  KeyRefused,
  RECORD_CEILING,
  type KeyRecord,
  type KeyTxn,
  type KeyWriteOf,
  type Keyspace,
} from '../keyspace/keyspace.store.ts';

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
      message: `the proposal ${name} is larger than a row holds (${RECORD_CEILING} bytes): shorten its title or its body.`,
    });
  if (err.refusal === 'dangling' || err.refusal === 'referenced')
    return new Invalid({
      message: `the proposal ${name} of ${factory} names the file ${err.pointer ?? 'of its objects'}, which the store does not hold: propose again.`,
    });
  return new Conflict({
    message: `the proposal ${name} of ${factory} changed since it was read (it is at ${err.at ?? 'none'}, not ${proposal.metadata.resourceVersion}): read it again and write from what you read.`,
  });
}

/** A row of `proposals` as a read selects it. */
type ProposalRow = {
  readonly namespace: string;
  readonly name: string;
  readonly revision: number;
  readonly created_revision: number;
  readonly objects_file: string;
  readonly result_file: string | null;
  readonly doc: string;
};

/** A row of `proposal_objects` as a list selects it: an object of a proposal or its `before` without its spec, and its stored counts. */
type ObjectRow = {
  readonly proposal: string;
  readonly side: 'objects' | 'before';
  readonly ord: number;
  readonly kind: string;
  readonly name: string;
  readonly doc: string;
  readonly added: number | null;
  readonly removed: number | null;
};

/**
 * What a row holds of `proposal`: its JSON but its `resourceVersion`, which the row's revision says, the specs of its objects
 * (`spec.objects`), which a File holds, and `status.before`, which another does.
 */
function docOf(proposal: Proposal) {
  const { resourceVersion: _revision, ...metadata } = proposal.metadata;
  const { objects: _objects, ...spec } = proposal.spec;
  const { before: _before, ...status } = proposal.status;
  return JSON.stringify({ ...proposal, metadata, spec, status });
}

/** An object of a proposal without its spec: what a list serves of it. */
const listedObject = (object: ProposedObject) => {
  const { spec: _spec, ...listed } = object;
  return listed;
};

/**
 * The lines each object of `proposal` adds and removes against the objects it replaced (`status.before`), by its place in `spec.objects`:
 * counted once, when the proposal applies, as they never change. Absent for an object no change names or whose lines are not counted, and
 * for every object of a proposal whose lines are not counted against `before` (`countedAgainst`).
 */
function linesStored(proposal: Proposal) {
  const side = countedAgainst({ phase: proposal.status.phase, beforeKept: proposal.status.before !== undefined });
  return proposal.spec.objects.map((object) => {
    if (side !== 'before') return undefined;
    const change = proposal.status.changes.find((c) => RESOURCE_PLURALS[object.kind] === c.resource && c.name === object.metadata.name);
    if (change === undefined) return undefined;
    const kept = proposal.status.before?.find((b) => b.kind === object.kind && b.metadata.name === change.name)?.spec;
    return objectLines(object.kind, change.name, change.verb, kept, object.spec);
  });
}

/** The proposal a row holds with its objects and `before` as given, its revision its `resourceVersion`; `Invalid` where unread. */
function proposalAssembled(row: ProposalRow, objects: readonly unknown[], before: readonly unknown[] | undefined) {
  const where = `the row ${keyOf(row.namespace, row.name)}`;
  const raw = parsed(row.doc, where, 'the machinery writes it alone: say so to whoever keeps this nemia');
  if (typeof raw !== 'object' || raw === null)
    return decoded(raw, where, 'the machinery writes it alone: say so to whoever keeps this nemia');
  const held = raw as { metadata?: object; spec?: object; status?: object };
  return decoded(
    {
      ...raw,
      metadata: { ...held.metadata, resourceVersion: String(row.revision) },
      spec: { ...held.spec, objects },
      status: { ...held.status, ...(before === undefined ? {} : { before }) },
    },
    where,
    'the machinery writes it alone: say so to whoever keeps this nemia',
  );
}

/** The JSON array a File holds, read from its bytes under `home`; `Invalid` where the File is gone or holds none. */
const arrayRead = (home: string, namespace: string, id: string) =>
  Effect.gen(function* () {
    const bytes = yield* bytesRead(home, namespace, id).pipe(
      Effect.mapError(
        () =>
          new Invalid({
            message: `the file ${id} of ${namespace} is gone: the proposal that names it cannot be read. Say so to whoever keeps this nemia.`,
          }),
      ),
    );
    const array = yield* fromThrow(() =>
      parsed(new TextDecoder().decode(bytes), `the file ${id} of ${namespace}`, 'the machinery writes it alone'),
    );
    if (!Array.isArray(array))
      return yield* Effect.fail(
        new Invalid({ message: `the file ${id} of ${namespace} holds no list of objects: say so to whoever keeps this nemia.` }),
      );
    return array as readonly unknown[];
  });

/** Each proposal of `rows` read whole: its row, and the Files its objects and its result are kept in. */
const rowsRead = (home: string, rows: readonly ProposalRow[]) =>
  Effect.gen(function* () {
    const read: Proposal[] = [];
    for (const row of rows) {
      const objects = yield* arrayRead(home, row.namespace, row.objects_file);
      const before = row.result_file === null ? undefined : yield* arrayRead(home, row.namespace, row.result_file);
      read.push(yield* fromThrow(() => proposalAssembled(row, objects, before)));
    }
    return read;
  });

/** The proposals of `rows` as a list serves them, each read of its row and the rows of its objects alone, no File read. */
function rowsListed(rows: readonly ProposalRow[], objects: readonly (ObjectRow & { readonly namespace: string })[]) {
  return rows.map((row) => {
    const mine = objects.filter((o) => o.namespace === row.namespace && o.proposal === row.name);
    const listed = (side: ObjectRow['side']) => mine.filter((o) => o.side === side).sort((a, b) => a.ord - b.ord);
    const kept = listed('objects');
    const proposal = proposalAssembled(
      row,
      kept.map((o) => parsed(o.doc, 'a row of proposal_objects', 'the machinery writes it alone')),
      row.result_file === null
        ? undefined
        : listed('before').map((o) => parsed(o.doc, 'a row of proposal_objects', 'the machinery writes it alone')),
    );
    if (countedAgainst({ phase: proposal.status.phase, beforeKept: proposal.status.before !== undefined }) !== 'before') return proposal;
    return {
      ...proposal,
      status: {
        ...proposal.status,
        changes: proposal.status.changes.map((change) => {
          const at = proposal.spec.objects.findIndex(
            (o) => RESOURCE_PLURALS[o.kind] === change.resource && o.metadata.name === change.name,
          );
          const counted = kept[at];
          return counted?.added != null && counted.removed != null
            ? { ...change, lines: { added: counted.added, removed: counted.removed } }
            : change;
        }),
      },
    } satisfies Proposal;
  });
}

/**
 * A proposal's row written in the transaction `tx`: its objects and its result kept as Files (each only where the bytes are not the
 * File's the row names already), its row put at the revision it names, and the rows of its objects made again with the lines counted
 * of an applied one.
 * @param tx The transaction.
 * @param home The store's root, where the Files' bytes are kept.
 * @param proposal The proposal.
 * @param verb Whether the row is made or changed.
 * @param expected The revision the row is changed from, none for a create.
 * @param placed The revisions a row moved from Kine's table keeps, none for a write: the row and its Files are then inserted as they stood.
 */
const proposalPut = (
  tx: KeyTxn,
  home: string,
  proposal: Proposal,
  verb: 'create' | 'update',
  expected: number | null,
  placed?: { readonly revision: number; readonly createRevision: number },
) =>
  Effect.gen(function* () {
    const factory = proposal.metadata.namespace ?? '';
    const name = proposal.metadata.name;
    const held = yield* tx.rows.all<{ objects_file: string; result_file: string | null }>(
      'SELECT objects_file, result_file FROM proposals WHERE namespace = ? AND name = ?',
      [factory, name],
    );
    const now = new Date().toISOString();
    const kept = (array: readonly ProposedObject[], file: string, id: string | undefined) =>
      Effect.gen(function* () {
        const json = JSON.stringify(array);
        const digest = `sha256:${crypto.createHash('sha256').update(json).digest('hex')}`;
        const same =
          id === undefined
            ? []
            : yield* tx.rows.all<{ digest: string }>('SELECT digest FROM files WHERE namespace = ? AND name = ?', [factory, id]);
        if (id !== undefined && same[0]?.digest === digest) return id;
        return (yield* bytesKept(tx, home, factory, file, 'application/json', new TextEncoder().encode(json), now, placed?.revision)).id;
      });
    const objectsFile = yield* kept(proposal.spec.objects, `${name}-objects.json`, held[0]?.objects_file);
    const before = proposal.status.before;
    const resultFile = before === undefined ? null : yield* kept(before, `${name}-result.json`, held[0]?.result_file ?? undefined);
    const doc = docOf(proposal);
    const proposedBy = proposal.status.proposedBy;
    const columns = {
      phase: proposal.status.phase,
      title: proposal.spec.title,
      proposed_by: proposedBy.agent ?? proposedBy.user ?? '',
      created_at: proposal.metadata.creationTimestamp,
      objects_file: objectsFile,
      result_file: resultFile,
      doc,
    };
    const row =
      placed === undefined
        ? yield* tx.put('proposals', {
            verb,
            namespace: factory,
            name,
            expected,
            columns,
            files: resultFile === null ? [objectsFile] : [objectsFile, resultFile],
          })
        : { revision: placed.revision };
    if (placed !== undefined)
      yield* tx.rows.run(
        `INSERT INTO proposals (namespace, name, revision, created_revision, ${Object.keys(columns).join(', ')}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [factory, name, placed.revision, placed.createRevision, ...Object.values(columns)],
      );
    yield* objectsRewritten(tx, proposal, factory);
    return row;
  });

/** The rows of a proposal's objects, and of its `before` where it has one, made again in the transaction `tx`. */
const objectsRewritten = (tx: KeyTxn, proposal: Proposal, factory: string) =>
  Effect.gen(function* () {
    yield* tx.rows.run('DELETE FROM proposal_objects WHERE namespace = ? AND proposal = ?', [factory, proposal.metadata.name]);
    const lines = linesStored(proposal);
    const insert = (
      side: ObjectRow['side'],
      object: ProposedObject,
      ord: number,
      counted: { added: number; removed: number } | undefined,
    ) =>
      tx.rows.run(
        'INSERT INTO proposal_objects (namespace, proposal, side, ord, kind, name, verb, doc, added, removed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          factory,
          proposal.metadata.name,
          side,
          ord,
          object.kind,
          object.metadata.name,
          object.verb ?? null,
          JSON.stringify(listedObject(object)),
          counted?.added ?? null,
          counted?.removed ?? null,
        ],
      );
    for (const [ord, object] of proposal.spec.objects.entries()) yield* insert('objects', object, ord, lines[ord]);
    for (const [ord, object] of (proposal.status.before ?? []).entries()) yield* insert('before', object, ord, undefined);
  });

/** A transaction that only reads, run through `within`: the refusal a write may answer cannot come. */
const reading = <A>(keyspace: Keyspace, body: (tx: KeyTxn) => Effect.Effect<A>) =>
  keyspace.within(body).pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));

/** The rows of the proposals of `factory` and of their objects, read in one transaction at the head it stood at. */
const rowsOfFactory = (keyspace: Keyspace, factory: string) =>
  reading(keyspace, (tx) =>
    Effect.gen(function* () {
      const revision = yield* tx.head;
      const rows = yield* tx.rows.all<ProposalRow>(
        `SELECT namespace, name, revision, created_revision, objects_file, result_file, doc FROM proposals WHERE namespace = ? ORDER BY name`,
        [factory],
      );
      const objects = yield* tx.rows.all<ObjectRow & { readonly namespace: string }>(
        'SELECT namespace, proposal, side, ord, kind, name, doc, added, removed FROM proposal_objects WHERE namespace = ?',
        [factory],
      );
      return { rows, objects, revision };
    }),
  );

/**
 * The proposals of the keyspace `open` opens when a method runs, as rows of its `proposals` table: each read decoded from its row and
 * the Files its objects and its result are kept in, each write a row made (`create`) or changed from the revision its `resourceVersion`
 * names (`update`), its Files kept in the same transaction. A read asks `held`, and answers no proposal where it answers no
 * keyspace, so a store read is not a store made; a list reads rows alone.
 * @param open Opens the keyspace the proposals are held in, refused as opening it is.
 * @param home The store's root, whose `files/` holds the bytes of the Files a proposal's objects and result are kept in.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
export function proposalRecords(
  open: Effect.Effect<Keyspace, Refusal>,
  home: string,
  held: Effect.Effect<Keyspace | undefined, Refusal> = open,
) {
  const named = (factory: string) =>
    fromThrow(() => {
      const bad = factoryNameRefusal(factory);
      if (bad !== undefined) throw new Invalid({ message: bad });
    });
  const listed = (factory: string) =>
    Effect.gen(function* () {
      yield* named(factory);
      const keyspace = yield* held;
      if (keyspace === undefined) return { items: [] as Proposal[], revision: 0 };
      const { rows, objects, revision } = yield* rowsOfFactory(keyspace, factory);
      return { items: yield* fromThrow(() => rowsListed(rows, objects)), revision };
    });
  const inPhases = (factory: string, phases: readonly ProposalPhase[]) =>
    Effect.gen(function* () {
      yield* named(factory);
      const keyspace = yield* held;
      if (keyspace === undefined || phases.length === 0) return [] as Proposal[];
      const rows = yield* keyspace.rows.all<ProposalRow>(
        `SELECT namespace, name, revision, created_revision, objects_file, result_file, doc FROM proposals
          WHERE namespace = ? AND phase IN (${phases.map(() => '?').join(', ')}) ORDER BY name`,
        [factory, ...phases],
      );
      return yield* rowsRead(home, rows);
    });
  const written = (proposal: Proposal, verb: 'create' | 'update') =>
    Effect.gen(function* () {
      const factory = yield* fromThrow(() => factoryOf(proposal));
      const expected = verb === 'create' ? null : yield* fromThrow(() => expectedOf(proposal));
      const keyspace = yield* open;
      const row = yield* keyspace
        .within((tx) => proposalPut(tx, home, proposal, verb, expected))
        .pipe(Effect.mapError((err) => (err instanceof KeyRefused ? refusedAs(err, proposal, factory) : err)));
      return { ...proposal, metadata: { ...proposal.metadata, resourceVersion: String(row.revision) } } satisfies Proposal;
    });
  return {
    proposals: {
      factories: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          const rows = yield* keyspace.rows.all<{ readonly namespace: string }>(
            'SELECT DISTINCT namespace FROM proposals ORDER BY namespace',
          );
          return rows.map((row) => row.namespace);
        }),
      list: (factory) => Effect.map(listed(factory), (l) => l.items),
      listed,
      inPhases,
      read: (factory, name) =>
        Effect.gen(function* () {
          yield* fromThrow(() => proposalNamed(factory, name));
          const keyspace = yield* held;
          if (keyspace === undefined) return undefined;
          const rows = yield* keyspace.rows.all<ProposalRow>(
            'SELECT namespace, name, revision, created_revision, objects_file, result_file, doc FROM proposals WHERE namespace = ? AND name = ?',
            [factory, name],
          );
          return (yield* rowsRead(home, rows))[0];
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

/** Whether the keyspace holds the proposal `name` of `factory`, in Kine's table or as a row of `proposals`. */
const proposalHeld = (keyspace: Keyspace, factory: string, name: string) =>
  Effect.gen(function* () {
    if ((yield* keyspace.get(keyOf(factory, name))) !== undefined) return true;
    const rows = yield* keyspace.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM proposals WHERE namespace = ? AND name = ?', [
      factory,
      name,
    ]);
    return rows.length > 0;
  });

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
    for (const one of read) if (!(yield* proposalHeld(keyspace, factory, one.name))) absent.push(one);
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

/** The end of the keys of every proposal in Kine's table: the first string after every one that begins with `PREFIX`. */
const PREFIX_END = '/registry/proposals0';

/**
 * Kine's records of proposals moved into the tables: each live record, in a transaction of its own, written as a row of `proposals` at the
 * revisions it held, with the rows of its objects and the Files its objects and result are kept in, and its rows of Kine's table deleted;
 * then, where every record read, the rows of Kine's table left under the prefix (tombstones and versions superseded). A record that does
 * not read stays, said in the log. Level-triggered: it reads what Kine holds each time it runs, so a restart halfway finishes it and a
 * second run moves nothing.
 * @param home The store's root, where the Files' bytes are kept.
 * @param keyspace The store's keyspace.
 */
export const proposalsMoved = Effect.fnUntraced(function* (home: string, keyspace: Keyspace) {
  const left = yield* keyspace.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM kine WHERE name >= ? AND name < ? LIMIT 1', [
    PREFIX,
    PREFIX_END,
  ]);
  if (left.length === 0) return 0;
  const { records } = yield* keyspace.list(PREFIX);
  let moved = 0;
  let kept = 0;
  for (const record of records) {
    const read = yield* Effect.result(fromThrow(() => proposalOf(record)));
    if (read._tag === 'Failure') {
      yield* Effect.logWarning(`${record.key} was not moved into the proposals table: ${read.failure.message}`);
      kept += 1;
      continue;
    }
    const proposal = read.success;
    const factory = record.key.slice(PREFIX.length).split('/')[0] ?? '';
    yield* keyspace
      .within((tx) =>
        Effect.gen(function* () {
          const held = yield* tx.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM proposals WHERE namespace = ? AND name = ?', [
            factory,
            proposal.metadata.name,
          ]);
          if (held.length === 0)
            yield* proposalPut(tx, home, { ...proposal, metadata: { ...proposal.metadata, namespace: factory } }, 'create', null, {
              revision: record.revision,
              createRevision: record.createRevision,
            });
          yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [record.key]);
        }),
      )
      .pipe(
        Effect.mapError((err) =>
          err instanceof KeyRefused ? new Conflict({ message: `${err.key} was written while it was moved: run again.` }) : err,
        ),
      );
    moved += 1;
  }
  if (kept === 0)
    yield* keyspace
      .within((tx) => tx.rows.run('DELETE FROM kine WHERE name >= ? AND name < ?', [PREFIX, PREFIX_END]))
      .pipe(Effect.mapError((err) => new Conflict({ message: `${err.key} was written while it was moved: run again.` })));
  return moved;
});

/** The stores whose proposal files this process has imported, by root. */
const IMPORTED = new Set<string>();

/** One import at a time, so two fibers opening one store import it once. */
const IMPORTING = Semaphore.makeUnsafe(1);

/**
 * The keyspace of the store `home`, its proposal files imported and its proposal records moved into the tables the first time this
 * process opens it (`proposalsImported`, `proposalsMoved`); a failed import or move is not kept, so the next open runs again.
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
                  Effect.flatMap(proposalsRewritten(keyspace), () =>
                    Effect.map(proposalsMoved(home, keyspace), () => {
                      IMPORTED.add(home);
                      return keyspace;
                    }),
                  ),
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
    rootedDoor((root) => proposalDoorOver(proposalRecords(proposalKeyspace(root), root, proposalKeyspaceHeld(root))), 'Proposal door'),
});
