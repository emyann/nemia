/**
 * The Card door: the one way a program reads and writes a card of the inbox and the tick's tries of a queued one — an Effect service,
 * `CardDoor`, whose methods take a card's name as `CardName` and answer an Effect failing with a refusal.
 *
 * A card is a row of the keyspace's `cards` table, holding the very text a person wrote and when it was filed (`filedAt`,
 * kept across a write back), and the tick's try of a queued one is a row of its own, in `card_tries`; the Files a card's text names are
 * rows of `card_files`, written in the card's transaction, so the keyspace refuses their delete while the card stands. The rooted door
 * and the memory stand-in (`cardDoorMemory`, `memory.store.ts`, over a keyspace in memory) are both `cardRecords` under `cardDoorOver`,
 * so each write is checked the one way on both: a new card's name as `CardName.OnCreate` checks it, and its text read as a card
 * (`parseInboxCard`, the reader the model's `Card` says holds its invariants — a queued card names its workflow, `from:` names each run
 * once), or `Invalid` names what is broken and nothing is written; a card already at a new one's name is `AlreadyExists`, and a card
 * written back that is not there `NotFound`. A try is written under a name `CardName.OnCreate` checks, and decoded through the model's
 * `MissedStart`. The walks of `test/card-walks.ts` hold both to one table.
 *
 * A store's card files (`<root>/inbox/<name>.md`, filed at the file's change time) and the tick's tries (`<root>/queue/<name>.json`) are
 * imported by the kind's import (`CARD_FILES`, `src/keyspace/import.store.ts`), level-triggered, so a card a person drops into `inbox/`
 * by hand is filed at the next read, and moved aside under `<root>/imported/`; any other entry of the inbox is left where it is. A card
 * is named in a message by the command that shows it (`where`).
 *
 * The door's default is rooted (`rootedDoor`): the keyspace at the store's root the program is given (`StoreRoot`), refused where it
 * was given none (`test/root-given.test.ts`). One run per card is the Run door's to hold, at its create (`cardStartedTwice`,
 * `src/runs/runs.store.ts`): only that door knows whether a run's record stands.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer, Option, Schema } from 'effect';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { AlreadyExists, Conflict, NotFound, type Refusal } from '../refusal/refusal.ts';
import { cardLabels, inboxNameOf, parseInboxCard, type MissedStart } from '../inbox/index.ts';
import { CardName, MissedStart as MissedStartModel } from '../inbox/inbox.model.ts';
import { asideOf, entriesIn, kindKeyspace, kindKeyspaceHeld, namesIn, type ImportKind } from '../keyspace/import.store.ts';
import { dropDocRow, docRow, docRows, putDocRow, type DocRow } from '../keyspace/rows.store.ts';
import { labelled, labelsDrop, labelsWritten, type LabelSelectors } from '../keyspace/labels.store.ts';
import type { KeyRefused, Keyspace, KeyTxn } from '../keyspace/keyspace.store.ts';
import { DEFAULT_NAMESPACE, FILE_ID_PREFIX } from 'objects';

/** One card of the inbox as the door lists it: its file, its text, when it was filed and the revision of its record. */
export type CardEntry = { file: string; text: string; filedAt: string; revision: number };

