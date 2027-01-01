/**
 * What the machinery judges of each definition item behind a gate that still awaits approval, before anyone answers: the lines it widens
 * access by, or why it cannot apply (`proposalMade`, as a dry run: it writes nothing), and the fields it changes in each definition
 * as it stands now (`changesDiffed`). The gate lists the result beside the item
 * (`gateChanges`), and `nemia approve` refuses a bare yes while one that widens is unanswered. The item is judged as the step that signed
 * its list off would propose it, in the run's factory.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { proposalBodyOf } from '../changes/index.ts';
import { proposalMade } from '../propose/propose.verb.ts';
import { changesDiffed } from '../approval/lines.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { filedNameOf } from '../filed-name/filed-name.ts';
import { NOT_JUDGED, proposalItemsAwaiting, type Judged, type JudgedItem } from './gate-changes.ts';
import type { ProposalCaller } from '../caller/index.ts';

/**
 * The caller a definition item is proposed as: the agent of the step that signed its list off, in the run's factory, with its run and step.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param producer The step that signed the list off.
 */
export const producerCaller = (run: Run, steps: readonly StepSpec[], producer: string) =>
  ({
    kind: 'agent',
    agent: steps.find((s) => s.name === producer)?.agent?.name ?? producer,
    factory: run.factory ?? null,
    run: run.id,
    step: producer,
  }) satisfies ProposalCaller;

/**
 * Judge each definition item behind a gate of `run` that still awaits, as a lookup by node and name. None judged where no gate awaits.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param closeoutOf A step's closeout, an error where it did not read, or undefined where it has none.
 */
export const proposalsJudged = Effect.fn('proposalsJudged')(function* (
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
) {
  const items = proposalItemsAwaiting(run, steps, closeoutOf);
  if (items.length === 0) return NOT_JUDGED;
  const home = yield* StoreRoot;
  const seen = new Map<string, JudgedItem>();
  for (const { node, producer, item } of items) {
    const made = yield* Effect.result(
      proposalMade(
        producerCaller(run, steps, producer),
        run.factory ?? DEFAULT_NAMESPACE,
        proposalBodyOf(item),
        { home },
        false,
        filedNameOf(run.id, node, item.name),
      ),
    );
    const factory = run.factory ?? DEFAULT_NAMESPACE;
    seen.set(
      `${node}/${item.name}`,
      made._tag === 'Success'
        ? {
            widenedBy: made.success.status.changes.flatMap((c) => c.widenedBy ?? []),
            warnings: made.success.status.changes.flatMap((c) => c.warnings ?? []),
            message: null,
            objects: yield* changesDiffed({ home }, factory, made.success),
          }
        : { widenedBy: [], warnings: [], message: made.failure.message, objects: [] },
    );
  }
  return ((node, name) => seen.get(`${node}/${name}`)) satisfies Judged;
});
