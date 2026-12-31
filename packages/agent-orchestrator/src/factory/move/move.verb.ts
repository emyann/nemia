/**
 * A factory moved from one store to another, as two programs the api serves: the export (`factoryExported`), a read of the source whole,
 * and the import (`factoryImported`), the target's filing of what the export answered, all or nothing, read first from the File it was sent
 * here as (`factoryExportSent`). Runs never move. Each yields the
 * Factory, Card and Run doors and the place, given the store's root (`StoreRoot`); what each decides is `move.ts`'s, pure.
 *
 * The import refuses every refusal before it writes anything — the name taken, the file sent that does not read as a factory, every
 * volume the target cannot take, together, each naming its flag, the folder sent that does not unpack, a card that does not
 * read — then clones, places the folder, files the factory and its cards, and takes back what it wrote, in reverse, on a failure after.
 * The template is the caller's to take under the store before (`withTemplateTaken`, `'made'`), as `nemia factory add --template`'s is.
 */
import path from 'node:path';
import { Effect, Option, Schema } from 'effect';
import { FactoryExport, type FactoryImported, type FactoryImportWrite, type MoveCards } from 'objects';
import { brokenBy, fromThrow as tried } from '../../door/door.store.ts';
import { AlreadyExists, Conflict, Invalid, isRefusal, NotFound } from '../../refusal/refusal.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryDoor, refuseName, volumesGiven } from '../door/factories.store.ts';
import { Factory as FactoryModel, FactoryName, isDefaultFactory } from '../factory.model.ts';
import { workedOn, type Factory } from '../factory.ts';
import { volumesFromRepos, type FileVolume } from '../from-repos/from-repos.ts';
import { CardDoor } from '../../cards/cards.store.ts';
import { RunDoor, runRefs } from '../../runs/runs.store.ts';
import { ProposalDoor } from '../../proposal/proposal.store.ts';
import { CardName } from '../../inbox/inbox.model.ts';
import { cardsListed, parseInboxCard } from '../../inbox/index.ts';
import { ARCHIVE_LIMIT, packArchive, unpackArchive } from '../../archive/archive.ts';
import { templateGiven } from '../../template/given.store.ts';
import { treeDir } from '../applied/applied.store.ts';
import { cloned } from '../clones/clones.verb.ts';
import { cloneTarget } from '../clones/clones.ts';
import { volumeRefusal } from '../volume/volume.ts';
import { isDirectory, runId } from '../../record/record.store.ts';
import { firstPiece } from '../../piece/piece.ts';
import { uploadText } from '../../store-files/upload-files.store.ts';
import { Uploads } from '../../store-files/uploads.store.ts';
import { leftSecretsCleared } from '../../secret/object.verb.ts';
import { skillListsWritten } from '../../skills/skill-list.verb.ts';
import {
  FOLDER_STAYS,
  cardMoved,
  factoryOnTarget,
  fileTextOf,
  folderOnTarget,
  renamedFolders,
  repoOnTarget,
  volumeKey,
  volumeOnTarget,
} from './move.ts';

/** The top folder a factory's folder is packed under: a fixed word, since an archive's top is a name a factory's need not be. */
const PACKED_AS = 'factory';

/** Why a card that a run was started from stays with its store. */
const leftWhy = (runs: readonly string[]) =>
  `${runs.length > 1 ? 'the runs' : 'the run'} ${runs.join(', ')} ${runs.length > 1 ? 'were' : 'was'} started from it, and runs stay with their store: it stays beside ${runs.length > 1 ? 'them' : 'it'}.`;

