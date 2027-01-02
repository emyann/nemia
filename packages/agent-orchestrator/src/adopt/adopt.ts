/**
 * A hand-made factory taken over in place by a template, judged: why a takeover is refused (`adoptRefusal`), the factory after one it
 * accepts (`adopted`), and what it will change, as the person previews it before anything is written (`adoptPlan`). Pure: what is on
 * disk — the render's wiring, the cards naming the factory, the digests of a base or tree already there — is gathered by `adopt.store.ts`,
 * its runs waiting or in flight by the run list, and the verbs are `adopt.verb.ts`'s. `contracts/adopt.contract.ts` proves that a
 * takeover which would leave a filed card or a schedule with no workflow, or write over a folder that is not the render, is refused,
 * and what the factory keeps and takes.
 */
import type { Adopted, AdoptRefusal } from '../../contracts/adopt.contract.ts';
import { settingsNamed } from '../harness-settings/harness-settings.ts';
import { DEFAULT_REVISIONS, factoryVolumes, volumeMark, type Factory, type Hires, type RevisionsPolicy } from '../factory/factory.ts';
import type { Adoption } from '../../contracts/adopt.contract.ts';
import type { AdoptedCard } from './adopt-refusals.ts';
import { templatedAdoptRefusal, strandedCardRefusal, strandedScheduleRefusal, leftoverRefusal } from './adopt-refusals.ts';

export { templatedAdoptRefusal } from './adopt-refusals.ts';

export type { Adoption } from '../../contracts/adopt.contract.ts';
export type { AdoptedCard } from './adopt-refusals.ts';

/**
 * The cards filed and not started whose workflow `offered` leaves out.
 * @param cards The cards filed for the factory.
 * @param offered The workflows the template offers.
 */
export const strandedCards = (cards: readonly AdoptedCard[], offered: readonly string[]) =>
  cards.filter((c) => !c.started && c.workflow !== null && !offered.includes(c.workflow));

/**
 * The workflows `schedules` schedule that `offered` leaves out.
 * @param schedules The factory's schedules, by workflow.
 * @param offered The workflows the template offers.
 */
export const strandedSchedules = (schedules: Factory['schedules'], offered: readonly string[]) =>
  Object.keys(schedules).filter((w) => !offered.includes(w));

/**
 * Why `factory` is not taken over as `adoption` says, or null: made from a template already (`Templated`); then a card or a schedule it
 * would strand (`Stranded`, every one named); then a base or tree already there that is not what the takeover writes (`Leftover`). A base
 * and tree that are, as a takeover stopped half way leaves them, are taken.
 * @param factory The factory as it is in the store.
 * @param adoption What the takeover is judged against: the render's wiring, the cards filed for the factory, the digests of a base and
 *   tree already there, and the digests of those it writes.
 */
export const adoptRefusal: AdoptRefusal = (factory, adoption) => {
  if (factory.template !== undefined) return { kind: 'Templated', message: templatedAdoptRefusal(factory.name) };
  const offered = adoption.wiring.workflows;
  const cards = strandedCards(adoption.cards, offered);
  const schedules = strandedSchedules(factory.schedules, offered);
  if (cards.length > 0 && schedules.length > 0)
    return {
      kind: 'Stranded',
      message: `${strandedCardRefusal(factory.name, cards)} And ${strandedScheduleRefusal(factory.name, schedules)}`,
    };
  if (cards.length > 0) return { kind: 'Stranded', message: strandedCardRefusal(factory.name, cards) };
  if (schedules.length > 0) return { kind: 'Stranded', message: strandedScheduleRefusal(factory.name, schedules) };
  const { base, tree } = adoption.leftovers;
  const foreignBase = base !== null && base !== adoption.written.base;
  const foreignTree = tree !== null && tree !== adoption.written.tree;
  if (foreignBase && foreignTree) return { kind: 'Leftover', message: leftoverRefusal(factory.name, ['applied', 'tree']) };
  if (foreignBase) return { kind: 'Leftover', message: leftoverRefusal(factory.name, ['applied']) };
  if (foreignTree) return { kind: 'Leftover', message: leftoverRefusal(factory.name, ['tree']) };
  return null;
};

