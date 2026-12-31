/**
 * What a pass leaves out of its filing because a key of a Secret it would be given has no value: a step's session or its command node
 * (`secretsReady`); a check of one is `checksReady`'s. Each waits with a note that says the key and the command that sets it, and no try
 * is spent: the write of the value wakes the run (`controller/run.verb.ts`). A key an MCP server names is `serversReady`'s.
 */
import { Effect } from 'effect';
import type { Retry } from '../retry/index.ts';
import { stepUses } from '../secret/index.ts';
import type { Filed } from '../setup/setup.verb.ts';
import { checkUses, keysWaited } from './checks-ready.verb.ts';
import type { Filing } from './file.verb.ts';
import { startsSession } from './servers-ready.verb.ts';
import { stepNamed } from './told.verb.ts';

/** The uses of the session or the command of step `name`. */
const ownUses = (f: Filing, name: string) => stepUses(name, stepNamed(f, name)).filter(({ by }) => by.kind === 'Step');

/** The uses of what the try `r` starts: its session's or its command's, its checks' where it runs them again, none where it only stops. */
const tryUses = (f: Filing, r: Retry) => {
  if (startsSession(f, r)) return ownUses(f, r.step);
  return r.mode === 'recheck' ? checkUses(f, r.step, r.check) : [];
};

/**
 * `due` without each try, round and ready step that would start a session, a command node or a check again before a key it names has a
 * value, each noted on `f`.
 * @param f The pass's filing.
 * @param due What the pass is due to file, once its setup is done and its servers are ready (`serversReady`).
 */
export const secretsReady = Effect.fn('secretsReady')(function* <Due extends Filed>(f: Filing, due: Due) {
  const tries = due.tries.map((due) => ({ step: due.step, due, uses: tryUses(f, due) }));
  const rounds = due.rounds.map((due) => ({ step: due.target, due, uses: ownUses(f, due.target) }));
  const ready = due.ready.map((due) => ({ step: due, due, uses: ownUses(f, due) }));
  const held = yield* keysWaited<{ readonly step: string; readonly uses: ReturnType<typeof ownUses> }>(
    f,
    [...tries, ...rounds, ...ready],
    ({ uses }) => uses,
  );
  if (held.size === 0) return due;
  return {
    ...due,
    tries: tries.filter((one) => !held.has(one)).map((one) => one.due),
    rounds: rounds.filter((one) => !held.has(one)).map((one) => one.due),
    ready: ready.filter((one) => !held.has(one)).map((one) => one.due),
  };
});
