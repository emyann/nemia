/**
 * What the workflows an upgrade brings suggest starts them (`suggests:` of each page), each as the Trigger a person writes to take it up.
 * An upgrade says them and writes none: a trigger spends quota with no one asking. Pure.
 */
import { pageSuggestions } from '../../folder/folder.ts';
import type { Suggestion } from '../../suggestion/suggestion.ts';
import type { TreeFile } from './merge.ts';

/** A start suggested: the name and the spec of the Trigger that takes it up. A time's is named by its workflow, as every schedule is. */
export type Suggested = {
  readonly name: string;
  readonly spec: { readonly when: Suggestion; readonly target: { readonly kind: 'Workflow'; readonly name: string } };
};

/** A workflow's page, by its place in a tree. */
const PAGE = /^workflows\/([^/]+)\/WORKFLOW\.md$/;

/**
 * The starts suggested by each workflow of `now` that `base` has not, in the order of their names.
 * @param base The files the factory's base holds; none for a factory that had no base.
 * @param now The files of the render it is to take.
 */
export function suggestedBy(base: readonly TreeFile[], now: readonly TreeFile[]) {
  const held = new Set(base.map(({ path }) => path));
  return now.flatMap(({ path, bytes }) => {
    const workflow = PAGE.exec(path)?.[1];
    if (workflow === undefined || held.has(path)) return [];
    return pageSuggestions(bytes.toString('utf8')).map((when) => ({
      name: when.kind === 'time' ? workflow : `${workflow}-cards`,
      spec: { when, target: { kind: 'Workflow', name: workflow } },
    }));
  }) satisfies Suggested[] as Suggested[];
}
