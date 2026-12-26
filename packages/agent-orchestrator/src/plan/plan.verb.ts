/**
 * `nemia start <folder>`: every card of a plan folder started, parents first (`startPlan`), each through `startRun`. A verb: it
 * reaches the runtime through `start/start.verb.ts`.
 */
import { Cause, Effect, Exit } from 'effect';
import { workflowFolder } from '../folder/folder.store.ts';
import { type Card, type Planned } from './plan.ts';
import { readPlan } from './plan.store.ts';
import { startRun, stepsToStart } from '../start/start.verb.ts';
import { repoAllows } from '../trust/allows.verb.ts';
import { PlaceService, openPlace } from '../place/place.store.ts';
import { isFolderTeam } from '../workflow/index.ts';
import { placesOf } from '../folder/lookup.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { remediesOf } from '../fixes/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import { tried as lifted } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';

/**
 * What `startPlan` did: the cards it started, in order; the workflow folder each card's `workflow:` was found at; and, when a start
 * refused part-way, which card, why, and the cards after it.
 */
type PlanStarted = {
  started: Planned[];
  folderOf: (card: Card) => string;
  stopped?: { card: Card; error: Error & { exitCode?: number }; rest: Card[] };
};

/**
 * `nemia start <folder>`: every card of a plan folder started, parents first, each with `startRun` and `after` the runs of the cards its
 * `after:` names — the record `nemia start --after` writes, so the tick, `nemia get runs`, `nemia decide` and the board need nothing new;
 * parents first, so every card a card's `after:` names has a run by then. Nothing else is written: no plan record, and no file of its
 * own. The runs and their `after` are the plan.
 *
 * Refused before the first run is started, naming the card and the fix: a folder `parsePlan` refuses; a card whose `workflow:` names no
 * workflow folder (`workflowFolder`, from the plan folder), or one `startRun` would refuse — that refusal, behind the card; and, when a
 * card runs on the repository, what its place's `open` refuses of it, a `.worktreeinclude` among them (`openPlace`). A start
 * that refuses after that, part-way, stops the plan: the runs already started stand, and `stopped` says which card refused and which are
 * left. The option `start` is `startRun`, unless a test hands it one of its own.
 *
 * `factory` names the factory every card's run is started in, as `nemia start --factory` names it: read first, through the Factory door
 * (`factoryOrNone`), and each card's workflow is judged in it before the first run, a workflow it has not attached or a step its hires
 * leave unfilled among what is refused. Left out, or the default, each run is started with none, the default factory's.
 */
export const startPlan = Effect.fn('startPlan')(function* (opts: { dir: string; repo: string; factory?: string; start?: typeof startRun }) {
  const home = yield* StoreRoot;
  const place = yield* PlaceService;
  const cards = readPlan(opts.dir);
  const factory = yield* factoryOrNone(opts.factory);
  const folders = new Map<string, string>();
  let onRepo = false;
  for (const card of cards) {
    const { folder, steps } = yield* Effect.gen(function* () {
      const folder = yield* lifted(() => workflowFolder(card.workflow, opts.dir, opts.repo, factory?.tree, home));
      const steps = yield* stepsToStart(
        folder,
        true,
        placesOf(home, opts.repo),
        factory,
        [],
        undefined,
        false,
        yield* lifted(() => repoAllows(opts.repo, opts.factory, home)),
      );
      return { folder, steps };
    }).pipe(
      Effect.catchCause((cause) => {
        const err = Cause.squash(cause);
        return Effect.fail(
          new Invalid({
            details: {
              kind: 'Card',
              name: card.name,
              causes: [{ reason: 'FieldValueInvalid', field: 'workflow' }],
              remedies: remediesOf(err),
            },
            message: `${card.file}: \`workflow: ${card.workflow}\` — ${err instanceof Error ? err.message : String(err)}`,
          }),
        );
      }),
    );
    onRepo = onRepo || !isFolderTeam(steps);
    folders.set(card.name, folder);
  }
  if (onRepo) openPlace(place, opts.repo, true);
  const folderOf = (card: Card) => folders.get(card.name) ?? workflowFolder(card.workflow, opts.dir, opts.repo, factory?.tree, home);
  const startOne = opts.start ?? startRun;
  const started: Planned[] = [];
  for (const [i, card] of cards.entries()) {
    const runOf = new Map(started.map((p) => [p.card.name, p.runId]));
    const tried = yield* Effect.exit(
      startOne({
        brief: card.body,
        repo: opts.repo,
        workflowDir: folderOf(card),
        after: card.after.flatMap((a) => {
          const id = runOf.get(a);
          return id === undefined ? [] : [id];
        }),
        ...(opts.factory !== undefined ? { factory: opts.factory } : {}),
      }),
    );
    if (Exit.isFailure(tried)) {
      return {
        started,
        folderOf,
        stopped: { card, error: Cause.squash(tried.cause) as Error & { exitCode?: number }, rest: cards.slice(i + 1) },
      } satisfies PlanStarted;
    }
    started.push({ card, runId: tried.value.id, workflowDir: tried.value.workflowDir });
  }
  return { started, folderOf } satisfies PlanStarted;
});
