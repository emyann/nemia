/**
 * A card written whole (the Card's update, `PUT /api/namespaces/<factory>/cards/<name>`, which `nemia apply` sends), through the Card
 * door (`replaceCard`), refused as `cardWriteRefusal` says.
 * A verb: Effect programs over the Card and Run doors.
 */
import { modelsText } from '../start/index.ts';
import { Effect } from 'effect';
import { type CardFileRef, type CardWrite, DEFAULT_NAMESPACE } from 'objects';
import { cardFilesJudged, newLabelsJudged } from '../inbox/inbox.store.ts';
import { labelValuesJudged } from '../factory/door/factories.store.ts';
import { Uploads } from '../store-files/uploads.store.ts';
import type { CardWriteRefusal } from '../../contracts/card-write.contract.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { RunDoor, runRefs } from '../runs/runs.store.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { cardRepoFixes, cardRunFixes, noCardFixes, queueWriteFixes, startedFixes } from '../fixes/index.ts';
import { tried } from '../runtime-client.ts';
import { contextRefusal } from '../start/index.ts';
import { cardWriteRefusal } from './card-write.ts';
import { CardName } from '../inbox/inbox.model.ts';
import {
  cardFileReplaced,
  cardText,
  cardWorkflowRefusal,
  afterLine,
  fromLine,
  holdsItsCard,
  inboxNameRefusal,
  parseInboxCard,
  startedRefusal,
  type InboxCard,
} from '../inbox/index.ts';

/**
 * What `replaceCard` did: the card as it reads now, its file, the card's text as written (as it would be, under a dry run), and whether
 * the file was written, or under a dry run would be (a write that changed nothing is not).
 */
export type CardReplaced = { card: InboxCard; file: string; written: boolean; text: string };

/** Each refusal of a card's whole write, with its ways out where they are commands. */
const refusalOf = (refusal: CardWriteRefusal, card: InboxCard, started: readonly string[]) => {
  switch (refusal) {
    case 'started':
      return new Conflict({
        details: { kind: 'Card', name: card.name, users: started, remedies: startedFixes(card.name, card.factory) },
        message: startedRefusal(card, started),
      });
    case 'stale':
      return new Conflict({
        details: { kind: 'Card', name: card.name },
        message: `the card ${card.name} has changed since it was read: read it again (nemia get card ${card.name} -o yaml), make the change on what it holds now, and write that`,
      });
    case 'queued':
      return new Invalid({
        details: {
          kind: 'Card',
          name: card.name,
          causes: [{ reason: 'FieldValueInvalid', field: 'spec.queued' }],
          remedies: queueWriteFixes(card.name, card.queued !== undefined, card.factory),
        },
        message: `spec.queued of the card ${card.name} is not what the card has (${card.queued ?? 'unset'}), and a write sends it back as read`,
      });
    case 'repo':
      return new Invalid({
        details: {
          kind: 'Card',
          name: card.name,
          causes: [{ reason: 'FieldValueNotSupported', field: 'spec.repo' }],
          remedies: cardRepoFixes(card.factory),
        },
        message: `spec.repo of the card ${card.name} is retired: a card names its factory and its workflow, and the factory places its run. Send the card's repo back as read (${card.repo ?? 'unset'}) or leave it out`,
      });
    case 'empty':
      return new Invalid({
        details: { kind: 'Card', name: card.name, causes: [{ reason: 'FieldValueRequired', field: 'spec.body' }] },
        message: `spec.body of the card ${card.name} is empty: a card's body is its run's brief; write what the run is asked to do`,
      });
  }
};

/**
 * A `spec.workflow` changed to what is no workflow's name (`cardWorkflowRefusal`); none sent, or the card's own sent back, is no
 * change.
 */
const workflowWriteRefusal = (sent: string | undefined, now: string | undefined) =>
  sent === undefined || sent === now ? undefined : cardWorkflowRefusal('spec.workflow', sent, 'Nothing was written.');

/**
 * The files `refs` names, each with the name it takes — the one given, else its File's own — and the size of the File its id names in
 * `namespace`'s files, null where none is kept there: what `cardFilesJudged` judges. A program given no store's root (`StoreRoot`), nor
 * the uploads' memory, finds no File kept.
 * @param namespace The card's namespace, its factory or `default`, whose Files the ids name.
 * @param refs The files, each a File's id and the name it takes where one is given.
 */
export const filesKept = Effect.fn('filesKept')(function* (namespace: string, refs: readonly CardFileRef[]) {
  const door = yield* Uploads;
  return yield* Effect.forEach(refs, (ref) =>
    Effect.map(
      Effect.orElseSucceed(door.uploads.read(namespace, ref.file), () => undefined),
      (at) => ({
        name: ref.name ?? at?.file.name ?? ref.file,
        file: ref.file,
        size: at?.file.size ?? null,
      }),
    ),
  );
});

