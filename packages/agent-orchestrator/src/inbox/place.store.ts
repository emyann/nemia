/**
 * Where a card or a workflow node starts a run: the repository and the folder of the workflow it names (`workflowPlace`), and the files
 * a card carries (`cardFilesAt`). Beneath the verbs: it imports no engine and no verb, so the verbs that start runs (`inbox.verb.ts`,
 * `send/send.verb.ts`) share it with no import between them.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, type StatusDetails } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { workflowFolder } from '../folder/folder.store.ts';
import { unattachedRefusal, wiredRepo, type Factory } from '../factory/factory.ts';
import { inboxDir } from '../store-files/paths.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { type RefusedCall, unofferedFixes } from '../fixes/index.ts';
import { FileDoor, filesDir } from '../start/files.store.ts';
import { WorkflowError } from '../step/step.ts';
import type { InboxCard } from './inbox.ts';

/**
 * The details of a workflow refused for a card: the card where it is named, and its `spec.workflow`.
 * @param card The card's name, where the workflow is a card's.
 */
const workflowDetails = (card: string | undefined) =>
  ({
    kind: 'Card',
    ...(card !== undefined ? { name: card } : {}),
    causes: [{ reason: 'FieldValueNotSupported', field: 'spec.workflow' }],
  }) satisfies StatusDetails;

/**
 * The repository and the folder a workflow named `name` starts in: the repository the factory's wiring names for it (`wiredRepo`), in the
 * default factory `callerRepo`, and the workflow's folder, looked up as a factory looks a name up. Refused by name, `Invalid`: a workflow
 * the factory does not offer (`unattachedRefusal`) or wires no repository for; and a folder that does not load, as a `WorkflowError`, in
 * the words of `card`'s own `workflow:` line where it is one.
 * @param place Where it is looked up: the factory (`filed`, undefined for the default), the workflow's `name`, the `callerRepo` of the
 * default factory, the `card` whose `workflow:` line names it, where one does, and the `call` that asked, undefined for a
 * workflow's own node.
 */
export const workflowPlace = Effect.fn('workflowPlace')(function* (place: {
  filed: Factory | undefined;
  name: string;
  callerRepo: string;
  card?: InboxCard | undefined;
  call?: RefusedCall;
}) {
  const home = yield* StoreRoot;
  const { filed, name } = place;
  const unattached = filed === undefined ? undefined : unattachedRefusal(filed, name);
  if (filed !== undefined && unattached !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { ...workflowDetails(place.card?.name), remedies: unofferedFixes(filed, place.call) },
        message: `${unattached} Nothing was started.`,
      }),
    );
  const wired = filed === undefined ? { repo: place.callerRepo } : wiredRepo(filed, name);
  if (!('repo' in wired) && wired.refused !== 'none')
    return yield* Effect.fail(new Invalid({ details: workflowDetails(place.card?.name), message: wired.message }));
  const repo = 'repo' in wired ? wired.repo : undefined;
  const workflowDir = yield* Effect.try({
    try: () => cardWorkflow(home, name, place.card, repo, filed?.tree),
    catch: (err) => err as WorkflowError,
  });
  return { repo, workflowDir };
});

/**
 * The folder of the workflow `name` for a card started on `repo` (none where the factory works on none): in the factory's `tree`, then in
 * the repository, then in yours (`<home>/workflows`), then among Nemia's (`workflowFolder`), as a factory looks a name up. Refused as a
 * `WorkflowError`: where it is the card's own `workflow:`
 * (`card`), in the card's file and line, then `workflowFolder`'s words.
 */
function cardWorkflow(home: string, name: string, card: InboxCard | undefined, repo: string | undefined, tree?: string) {
  try {
    return workflowFolder(name, inboxDir(home), repo, tree, home);
  } catch (err) {
    throw new WorkflowError([
      {
        reason: 'FieldValueInvalid',
        message: card === undefined ? (err as Error).message : `${card.file}: \`workflow: ${name}\` — ${(err as Error).message}`,
      },
    ]);
  }
}

/**
 * The files `card` carries, each by its name in the card and the path of the File it names in its factory's files: a File no longer kept
 * at the path it would have, which the start refuses as missing.
 * @param home The store's root.
 * @param card The card, its factory and its files.
 */
export const cardFilesAt = Effect.fnUntraced(function* (home: string, card: Pick<InboxCard, 'factory' | 'files'>) {
  const at = card.factory ?? DEFAULT_NAMESPACE;
  const door = yield* FileDoor;
  return yield* Effect.forEach(card.files ?? [], (f) =>
    Effect.map(door.files.read(at, f.file), (held) => ({ name: f.name, path: held?.path ?? path.join(filesDir(home, at), f.file) })),
  );
});
