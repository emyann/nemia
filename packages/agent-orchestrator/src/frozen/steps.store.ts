/**
 * A run's parsed steps, kept in the frozen store as one file (`steps.json`, mode 0444) under the digest of their content, and read back
 * by that digest. The content under a digest never changes, so what is read is remembered by it and never goes stale; runs of one
 * workflow share one decoded array. The memo holds at most `FROZEN_STEPS_BYTES`: a cap on what its entries hold of their own, the long
 * texts the process shares left to their table, and a higher one on their texts whole; the least recently read is let go and read again.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { FrozenStepSchema } from '../folder/frozen-step.model.ts';
import { asNamed, nodesAsNamed, orderSteps } from '../workflow.ts';
import { frozenDir } from '../record/places.store.ts';
import { processTexts, SHARED_TEXT_MIN } from '../shared-text/shared-text.ts';
import { heldBytes, ownBytes } from './bounded.ts';
import type { StepSpec } from '../step/step.ts';
import type { WorkflowFile } from './files.store.ts';

/** The one file of a frozen folder of steps. */
export const STEPS_FILE = 'steps.json';

/**
 * The folder to keep for `steps`: one file, their JSON, read-only.
 * @param steps The steps as `nemia start` resolved them.
 */
export const stepsFilesOf = (steps: readonly unknown[]) =>
  [{ path: STEPS_FILE, mode: 0o444, bytes: Buffer.from(JSON.stringify(steps)) }] satisfies WorkflowFile[];

const decode = Schema.decodeUnknownSync(Schema.Array(FrozenStepSchema));

/**
 * The caps of a memo of frozen steps: `own`, the most bytes its entries hold of their own, each weighed as V8 holds its text less the long
 * texts it took from the shared table (`ownBytes`); `whole`, the most bytes of their texts weighed whole (`heldBytes`), which bounds what
 * the memo pins once the table has let a shared text go.
 */
export type FrozenStepsCaps = { readonly own: number; readonly whole: number };

/**
 * The process's caps. Read off the live store's 214 frozen `steps.json` files on 2026-12-21, by parsing each and summing its strings of
 * `SHARED_TEXT_MIN` characters or more: 31 MB whole, 6.2 MB of their own, 7.5 MB of distinct shared texts. A cap of 4 MB on the whole
 * let entries go and parse them again on every pass (`tools/store-measure/baselines/pass-copy3.txt`, the `steps.store.ts` row).
 */
export const FROZEN_STEPS_BYTES = { own: 16 * 1024 * 1024, whole: 64 * 1024 * 1024 } satisfies FrozenStepsCaps;

/**
 * A reader of frozen steps that remembers what it read by digest, up to `caps` (`FrozenStepsCaps`), the least recently read let go first
 * while either is passed. Long texts of a file are swapped for the process's shared ones (`processTexts`). The reader answers the
 * steps frozen under a digest, in the order they run (`orderSteps`), decoded loosely as a record decoded them and read under the names
 * their keys have now (`asNamed`); a folder that is not there throws, naming the path.
 * @param caps The most bytes of their own, and of their texts whole, the reader holds of steps files.
 */
export const frozenStepsMemo = (caps: FrozenStepsCaps) => {
  const remembered = new Map<string, { steps: StepSpec[]; bytes: number; whole: number }>();
  let total = 0;
  let wholeTotal = 0;
  return (home: string, hex: string) => {
    const key = path.join(home, hex);
    const known = remembered.get(key);
    if (known !== undefined) {
      remembered.delete(key);
      remembered.set(key, known);
      return known.steps;
    }
    const text = fs.readFileSync(path.join(frozenDir(home, hex), STEPS_FILE), 'utf8');
    let shared = 0;
    const frozen = decode(
      JSON.parse(text, (name, value: unknown) => {
        if (typeof value === 'string' && value.length >= SHARED_TEXT_MIN) shared += value.length;
        return processTexts(name, value);
      }),
    );
    const steps = orderSteps(nodesAsNamed(frozen.map((step) => asNamed(step))));
    const bytes = ownBytes(text, shared);
    const whole = heldBytes(text);
    remembered.set(key, { steps, bytes, whole });
    total += bytes;
    wholeTotal += whole;
    for (const [old, entry] of remembered) {
      if ((total <= caps.own && wholeTotal <= caps.whole) || old === key) break;
      remembered.delete(old);
      total -= entry.bytes;
      wholeTotal -= entry.whole;
    }
    return steps;
  };
};

/** The process's memo of frozen steps, at `FROZEN_STEPS_BYTES`. */
export const frozenStepsAt = frozenStepsMemo(FROZEN_STEPS_BYTES);