/**
 * The card `name` of `namespace`, read for a write, with its file, its text and the runs started from it: refused `Invalid` for a name no
 * card may have, and `NotFound` where no card of that name is in the namespace.
 * @param name The card's name.
 * @param namespace Its namespace, its factory or `default`.
 */
const cardToWrite = Effect.fn('cardToWrite')(function* (name: string, namespace: string) {
  const refused = inboxNameRefusal(name);
  if (refused)
    return yield* Effect.fail(
      new Invalid({ details: { kind: 'Card', name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] }, message: refused }),
    );
  const door = yield* CardDoor;
  const card$ = CardName.read(name);
  const file = yield* door.cards.where(card$);
  const text = yield* door.cards.read(card$);
  const card = text === null ? null : yield* tried(() => parseInboxCard(`${name}.md`, text));
  if (text === null || card === null || (card.factory ?? DEFAULT_NAMESPACE) !== namespace)
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Card', name, remedies: noCardFixes() },
        message: `no card ${name} in the namespace ${namespace}, a card's namespace being its factory, default for one that names none`,
      }),
    );
  const claims = yield* (yield* RunDoor).runs.claims();
  const started = (yield* runRefs({ card: card.name })).filter((r) => holdsItsCard(r, claims)).map((r) => r.id);
  return { card, card$, file, started, text };
});

/**
 * The labels a card is written with: `sent` where it sends some, else the card's own, judged for each one it changes
 * (`newLabelsJudged`, `labelValuesJudged`).
 * @param namespace The card's namespace.
 * @param card The card as it stands.
 * @param sent The labels the write sends, undefined where it sends none.
 */
const labelsJudged = Effect.fn('labelsJudged')(function* (
  namespace: string,
  card: InboxCard,
  sent: Readonly<Record<string, string>> | undefined,
) {
  const labels = sent ?? card.labels ?? {};
  const standing: Readonly<Record<string, string>> = card.labels ?? {};
  const changed = Object.fromEntries(Object.entries(labels).filter(([key, value]) => standing[key] !== value));
  yield* newLabelsJudged(changed, 'Nothing was written.');
  yield* labelValuesJudged(namespace === DEFAULT_NAMESPACE ? undefined : namespace, changed, 'Nothing was written.');
  return labels;
});

/**
 * The card `name` of the namespace `namespace` (its factory, `default` for a card that names none) written whole from `write` (the Card's
 * update): its `workflow:`, `gate:`, `model:`, `from:`, `after:`, `files:` and body as `write.spec` says — a key it leaves out taken off
 * — its labels as `write.metadata.labels` says where it says (`{}` takes them all off; absent keeps them), its `queued:` and `factory:`
 * kept, and an old card's retired `repo:` written back only where `spec.repo` sends it as read, taken off where it is left out. Written
 * through the Card door as the card's whole write (`nemia apply`) writes one (`cardText`), and not written at all where the file would
 * read the same, so a write of every key as it is leaves the file and its `resourceVersion` as they were.
 *
 * Refused before anything is written, exit 2: a name that is not a card's (`inboxNameRefusal`), no card of that name in the namespace
 * (`NotFound`), a card that does not read, and what `cardWriteRefusal` refuses — a started card and a stale `resourceVersion` (`Conflict`,
 * the version compared with the revision the card stands at now (`CardDoor`'s `revision`), which the api
 * serves), a `queued` changed, a retired `repo` set or changed, and no body (`Invalid`) — then a `spec.workflow` changed to what is no
 * workflow's name (`cardWorkflowRefusal`; an old
 * card's path sent back as read is kept), what `contextRefusal` refuses of `spec.from` (a run the store does not have, `NotFound`), and
 * what `parseInboxCard` refuses of the card it would write (`Invalid`): a bad label, say; and a label it changes whose key the factory
 * names with a value it does not take (`labelValuesJudged`, `Invalid`), a value that stands on the card sent back as it is never judged.
 * Under `dryRun` every one of these is judged and the Card door is not asked to rewrite: the answer is what the write would make.
 * @param name The card's name.
 * @param namespace Its namespace, its factory or `default`.
 * @param write The whole card to write, as the Card's update sends it.
 * @param dryRun Whether to judge only: the file and its revision are left as they are.
 */
