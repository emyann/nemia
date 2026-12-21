/**
 * The add-ons a template version lists under `spec.upgrade.addOns`, judged with the template where it is written (`nemia template lint`
 * and `pack`, and the Template object): on each case of the settings a factory could have held (`upgradeCases`), the entries picked
 * there are each judged by themselves (`upgradeRefusal`), then assembled with the template as an upgrade assembles a factory's add-ons
 * (`assembledTree`), so a clash, a range of `needs` the version is outside and a step both insert are refused in assembly's own words, at
 * the write and never first at an upgrade.
 */
import { Effect } from 'effect';
import { tried } from '../runtime-client.ts';
import { VERSION } from '../version/version.store.ts';
import type { ModelLists } from '../workflow/index.ts';
import { upgradeHolds } from '../factory/upgrade/picked.ts';
import { declaredSettings, isAddOn } from './index.ts';
import { shippedFor } from './starting.verb.ts';
import { upgradeCases, upgradeDeclaredIn, upgradeLine, upgradeRefusal, type UpgradeSetting } from './upgrade-add-ons.ts';
import { assembledTree, checkedTree, packageSkillNames, problemAt, problemLine, type Problem } from './template.store.ts';
import type { TemplateTree } from './door/templates.store.ts';

/** Where a problem was found: on each case of the settings held it names. */
type Found = { problem: Problem; on: (readonly UpgradeSetting[])[] };

/** A case of held settings as a person reads it: `key=value` words, or that none of those named were held. */
const caseWords = (held: readonly UpgradeSetting[]) =>
  held.length
    ? `where the factory held ${held.map((one) => `${one.key}=${String(one.value)}`).join(' and ')}`
    : 'where it held none of the settings named';

/** The problems of the entries `picked` on one case: each refused alone, else assembled with the template. */
function judgedOn(
  tree: TemplateTree,
  picked: ReturnType<typeof upgradeDeclaredIn>['listed'],
  builtin: Effect.Success<ReturnType<typeof shippedFor>>,
  known: readonly string[],
  lists: ModelLists | undefined,
) {
  const problems: Problem[] = [];
  const earlier: string[] = [];
  for (const { at, entry } of picked) {
    const read = builtin.trees.get(entry.name);
    const refusal = upgradeRefusal(entry, earlier, typeof read === 'object', known);
    earlier.push(entry.name);
    if (refusal === null) continue;
    const words =
      typeof read === 'string' ? `${entry.name} is builtin, and does not read: ${read}` : upgradeLine(refusal, entry, builtin.names);
    problems.push(problemAt(tree, 'nemia.yaml', ['spec', 'upgrade', 'addOns', at], words));
  }
  if (problems.length) return problems;
  const kept = picked.flatMap(({ entry }) => {
    const read = builtin.trees.get(entry.name);
    return read === undefined || typeof read === 'string' ? [] : [read];
  });
  return kept.length ? assembledTree(tree, kept, VERSION, packageSkillNames(), lists).problems : problems;
}

/**
 * Why the add-ons `tree` lists under `spec.upgrade.addOns` are refused, a line each, sorted by place: none where it lists none, is an
 * add-on itself, or does not pass alone (its own problems are said first). Each case `upgradeCases` names is judged apart, and a problem
 * found on some of them only says which. Reads the builtin add-ons through the Template door.
 * @param tree The template's tree as read.
 * @param lists The models each harness lists, as the store recorded them; none where undefined.
 */
export const upgradeProblems = Effect.fn('upgradeProblems')(function* (tree: TemplateTree, lists?: ModelLists) {
  const alone = checkedTree(tree, packageSkillNames(), lists);
  const { listed, removed } = upgradeDeclaredIn(alone.folder);
  if (alone.problems.length || isAddOn(alone.folder) || listed.length === 0) return [] satisfies string[];
  const builtin = yield* shippedFor(
    listed.map(({ entry }) => entry.name),
    lists,
  );
  const text = (file: string) => Buffer.from(tree.files.find((one) => one.path === file)?.bytes ?? []).toString('utf8');
  const known = [...Object.keys(declaredSettings(alone.folder, text)), ...removed];
  const cases = upgradeCases(listed.map(({ entry }) => entry)).filter(
    (one, at, all) =>
      all.findIndex(
        (other) => other.length === one.length && one.every((have) => other.some((o) => o.key === have.key && o.value === have.value)),
      ) === at,
  );
  const found: Found[] = [];
  for (const held of cases) {
    const picked = listed.filter(({ entry }) => upgradeHolds(entry, held));
    for (const problem of yield* tried(() => judgedOn(tree, picked, builtin, known, lists))) {
      const same = found.find(
        (one) => one.problem.file === problem.file && one.problem.line === problem.line && one.problem.message === problem.message,
      );
      if (same === undefined) found.push({ problem, on: [held] });
      else same.on.push(held);
    }
  }
  return found
    .map(({ problem, on }) =>
      problemLine(on.length === cases.length ? problem : { ...problem, message: `${on.map(caseWords).join(', or ')}: ${problem.message}` }),
    )
    .sort() satisfies string[];
});
