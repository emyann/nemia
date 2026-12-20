/**
 * What the Library says of the packages Nemia builds in, off `objects`' `Template` and `AddOn` and the factories: which templates are
 * offered (`offeredTemplates`), the template an add-on goes into (`fitOf`), the add-ons for a template (`addOnsFor`), where each step an
 * add-on inserts goes (`placesOf`), what it adds to a step (`extendsOf`), what a package brings (`broughtOf`), and the factories made from
 * a template or that have an add-on (`madeFrom`, `havingAddOn`). Pure.
 */
import type { AddOn, Template } from 'objects';

/** A factory as these read it: its name, and the template it is made from with its add-ons. */
type FactoryRead = {
  readonly name: string;
  readonly template: { readonly source: string; readonly version: string; readonly addOns?: readonly { readonly name: string }[] } | null;
};

/**
 * The templates the Library lists: each that brings a workflow, and each that does not read, with its problems. A template that brings
 * nothing, the empty one a factory made from no template stands on, is no choice of its own.
 * @param templates The templates Nemia builds in.
 */
export const offeredTemplates = (templates: readonly Template[]) =>
  templates.filter((template) => (template.status.problems ?? []).length > 0 || template.status.workflows.length > 0);

/**
 * The template the add-on goes into, with the versions it works with; null for one that goes into any factory.
 * @param addOn The add-on.
 */
export const fitOf = (addOn: AddOn) => addOn.spec.needs?.template ?? null;

/**
 * The add-ons that go into the template `name`, in their order.
 * @param name The template's name.
 * @param addOns The add-ons Nemia builds in.
 */
export const addOnsFor = (name: string, addOns: readonly AddOn[]) => addOns.filter((addOn) => fitOf(addOn)?.name === name);

/** Where a step an add-on inserts goes: its name, the step it goes after or before, and the workflows it goes into. */
export type Place = {
  readonly node: string;
  readonly side: 'after' | 'before';
  readonly step: string;
  readonly workflows: readonly string[];
};

/**
 * Where each step the add-on inserts goes, in its manifest's order.
 * @param addOn The add-on.
 */
export const placesOf = (addOn: AddOn) =>
  (addOn.spec.insert ?? []).map(
    (insert) =>
      ({
        node: insert.node,
        side: insert.before === undefined ? 'after' : 'before',
        step: insert.before ?? insert.after ?? '',
        workflows: insert.workflow,
      }) satisfies Place,
  );

/** What an add-on adds to one step of the template: the step, as `<workflow>/<step>`, and each thing it adds in a person's words. */
type Extension = { readonly step: string; readonly adds: readonly string[] };

/**
 * What the add-on adds to each step of the template, in its manifest's order.
 * @param addOn The add-on.
 */
export const extendsOf = (addOn: AddOn) =>
  Object.entries(addOn.spec.extend ?? {}).map(([step, extend]) => {
    const adds = [
      extend.instructions === undefined ? [] : ['instructions'],
      extend.output === undefined ? [] : ['closeout fields'],
      (extend.checks ?? []).map((check) => `the check ${check.name}`),
      (extend.skills ?? []).map((skill) => `the skill ${skill}`),
      (extend.consumes ?? []).map((thing) => `reads ${thing}`),
      (extend.deny ?? []).length ? [`${extend.deny?.length ?? 0} denied ${extend.deny?.length === 1 ? 'tool' : 'tools'}`] : [],
    ].flat();
    return { step, adds } satisfies Extension;
  });

/** One kind of block a package brings, and how many. */
export type Brought = { readonly kind: 'workflows' | 'agents' | 'skills' | 'programs'; readonly count: number };

/**
 * What a package brings, by kind, each kind it brings none of left out, plus the steps an add-on inserts.
 * @param status What Nemia read of the package: the names of its workflows, agents, skills and programs.
 */
export const broughtOf = (status: Pick<Template['status'], 'workflows' | 'agents' | 'skills' | 'programs'>) =>
  (['workflows', 'agents', 'skills', 'programs'] as const)
    .map((kind) => ({ kind, count: status[kind].length }) satisfies Brought)
    .filter((one) => one.count > 0);

/** Each kind's word for one of it. */
const ONE = { workflows: 'workflow', agents: 'agent', skills: 'skill', programs: 'program', factories: 'factory' } as const;

/**
 * `count` of the kind `word` names, said as a person reads it: `1 agent`, `3 workflows`, `2 factories`.
 * @param count How many.
 * @param word The kind's word in the plural.
 */
export const countWords = (count: number, word: keyof typeof ONE) => `${count} ${count === 1 ? ONE[word] : word}`;

/**
 * The factories made from the template `name`, by name, each with the version it has.
 * @param name The template's name.
 * @param factories The factories.
 */
export const madeFrom = (name: string, factories: readonly FactoryRead[]) =>
  factories.flatMap((factory) => (factory.template?.source === name ? [{ name: factory.name, version: factory.template.version }] : []));

/**
 * The names of the factories that have the add-on `name`.
 * @param name The add-on's name.
 * @param factories The factories.
 */
export const havingAddOn = (name: string, factories: readonly FactoryRead[]) =>
  factories.filter((factory) => (factory.template?.addOns ?? []).some((one) => one.name === name)).map((factory) => factory.name);
