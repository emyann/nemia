/**
 * The sentence of a step that waits on conditions. Apart from condition.ts, which the package's pure entries load: this reads
 * `waitShownOf` of `objects`, whose entry loads Effect whole.
 */
import { type ConditionByHand as ByHandOffer, waitShownOf } from 'objects';
import { firstSentence, type Run } from '../record/record.ts';
import { writtenFor } from './condition.ts';

/**
 * What a step says while its checks wait on conditions, in one sentence about the one it shows (`waitShownOf`): its name, its state (the
 * writer's reason, else its status) and its subject, then the first sentence of its message; or that it is not written yet. Undefined where
 * every condition is decided.
 * @param run The run, whose step record holds what was written for the try the step is on.
 * @param step The step's name.
 * @param names The conditions the step's checks wait on.
 * @param offers Those offered to be written by hand (`byHandOffers`), which are shown first.
 */
export const conditionWaitWords = (
  run: Pick<Run, 'steps'>,
  step: string,
  names: readonly string[],
  offers: Readonly<Record<string, ByHandOffer>>,
) => {
  const waits = names.map((name) => ({ name, written: writtenFor(run, step, name) }));
  const at = waitShownOf(waits.map(({ name, written }) => ({ status: written?.status ?? null, byHand: offers[name] !== undefined })));
  const shown = at === null ? undefined : waits[at];
  if (shown === undefined) return undefined;
  const { name, written } = shown;
  if (written === null) return `waits on ${name}, not written yet`;
  const state = [written.reason ?? written.status, written.subject].filter(Boolean).join(', ');
  const said = firstSentence(written.message);
  return `waits on ${name} (${state})${said === '' ? '' : `: ${said}`}`;
};
