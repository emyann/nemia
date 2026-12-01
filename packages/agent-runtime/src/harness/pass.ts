/**
 * What a harness takes passed through to it as it is: a variable of its environment or a flag of its own, named by an author that
 * Nemia's code never names. The runtime refuses the few it owns or that would widen a session's fence, and nothing else
 * (`contracts/harness-pass.contract.ts`).
 */
import type { PassKnobs, PassRefusal, PassRefused } from '../../contracts/harness-pass.contract.ts';

export type { PassKind, PassKnobs, PassRefused } from '../../contracts/harness-pass.contract.ts';

/**
 * Why the runtime refuses to pass `name` through to the harness whose knobs are `knobs`, or `undefined` where it passes: a variable or a
 * flag the runtime gives itself (`owned`), a flag that would widen the fence or load what the session runs (`fence`), and, where the
 * harness reads only some of its flags, any other (`unread`).
 * @param knobs The harness's knobs for what passes: the variables and flags it owns, fences, or reads alone.
 * @param kind Whether `name` is a variable of the environment (`env`) or a flag of the harness's own (`option`).
 * @param name The variable's name, or the flag's key in camelCase.
 */
export const passRefusal: PassRefusal = (knobs: PassKnobs, kind, name): PassRefused | undefined => {
  if (kind === 'env') {
    if (knobs.env.owned.includes(name) || knobs.env.ownedPrefixes.some((prefix) => name.startsWith(prefix)))
      return {
        reason: 'owned',
        message:
          'The runtime sets this variable on the session itself (its telemetry, its token, its memory, or a switch Nemia has a word for), and the session would have it twice. Take it out of `env`, or write the word Nemia has for it (`tracing:` for telemetry\'s tracing, `codeMode:` for Code Mode): ' +
          name,
      };
    return undefined;
  }
  if (knobs.flags.owned.includes(name))
    return {
      reason: 'owned',
      message:
        'The runtime gives the harness this flag itself. Take it out of `options`, and write the word Nemia has for it (`model:`, `effort:`, the fence\'s words) where there is one: ' +
        name,
    };
  if (knobs.flags.fenced.includes(name))
    return {
      reason: 'fence',
      message:
        'This flag would widen the session\'s fence or load what it runs (a plugin, settings, subagents), and a step\'s fence only narrows its agent\'s. Take it out of `options`; settings go in the checkout\'s own settings file: ' +
        name,
    };
  if (knobs.flags.only !== undefined && !knobs.flags.only.includes(name))
    return {
      reason: 'unread',
      message: 'This harness does not read this flag from `options`. Take it out of `options`: ' + name,
    };
  return undefined;
};