/**
 * `GET /api/factories/<name>/export`: the factory `name` as its store holds it, for another store to file — its file's text, its folder
 * packed but what stays with this store (`stays`, its proposals named too where the Proposal door holds any of the factory's), its
 * template as a request gives one (`templateGiven`), its instruction's words where they are kept in a folder of this machine that no
 * clone carries, and, unless `cards` is `stay`, its cards in play no run was started
 * from (`cards`) and those a run keeps (`left`). Nothing is written. Refused: the default factory (`Conflict`), which has no folder to
 * move, and a factory with add-ons, which no move carries yet (`Conflict`); a factory not filed (`NotFound`); a folder past what an
 * archive holds and a template that cannot be packed (`Invalid`).
 */
export const factoryExported = Effect.fn('factoryExported')(function* (name: string, how: { readonly cards?: MoveCards }) {
  const door = yield* FactoryDoor;
  const id = FactoryName.read(name);
  const folder = yield* door.folder.read(id);
  const record = yield* door.factories.read(id);
  if (isDefaultFactory(record))
    return yield* Effect.fail(
      new Conflict({ message: `${name} is the default factory, which no move takes.`, details: { kind: 'Factory', name } }),
    );
  if (record.template?.addOns !== undefined)
    return yield* Effect.fail(
      new Conflict({
        message: `${name} has add-ons (${record.template.addOns.map((one) => one.name).join(', ')}), which no move carries yet: detach each, nemia factory upgrade ${name} --detach <name>, then move it and attach them there.`,
        details: { kind: 'Factory', name },
      }),
    );
  const archive = folder.files.length ? (yield* tried(() => packArchive(PACKED_AS, folder.files))).archive.toString('base64') : '';
  const template = record.template === undefined ? undefined : yield* templateGiven(record.template.source);
  const instruction = yield* instructionCarried(record);
  const { cards, left } = how.cards === 'stay' ? { cards: [], left: [] } : yield* cardsOf(name);
  const proposals = yield* (yield* ProposalDoor).proposals.list(name);
  return {
    name,
    file: fileTextOf(record),
    folder: { archive },
    ...(template === undefined ? {} : { template }),
    ...(instruction === undefined ? {} : { instruction }),
    cards,
    left,
    stays: FOLDER_STAYS.filter((kept) => folder.stays.includes(kept) || (kept === 'proposals' && proposals.length > 0)),
  } satisfies FactoryExport;
});

/**
 * The instruction of `factory` the export carries: its words, where they are kept in its first folder and that folder is the source's own,
 * which no clone carries to the target; none where it is kept in the store or its tree (its folder carries it), or in a clone of an
 * origin (the clone carries it), or reads no words.
 */
const instructionCarried = Effect.fn('instructionCarried')(function* (factory: Factory) {
  const [first] = workedOn(factory);
  const cloneOf = factory.volumes.find((v) => !v.readOnly && v.origin !== undefined && path.resolve(v.path) === first);
  if (factory.tree !== undefined || first === undefined || cloneOf !== undefined) return undefined;
  const read = yield* (yield* FactoryDoor).instruction.read(FactoryName.read(factory.name));
  return read.store || read.words === null ? undefined : { path: read.file, words: read.words };
});

/** The cards of the factory `name` in play that follow it, each by its name and text, and those a run was started from, with why. */
const cardsOf = Effect.fn('cardsOf')(function* (name: string) {
  const entries = yield* (yield* CardDoor).cards.entries();
  const runs = yield* runRefs({ inWork: true });
  const texts = new Map(entries.map((e) => [e.file, e.text] as const));
  const mine = cardsListed(entries, runs, new Map(), new Map(), undefined, undefined, yield* (yield* RunDoor).runs.claims()).filter(
    (card) => card.error === null && card.factory === name,
  );
  return {
    cards: mine.filter((card) => !card.startedAs.length).map((card) => ({ name: card.name, source: texts.get(card.file) ?? '' })),
    left: mine.filter((card) => card.startedAs.length).map((card) => ({ name: card.name, why: leftWhy(card.startedAs) })),
  };
});

/** The namespace an export is sent to: the one every store has, since the factory's own is not there until it is imported. */
const SENT_TO = 'default';

