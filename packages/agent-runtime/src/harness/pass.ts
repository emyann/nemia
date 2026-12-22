/**
 * What a harness takes passed through to it as it is: a variable of its environment or a flag of its own, named by a caller that
 * no code here names. The runtime refuses the few it owns or that would widen a session's fence, and nothing else
 * (`contracts/harness-pass.contract.ts`). And of a task's mounts, those a harness is told of (`harnessMounts`). Pure: the vocabulary
 * door loads it.
 */
import type { PassRefusal } from '../../contracts/harness-pass.contract.ts';
import type { Mount } from './mounts.ts';

/**
 * Why the runtime refuses to pass `name` through to the harness whose knobs are `knobs`, or `undefined` where it passes: a variable or a
 * flag the runtime gives itself (`owned`), a flag that would widen the fence or load what the session runs (`fence`), and, where the
 * harness reads only some of its flags, any other (`unread`).
 * @param knobs The harness's knobs for what passes: the variables and flags it owns, fences, or reads alone.
 * @param kind Whether `name` is a variable of the environment (`env`) or a flag of the harness's own (`option`).
 * @param name The variable's name, or the flag's key in camelCase.
 */
export const passRefusal: PassRefusal = (knobs, kind, name) => {
  if (kind === 'env') {
    if (knobs.env.owned.includes(name) || knobs.env.ownedPrefixes.some((prefix) => name.startsWith(prefix))) {
      const fix = knobs.env.fixes?.find((group) => group.names.includes(name) || group.prefixes?.some((prefix) => name.startsWith(prefix)));
      return {
        reason: 'owned',
        message:
          'The runtime sets this variable on the session itself, and the session would have it twice. ' +
          (fix?.fix ?? 'Delete the line') +
          ': ' +
          name,
      };
    }
    return undefined;
  }
  if (knobs.flags.owned.includes(name))
    return {
      reason: 'owned',
      message:
        "The runtime gives the harness this flag itself. Take it out of `options`, and use the word the layer above has for it (`model:`, `effort:`, the fence's words) where there is one: " +
        name,
    };
  if (knobs.flags.fenced.includes(name))
    return {
      reason: 'fence',
      message:
        "This flag would widen the session's fence or load what it runs (a plugin, settings, subagents), and a fence only narrows. Take it out of `options`; settings go in the checkout's .claude/settings.json: " +
        name,
    };
  if (knobs.flags.only !== undefined && !knobs.flags.only.includes(name))
    return {
      reason: 'unread',
      message: 'This harness does not read this flag from `options`. Take it out of `options`: ' + name,
    };
  return undefined;
};

/**
 * The mounts a harness is told of: every one but those that are the backend's alone (`Mount.backendOnly`).
 * @param mounts The task's `config.mounts`; undefined where it is left out, which is none.
 */
export const harnessMounts = (mounts: readonly Mount[] | undefined) => (mounts ?? []).filter((m) => m.backendOnly !== true);
