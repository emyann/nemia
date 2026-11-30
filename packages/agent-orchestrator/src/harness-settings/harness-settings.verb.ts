/**
 * The harness settings a factory gives every session of its runs' steps on that harness, as a run reads them (`settingsAt`). They are
 * written in the Factory's `harnessSettings`, by `nemia apply`, whether or not it is made from a template: a factory's settings are the
 * person's, never the template's.
 */
import { Effect } from 'effect';
import { Invalid } from '../refusal/refusal.ts';
import type { Factory } from '../factory/factory.ts';
import { harnessSettingsRefusal, isHarnessSettings } from './harness-settings.ts';

/**
 * The harness settings of `factory` a run in it freezes, or why it cannot start (`harnessSettingsRefusal`, a key a person wrote by hand
 * that a factory may not set); none in the default factory, and for a factory that names none.
 * @param factory The factory the run starts in, or undefined for the default factory.
 */
export const settingsAt = (factory: Factory | undefined) => {
  const settings = factory?.harnessSettings;
  if (factory === undefined || settings === undefined) return Effect.succeed(undefined);
  if (isHarnessSettings(settings)) return Effect.succeed(settings);
  return Effect.fail(new Invalid({ message: harnessSettingsRefusal(settings, factory.name) ?? 'its harness settings do not read' }));
};