/** What a caller whose `file` holds no export does next. */
const SEND_AGAIN = `save the export of the other store (its factory_export, or nemia factory move sends it for you), send that file to the namespace ${SENT_TO} here (the tool upload_link), and give the id it answers as file. Nothing was filed`;

/**
 * The export kept here as the File `file` of the namespace `default`, for an import to file. Refused, naming `file`: an id no File of that
 * namespace has (`NotFound`), and a File that reads as no export (`Invalid`).
 * @param file The File's id, as its upload answered it.
 */
export const factoryExportSent = Effect.fn('factoryExportSent')(function* (file: string) {
  const held = yield* (yield* Uploads).uploads.read(SENT_TO, file);
  if (held === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `no file ${file} is kept in the namespace ${SENT_TO}: ${SEND_AGAIN}.`,
        details: { causes: [{ reason: 'FieldValueNotFound', field: 'payload.file' }] },
      }),
    );
  const text = yield* tried(() => uploadText(held));
  const sent = Schema.decodeUnknownOption(Schema.fromJsonString(FactoryExport))(text);
  if (Option.isNone(sent))
    return yield* Effect.fail(
      new Invalid({
        message: `the file ${file} (${held.file.name}) is no factory's export: ${SEND_AGAIN}.`,
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.file' }] },
      }),
    );
  return sent.value;
});

/** What an import files: the export read from the File it was sent as, and the volumes and the store's name the request gives. */
export type FactoryImportGiven = Omit<FactoryImportWrite, 'file'> & { readonly export: FactoryExport };

/**
 * The file `raw` an export carries, in one list of volumes: one an earlier release wrote, its repositories under `repos` and their URLs
 * under `origins`, read as the daemon's move reads it (`volumesFromRepos`), those keys taken out; one in one list as it is.
 */
const oneList = (raw: object) => {
  if (!('repos' in raw) && !('origins' in raw)) return raw;
  const { repos, origins, volumes, ...kept } = raw as { repos?: unknown; origins?: unknown; volumes?: unknown };
  const keys = {
    ...(Array.isArray(repos) ? { repos: repos.filter((r): r is string => typeof r === 'string') } : {}),
    ...(typeof origins === 'object' && origins !== null ? { origins: origins as Record<string, string> } : {}),
    ...(Array.isArray(volumes) ? { volumes: volumes as FileVolume[] } : {}),
  };
  return { ...kept, volumes: volumesFromRepos(keys) };
};

/**
 * The factory the export's `file` says, under the name `name`, read into one list where an earlier release wrote it (`oneList`): refused
 * `Invalid`, naming the export to take again, where it reads as
 * none. A templated factory's workflows are its tree's, which travels in its folder, so its schedules and cost lines are judged once it is
 * filed, not here.
 */
function factorySent(name: string, text: string) {
  const again = `Export it again from its store: nemia factory move ${name} --to <context>. Nothing was filed.`;
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isNone(json)) throw new Invalid({ message: `the factory sent is not JSON. ${again}`, details: { kind: 'Factory', name } });
  const raw = json.value;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new Invalid({ message: `the factory sent is no factory's file. ${again}`, details: { kind: 'Factory', name } });
  const sent: object = { volumes: [], workflows: [], hires: {}, schedules: {}, ...oneList(raw), name };
  const { schedules: _schedules, costLines: _costLines, ...wiringFree } = sent as Factory;
  const broken = brokenBy(FactoryModel, 'template' in sent ? { ...wiringFree, schedules: {} } : sent);
  if (broken !== null) throw new Invalid({ message: `the factory sent: ${broken}. ${again}`, details: { kind: 'Factory', name } });
  return sent as Factory;
}

/** What the import decided of the source's volumes, before it writes: their places on the target, or every refusal. */
type Decided = {
  readonly writable: Record<string, string>;
  readonly clonedFrom: Record<string, string>;
  readonly volumes: Record<string, string>;
  readonly refused: VolumeRefusal[];
};