/** The Card door's shape: the inbox's cards and the tick's tries of a queued card's start, each method answering an Effect. */
export type CardDoorShape = {
  readonly cards: {
    /**
     * The inbox's cards, by their name and `.md` (`file`), sorted, each with its text, when it was filed (`filedAt`) and the revision of
     * its record, all from the one read of the keyspace. None when there is no card yet.
     */
    readonly entries: () => Effect.Effect<Array<CardEntry>, Refusal>;
    /**
     * The head of the keyspace the cards are held in: it moves on every write to a card, a try, a claim, a factory or a run's record, so
     * a judgement of the inbox kept at one head is stale at another. Zero where there is no keyspace yet.
     */
    readonly head: () => Effect.Effect<number, Refusal>;
    /** The text of the card `name`, or null when it is not there. */
    readonly read: (name: CardName) => Effect.Effect<string | null, Refusal>;
    /** When the card `name` was filed, as an ISO time, kept across a write back. Null when it is gone. */
    readonly filedAt: (name: CardName) => Effect.Effect<string | null, Refusal>;
    /**
     * The revision the card `name` stands at: the highest of its record, its try and its claim, one removed counted at the revision
     * that removed it; null where it is not there.
     */
    readonly revision: (name: CardName) => Effect.Effect<number | null, Refusal>;
    /** When the inbox's entry `file` (as `entries` lists it) was filed, as an ISO time; null when it is gone or names no card. */
    readonly entryAt: (entry: { readonly file: string }) => Effect.Effect<string | null, Refusal>;
    /** The text of the inbox's entry `file` (as `entries` lists it); null when it is gone or names no card. */
    readonly entryText: (entry: { readonly file: string }) => Effect.Effect<string | null, Refusal>;
    /**
     * File a person's card, exclusively: how a message names it (`where`). A card already at its name is `AlreadyExists`, and left as
     * it is.
     */
    readonly add: (name: CardName, text: string) => Effect.Effect<string, Refusal>;
    /** Write the card `name` whole, keeping its filing time. `NotFound` when it is not there. */
    readonly rewrite: (name: CardName, text: string) => Effect.Effect<void, Refusal>;
    /** Remove the card `name`: false when it is not there. */
    readonly drop: (name: CardName) => Effect.Effect<boolean, Refusal>;
    /**
     * The names of the cards that `selectors` select (the clauses of one all hold, one selector of them does) and that are in `namespace`
     * (a card's factory, `default` for one that names none; any where none is given), answered by a query over their rows of `labels`:
     * every card where neither is given. A card whose labels are not indexed yet, one a store of before the table holds, is indexed first.
     */
    readonly selected: (selectors: LabelSelectors, namespace: string | undefined) => Effect.Effect<ReadonlySet<string>, Refusal>;
    /** How a message names the card `name`: the command that shows it (`nemia get card <name>`). */
    readonly where: (name: CardName) => Effect.Effect<string, Refusal>;
  };
  readonly tries: {
    /** The tick's tries of a queued card's start that did not happen, by card name. One that does not read as a try is none. */
    readonly list: () => Effect.Effect<Map<string, MissedStart>, Refusal>;
    /** Write down the tick's try of the card `name`, whole over the one there: the tick's alone. */
    readonly put: (name: CardName, tried: MissedStart) => Effect.Effect<void, Refusal>;
    /** Remove the tick's try of the card `name`, there or not: the tick's alone. */
    readonly drop: (name: CardName) => Effect.Effect<void, Refusal>;
  };
};

/**
 * A card already at a new card's name, as a refusal.
 * @param name The new card's name, which the fix's command names.
 * @param file How a message names the card filed already (`where`), the command that shows it.
 */
const cardTaken = (name: string, file: string) =>
  new AlreadyExists({
    details: { kind: 'Card', name },
    message: `a card ${name} is filed already (${file}): file the new one under another name, or drop that one with nemia delete cards/${name}`,
  });

/**
 * No card at the name a write back names, as a refusal.
 * @param name The card's name the write back names.
 */
const noCardToRewrite = (name: string) =>
  new NotFound({
    details: { kind: 'Card', name },
    message: `there is no card ${name} to write back: file it with nemia inbox add, or name a card nemia get cards lists. Nothing was written.`,
  });

/** A name a card or a try is written under, as `CardName.OnCreate` checks it. */
const nameChecked = checked(CardName.OnCreate, (name: string) => ({
  words: `a card under ${JSON.stringify(name)}`,
  kind: 'Card',
  name,
  field: 'metadata.name',
}));

/**
 * The text of a card written, read as a card (`parseInboxCard`): refused `Invalid` naming the file and the fix. The reader is where the
 * model's `Card` says its invariants are held — a queued card names its workflow, `from:` names each run once — so no decode through
 * `Card` after it could refuse a text it let through.
 */
const textChecked = (name: string, text: string) => fromThrow(() => void parseInboxCard(`${name}.md`, text));

/** A try written: what the model's `MissedStart` refuses of it. */
const tryChecked = (name: string) => checked(MissedStartModel, () => ({ words: `the try of the card ${name}`, kind: 'Card', name }));

/**
 * The door over `door`: each write's name and text checked before it is written.
 * @param door The cards and tries as the door's shape, read and written through.
 */
