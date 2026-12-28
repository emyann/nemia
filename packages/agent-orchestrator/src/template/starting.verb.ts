/**
 * The add-ons a template lists as its factory's start, judged with the template where it is written (`nemia template lint` and
 * `pack`, and the Template object): on each origin a factory could be made on (`startingOrigins`), the entries that are attached
 * there are each judged against the builtin add-on of their name (`startingRefusal`), and then assembled with the template as an
 * upgrade assembles a factory's add-ons (`assembledTree`), so a clash, a range of `needs` it is outside and a step both insert are
 * refused in assembly's own words, at the write and never first when a factory is made.
 */
import path from 'node:path';
import { Effect, Result } from 'effect';
import type { ModelLists } from '../workflow/index.ts';
import { TemplateSource } from './door/templates.model.ts';
import { BuiltinTemplates, TemplateDoor, builtinTemplatesIn, type TemplateTree } from './door/templates.store.ts';
import { declaredSettings, isAddOn } from './index.ts';
import {
  startingAddOnsIn,
  startingHolds,
  startingLine,
  startingOrigins,
  startingRefusal,
  type ShippedAddOn,
  type StartingOrigin,
} from './starting.ts';
import { problemAt, problemLine, type CheckedTemplate, type Problem } from './template.store.ts';
import { templateReads } from './readings.verb.ts';

/** The settings an add-on's tree, checked, declares, each by its key and type. */
const declaredBy = (tree: TemplateTree, checked: CheckedTemplate) => {
  const text = (file: string) => Buffer.from(tree.files.find((one) => one.path === file)?.bytes ?? []).toString('utf8');
  return Object.entries(declaredSettings(checked.folder, text)).map(([key, setting]) => ({ key, type: setting.type }));
};

/** What `startingProblems` reads of the builtin add-ons the listing names: each builtin add-on's tree, or why it does not read. */
type BuiltinAddOns = {
  names: readonly string[];
  trees: ReadonlyMap<string, (TemplateTree & { source: string }) | string>;
  declared: readonly ShippedAddOn[];
};

/** Where a problem was found: on every origin, or on the ones that hold the condition it names. */
type Found = { problem: Problem; on: StartingOrigin[] };

/** The builtin add-ons the names `listed` give, read through the Template door. */
export const shippedFor = Effect.fn('shippedFor')(function* (listed: readonly string[], lists: ModelLists | undefined) {
  const door = yield* TemplateDoor;
  const shippedIn = path.join(yield* BuiltinTemplates, 'add-ons');
  const names = builtinTemplatesIn(shippedIn);
  const trees = new Map<string, (TemplateTree & { source: string }) | string>();
  for (const name of listed) {
    if (!names.includes(name) || trees.has(name)) continue;
    const place = path.join(shippedIn, name);
    const read = yield* Effect.result(door.templates.read(TemplateSource.read(place)));
    trees.set(name, Result.isSuccess(read) ? { ...read.success, source: place } : read.failure.message);
  }
  const reads = yield* templateReads();
  const declared = names.map((name) => {
    const read = trees.get(name);
    return {
      name,
      settings: read === undefined || typeof read === 'string' ? [] : declaredBy(read, reads.checked(read, lists)),
    } satisfies ShippedAddOn;
  });
  return { names, trees, declared } satisfies BuiltinAddOns;
});

/** The problems of the entries `held` where the factory is made on one origin: each refused alone, else assembled with the template. */
const judgedOn = Effect.fnUntraced(function* (
  tree: TemplateTree,
  held: ReturnType<typeof startingAddOnsIn>,
  builtin: BuiltinAddOns,
  lists: ModelLists | undefined,
) {
  const problems: Problem[] = [];
  const earlier: string[] = [];
  for (const { at, entry } of held) {
    const read = builtin.trees.get(entry.name);
    const refusal =
      typeof read === 'string'
        ? ({ reason: 'NotShipped' } as const)
        : startingRefusal(
            entry,
            earlier,
            builtin.declared.find((one) => one.name === entry.name),
          );
    earlier.push(entry.name);
    if (refusal === null) continue;
    const words =
      typeof read === 'string' ? `${entry.name} is builtin, and does not read: ${read}` : startingLine(refusal, entry, builtin.declared);
    problems.push(problemAt(tree, 'nemia.yaml', ['spec', 'addOns', at], words));
  }
  if (problems.length) return problems;
  const kept = held.flatMap(({ entry }) => {
    const read = builtin.trees.get(entry.name);
    return read === undefined || typeof read === 'string' ? [] : [read];
  });
  return kept.length ? (yield* (yield* templateReads()).assembled(tree, kept, lists)).problems : problems;
});

/**
 * Why the add-ons `tree` lists as its factory's start are refused, a line each, sorted by place: none where it lists none, is an add-on
 * itself, or does not pass alone (its own problems are said first). Each origin `startingOrigins` names is judged apart, and a problem
 * found on some of them only says which. Reads the builtin add-ons through the Template door.
 * @param tree The template's tree as read.
 * @param lists The models each harness lists, as the store recorded them; none where undefined.
 */
export const startingProblems = Effect.fn('startingProblems')(function* (tree: TemplateTree, lists?: ModelLists) {
  const reads = yield* templateReads();
  const alone = reads.checked(tree, lists);
  const listed = startingAddOnsIn(alone.folder);
  if (alone.problems.length || isAddOn(alone.folder) || listed.length === 0) return [] satisfies string[];
  const builtin = yield* shippedFor(
    listed.map(({ entry }) => entry.name),
    lists,
  );
  const judged = startingOrigins(listed.map(({ entry }) => entry)).filter(
    (origin, at, all) => all.findIndex((other) => other.originHost === origin.originHost) === at,
  );
  const found: Found[] = [];
  for (const origin of judged) {
    const held = listed.filter(({ entry }) => startingHolds(entry, origin));
    yield* Effect.yieldNow;
    for (const problem of yield* judgedOn(tree, held, builtin, lists)) {
      const same = found.find(
        (one) => one.problem.file === problem.file && one.problem.line === problem.line && one.problem.message === problem.message,
      );
      if (same === undefined) found.push({ problem, on: [origin] });
      else same.on.push(origin);
    }
  }
  return found
    .map(({ problem, on: where }) =>
      problemLine(where.length === judged.length ? problem : { ...problem, message: `${originWords(where)}: ${problem.message}` }),
    )
    .sort() satisfies string[];
});

/**
 * The add-ons the template in the folder `place` lists as its factory's start, each with its place in the list, and why they are refused
 * (`startingProblems`).
 * @param place The template's folder or archive, as read (`templateRead`).
 */
export const startingOf = Effect.fn('startingOf')(function* (place: string) {
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const reads = yield* templateReads();
  const listed = startingAddOnsIn(reads.checked(tree).folder);
  return { listed, problems: listed.length ? yield* startingProblems(tree) : [] } satisfies { listed: typeof listed; problems: string[] };
});

/** The origin cases a problem was found on, as a person reads them. */
const originWords = (where: readonly StartingOrigin[]) => {
  const hosts = where.flatMap((origin) => (origin.originHost === undefined ? [] : [origin.originHost]));
  const hostless = where.some((origin) => origin.originHost === undefined);
  const cloned = hosts.length ? `where the first volume is cloned from ${hosts.join(' or ')}` : '';
  return [cloned, hostless ? 'where it is cloned from no host listed' : ''].filter(Boolean).join(', and ');
};
