/**
 * The first add-on of a factory made from no template, as `nemia factory upgrade --add-on` asks it: the factory goes onto the empty
 * template (`BLANK`) with the add-on in it, and keeps what it had, its workflows where they are (`blank.ts`). What it would change is
 * read whole before anything is written (`firstAddOnsAsked`), and written by `firstAddOnsTaken`.
 */
import { Clock, Effect } from 'effect';
import { StoreRoot } from '../../config/root.store.ts';
import { nemiaWrites } from '../../audit/ledger.store.ts';
import { leftoverRefusal } from '../../adopt/index.ts';
import { tried } from '../../runtime-client.ts';
import { Conflict, Invalid } from '../../refusal/refusal.ts';
import {
  leftOutFixes,
  leftoverFixes,
  settingFixes,
  startFixes,
  takenNameFixes,
  type UpgradeAsked,
  upgradeCall,
} from '../../fixes/index.ts';
import { addOnsWanted } from '../applied/add-ons.verb.ts';
import { problemsSaid, type Unrendered } from '../applied/pins.ts';
import { addOnMoves } from '../applied/packages.ts';
import type { Rename } from '../../../contracts/workflow-renames.contract.ts';
import { acceptedOf, offeredBy } from '../applied/accepted.ts';
import { acceptedAtOf, startsJudged, startsWanted } from './suggested.ts';
import type { AcceptAsked } from '../../../contracts/accepted-triggers.contract.ts';
import { trustedMoves } from '../applied/from-catalog.verb.ts';
import { renderedAt } from '../applied/rendered.verb.ts';
import { settingCauses } from '../applied/settings.ts';
import { offeredSettings } from '../settings/declared.verb.ts';
import { appliedDir, digestOf, entriesIn, stageFolder, treeDir, treeWiringOf, type Entry } from '../applied/applied.store.ts';
import { FactoryDoor } from '../door/factories.store.ts';
import type { Factory, FactoryTemplate } from '../factory.ts';
import { ownInstruction } from '../own-instruction.store.ts';
import { FactoryName } from '../factory.model.ts';
import { BLANK, ownTree, takenWorkflows, wiringWith, wordsOwn, type OwnWords } from './blank.ts';
import { mergeTrees } from './index.ts';

/**
 * What is asked: the add-ons by their sources, the renames of their workflow blocks, the starts accepted and declined, the `--set`
 * words, and the verb and the words its refusals carry.
 */
type FirstAsked = {
  attach: readonly string[];
  renames: readonly Rename[];
  accept: readonly string[];
  decline: readonly string[];
  sets: readonly string[];
  verb: string;
  notDone: string;
};

/**
 * The names of the suggested starts the factory accepts once the upgrade is filed, judged against the starts the workflows of `entries`
 * suggest: refused (`Invalid`) where a name accepted or declined is suggested by no workflow, naming those that are.
 * @param entries The files of the render, which holds the workflows.
 * @param asked The names held, accepted and declined, and the factory and the words of a refusal.
 */
export const startsAccepted = Effect.fn('startsAccepted')(function* (
  entries: readonly Entry[],
  asked: AcceptAsked & { factory: string; verb: string; notDone: string },
) {
  const { accepts, unknown, suggested } = startsJudged(entries, asked);
  if (unknown.length)
    return yield* Effect.fail(
      new Invalid({
        message: `${asked.verb}: no workflow of ${asked.factory} suggests ${unknown.join(', ')}: ${suggested.length ? `the suggested starts are ${suggested.join(', ')}` : 'none suggests a start'}. ${asked.notDone}`,
        details: {
          kind: 'Factory',
          name: asked.factory,
          causes: [{ reason: 'FieldValueInvalid', field: 'accept' }],
          remedies: startFixes(unknown, suggested),
        },
      }),
    );
  return accepts;
});

/** The rules and the instruction `factory` keeps; refused where either is there and does not read, since its tree would lose it. */
const wordsOf = Effect.fn('wordsOf')(function* (factory: Factory, { verb, notDone }: FirstAsked) {
  const rules = yield* (yield* FactoryDoor).rules.read(FactoryName.read(factory.name));
  const instruction = yield* ownInstruction(factory);
  const why = rules.error ?? instruction.error;
  if (why !== null)
    return yield* Effect.fail(new Conflict({ message: `${verb}: ${why} ${notDone}`, details: { kind: 'Factory', name: factory.name } }));
  return { rules: rules.words, instruction: instruction.words } satisfies OwnWords;
});

/** The folders `applied` and `tree` there already that are not what is to be written: one a takeover stopped half way left is taken. */
const leftovers = (home: string, name: string, base: readonly Entry[], tree: readonly Entry[]) =>
  (
    [
      ['applied', appliedDir(home, name), base],
      ['tree', treeDir(home, name), tree],
    ] as const
  ).flatMap(([word, dir, wanted]) => {
    const there = entriesIn(dir);
    return there.length && digestOf(there) !== digestOf(wanted) ? [word] : [];
  });

