/**
 * The suggested starts a factory accepted, as its tree's wiring holds them (`acceptedOf`), and the starts the workflows of a render
 * suggest (`offeredBy`). Pure.
 */
import type { AcceptedOf, Offered } from '../../../contracts/accepted-triggers.contract.ts';
import { pageSuggestions } from '../../folder/folder.ts';
import type { Suggestion } from '../../suggestion/suggestion.ts';

/** A file of a render, by its place in a tree. */
type RenderFile = { readonly path: string; readonly bytes: Buffer };

/** A workflow's page, by its place in a tree. */
const PAGE = /^workflows\/([^/]+)\/WORKFLOW\.md$/;

/**
 * Every start the workflows of `files` suggest, named as the upgrade's plan names them: a time by its workflow, the cards by
 * `<workflow>-cards`.
 * @param files The files of a render.
 */
export function offeredBy(files: readonly RenderFile[]) {
  const all = files.flatMap(({ path, bytes }) => {
    const workflow = PAGE.exec(path)?.[1];
    return workflow === undefined ? [] : pageSuggestions(bytes.toString('utf8')).map((when) => offerOf(workflow, when));
  });
  return all.filter((one, i) => all.findIndex((other) => other.name === one.name) === i);
}

/** The start `when` of `workflow` as an offer under the name the plan gives it. */
function offerOf(workflow: string, when: Suggestion) {
  if (when.kind === 'cards')
    return { name: `${workflow}-cards`, workflow, kind: 'cards', labelSelector: when.labelSelector } satisfies Offered;
  return {
    name: workflow,
    workflow,
    kind: 'time',
    cron: when.cron,
    brief: when.brief,
    ...(when.tz === undefined ? {} : { tz: when.tz }),
  } satisfies Offered;
}

/**
 * What the render writes for the starts accepted, and what the file keeps.
 * @param offered Each start the workflows of the tree suggest.
 * @param asked The names held accepted, those accepted now and those declined.
 */
export const acceptedOf: AcceptedOf = (offered, asked) => {
  const wanted = (name: string) => (asked.held.includes(name) || asked.accept.includes(name)) && !asked.decline.includes(name);
  const taken = offered.filter((o) => wanted(o.name));
  const triggers = taken.flatMap((o) =>
    o.kind === 'cards' ? [{ name: o.name, workflow: o.workflow, labelSelector: o.labelSelector }] : [],
  );
  const schedules = taken.flatMap((o) =>
    o.kind === 'time' ? [{ workflow: o.workflow, cron: o.cron, brief: o.brief, ...(o.tz === undefined ? {} : { tz: o.tz }) }] : [],
  );
  const unoffered = (n: string) => !offered.some((o) => o.name === n);

  return {
    triggers,
    schedules,
    accepts: taken.map((o) => o.name),
    unknownAccept: asked.accept.filter(unoffered),
    unknownDecline: asked.decline.filter(unoffered),
  };
};
