/**
 * The host backend, the one the runtime ships (`backend.ts`): a bare spawn on this machine, under the scope the host makes
 * (`cgroup.ts`). Every local session runs in a scope of its own where the host makes one, so whatever its commands start is ended with it,
 * and under a memory limit that scope holds the limit too. It gives every other word with nothing below the harness to hold it, so it does
 * not wall its sessions (`declared.walls` is false), and it refuses `network: 'none'`, which it cannot hold.
 */
import { scopeArgv, scopeRefusal } from './cgroup.ts';
import { askedOf, placementOf, wallsOf, type AskedWord, type Backend, type Holds } from './backend.ts';
import { memoryBytesOf, memoryQuantityRefusal } from '../core/memory.ts';

/**
 * Where a run's scope is made: the slice (`EngineOptions.cgroupParent`), the user manager's own when absent, and the program that
 * makes it, `systemd-run` when absent (a test stands one in that refuses, `false`).
 */
export type ScopeAt = { cgroupParent?: string | undefined; scopeProgram?: string | undefined; unwalled?: string | undefined };

/**
 * The host as a backend. A request under a memory limit is placed with its bytes and the argv before its command, or refused with the
 * words that say what to set where the limit cannot be held (a quantity unread, a host that makes no scope); one with none gets the
 * argv alone where the host makes a scope (the probe, `scopeRefusal`, passes), and no scope where it does not, so the session runs bare
 * as it did before scopes, never refused for it.
 * @param at The slice to put the scope in and the program that makes it, each the default where unset, and `unwalled`, the words that say
 * what the machine lacks to wall its sessions (`wallRefusal`), which the declaration's `need` then reads as missing.
 */
export const hostBackend = (at: ScopeAt = {}) => {
  const scopeWords = () => scopeRefusal(at.cgroupParent, at.scopeProgram);
  const holds = () =>
    ({
      memoryLimit: scopeWords() === undefined ? 'walled' : 'refused',
      readOnlyMount: 'unwalled',
      writableMount: 'unwalled',
      secretEnv: 'unwalled',
      credentials: 'unwalled',
      networkOpen: 'unwalled',
      networkNone: 'refused',
    }) satisfies Holds;
  const refusals = (word: AskedWord) =>
    word === 'memoryLimit'
      ? (scopeWords() ?? 'A memory limit cannot be held here.')
      : word === 'networkNone'
        ? "`network: 'none'` asks for a session with no network, and the host backend runs sessions bare, with nothing below the harness to cut it off. Leave `network` off the task, which is open, or run the engine where the wall backend can wall its sessions (bubblewrap or Seatbelt, which still leave the network open: docs/backends.md)."
        : `The host backend cannot give \`${word}\`. Leave it off the task.`;
  return {
    declared: {
      name: 'host',
      get holds() {
        return holds();
      },
      get walls() {
        return wallsOf(holds());
      },
      processes: 'shared',
      need: at.unwalled === undefined ? ({ met: true } as const) : ({ met: false, words: at.unwalled } as const),
      refusals,
    },
    place: (r) => {
      const memory = r.resources?.limits?.memory;
      const bytes = memory === undefined ? undefined : memoryBytesOf(memory);
      if (memory !== undefined && bytes === undefined)
        return { refused: `\`resources.limits.memory\`: ${memoryQuantityRefusal(memory) ?? 'unread'}` };
      const placement = placementOf(askedOf(r), holds());
      if (placement.kind === 'refused') return { refused: refusals(placement.word) };
      if (bytes === undefined)
        return scopeWords() === undefined ? { argv: scopeArgv(undefined, at.cgroupParent, at.scopeProgram) } : undefined;
      return { memoryLimit: bytes, argv: scopeArgv(bytes, at.cgroupParent, at.scopeProgram) };
    },
  } satisfies Backend;
};