export function cardDoorOver(door: CardDoorShape) {
  return {
    ...door,
    cards: {
      ...door.cards,
      add: (name, text) =>
        Effect.gen(function* () {
          yield* nameChecked(name);
          yield* textChecked(name, text);
          return yield* door.cards.add(name, text);
        }),
      rewrite: (name, text) => Effect.andThen(textChecked(name, text), door.cards.rewrite(name, text)),
    },
    tries: {
      ...door.tries,
      put: (name, tried) =>
        Effect.gen(function* () {
          yield* nameChecked(name);
          yield* tryChecked(name)(tried);
          return yield* door.tries.put(name, tried);
        }),
    },
  } satisfies CardDoorShape;
}

/**
 * The inbox of the store `home`: where its cards are filed.
 * @param home The store's root folder.
 */
const inboxAt = (home: string) => path.join(home, 'inbox');

/** The tick's tries of the store `home` before the keyspace: outside the inbox, which is a person's. */
const queueAt = (home: string) => path.join(home, 'queue');

/** A card's record: the text a person wrote, and when it was filed. */
const CardRecord = Schema.Struct({ text: Schema.String, filedAt: Schema.String });

/** A card's record as its value reads, or none where it does not. */
const cardIn = Schema.decodeUnknownOption(Schema.fromJsonString(CardRecord));

/**
 * The namespace and the labels a selector reads of the card `name` as a card record's value held it, or null where the value is no card
 * that reads: what a watch resumed from a revision asks of a card removed or relabelled since, to know whether the watcher held it.
 * @param name The card's name.
 * @param value The value of the card's record (the `cards` row) as of the revision asked.
 */
export const cardHeld = (name: string, value: string) => {
  const record = cardIn(value);
  if (Option.isNone(record)) return null;
  try {
    const card = parseInboxCard(`${name}.md`, record.value.text);
    return {
      namespace: card.factory ?? DEFAULT_NAMESPACE,
      labels: cardLabels({ labels: card.labels ?? {}, workflow: card.workflow ?? null, factory: card.factory ?? null }),
    };
  } catch {
    return null;
  }
};

/** A try as the tick writes it; any key beside these is left unread. */
const missedStartIn = Schema.decodeUnknownOption(Schema.fromJsonString(MissedStartModel));

/**
 * The name of the card `given` is a path to, in the store `home` — any path under its inbox, `<inbox>/<name>.md` or `<inbox>/<name>`,
 * links resolved on the way to both — or null for a path outside it, and for text: the inverse of `where`.
 * @param home The store's root folder.
 * @param given The path, relative to the working folder or absolute.
 */
export function cardNameAt(home: string, given: string) {
  const real = (at: string) => {
    try {
      return fs.realpathSync(at);
    } catch {
      return at;
    }
  };
  const at = path.resolve(given);
  return inboxNameOf(path.join(real(path.dirname(at)), path.basename(at)), real(inboxAt(home)));
}

/**
 * A write raced by another, as a refusal.
 * @param name The card the write was of, where it was of one.
 */
const raced = (name?: string) => (err: KeyRefused) =>
  new Conflict({
    details: { kind: 'Card', ...(name !== undefined ? { name } : {}) },
    message: `${err.key} was written by another while it was written here: run again.`,
  }) satisfies Refusal as Refusal;

/** Every File id written in a card's text, as the File door's prune finds a card's. */
const FILE_IDS = new RegExp(`${FILE_ID_PREFIX}[0-9a-f]{32}`, 'g');

/** The live Files of `tx` whose id `text` names, by namespace and name: what the card's `card_files` rows hold. */
const filesNamed = (tx: KeyTxn, text: string) => {
  const ids = [...new Set(text.match(FILE_IDS) ?? [])];
  if (ids.length === 0) return Effect.succeed([] as readonly { readonly namespace: string; readonly name: string }[]);
  return tx.rows.all<{ readonly namespace: string; readonly name: string }>(
    `SELECT namespace, name FROM files WHERE name IN (${ids.map(() => '?').join(', ')}) ORDER BY namespace, name`,
    ids,
  );
};

/**
 * The labels a selector reads of the card `name` with `text`, as the listing reads them (`cardLabels`): its own, its workflow and its
 * factory, `default` where it names none; those of a text that does not read as a card are the default factory alone.
 * @param name The card's name.
 * @param text The card's text.
 */
const labelsOfText = (name: string, text: string) => {
  try {
    const card = parseInboxCard(`${name}.md`, text);
    return cardLabels({ labels: card.labels ?? {}, workflow: card.workflow ?? null, factory: card.factory ?? null });
  } catch {
    return { factory: DEFAULT_NAMESPACE };
  }
};