/** One volume the import refuses: its words, and the code and key (`volumes[<key>]`) of its cause. */
type VolumeRefusal = {
  readonly reason: 'FieldValueRequired' | 'FieldValueNotFound' | 'FieldValueInvalid';
  readonly field: string;
  readonly message: string;
};

/** The refusal of the volume `key`, as `reason` says, in `message`. */
const volumeRefused = (key: string, reason: VolumeRefusal['reason'], message: string) =>
  ({ reason, field: `volumes[${key}]`, message }) satisfies VolumeRefusal;

/**
 * Each writable volume of `source` as the target in the store `home` takes it (`repoOnTarget`, then `volumesGiven` as a writable
 * volume), what was typed for each by its key (`volumeKey`, in `typed`), into `out`.
 */
function writableDecided(home: string, source: Factory, typed: Readonly<Record<string, string>>, out: Decided) {
  for (const volume of source.volumes.filter((v) => !v.readOnly)) {
    const key = volumeKey(volume);
    const given = repoOnTarget({ name: key, path: volume.path }, volume.origin, typed[key]);
    if (given.kind === 'refused') {
      out.refused.push(volumeRefused(key, 'FieldValueRequired', given.message));
      continue;
    }
    try {
      const [read] = volumesGiven(home, source.name, [`${given.repo}:rw`], process.cwd());
      if (read !== undefined) out.writable[volume.path] = read.path;
      if (read?.origin !== undefined) out.clonedFrom[read.path] = read.origin;
    } catch (err) {
      if (!isRefusal(err)) throw err;
      out.refused.push(volumeRefused(key, 'FieldValueInvalid', `--volume ${key}=${given.repo}: ${err.message}`));
    }
  }
}

/**
 * The read-only volume `volume`, named `key`, given the git URL `url`, as the target in the store `home` takes it: its clone there, as
 * `nemia factory add --volume <url>:ro` gives one (`volumesGiven`), with the URL it is cloned from, into `out`; a URL the target
 * refuses refused, naming the flag.
 */
function readOnlyCloned(home: string, source: Factory, key: string, url: string, out: Decided) {
  try {
    const [read] = volumesGiven(home, source.name, [`${url}:ro`], process.cwd());
    if (read !== undefined) out.volumes[key] = read.path;
    if (read?.origin !== undefined) out.clonedFrom[read.path] = read.origin;
  } catch (err) {
    if (!isRefusal(err)) throw err;
    out.refused.push(volumeRefused(key, 'FieldValueInvalid', `--volume ${key}=${url}: ${err.message}`));
  }
}

/**
 * Each volume of `source` as the target in the store `home` takes it, writable (`writableDecided`) or read-only as its record says, a
 * read-only one given a git URL cloned (`readOnlyCloned`) and any other mounted at a folder (`volumeOnTarget` over `volumeRefusal`),
 * what `write` typed for each by its key; a key typed that names none of them refused too.
 */
function decided(home: string, source: Factory, write: FactoryImportGiven) {
  const out: Decided = { writable: {}, clonedFrom: {}, volumes: {}, refused: [] };
  const typedVolumes = write.volumes ?? {};
  writableDecided(home, source, typedVolumes, out);
  const onTarget = { name: source.name, volumes: Object.values(out.writable).map((at) => ({ path: at, readOnly: false })) };
  const readOnly = source.volumes.filter((v) => v.readOnly);
  for (const volume of readOnly) {
    const key = volumeKey(volume);
    const typed = typedVolumes[key];
    if (typed !== undefined && cloneTarget(typed).kind !== 'path') {
      readOnlyCloned(home, source, key, typed, out);
      continue;
    }
    const refusal = volumeRefusal(onTarget, { path: typed ?? volume.path, readOnly: volume.readOnly }, home, isDirectory);
    const mounted = volumeOnTarget({ name: key, path: volume.path }, typed, refusal);
    if (mounted.kind === 'refused') out.refused.push(volumeRefused(key, 'FieldValueInvalid', mounted.message));
    else out.volumes[key] = mounted.path;
  }
  const keys = new Set(source.volumes.map(volumeKey));
  for (const key of Object.keys(typedVolumes).filter((k) => !keys.has(k)))
    out.refused.push(
      volumeRefused(
        key,
        'FieldValueNotFound',
        `--volume ${key}= names no volume of ${source.name}: give one of ${[...keys].join(', ') || 'none, since it mounts none'}.`,
      ),
    );
  return out;
}