/**
 * The first add-ons of `factory`, made from no template, read whole: the empty template rendered with them, the tree the factory would
 * run from, the merge a preview shows, and the factory as its record would say it. Refused, nothing written: an add-on that does not
 * pass, or goes into a template this factory is not made from (`Invalid`); a workflow the factory has already under a name an add-on
 * brings, rules or an instruction that do not read, and a base or a tree there already that is none of this (`Conflict`).
 * @param factory The factory, made from no template.
 * @param asked The add-ons and the settings asked, and the words of a refusal.
 */
export const firstAddOnsAsked = Effect.fn('firstAddOnsAsked')(function* (factory: Factory, asked: FirstAsked) {
  const home = yield* StoreRoot;
  const { name } = factory;
  const { attach, renames, sets, verb, notDone } = asked;
  const about = { kind: 'Factory', name } as const;
  const refused = { factory: name, call: upgradeCall(name, {}) } satisfies UpgradeAsked;
  const addOns = yield* addOnsWanted([], { factory: name, attach, detach: [], renames, verb, notDone, call: refused.call });
  const wanted = startsWanted({ held: [], accept: asked.accept, decline: asked.decline });
  const render = yield* renderedAt(
    { source: BLANK, accepts: wanted },
    { sets, held: factory.settings ?? {}, addOns, offered: yield* offeredSettings(factory, home) },
  );
  if ('problems' in render) {
    const { settingsRefused }: Unrendered = render;
    return yield* Effect.fail(
      new Invalid({
        message: `${verb}: ${name} cannot take it:\n${problemsSaid(render).join('\n')}\n${notDone}`,
        details: {
          ...about,
          ...(settingsRefused === undefined ? {} : { causes: settingCauses(settingsRefused) }),
          remedies: settingsRefused === undefined ? leftOutFixes() : settingFixes(refused, sets, settingsRefused),
        },
      }),
    );
  }
  const accepts = yield* startsAccepted(render.entries, {
    held: [],
    accept: asked.accept,
    decline: asked.decline,
    factory: name,
    verb,
    notDone,
  });
  const taken = takenWorkflows(factory, render.entries);
  if (taken.length)
    return yield* Effect.fail(
      new Conflict({
        message: `${verb}: ${name} has ${taken.length === 1 ? 'a workflow' : 'workflows'} named ${taken.join(', ')} already, and a factory has one of a name. ${notDone}`,
        details: { ...about, remedies: takenNameFixes(refused) },
      }),
    );
  const read = treeWiringOf(render.entries);
  if (!('wiring' in read))
    return yield* Effect.fail(
      new Invalid({
        message: `${verb}: the render holds no factory.json that reads, the wiring a tree runs by. ${notDone}`,
        details: about,
      }),
    );
  const words = yield* wordsOf(factory, asked);
  const wiring = wiringWith(factory, read.wiring, render.entries);
  const tree = ownTree(render.entries, wiring, words);
  const left = leftovers(home, name, render.entries, tree);
  if (left.length)
    return yield* Effect.fail(
      new Conflict({ message: `${verb}: ${leftoverRefusal(name, left)} ${notDone}`, details: { ...about, remedies: leftoverFixes() } }),
    );
  const template = {
    source: BLANK,
    version: render.version,
    addOns,
    ...(accepts.length
      ? { accepts, acceptedAt: acceptedAtOf(undefined, accepts, new Date(yield* Clock.currentTimeMillis).toISOString()) }
      : {}),
  } satisfies FactoryTemplate;
  const { schedules: _accepted, ...kept } = wiring;
  const { triggers: all, ...others } = kept;
  const accepted = acceptedOf(offeredBy(render.entries), { held: accepts, accept: [], decline: [] }).triggers.map((t) => t.name);
  const own = Object.fromEntries(Object.entries(all ?? {}).filter(([n]) => !accepted.includes(n)));
  const record = { ...others, ...(Object.keys(own).length ? { triggers: own } : {}) };
  const next: Factory = { ...factory, ...record, template, tree: treeDir(home, name), settings: render.params };
  return {
    render,
    tree,
    template,
    next,
    moves: yield* trustedMoves(addOnMoves([], addOns), addOns),
    merge: mergeTrees([], wordsOwn(words), tree),
  };
});

/**
 * The first add-ons `asked` written: the render staged as the factory's base, the tree it runs from beside it, then its record, which
 * the daemon's next pass reads as any templated factory's. Stopped half way, the same command finishes it. Answers the record's file.
 * @param asked What `firstAddOnsAsked` read.
 */
export const firstAddOnsTaken = Effect.fn('firstAddOnsTaken')(function* (asked: {
  render: { entries: readonly Entry[] };
  tree: readonly Entry[];
  next: Factory;
}) {
  const home = yield* StoreRoot;
  const { render, tree, next } = asked;
  yield* nemiaWrites(
    home,
    next.name,
    tried(() => {
      stageFolder(appliedDir(home, next.name), render.entries, true);
      stageFolder(treeDir(home, next.name), tree, false);
    }),
  );
  return yield* (yield* FactoryDoor).factories.rewrite(next);
});