/**
 * The card `name` unindexed: its labels deleted (its `card_files` rows go with the card's row), in the transaction `tx` is.
 * @param tx The transaction.
 * @param name The card's name.
 */
export const cardUnindexed = (tx: KeyTxn, name: string) => labelsDrop(tx, 'Card', '', name);

/**
 * The card `name`'s `card_files` rows made again from `text`, the Files its text names that are live, and its rows of `labels`, as its
 * text says them, in the transaction `tx` is.
 * @param tx The transaction.
 * @param name The card's name.
 * @param text The card's text.
 */
export const cardIndexed = (tx: KeyTxn, name: string, text: string) =>
  Effect.gen(function* () {
    yield* labelsWritten(tx, 'Card', '', name, labelsOfText(name, text));
    yield* tx.rows.run('DELETE FROM card_files WHERE card_namespace = ? AND card = ?', ['', name]);
    for (const file of yield* filesNamed(tx, text))
      yield* tx.rows.run('INSERT INTO card_files (card_namespace, card, namespace, file) VALUES (?, ?, ?, ?)', [
        '',
        name,
        file.namespace,
        file.name,
      ]);
  });

/** How a message names the card `name`: the command that shows it. */
const shownBy = (name: string) => `nemia get card ${name}`;

/** The card's name an entry's `file` names (`<name>.md`), or none. */
const nameOfEntry = (file: string) => (file.endsWith('.md') ? file.slice(0, -'.md'.length) : undefined);

/** The tries of the keyspace `held` holds, as the door's `tries`; a write opens it with `open`. */
const triesOf = (open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal>) =>
  ({
    list: () =>
      Effect.gen(function* () {
        const tries = new Map<string, MissedStart>();
        const keyspace = yield* held;
        if (keyspace === undefined) return tries;
        for (const row of yield* docRows(keyspace, 'card_tries')) {
          const r = missedStartIn(row.doc);
          if (Option.isNone(r)) continue;
          const { at, text, repo, why, refused } = r.value;
          tries.set(row.name, { at, text, repo, why, refused });
        }
        return tries;
      }),
    put: (name, tried) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        yield* keyspace
          .within((tx) => putDocRow(tx, 'card_tries', name, { doc: JSON.stringify(tried) }))
          .pipe(Effect.mapError(raced(name)));
      }),
    drop: (name) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return;
        yield* keyspace.within((tx) => dropDocRow(tx, 'card_tries', name)).pipe(Effect.mapError(raced(name)));
      }),
  }) satisfies CardDoorShape['tries'];

/**
 * The door's write back of a card over the keyspace `open` opens: its text replaced and its filing time kept, the Files it names written
 * as `card_files` rows, read and written in one transaction; `NotFound` where there is no card.
 * @param open Opens the keyspace the cards are held in.
 * @param now When a card is filed, as an ISO time, for a record that held none.
 */
const rewriteOf = (open: Effect.Effect<Keyspace, Refusal>, now: () => string) =>
  ((name: CardName, text: string) =>
    Effect.gen(function* () {
      const keyspace = yield* open;
      const done = yield* keyspace
        .within((tx) =>
          Effect.gen(function* () {
            const there = yield* docRow(tx, 'cards', name);
            if (there === undefined) return false;
            const was = Option.getOrUndefined(cardIn(there.doc));
            const filedAt = was?.filedAt ?? now();
            yield* tx.put('cards', {
              verb: 'update',
              namespace: '',
              name,
              expected: there.revision,
              columns: { filed_at: filedAt, doc: JSON.stringify({ text, filedAt }) },
              files: [],
            });
            yield* cardIndexed(tx, name, text);
            return true;
          }),
        )
        .pipe(Effect.mapError(raced(name)));
      if (!done) return yield* noCardToRewrite(name);
    })) satisfies CardDoorShape['cards']['rewrite'];

/**
 * A card's row as the door's entry: its file, text, filing time and revision; none for a row that does not read as a card.
 * @param row The row of `cards`.
 */
const entryOf = (row: DocRow) => {
  const card = cardIn(row.doc);
  return Option.isNone(card)
    ? []
    : [{ file: `${row.name}.md`, text: card.value.text, filedAt: card.value.filedAt, revision: row.revision }];
};

/**
 * The cards the keyspace `keyspace` holds that have no row of `labels` indexed, as a store of before the table holds them: each is
 * indexed from its text, once. Derived rows only: no revision moves.
 * @param keyspace The keyspace the cards are held in.
 */