/** The folder sent, unpacked: none for none; refused `Invalid`, every entry at once, as `unpackArchive` refuses it. */
const folderSent = (archive: string) =>
  archive === '' ? [] : unpackArchive(Buffer.from(archive, 'base64'), ARCHIVE_LIMIT, 'the folder sent').files;

/** A card the export carried, as the target files it: its text moved (`cardMoved`), refused `Invalid` where it does not read as a card. */
function cardSent(card: { readonly name: string; readonly source: string }, factory: string, from: string) {
  try {
    return { name: card.name, text: cardMoved(card.source, { name: card.name, factory, from }) };
  } catch (err) {
    throw new Invalid({
      message: `the card ${card.name} sent does not read as a card: ${(err as Error).message} Nothing was filed.`,
      details: { kind: 'Card', name: card.name },
    });
  }
}

/** What the import wrote so far, for its undoing: whether the folder was placed and the file filed, and the cards filed, in order. */
type Wrote = { folder: boolean; file: boolean; cards: string[] };

/**
 * What `wrote` says the import wrote of the factory `name`, taken back in reverse: its cards, its file, its folder; each whatever happens.
 */
const undone = (name: string, wrote: Wrote) =>
  Effect.gen(function* () {
    const door = yield* FactoryDoor;
    const cards = yield* CardDoor;
    for (const card of [...wrote.cards].reverse()) yield* Effect.exit(cards.cards.drop(CardName.read(card)));
    if (wrote.file) yield* Effect.exit(door.factories.remove(FactoryName.read(name)));
    if (wrote.folder) yield* Effect.exit(door.folder.remove(FactoryName.read(name)));
  });

/** The card `text` filed under `name` where it is free, else under the name the inbox gives a new card of its body: the name filed. */
const cardFiled = Effect.fn('cardFiled')(function* (name: string, text: string) {
  const cards = (yield* CardDoor).cards;
  const body = parseInboxCard(`${name}.md`, text).body;
  for (let at = CardName.read(name); ; at = CardName.read(runId(firstPiece(body, '\n')))) {
    const filed = yield* Effect.result(cards.add(at, text));
    if (filed._tag === 'Success') return at;
    if (filed.failure._tag !== 'AlreadyExists' && filed.failure._tag !== 'Conflict') return yield* Effect.fail(filed.failure);
  }
});

/** The refusal (`AlreadyExists`) of an import under `name`, which this store files a factory under already. */
const filedHere = (name: string) =>
  new AlreadyExists({
    details: { kind: 'Factory', name },
    message: `this store holds a factory ${name} already: remove it here with nemia delete factories/${name}, or keep it and move none over it. Nothing was filed.`,
  });

/**
 * `POST /api/factories/<name>/import`: the factory the export in `write` carries filed in this store under `name`, its template read at
 * `template` — the source the caller took the export's template at (`withTemplateTaken(write.export.template, 'made', …)`), none for a
 * factory made from none. Refused before anything is written: a name that is no factory's (`Invalid`) or the default's (`Conflict`), a
 * factory filed here under it (`AlreadyExists`), a file sent that reads as no factory, a template it names and none was given, every
 * writable
 * volume with no origin and nothing typed, every volume this machine refuses and every key typed that names none, in one refusal each
 * naming its flag, a folder that does not unpack and a card that does not read (`Invalid`). Then its repositories cloned (`cloned`), its
 * folder placed (`AlreadyExists` where one is), its file filed, its cards filed — and on a failure after a write, what was written
 * taken back,
 * cards, file and folder. Its places are not trusted: `untrusted` names each, for the person to trust (`nemia factory trust <name>`).
 */
