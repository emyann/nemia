/**
 * The closeout a step hands the steps after it, as the tick writes it in the step's files directory (`HANDED_CLOSEOUT`): v1's envelope
 * as the person reads it, its artifacts typed, and its declared output. Pure: the files that are there are handed to it.
 */
import { LOOP_REPLIES, outputFields, type StepSpec } from '../step/step.ts';
import { declaredOutput, type Closeout } from './closeout.ts';
import { CLOSEOUT_V1 } from './envelope.ts';
import type { BeforeFrom, Outcome } from 'objects';

/**
 * A file as a later step reads it in `closeout.json`: its absolute path, the sentence its step said of it, and its before. A `before` of
 * the `closeout` is by absolute path, one at the `base` by its path from the repository's root, and one that made no pair, since it could
 * not be read or another file has it, is the path its step wrote alone.
 */
export type HandedFile = { path: string; says: string | null; before: { path: string; from?: BeforeFrom } | null };

/** A closeout as a later step reads it in `closeout.json`: an artifact is a file by its absolute path, or a value by its name. */
type HandedCloseout = {
  apiVersion: typeof CLOSEOUT_V1;
  outcome: Outcome;
  summary: string;
  body: string | null;
  artifacts: Array<HandedFile | { name: string; value: string }>;
  needs: string | null;
  output: Record<string, unknown>;
};

/**
 * What step `step`'s closeout `said` hands on, in v1's shape whatever version it was given in: its summary cut and its body as every
 * reader reads them (`parseCloseout`), each file it named that is `there`, with its sentence and its before, then each value,
 * and the fields its `output:` declares that it gave, its `replies` with them where it gave some.
 * @param step The step, whose `output:` declares the fields handed on.
 * @param said The step's closeout.
 * @param there The files it named that are there, in the step's files directory, each as it is handed on.
 */
export function handedCloseout(step: StepSpec, said: Closeout, there: readonly HandedFile[]) {
  const replies = said.output && Object.hasOwn(said.output, LOOP_REPLIES) ? [LOOP_REPLIES] : [];
  return {
    apiVersion: CLOSEOUT_V1,
    outcome: said.outcome,
    summary: said.summary,
    body: said.body ?? null,
    artifacts: [...there, ...(said.values ?? [])],
    needs: said.needs ?? null,
    output: declaredOutput(step, said, [...outputFields(step), ...replies]).given,
  } satisfies HandedCloseout;
}