const indexed = (keyspace: Keyspace) =>
  Effect.gen(function* () {
    const lacking = yield* keyspace.rows.all<{ readonly name: string; readonly doc: string }>(
      "SELECT c.name, c.doc FROM cards AS c WHERE NOT EXISTS (SELECT 1 FROM labels AS l WHERE l.kind = 'Card' AND l.namespace = '' AND l.name = c.name AND l.key = 'factory')",
      [],
    );
    if (lacking.length === 0) return;
    yield* keyspace
      .within((tx) =>
        Effect.forEach(
          lacking,
          (row) =>
            labelsWritten(
              tx,
              'Card',
              '',
              row.name,
              labelsOfText(row.name, Option.match(cardIn(row.doc), { onNone: () => '', onSome: (r) => r.text })),
            ),
          { discard: true },
        ),
      )
      .pipe(Effect.mapError(raced()));
  });

/**
 * The door's `selected` over the keyspace `held` holds: the cards' names the selectors and the namespace keep, as the rows of `labels` say.
 * @param held The keyspace a read reads, or undefined where the store holds none yet.
 */
const selectedOf = (held: Effect.Effect<Keyspace | undefined, Refusal>) =>
  ((selectors, namespace) =>
    Effect.gen(function* () {
      const keyspace = yield* held;
      if (keyspace === undefined) return new Set<string>();
      yield* indexed(keyspace);
      const inNamespace = namespace === undefined ? [] : [{ key: 'factory', op: '=' as const, value: namespace }];
      const asked = selectors.length === 0 ? [inNamespace] : selectors.map((clauses) => [...clauses, ...inNamespace]);
      return yield* labelled(keyspace, 'cards', 'Card', namespace === undefined && selectors.length === 0 ? [] : asked);
    })) satisfies CardDoorShape['cards']['selected'];

/**
 * The cards and tries of the keyspace `open` opens when a method runs, as the door's shape. A read asks `held`, and answers none where it
 * answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the cards are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 * @param now When a card is filed, as an ISO time.
 */
export function cardRecords(
  open: Effect.Effect<Keyspace, Refusal>,
  held: Effect.Effect<Keyspace | undefined, Refusal> = open,
  now: () => string = () => new Date().toISOString(),
) {
  const recordOf = (name: string) =>
    Effect.gen(function* () {
      const keyspace = yield* held;
      const row = keyspace === undefined ? undefined : yield* docRow(keyspace, 'cards', name);
      return row === undefined ? undefined : Option.getOrUndefined(cardIn(row.doc));
    });
  return {
    cards: {
      entries: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          return (yield* docRows(keyspace, 'cards')).flatMap(entryOf);
        }),
      head: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          return keyspace === undefined ? 0 : yield* keyspace.head;
        }),
      read: (name) => Effect.map(recordOf(name), (r) => r?.text ?? null),
      filedAt: (name) => Effect.map(recordOf(name), (r) => r?.filedAt ?? null),
      revision: (name) =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          const own = keyspace === undefined ? undefined : yield* docRow(keyspace, 'cards', name);
          if (keyspace === undefined || own === undefined) return null;
          const tried = yield* keyspace.tableRevision('card_tries', '', name);
          const claimed = yield* keyspace.tableRevision('card_claims', '', name);
          return Math.max(own.revision, tried, claimed);
        }),
      entryAt: ({ file }) => {
        const name = nameOfEntry(file);
        return name === undefined ? Effect.succeed(null) : Effect.map(recordOf(name), (r) => r?.filedAt ?? null);
      },
      entryText: ({ file }) => {
        const name = nameOfEntry(file);
        return name === undefined ? Effect.succeed(null) : Effect.map(recordOf(name), (r) => r?.text ?? null);
      },
      add: (name, text) =>
        Effect.gen(function* () {
          const keyspace = yield* open;
          const filedAt = now();
          yield* keyspace
            .within((tx) =>
              Effect.gen(function* () {
                yield* tx.put('cards', {
                  verb: 'create',
                  namespace: '',
                  name,
                  expected: null,
                  columns: { filed_at: filedAt, doc: JSON.stringify({ text, filedAt }) },
                  files: [],
                });
                yield* cardIndexed(tx, name, text);
              }),
            )
            .pipe(Effect.mapError((err) => (err.refusal === 'exists' ? cardTaken(name, shownBy(name)) : raced(name)(err))));
          return shownBy(name);
        }),
      rewrite: rewriteOf(open, now),
      drop: (name) =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return false;
          return yield* keyspace
            .within((tx) => Effect.tap(dropDocRow(tx, 'cards', name), () => cardUnindexed(tx, name)))
            .pipe(Effect.mapError(raced(name)));
        }),
      selected: selectedOf(held),
      where: (name) => Effect.succeed(shownBy(name)),
    },
    tries: triesOf(open, held),
  } satisfies CardDoorShape;
}

