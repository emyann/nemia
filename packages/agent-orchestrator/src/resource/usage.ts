/** What sessions consumed, in `nemia decide`'s words: a step's, several steps' together, and what a run's sessions read. */
import { type Consumed, peakMark, readWords, sumUsage, usedLines } from '../usage/usage.ts';
import { dollars } from '../money/money.ts';
import type { StepSpec } from '../workflow.ts';
import type { PeakMark } from 'objects';

/** What a session consumed as the engine's `Usage` carries it (`consumption`): a count nobody measured is absent, never 0. */
export type Usage = Consumed;

/**
 * What a try consumed itself, summed over the attempts of its own turn of its session (`consumption` for a step's current try), and in the
 * words `nemia decide` prints beside its check (`usedLines`) — `used` and `cost`, each `not measured` where nobody counted, never `0`.
 * `costUsd`, `apiMs` and `toolMs` are the engine's, off the same usage — what the harness priced the session at, and the
 * time it counted waiting on the model and running tools — each null where nobody measured it.
 */
export type StepUsed = {
  usage: Usage | null;
  used: string;
  cost: string;
  costUsd: number | null;
  apiMs: number | null;
  toolMs: number | null;
  /**
   * What the sessions read, by price, as `nemia decide` says it beside the cost (`readWords`): `read 21.4M · wrote 412k · peak 167k`, the
   * peak against the step's `context:` cap, and a resumed session that rebuilt its cache. Null where the runner measured none of it.
   */
  read: string | null;
  /**
   * Where the peak stands (`peakMark`): `cap` once the session reached the step's `context:` cap — it compacted, or its peak got there —
   * `large` past 200k on a step with none; null otherwise.
   */
  peak: PeakMark | null;
  /**
   * How many resumed sessions wrote their context to the cache again instead of reading it (`rebuiltCache`); 0 where none did, or nobody
   * could tell.
   */
  rebuilt: number;
};

/**
 * What a run's sessions read, as `StepUsed` has it: the words, where the peak stands, and how many resumed sessions rebuilt their cache.
 */
export type RunRead = { said: string; peak: StepUsed['peak']; rebuilt: number };

/**
 * A usage in `nemia decide`'s words: `usedLines`, each line without the label it starts with — the cost alone, since what the sessions read
 * is `read` — and the peak against `cap`, the `context:` of the step whose peak it is. `read` is the usage the words and the mark are of,
 * where that is not all of `usage`.
 * @param usage The usage to word, or undefined where none was measured.
 * @param cap The `context:` of the step whose peak it is, in tokens, or undefined where it names none.
 * @param read The usage the words of what was read and the peak's mark are of, `usage` where absent.
 */
export function usedOf(usage: Usage | undefined, cap?: number, read: Usage | undefined = usage) {
  const [used = ''] = usedLines(usage);
  return {
    usage: usage ?? null,
    used: used.replace(/^used\s+/, ''),
    cost: usage?.costUsd !== undefined ? dollars(usage.costUsd) : 'not measured',
    costUsd: usage?.costUsd ?? null,
    apiMs: usage?.apiMs ?? null,
    toolMs: usage?.toolMs ?? null,
    read: readWords(read, cap) || null,
    peak: peakMark(read, cap),
    rebuilt: read?.rebuiltCaches ?? 0,
  } satisfies StepUsed;
}

/**
 * Several steps' usage as one (`sumUsage`), each usage with the name of the step it is of, its peak read against the cap of the step it
 * is the peak of: two steps' caps are not one cap, and the largest peak was reached under its own. So are its compactions: that step's
 * own say whether it reached its cap, and another's, under another cap or none, would say it of a step that did not.
 * @param steps The run's steps, whose `context:` caps are read.
 * @param usages Each step's usage by its name, undefined where none was measured.
 */
export function totalOf(steps: readonly StepSpec[], usages: ReadonlyArray<readonly [name: string, usage: Usage | undefined]>) {
  const total = sumUsage(usages.map(([, u]) => u));
  const peakOf = usages.find(([, u]) => total?.peakContextTokens !== undefined && u?.peakContextTokens === total.peakContextTokens)?.[0];
  const compactions = sumUsage(usages.filter(([name]) => name === peakOf).map(([, u]) => u))?.compactions;
  const { compactions: _all, ...rest } = total ?? {};
  return usedOf(
    total,
    steps.find((s) => s.name === peakOf)?.context,
    total && { ...rest, ...(compactions ? { compactions } : {}) },
  ) satisfies StepUsed;
}

/**
 * What a run's sessions read, off a usage in words: null where it says nothing of what they read.
 * @param u The usage in words.
 */
export const readOf = (u: StepUsed) => (u.read === null ? null : { said: u.read, peak: u.peak, rebuilt: u.rebuilt });
