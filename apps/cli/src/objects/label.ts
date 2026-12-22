/**
 * `nemia label <resource>/<name> <key=value|key->... [--overwrite] [-n <namespace>]`: a run's or a card's person labels edited, as
 * `kubectl label` spells it, through the kind's own labels (`KIND_CALLS`), in the namespace the object is in. What an edit did is
 * printed a line per key it named, then the labels as they stand, then a warning on stderr for each key a card's factory requires that it
 * lacks.
 */
import { LABEL_WORDS, type Labelled } from 'objects';
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';
import { switchArg } from '../commands/requests.ts';
import { namespaceOf, oneNamed } from './one.ts';
import { typedOf } from './typed.ts';
import { missingLines, warned } from '../commands/inbox/card-lines.ts';

/**
 * What an edit did, a line per key `edits` named, as `kubectl label` says it: set, changed from its value, removed, already so, or already
 * absent — then the labels as they stand.
 * @param labelled What the api answered: the object, its labels after the edit and before it.
 * @param edits Each edit as typed: `key=value` to set, `key-` to remove.
 */
function labelledLines({ kind, name, labels, was }: Labelled, edits: readonly string[]) {
  const what = kind === 'Run' ? `run ${name}` : `card ${name}`;
  const lines = edits.map((edit) => {
    const at = edit.indexOf('=');
    const key = at > 0 ? edit.slice(0, at) : edit.slice(0, -1);
    const before = was[key];
    const after = labels[key];
    if (after === undefined)
      return before === undefined ? `${what}  ${key} already absent — no change` : `${what}  ${key} removed (was ${before})`;
    if (before === undefined) return `${what}  ${key}=${after} set`;
    return before === after ? `${what}  ${key}=${after} already — no change` : `${what}  ${key}=${after} changed (was ${before})`;
  });
  const keys = Object.keys(labels).sort();
  return [...lines, `${what}  labels: ${keys.length ? keys.map((k) => `${k}=${labels[k] ?? ''}`).join(',') : '<none>'}`];
}

/**
 * `nemia label`, on the words after `label`: answers the exit code, or throws its refusal.
 * @param args The words typed after `label`: the resource and the object's name, its edits, `--overwrite` and `-n`.
 */
export async function label(args: readonly string[]) {
  const typed = typedOf(LABEL_WORDS, args);
  if (typed === undefined) return 0;
  const one = await oneNamed('label', typed);
  const overwrite = switchArg(typed, 'overwrite');
  const edits = one.rest;
  if (edits.length === 0)
    throw new Refused(
      'nemia label takes the edits to make after the object: key=value to set a key, key- to remove one, `nemia label runs/<name> team=core`',
    );
  const { resource, calls, name } = one;
  const namespace = await namespaceOf('label', one);
  const call = calls.label?.in(namespace, name, { labels: edits, ...(overwrite ? { overwrite } : {}) });
  if (call === undefined)
    throw new Refused(`nemia label: ${resource.name} take no labels from label: see \`nemia explain ${resource.name}\``);
  const labelled = await asked('label', call);
  for (const line of labelledLines(labelled, edits)) process.stdout.write(`${line}\n`);
  warned(missingLines(labelled.name, labelled.labelsMissing));
  return 0;
}
