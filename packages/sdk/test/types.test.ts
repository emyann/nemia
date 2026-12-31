/**
 * The types an author writes against: a hook's settings and states are inferred, a wrong one is refused as the file is type-checked
 * (`npm run check`), and each public type agrees with what the api serves.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  type LifecycleEvent as ServedName,
  LIFECYCLE_EVENT_NAMES,
  type Program as ServedObject,
  type Run as ServedRun,
  type RunConditionWrite,
  STEP_EVENTS,
} from 'objects';
import { type Answer, type EventName, program, type Remedy, type Run, type Variables } from '../src/index.ts';
import type { StepEventName } from '../src/types.ts';

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const same = <T extends true>(held: T) => held;

test('the settings, the states, the event and the narrowing are inferred, and a wrong one is no program', () => {
  const p = program({ name: 'keeper', description: 'Keeps.', settings: { region: 'string', most: 'number', on: 'boolean' } });
  p.condition('ci', { states: ['Passed', 'Failed'] }, ({ settings }) => {
    same<Same<typeof settings, { readonly region: string; readonly most: number; readonly on: boolean }>>(true);
    return { status: 'True', reason: 'Passed' };
  });
  p.condition('again', { revisit: true }, () => ({ status: 'True' }));
  // @ts-expect-error -- Done is none of the states
  p.condition('turn', { states: ['Passed'] }, () => ({ status: 'True', reason: 'Done' }));
  // @ts-expect-error -- a declared state is given at every answer
  p.condition('landed', { states: ['Passed'] }, () => ({ status: 'True' }));
  // @ts-expect-error -- a fix goes with a False alone
  p.condition('free', () => ({ status: 'True', remedies: [{ name: 'x', hint: 'y' }] }));
  // @ts-expect-error -- no event has this name
  p.on('RunExploded', () => undefined);
  // @ts-expect-error -- a run's own event names no step
  p.on('RunFailed', { step: 'review' }, () => undefined);
  p.on('StepSignedOff', { step: 'review' }, ({ event, settings }) => {
    same<Same<typeof event.name, 'StepSignedOff'>>(true);
    // @ts-expect-error -- the program does not name this setting
    return settings.other;
  });
  assert.ok(p);
});

test('the public types agree with what the api serves', () => {
  same<Same<EventName, ServedName>>(true);
  same<Same<StepEventName, (typeof STEP_EVENTS)[number]>>(true);
  same<ServedRun extends Run ? true : false>(true);
  same<Same<Answer['status'], RunConditionWrite['status']>>(true);
  same<Same<Variables[string], NonNullable<ServedObject['spec']['env']>[string]>>(true);
  same<NonNullable<RunConditionWrite['remedies']>[number] extends Remedy ? true : false>(true);
  assert.equal(LIFECYCLE_EVENT_NAMES.length, 10);
});
