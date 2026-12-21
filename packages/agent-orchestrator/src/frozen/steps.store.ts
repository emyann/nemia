/**
 * A run's parsed steps, kept in the frozen store as one file (`steps.json`, mode 0444) under the digest of their content, and read back
 * by that digest. The content under a digest never changes, so what is read is remembered by it and never goes stale; runs of one
 * workflow share one decoded array. The memo holds at most `FROZEN_STEPS_BYTES` of its own, the long texts the process shares weighed by
 * their table and not again here, the least recently read let go and read again if asked.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { FrozenStepSchema } from '../folder/frozen-step.model.ts';
import { asNamed, nodesAsNamed, orderSteps } from '../workflow.ts';
import { frozenDir } from '../record/places.store.ts';
import { processTexts, SHARED_TEXT_MIN } from '../shared-text/shared-text.ts';
import { ownBytes } from './bounded.ts';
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
 * The most bytes of their own the process's memo of frozen steps holds, each entry weighed as V8 holds its text less the long texts it
 * shares (`ownBytes`): a live store's 214 frozen steps files held 6.2 MB so, and 31 MB whole, which a cap of 4 MB on the whole let go
 * and parsed again on every pass.
 */
export const FROZEN_STEPS_BYTES = 16 * 1024 * 1024;

/**
 * A reader of frozen steps that remembers what it read by digest, up to `capBytes` of steps files' own bytes (`ownBytes`), the least
 * recently read let go first. Long texts of a file are swapped for the process's shared ones (`processTexts`). The reader answers the
 * steps frozen under a digest, in the order they run (`orderSteps`), decoded loosely as a record decoded them and read under the names
 * their keys have now (`asNamed`); a folder that is not there throws, naming the path.
 * @param capBytes The most bytes of their own the reader holds of steps files.
 */
export const frozenStepsMemo = (capBytes: number) => {
  const remembered = new Map<string, { steps: StepSpec[]; bytes: number }>();
  let total = 0;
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
    remembered.set(key, { steps, bytes });
    total += bytes;
    for (const [old, entry] of remembered) {
      if (total <= capBytes || old === key) break;
      remembered.delete(old);
      total -= entry.bytes;
    }
    return steps;
  };
};

/** The process's memo of frozen steps, at `FROZEN_STEPS_BYTES`. */
export const frozenStepsAt = frozenStepsMemo(FROZEN_STEPS_BYTES);