/**
 * `factory` taken over by `template`, running from `tree`: its name, volumes (the repositories it works on among them, each with its
 * origin), schedules, instruction, harness settings, cost lines and workflows' repositories kept; its workflows, hires and revisions policy
 * the template's `wiring`. A cost line
 * of a workflow the wiring does not offer is refused at the door's write, naming its `nemia edit factories/<factory>`.
 * @param factory The factory as it is in the store, whose own fields are kept.
 * @param wiring The render's wiring: its workflows, hires and revisions policy.
 * @param template The template the factory is made from after the takeover.
 * @param tree The folder the factory runs from after the takeover.
 * @param settings The settings the takeover rendered with, which the factory then holds as its own.
 */
export const adopted: Adopted = (factory, wiring, template, tree, settings) => ({
  name: factory.name,
  volumes: factory.volumes,
  workflows: wiring.workflows,
  hires: wiring.hires,
  schedules: factory.schedules,
  instruction: factory.instruction,
  revisions: wiring.revisions,
  template,
  settings,
  tree,
  harnessSettings: factory.harnessSettings,
  costLines: factory.costLines,
  workflowRepos: factory.workflowRepos,
});

/** A hire a takeover changes: a step hired into by the template only (`added`), by the factory only (`dropped`), or by both, apart. */
type HireChange = {
  readonly step: string;
  readonly kind: 'added' | 'dropped' | 'changed';
  readonly was?: string;
  readonly now?: string;
};

/**
 * What a takeover of a factory will change, as the person previews it: what stays, the workflows added and dropped, each hire changed,
 * the revisions policy before and after, the store's rules that will no longer be read (their file, where they hold words), the runs that
 * wait on a person or are in flight and the policy they follow after, each card and schedule it would strand, and the settings it holds
 * that the takeover drops, by name.
 */
export type AdoptPlan = {
  readonly factory: string;
  readonly kept: {
    readonly schedules: readonly string[];
    readonly instruction: boolean;
    readonly volumes: readonly string[];
    readonly settings: readonly string[];
  };
  readonly workflows: { readonly added: readonly string[]; readonly dropped: readonly string[]; readonly kept: readonly string[] };
  readonly hires: readonly HireChange[];
  readonly revisions: { readonly was: RevisionsPolicy; readonly now: RevisionsPolicy };
  readonly rules: string | null;
  readonly runs: { readonly ids: readonly string[]; readonly policy: RevisionsPolicy };
  readonly stranded: { readonly cards: readonly AdoptedCard[]; readonly schedules: readonly string[] };
  readonly dropped: readonly string[];
};

/** `names` sorted, each once. */
const sorted = (names: Iterable<string>) => [...new Set(names)].sort() satisfies string[];

/** The hires `was` becomes as `now`, by step in order: each added, dropped, or given another agent. */
function hireChanges(was: Hires, now: Hires) {
  return sorted([...Object.keys(was), ...Object.keys(now)]).flatMap<HireChange>((step) => {
    const before = was[step];
    const after = now[step];
    if (before === undefined && after !== undefined) return [{ step, kind: 'added', now: after }] satisfies HireChange[];
    if (before !== undefined && after === undefined) return [{ step, kind: 'dropped', was: before }] satisfies HireChange[];
    if (before !== undefined && after !== undefined && before !== after)
      return [{ step, kind: 'changed', was: before, now: after }] satisfies HireChange[];
    return [] satisfies HireChange[];
  }) satisfies HireChange[];
}

/**
 * What taking `factory` over as `adoption` says will change (`AdoptPlan`): `runs`, its runs that wait on a person or are in flight, and
 * `words`, whether it has an instruction, which stays, and the store's rules file of it where it holds words, which the tree's take the
 * place of, and `dropped`, the settings it loses.
 * @param factory The factory as it is in the store.
 * @param adoption What the takeover is judged against, the render's wiring among it.
 * @param runs The ids of its runs that wait on a person or are in flight.
 * @param words Whether the factory has an instruction, and its store's rules file, or null where that holds no words.
 * @param dropped The settings the factory holds that neither the template nor a workflow it will offer declares, by name.
 */