/**
 * The card files of a store from before the keyspace — and a card a person drops into the inbox by hand — `inbox/<name>.md`, filed at
 * the file's change time, and the tick's tries, `queue/<name>.json`: what the kind's import takes up. A card's text is taken as it is,
 * and checked as a card when it is read; a try that is not JSON stays where it is. An entry of the inbox that is no card — a folder, a
 * file that is no `.md` — stays where it is, said in the log (`strays`); a hidden file is not.
 */
export const CARD_FILES: ImportKind = {
  name: 'cards',
  folders: (home) => [inboxAt(home), queueAt(home)],
  files: (home) => [
    ...namesIn(inboxAt(home), '.md')
      .filter((name) => Option.isSome(Schema.decodeUnknownOption(CardName.OnCreate)(name)))
      .map((name) => {
        const file = path.join(inboxAt(home), `${name}.md`);
        return {
          file,
          row: { table: 'cards' as const, namespace: '', name },
          aside: asideOf(home, file),
          read: (text: string) => {
            const at = fs.statSync(file, { throwIfNoEntry: false })?.mtime.toISOString() ?? new Date().toISOString();
            return {
              columns: { filed_at: at, doc: JSON.stringify({ text, filedAt: at }) },
              then: (tx: KeyTxn) => cardIndexed(tx, name, text),
            };
          },
        };
      }),
    ...namesIn(queueAt(home), '.json')
      .filter((name) => Option.isSome(Schema.decodeUnknownOption(CardName.OnCreate)(name)))
      .map((name) => {
        const file = path.join(queueAt(home), `${name}.json`);
        return {
          file,
          row: { table: 'card_tries' as const, namespace: '', name },
          aside: asideOf(home, file),
          read: (text: string) =>
            Option.isSome(missedStartIn(text)) ? { columns: { doc: text.trim() } } : { unreadable: 'it is no try of a card' },
        };
      }),
  ],
  strays: (home) =>
    entriesIn(inboxAt(home))
      .filter((entry) => !entry.startsWith('.'))
      .filter((entry) => !(entry.endsWith('.md') && fs.statSync(path.join(inboxAt(home), entry)).isFile()))
      .map((entry) => ({
        entry: path.join(inboxAt(home), entry),
        why: 'a card is a file <name>.md, and this is none: file the idea with nemia inbox add',
      })),
};

/** The Card door over the keyspace at the store `root`. */
const cardsAt = (root: string) => cardDoorOver(cardRecords(kindKeyspace(root, CARD_FILES), kindKeyspaceHeld(root, CARD_FILES)));

/**
 * The Card door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the files at the
 * store's root the program is given, refused `Invalid` where it was given none — and a test gives `cardDoorMemory()` with no root at all
 * (`docs/architecture.md`, *The Card door*).
 */
export const CardDoor = Context.Reference<CardDoorShape>('agent-orchestrator/CardDoor', {
  defaultValue: () => rootedDoor(cardsAt, 'Card door'),
});

/**
 * The Card door over the keyspace of the store `root`, as a layer: for a program that names its root by the door, not by `StoreRoot`.
 * @param root The store's root folder.
 */
export const cardDoorAt = (root: string) => Layer.succeed(CardDoor)(cardsAt(root));

/**
 * The inbox's cards written into `dir` as files, `<name>.md` each holding the card's text, replacing what was there: the read-only view a
 * step that reads the inbox (`reads: inbox`) is filed with, now that a card is a record and no file.
 * @param dir The folder the view is written to, absolute.
 */
export const cardsViewed = (dir: string) =>
  Effect.gen(function* () {
    const entries = yield* (yield* CardDoor).cards.entries();
    yield* fromThrow(() => {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      for (const entry of entries) fs.writeFileSync(path.join(dir, entry.file), entry.text, { mode: 0o400 });
    });
  });
