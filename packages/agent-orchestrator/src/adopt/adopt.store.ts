/**
 * A takeover's reads and writes on the store `home`: what it is judged against (`adoptionAt`) — the render's wiring, the cards filed for
 * the factory and whether each was started, a base or tree already there, the store's rules it would leave
 * unread — the digest of the plan a person previewed (`planDigest`), and the render staged as the factory's base, and as its tree with the
 * factory's own instruction (`stageAdoption`). The judgement is `adopt.ts`'s; the verbs, `adopt.verb.ts`'s.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Effect } from 'effect';
import { otherTemplateFixes, type RefusedCall } from '../fixes/index.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { RunDoor, runRefs } from '../runs/runs.store.ts';
import { holdsItsCard, parseInboxCard } from '../inbox/index.ts';
import { DEFAULT_INSTRUCTION, type Factory, type FactoryTemplate } from '../factory/factory.ts';
import { ownInstruction } from '../factory/own-instruction.store.ts';
import { readRules, rulesAtHome } from '../factory/rules/rules.store.ts';
import { appliedDir, digestOf, entriesIn, stageFolder, treeDir, treeWiringOf, type Entry } from '../factory/applied/applied.store.ts';
import type { Adoption, AdoptedCard } from './adopt.ts';

/** A template rendered with a factory's settings, as `renderedAt` answers it: its version, its settings, and its files. */
type RenderedAt = { version: string; params: Readonly<Record<string, string | number | boolean>>; entries: readonly Entry[] };

/**
 * What a takeover of a factory reads besides its judgement's input: its store rules' file, where they say words; whether it has an
 * instruction of its own; and the tree it will run from.
 */
type AdoptionRead = { adoption: Adoption; rules: string | null; instruction: boolean; tree: readonly Entry[] };

/** The tree of a takeover: the render's `entries`, the factory's own instruction in place of theirs, and none where it has `none`. */
const treeKeeping = (entries: readonly Entry[], instruction: string | null) =>
  [
    ...entries.filter(({ path: at }) => at !== DEFAULT_INSTRUCTION),
    ...(instruction === null ? [] : [{ path: DEFAULT_INSTRUCTION, bytes: Buffer.from(instruction) }]),
  ].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) satisfies Entry[];

/** The digest of the folder `dir`, or null where it is not there. */
const folderDigest = (dir: string) => (fs.existsSync(dir) ? digestOf(entriesIn(dir)) : null);

/** The card `text` in the inbox's `file` as a takeover reads it, or none where it is no card or does not read: no start reads it either. */
function cardIn(file: string, text: string) {
  if (!file.endsWith('.md') || file.includes('/')) return undefined;
  try {
    return parseInboxCard(file, text);
  } catch {
    return undefined;
  }
}

/**
 * What taking `factory` over by `render` is judged against, read off the store `home` and its doors (`AdoptionRead`). A card counts when
 * its `factory:` names this factory, its workflow by its folder's name as a start judges it attached, and started where a run's record
 * says it was started from it. Refused: a render that holds no `factory.json`, or one that does not read (`Invalid`), its
 * way out another template in `call` made again; and an instruction of the factory's own that is there and does not read (`Conflict`),
 * since its tree would lose it; each then `notDone`.
 */