export const replaceCard = Effect.fn('replaceCard')(function* (name: string, namespace: string, write: CardWrite, dryRun = false) {
  const { card, card$, file, started } = yield* cardToWrite(name, namespace);
  const door = yield* CardDoor;
  const runDoor = yield* RunDoor;
  const { spec, metadata } = write;
  const refusal = cardWriteRefusal({
    started: started.length > 0,
    versionNow: String((yield* door.cards.revision(card$)) ?? 0),
    ...(metadata.resourceVersion !== undefined ? { versionSent: metadata.resourceVersion } : {}),
    ...(card.queued !== undefined ? { queuedNow: card.queued } : {}),
    ...(spec.queued !== undefined ? { queuedSent: spec.queued } : {}),
    ...(card.repo !== undefined ? { repoNow: card.repo } : {}),
    ...(spec.repo !== undefined ? { repoSent: spec.repo } : {}),
    ...(spec.body !== undefined ? { body: spec.body } : {}),
  });
  if (refusal !== null) return yield* Effect.fail(refusalOf(refusal, card, started));
  const refusedWorkflow = workflowWriteRefusal(spec.workflow, card.workflow);
  if (refusedWorkflow !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name: card.name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.workflow' }] },
        message: refusedWorkflow,
      }),
    );
  const ids = new Set(yield* runDoor.runs.ids());
  const refusedRuns = contextRefusal(spec.from ?? [], [], (id) => ids.has(id), cardRunFixes, undefined, 'spec.from', 'spec.from');
  if (refusedRuns) return yield* Effect.fail(refusedRuns);
  const files = yield* cardFilesJudged(card.name, yield* filesKept(namespace, spec.files ?? []), card.files ?? [], started.length > 0);
  const labels = yield* labelsJudged(namespace, card, metadata.labels);
  const written = yield* tried(() =>
    cardText(
      { ...card, body: spec.body ?? '' },
      {
        workflow: spec.workflow,
        repo: spec.repo,
        gate: spec.gate,
        model: spec.model && modelsText(spec.model),
        from: fromLine(spec.from),
        after: afterLine(spec.after),
        labels: { ...labels },
        files,
      },
    ),
  );
  const same = written === (yield* tried(() => cardText(card, {})));
  const next = yield* tried(() => parseInboxCard(`${name}.md`, written));
  if (!same && !dryRun) yield* door.cards.rewrite(card$, written);
  const out: CardReplaced = { card: next, file, written: !same, text: written };
  return out;
});

/**
 * The card `name` of `namespace` with `files` attached beside those it carries, through the Card door: a file it carries whose File is
 * no longer kept, and whose name one of `files` takes, is replaced by it (`cardFileReplaced`), which is how a start refused for a gone
 * File is answered; then refused as `cardFilesJudged` judges the whole (a started card, `Conflict`; a name given twice beside a kept File,
 * or an unkept File, `Invalid`), nothing written then.
 * @param name The card's name.
 * @param namespace Its namespace, its factory or `default`, whose Files the ids name.
 * @param files The files to attach, each a File's id and the name it takes, the File's own where none is given.
 */
export const attachToCard = Effect.fn('attachToCard')(function* (name: string, namespace: string, files: readonly CardFileRef[]) {
  const { card, card$, file, started } = yield* cardToWrite(name, namespace);
  const held = card.files ?? [];
  const attached = yield* filesKept(namespace, files);
  const staying = (yield* filesKept(namespace, held)).filter((h) => !cardFileReplaced(h, attached));
  const judged = yield* cardFilesJudged(card.name, [...staying, ...attached], held, started.length > 0);
  const written = yield* tried(() => cardText(card, { files: judged }));
  yield* (yield* CardDoor).cards.rewrite(card$, written);
  const out: CardReplaced = { card: parseInboxCard(`${name}.md`, written), file, written: true, text: written };
  return out;
});

/**
 * The card `name` of `namespace` with the files of `names` taken off, through the Card door: refused `Conflict` for a started card, and
 * `NotFound` for a name the card carries no file under, nothing written then.
 * @param name The card's name.
 * @param namespace Its namespace, its factory or `default`.
 * @param names The names of the files to take off, as the card carries them.
 */
export const detachFromCard = Effect.fn('detachFromCard')(function* (name: string, namespace: string, names: readonly string[]) {
  const { card, card$, file, started } = yield* cardToWrite(name, namespace);
  const held = card.files ?? [];
  const unknown = names.find((n) => !held.some((f) => f.name === n));
  if (unknown !== undefined)
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Card', name, causes: [{ reason: 'FieldValueNotFound', field: `spec.files[${unknown}]` }] },
        message: `the card ${name} carries no file named ${unknown}: it carries ${held.map((f) => f.name).join(', ') || 'none'}. List them with nemia inbox files ${name}. Nothing was written.`,
      }),
    );
  const left = held.filter((f) => !names.includes(f.name));
  const judged = yield* cardFilesJudged(card.name, yield* filesKept(namespace, left), held, started.length > 0);
  const written = yield* tried(() => cardText(card, { files: judged }));
  yield* (yield* CardDoor).cards.rewrite(card$, written);
  const out: CardReplaced = { card: parseInboxCard(`${name}.md`, written), file, written: true, text: written };
  return out;
});
