/**
 * What the workflows an upgrade brings suggest starts them (`suggests:` of each page), each under the name `--accept` takes it by. An
 * upgrade writes one only where it accepts it, in the render (`acceptedOf`), in the same filing as the workflow: a start spends quota
 * with no one asking, so a suggestion alone starts nothing. Pure.
 */
import type { AcceptAsked } from '../../../contracts/accepted-triggers.contract.ts';
import { pageSuggestions } from '../../folder/folder.ts';
import type { Suggestion } from '../../suggestion/suggestion.ts';
import { acceptedOf, offeredBy } from '../applied/accepted.ts';
import type { TreeFile } from './merge.ts';

/** A start suggested: the name it is accepted by and the spec of the Trigger it is, and whether this upgrade accepts it. */
export type Suggested = {
  readonly name: string;
  readonly spec: { readonly when: Suggestion; readonly target: { readonly kind: 'Workflow'; readonly name: string } };
  readonly accepted?: true;
};

/** A workflow's page, by its place in a tree. */
const PAGE = /^workflows\/([^/]+)\/WORKFLOW\.md$/;

/**
 * The starts suggested by each workflow of `now` that `base` has not, and those `accepted` names of the others, in the order of their
 * files, each marked where it is accepted.
 * @param base The files the factory's base holds; none for a factory that had no base.
 * @param now The files of the render it is to take.
 * @param accepted The names of the starts the factory accepts once the upgrade is filed.
 */
export function suggestedBy(base: readonly TreeFile[], now: readonly TreeFile[], accepted: readonly string[] = []) {
  const held = new Set(base.map(({ path }) => path));
  return now.flatMap(({ path, bytes }) => {
    const workflow = PAGE.exec(path)?.[1];
    if (workflow === undefined) return [];
    return pageSuggestions(bytes.toString('utf8')).flatMap((when) => {
      const name = when.kind === 'time' ? workflow : `${workflow}-cards`;
      const taken = accepted.includes(name);
      if (held.has(path) && !taken) return [];
      return [{ name, spec: { when, target: { kind: 'Workflow', name: workflow } }, ...(taken ? { accepted: true } : {}) }];
    });
  }) satisfies Suggested[] as Suggested[];
}

/**
 * What the starts asked come to: the names the factory keeps once the upgrade is filed, the names asked that no workflow suggests, and the
 * names that are suggested.
 * @param entries The files of the render, which holds the workflows.
 * @param asked The names held, accepted and declined.
 */
export function startsJudged(entries: readonly TreeFile[], asked: AcceptAsked) {
  const offered = offeredBy(entries);
  const { accepts, unknownAccept, unknownDecline } = acceptedOf(offered, asked);
  return { accepts, unknown: [...new Set([...unknownAccept, ...unknownDecline])], suggested: offered.map((o) => o.name) };
}

/**
 * The names a render is asked to write: those held or accepted now, less those declined. A name no workflow suggests is dropped by the
 * render, and refused by `startsAccepted`.
 * @param asked The names held, accepted and declined.
 */
export const startsWanted = (asked: AcceptAsked) =>
  [...new Set([...asked.held, ...asked.accept])].filter((n) => !asked.decline.includes(n));

/**
 * When each start of `accepts` was accepted: the time `held` says where it has one, else `at`.
 * @param held The times the factory already holds, by name.
 * @param accepts The names of the starts accepted.
 * @param at Now, as a time.
 */
export const acceptedAtOf = (held: Readonly<Record<string, string>> | undefined, accepts: readonly string[], at: string) =>
  Object.fromEntries(accepts.map((name) => [name, held?.[name] ?? at]));