export const adoptionAt = Effect.fn('adoptionAt')(function* (
  home: string,
  factory: Factory,
  render: RenderedAt,
  notDone: string,
  call: RefusedCall,
) {
  const read = treeWiringOf(render.entries);
  if (!('wiring' in read))
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: 'Factory',
          name: factory.name,
          causes: [{ reason: 'FieldValueInvalid', field: 'factory.json' }],
          remedies: otherTemplateFixes(call),
        },
        message: `the template's render ${'error' in read ? `has a factory.json that does not read: ${read.error}` : 'holds no factory.json, the wiring a tree runs by'}. ${notDone}`,
      }),
    );
  const own = yield* ownInstruction(factory);
  if (own.error !== null)
    return yield* Effect.fail(new Conflict({ message: `${own.error} ${notDone}`, details: { kind: 'Factory', name: factory.name } }));
  const tree = treeKeeping(render.entries, own.words);
  const claims = yield* (yield* RunDoor).runs.claims();
  const runs = yield* runRefs({ fromCard: true });
  const startedFrom = new Set(runs.flatMap((r) => (r.from === undefined || !holdsItsCard(r, claims) ? [] : [r.from.inbox])));
  const cards: AdoptedCard[] = (yield* (yield* CardDoor).cards.entries()).flatMap(({ file, text }) => {
    const card = cardIn(file, text);
    if (card === undefined || card.factory !== factory.name) return [];
    return [
      {
        name: card.name,
        workflow: card.workflow === undefined ? null : path.basename(card.workflow),
        started: startedFrom.has(card.name),
      },
    ];
  });
  const rulesFile = rulesAtHome(home, factory);
  const adoption: Adoption = {
    wiring: read.wiring,
    cards,
    leftovers: { base: folderDigest(appliedDir(home, factory.name)), tree: folderDigest(treeDir(home, factory.name)) },
    written: { base: digestOf(render.entries), tree: digestOf(tree) },
  };
  return {
    adoption,
    rules: readRules(rulesFile).words === null ? null : rulesFile,
    instruction: own.words !== null,
    tree,
  } satisfies AdoptionRead;
});

/**
 * The digest of a takeover's plan: the factory's record as it is now, the template's source, its version and settings, and its render.
 * Any of them changed between the preview and the takeover changes it. The cards and runs, which change by the minute, are judged again
 * at the takeover instead. An upgrade's plan gives `from`, the name of the template its base holds, where it is a switch onto another,
 * hashed after the rest only then: a takeover's digest, and a same-template upgrade's, are the bytes they were.
 * @param factory The factory as the Factory door reads it now, its record hashed as it is.
 * @param render The template rendered with the factory's settings: its version, its settings and its files.
 * @param source The template's source as the person named it: a folder, an archive or a builtin's name.
 * @param from The name of the template the base holds, given only on an upgrade that switches onto another; undefined otherwise.
 */
export function planDigest(factory: Factory, render: RenderedAt, source: string, from?: string) {
  const hash = createHash('sha256');
  hash.update(JSON.stringify([source, render.version, render.params, digestOf(render.entries)]));
  hash.update('\0');
  hash.update(JSON.stringify(factory));
  if (from !== undefined) hash.update(`\0switch from ${from}`);
  return `sha256:${hash.digest('hex')}`;
}

/**
 * The digest of the plan of a factory `name` made from a template (`nemia factory add --dry-run`): the template as the factory records it,
 * pinned where a catalog's, the version, the settings and the files rendered.
 * @param name The factory to make.
 * @param render The template rendered with the settings given.
 * @param template The template's source, its version and, from a catalog, its pin.
 */
export function addPlanDigest(name: string, render: RenderedAt, template: Pick<FactoryTemplate, 'source' | 'from'>) {
  const hash = createHash('sha256');
  hash.update(
    JSON.stringify(['add', name, template.source, template.from ?? null, render.version, render.params, digestOf(render.entries)]),
  );
  return `sha256:${hash.digest('hex')}`;
}

/**
 * The render `entries` staged as the factory `name`'s base, read-only, then `tree` as its tree: each staged whole and renamed into place,
 * and left as it is where it is there already (`stageFolder`), so a takeover stopped half way is finished by the next.
 * @param home The store's root.
 * @param name The factory's name.
 * @param entries The render's files, staged as the factory's base.
 * @param tree The files of the tree it runs from, its own instruction among them (`adoptionAt`).
 */
export function stageAdoption(home: string, name: string, entries: readonly Entry[], tree: readonly Entry[]) {
  stageFolder(appliedDir(home, name), entries, true);
  stageFolder(treeDir(home, name), tree, false);
}
