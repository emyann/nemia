/**
 * A run's parsed steps, kept in the frozen store as one file (`steps.json`, mode 0444) under the digest of their content, and read back
 * by that digest. The content under a digest never changes, so what is read is remembered by it for the life of the process and never
 * goes stale; runs of one workflow share one decoded array.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { FrozenStepSchema } from '../folder/frozen-step.model.ts';
import { asNamed, nodesAsNamed, orderSteps } from '../workflow.ts';
import { frozenDir } from '../record/places.store.ts';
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

const decode = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(FrozenStepSchema)));

/** The steps read so far, by the hex of their folder. */
const remembered = new Map<string, StepSpec[]>();

/**
 * The steps frozen under `hex`, in the order they run (`orderSteps`), decoded loosely as a record decoded them and read under the names
 * their keys have now (`asNamed`): read once for each hex and remembered by it. A folder that is not there throws, naming the path.
 * @param home The store's root.
 * @param hex The digest of the frozen folder of steps.
 */
export const frozenStepsAt = (home: string, hex: string) => {
  const key = path.join(home, hex);
  const known = remembered.get(key);
  if (known !== undefined) return known;
  const frozen = decode(fs.readFileSync(path.join(frozenDir(home, hex), STEPS_FILE), 'utf8'));
  const steps = orderSteps(nodesAsNamed(frozen.map((step) => asNamed(step))));
  remembered.set(key, steps);
  return steps;
};