export const factoryImported = Effect.fn('factoryImported')(function* (
  name: string,
  write: FactoryImportGiven,
  template: string | undefined,
) {
  const home = yield* StoreRoot;
  const door = yield* FactoryDoor;
  const id = FactoryName.read(name);
  yield* tried(() => refuseName(name, 'add'));
  const there = yield* Effect.result(door.factories.read(id));
  if (there._tag === 'Success') return yield* Effect.fail(filedHere(name));
  if (there.failure._tag !== 'NotFound') return yield* Effect.fail(there.failure);
  const source = yield* tried(() => factorySent(name, write.export.file));
  if (source.template !== undefined && template === undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `the factory sent is made from a template, and the export carries none: export it again with its template, nemia factory move ${name} --to <context>. Nothing was filed.`,
        details: { kind: 'Factory', name },
      }),
    );
  const decision = yield* tried(() => decided(home, source, write));
  if (decision.refused.length)
    return yield* Effect.fail(
      new Invalid({
        message: `${name} cannot be filed here:\n${decision.refused.map((why) => `  ${why.message}`).join('\n')}\nNothing was filed.`,
        details: { kind: 'Factory', name, causes: decision.refused.map(({ reason, field }) => ({ reason, field })) },
      }),
    );
  const files = yield* tried(() => folderSent(write.export.folder.archive));
  const cards = yield* tried(() => write.export.cards.map((card) => cardSent(card, name, write.from)));
  const instruction = source.template === undefined ? write.export.instruction?.words : undefined;
  const factory = factoryOnTarget(source, {
    ...(source.template === undefined ? {} : { tree: treeDir(home, name) }),
    writable: decision.writable,
    clonedFrom: decision.clonedFrom,
    volumes: decision.volumes,
    instructionKept: instruction !== undefined,
    ...(template === undefined ? {} : { template }),
  });
  const placed = folderOnTarget(files, {
    renamed: renamedFolders(source, decision.writable),
    ...(instruction === undefined ? {} : { instruction }),
  });
  yield* cloned(decision.clonedFrom, name);
  const wrote: Wrote = { folder: false, file: false, cards: [] };
  const filed = yield* Effect.gen(function* () {
    yield* door.folder.place(id, placed);
    wrote.folder = true;
    const { schedules, costLines, ...unscheduled } = factory;
    yield* leftSecretsCleared(name);
    const file = yield* door.factories.create(factory.template === undefined ? factory : { ...unscheduled, schedules: {} });
    wrote.file = true;
    yield* skillListsWritten(home, name);
    if (factory.template !== undefined && (Object.keys(schedules).length || costLines !== undefined)) {
      const read = yield* door.factories.read(id);
      if (!isDefaultFactory(read)) yield* door.factories.rewrite({ ...read, schedules, ...(costLines === undefined ? {} : { costLines }) });
    }
    const named: Array<{ name: string; was: string }> = [];
    for (const card of cards) {
      const at = yield* cardFiled(card.name, card.text);
      wrote.cards.push(at);
      named.push({ name: at, was: card.name });
    }
    return { file, cards: named };
  }).pipe(Effect.onError(() => undone(name, wrote)));
  return {
    name,
    file: filed.file,
    repos: workedOn(factory),
    cloned: Object.values(decision.clonedFrom),
    volumes: source.volumes
      .filter((v) => v.readOnly)
      .map((volume) => ({
        name: volumeKey(volume),
        path: decision.volumes[volumeKey(volume)] ?? volume.path,
      })),
    cards: filed.cards,
    untrusted: workedOn(factory),
  } satisfies FactoryImported;
});