export function adoptPlan(
  factory: Factory,
  adoption: Adoption,
  runs: readonly string[],
  words: { readonly instruction: boolean; readonly rules: string | null },
  dropped: readonly string[],
) {
  const was = new Set(factory.workflows);
  const now = new Set(adoption.wiring.workflows);
  const policy = adoption.wiring.revisions ?? DEFAULT_REVISIONS;
  return {
    factory: factory.name,
    kept: {
      schedules: sorted(Object.keys(factory.schedules)),
      instruction: words.instruction,
      volumes: factoryVolumes(factory).map((v) => `${v.path}${volumeMark(v)}`),
      settings: settingsNamed(factory.harnessSettings).map((s) => s.name),
    },
    workflows: {
      added: sorted([...now].filter((w) => !was.has(w))),
      dropped: sorted([...was].filter((w) => !now.has(w))),
      kept: sorted([...now].filter((w) => was.has(w))),
    },
    hires: hireChanges(factory.hires, adoption.wiring.hires),
    revisions: { was: factory.revisions ?? DEFAULT_REVISIONS, now: policy },
    rules: words.rules,
    runs: { ids: [...runs].sort(), policy },
    stranded: {
      cards: strandedCards(adoption.cards, adoption.wiring.workflows),
      schedules: strandedSchedules(factory.schedules, adoption.wiring.workflows),
    },
    dropped,
  } satisfies AdoptPlan;
}

/** `names` as a list a person reads, or `none`. */
const listed = (names: readonly string[]) => (names.length ? names.join(', ') : 'none');

/** A hire's change as a line: the step, and the agent it had and has. */
const hireLine = (h: HireChange) =>
  h.kind === 'added'
    ? `  + ${h.step}: ${h.now ?? ''}`
    : h.kind === 'dropped'
      ? `  - ${h.step}: ${h.was ?? ''}`
      : `  ~ ${h.step}: ${h.was ?? ''} → ${h.now ?? ''}`;

/**
 * `plan` as `nemia factory upgrade --dry-run` prints it for a hand-made factory: what stays, the settings dropped, what the template
 * rewires, the rules no longer read and
 * the line that writes them into the tree, the runs waiting or in flight and the policy they follow after, what it would strand, and
 * the line to type, `adopt`, which carries the plan's `digest`. Nothing is written.
 * @param plan What the takeover will change.
 * @param digest The plan's digest, printed and carried by the line that takes it over.
 * @param adopt The line to type that takes the factory over.
 */
export function adoptLines(plan: AdoptPlan, digest: string, adopt: string) {
  const { factory, kept, workflows, hires, revisions, rules, runs, stranded, dropped } = plan;
  const blocked = stranded.cards.length > 0 || stranded.schedules.length > 0;
  return [
    `${factory}: taken over by the template, in place — nothing is written until nemia factory adopt`,
    `stays: its name, its schedules (${listed(kept.schedules)}), ${kept.instruction ? 'its instruction' : 'no instruction'}, its volumes, the repositories it works on among them (${listed(kept.volumes)}), its harness settings (${listed(kept.settings)}), its cards, its runs and its stats`,
    ...(dropped.length ? [`settings dropped: ${dropped.join(', ')}`] : []),
    `workflows: + ${listed(workflows.added)}; - ${listed(workflows.dropped)}; kept ${listed(workflows.kept)}`,
    hires.length ? 'hires:' : 'hires: unchanged',
    ...hires.map(hireLine),
    revisions.was === revisions.now ? `revisions: ${revisions.now}, unchanged` : `revisions: ${revisions.was} → ${revisions.now}`,
    ...(rules === null
      ? []
      : [
          `rules: ${rules} will no longer be read; the tree's are. To keep them, write them into the tree once it is taken over: nemia factory words ${factory} --rules ${rules}`,
        ]),
    runs.ids.length
      ? `runs waiting or in flight: ${runs.ids.join(', ')} — each keeps the workflow frozen on its record; ${runs.policy === 'follow' ? "under follow, each takes the tree's hires and rules at its next step" : 'under pinned, each keeps what it resolved'}`
      : 'runs waiting or in flight: none',
    ...stranded.cards.map((c) => `stranded: the card ${c.name}, filed for ${c.workflow ?? ''}, which the template does not offer`),
    ...stranded.schedules.map(
      (w) => `stranded: the schedule of ${w}, which the template does not offer — nemia delete schedules/${w} -n ${factory}`,
    ),
    `plan: ${digest}`,
    blocked ? 'nemia factory adopt refuses this takeover until nothing is stranded.' : `to take it over: ${adopt}`,
  ];
}
