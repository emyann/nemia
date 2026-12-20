/**
 * A factory made from no template, as the tree it runs from once it takes its first add-on: the empty builtin template (`BLANK`)
 * with the add-on in it, and the factory's own wiring, rules and instruction laid over it as its own edits (`ownTree`). Its base is the
 * render alone, so every later upgrade merges what the factory had as it merges any edit of a person's. Pure.
 */
import type { Factory } from '../factory.ts';
import type { TreeFile } from './merge.ts';

/** The builtin template with nothing in it, which a factory made from none runs on once it has an add-on. */
export const BLANK = 'blank';

/** The wiring a render holds in its `factory.json`, as it reads: its workflows, its hires, and each key beside them. */
type Wiring = { readonly workflows: readonly string[]; readonly hires: Readonly<Record<string, string>>; readonly [key: string]: unknown };

/** What a factory keeps beside its record, which its tree holds once it has one: its rules' words and its instruction's; null for none. */
export type OwnWords = { rules: string | null; instruction: string | null };

/** The workflows `entries` hold a page of. */
const workflowsHeld = (entries: readonly TreeFile[]) =>
  entries.flatMap(({ path }) => {
    const [holder, name, leaf, ...more] = path.split('/');
    return holder === 'workflows' && name !== undefined && leaf === 'WORKFLOW.md' && !more.length ? [name] : [];
  }) satisfies string[];

/**
 * The names of the workflows `entries` bring that `factory` has attached already: two workflows of one name cannot stand in one factory.
 * @param factory The factory as it is, its attached workflows by name.
 * @param entries The files of the render the factory is to take.
 */
export const takenWorkflows = (factory: Pick<Factory, 'workflows'>, entries: readonly TreeFile[]) =>
  workflowsHeld(entries).filter((name) => factory.workflows.includes(name));

/**
 * The factory's own wiring with what `wiring` brings: its workflows and the render's, its hires and the render's, and its own policies.
 * @param factory The factory as it is.
 * @param wiring The render's wiring.
 * @param entries The files of the render, which say the workflows it brings.
 */
export const wiringWith = <W extends Wiring>(factory: Factory, wiring: W, entries: readonly TreeFile[]) =>
  ({
    ...wiring,
    workflows: [...new Set([...factory.workflows, ...workflowsHeld(entries)])].sort(),
    hires: { ...wiring.hires, ...factory.hires },
    ...(factory.revisions !== undefined && { revisions: factory.revisions }),
    ...(factory.workflowRepos !== undefined && { workflowRepos: factory.workflowRepos }),
    ...(factory.labelValues !== undefined && { labelValues: factory.labelValues }),
    ...(factory.requiredLabels !== undefined && { requiredLabels: factory.requiredLabels }),
    ...(factory.radius !== undefined && { radius: factory.radius }),
    ...(factory.firstWorkflow !== undefined && { firstWorkflow: factory.firstWorkflow }),
  }) satisfies Wiring;

/**
 * The files of `own`, as a tree holds them: its rules at `RULES.md`, its instruction at `NEMIA.md`, each left out where it has none.
 * @param own The words the factory keeps beside its record.
 */
export const wordsOwn = (own: OwnWords) =>
  [
    ...(own.rules === null ? [] : [{ path: 'RULES.md', bytes: Buffer.from(`${own.rules.trim()}\n`) }]),
    ...(own.instruction === null ? [] : [{ path: 'NEMIA.md', bytes: Buffer.from(own.instruction) }]),
  ] satisfies TreeFile[];

/**
 * The tree a factory runs from once it takes `entries`: the render's files, the factory's own rules and instruction, and its wiring.
 * @param entries The files of the render.
 * @param wiring The wiring the tree runs by (`wiringWith`).
 * @param words The words the factory keeps beside its record.
 */
export function ownTree(entries: readonly TreeFile[], wiring: Wiring, words: OwnWords) {
  const own = [{ path: 'factory.json', bytes: Buffer.from(`${JSON.stringify(wiring, null, 2)}\n`) }, ...wordsOwn(words)];
  const held = new Set(own.map(({ path }) => path));
  return [...entries.filter(({ path }) => !held.has(path)), ...own].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  ) satisfies TreeFile[];
}
