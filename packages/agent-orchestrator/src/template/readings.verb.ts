/**
 * What a process keeps of the templates it read: each tree checked, each template assembled with its add-ons, and each render with the
 * check that its workflows load, by the content it was made from. A cache of pure functions, in memory alone, which a restart empties and
 * never a source of truth: the Template door reads and digests the files on every read, so a file whose bytes or mode changed is another
 * key, and nothing is trusted by a time or a watch.
 *
 * `TemplateReadings` is a `Context.Reference` whose default is none, as `Informer` is: the api gives one per app, which the daemon's
 * factory controller and every request share, and a program given none makes each reading anew.
 */
import { isDeepStrictEqual } from 'node:util';
import { Context, Effect, Layer } from 'effect';
import { StoreConfig } from '../config/config.store.ts';
import { tried } from '../runtime-client.ts';
import { VERSION } from '../version/version.store.ts';
import type { ModelLists } from '../workflow/index.ts';
import type { TemplateTree } from './door/templates.store.ts';
import { assembledTree, checkedTree, packageSkillNames, type CheckedTemplate } from './template.store.ts';

/** How many readings of each kind are kept: past it, the one read longest ago goes. */
export const READINGS_KEPT = 32;

/**
 * The readings a process keeps, each kind by its key, the one read longest ago first; how many of each were made rather than served; and
 * whether each one served is made again and compared (`WF_VERIFY_REST`), asked at each read, so a value set wrong is that read's refusal.
 */
export type TemplateReadingsMemo = {
  readonly checked: Map<string, CheckedTemplate>;
  readonly assembled: Map<string, CheckedTemplate>;
  readonly rendered: Map<string, unknown>;
  readonly made: { checked: number; assembled: number; rendered: number };
  readonly verify: () => boolean;
};

/** The kinds of reading kept. */
type Kind = keyof TemplateReadingsMemo['made'];

/**
 * A memory that holds no reading.
 * @param verify Whether each reading served is made again and compared, a difference thrown.
 */
export const templateReadingsMemo = (verify: () => boolean = () => false) =>
  ({
    checked: new Map(),
    assembled: new Map(),
    rendered: new Map(),
    made: { checked: 0, assembled: 0, rendered: 0 },
    verify,
  }) satisfies TemplateReadingsMemo as TemplateReadingsMemo;

/** This process's memory of template readings; none by default. */
export const TemplateReadings = Context.Reference<TemplateReadingsMemo | undefined>('agent-orchestrator/TemplateReadings', {
  defaultValue: () => undefined,
});

/** One memory for a process, made by its layer: the api gives one per app, read by the daemon's passes and every request alike. */
export const templateReadingsLayer = () =>
  Layer.effect(
    TemplateReadings,
    Effect.map(StoreConfig, (config) => templateReadingsMemo(() => config.verifyRest)),
  );

/** The reading kept under `key`, now the one read last; none where there is none. */
function keptAt<T>(kept: Map<string, T>, key: string) {
  const found = kept.get(key);
  if (found === undefined) return undefined;
  kept.delete(key);
  kept.set(key, found);
  return found;
}

/** `made` counted and kept under `key`, the reading read longest ago dropped past `READINGS_KEPT`. */
function keep<T>(memo: TemplateReadingsMemo, kind: Kind, kept: Map<string, T>, key: string, made: T) {
  memo.made[kind] += 1;
  kept.delete(key);
  kept.set(key, made);
  for (const oldest of kept.keys()) {
    if (kept.size <= READINGS_KEPT) break;
    kept.delete(oldest);
  }
  return made;
}

/** `kept`, or a throw where `fresh`, the same reading made again, differs: its key leaves out a part of what it is made from. */
function same<T>(kind: Kind, kept: T, fresh: T) {
  if (!isDeepStrictEqual(kept, fresh))
    throw new Error(
      `a kept template reading (${kind}) differs from a fresh one: it is kept by all it was made from, so this is a defect (WF_VERIFY_REST)`,
    );
  return kept;
}

/**
 * What a tree is to a key: its digest, which holds its name and each file's path, bytes and mode, and what the digest does not hold: the
 * order its files are read in, which a folder and an archive of the same content differ by, and the problems its read found. None where
 * it has no digest, so nothing made from it is kept.
 * @param tree The tree as the Template door read it.
 */
export const treeKey = (tree: TemplateTree) =>
  tree.digest === undefined ? undefined : ([tree.digest, tree.files.map((file) => file.path), tree.problems] as const);

/** A tree and where it is kept, which a shared workflow's source is matched against. */
type Placed = TemplateTree & { source?: string };

/**
 * The readings a program makes, each through the process's memory where one is given (`TemplateReadings`), else made anew:
 * `checked`, a tree checked; `assembled`, a template with its add-ons in it, the thread given up after each tree checked; and
 * `rendered`, what `make` answers, kept under every part of what it is made from, or not at all where `parts` is undefined. Nemia's
 * version and its skills' names, which each reading is made from too, are in every key. A reading that throws or fails is not kept. What
 * is kept is handed to many readers, so none writes it.
 */
export const templateReads = Effect.fnUntraced(function* () {
  const memo = yield* TemplateReadings;
  const skills = packageSkillNames();
  const keyOf = (...parts: readonly unknown[]) => JSON.stringify([VERSION, skills, ...parts]);
  const checked = (tree: TemplateTree, lists?: ModelLists) => {
    const { name, files, problems, digest } = tree;
    const make = () => checkedTree({ name, files, problems, digest }, skills, lists);
    const at = treeKey(tree);
    if (memo === undefined || at === undefined) return make();
    const key = keyOf(at, lists);
    const kept = keptAt(memo.checked, key);
    if (kept === undefined) return keep(memo, 'checked', memo.checked, key, make());
    return memo.verify() ? same('checked', kept, make()) : kept;
  };
  const assembled = Effect.fnUntraced(function* (template: Placed, addOns: readonly Placed[], lists?: ModelLists) {
    const make = () => assembledTree(template, addOns, VERSION, (tree) => checked(tree, lists));
    const trees = [template, ...addOns];
    const at = trees.map((tree) => [treeKey(tree), tree.source]);
    if (memo === undefined || trees.some((tree) => tree.digest === undefined)) return yield* tried(make);
    const key = keyOf(at, lists);
    const kept = keptAt(memo.assembled, key);
    if (kept !== undefined) return yield* tried(() => (memo.verify() ? same('assembled', kept, make()) : kept));
    for (const tree of trees) {
      yield* tried(() => checked(tree, lists));
      yield* Effect.yieldNow;
    }
    return keep(memo, 'assembled', memo.assembled, key, yield* tried(make));
  });
  const rendered = Effect.fnUntraced(function* <A, E, R>(parts: readonly unknown[] | undefined, make: Effect.Effect<A, E, R>) {
    if (memo === undefined || parts === undefined) return yield* make;
    const key = keyOf(...parts);
    const kept = keptAt(memo.rendered, key) as A | undefined;
    if (kept === undefined) return keep(memo, 'rendered', memo.rendered, key, yield* make) as A;
    if (!(yield* tried(memo.verify))) return kept;
    const fresh = yield* make;
    return yield* tried(() => same('rendered', kept, fresh));
  });
  return { checked, assembled, rendered };
});

/** The readings a program makes (`templateReads`). */
export type TemplateReads = Effect.Success<ReturnType<typeof templateReads>>;
