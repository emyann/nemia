/**
 * What a pass leaves out of its filing because a key of a Secret it would be given has no value: a step's session or its command node
 * (`secretsReady`), and a check of one (`checksReady`). Each waits with a note that says the key and the command that sets it, and no try
 * is spent: the write of the value wakes the run (`controller/run.verb.ts`). A key an MCP server names is `serversReady`'s.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import type { Retry } from '../retry/index.ts';
import { awaitsSaid } from '../secret/index.ts';
import { secretsStanding } from '../secret/standing.verb.ts';
import { stepUses } from '../secret/step-uses.ts';
import type { Filed } from '../setup/setup.verb.ts';
import type { CheckSpec } from '../step/step.ts';
import type { Filing } from './file.verb.ts';
import { startsSession } from './servers-ready.verb.ts';
import { stepNamed } from './told.verb.ts';

/**
 * What each of `asked` waits for, by the uses `of` finds of it: nothing is read of the store where none names a key. Each is noted once on
 * `f`.
 */
const waiting = Effect.fnUntraced(function* <A extends { readonly step: string }>(
  f: Filing,
  asked: readonly A[],
  of: (one: A) => ReturnType<typeof stepUses>,
) {
  const naming = asked.map((one) => ({ one, uses: of(one) })).filter(({ uses }) => uses.length > 0);
  if (naming.length === 0) return new Set<A>();
  const factory = f.run.factory ?? DEFAULT_NAMESPACE;
  const standing = yield* secretsStanding(factory);
  const held = naming.map(({ one, uses }) => ({ one, said: awaitsSaid(factory, standing, uses) })).filter(({ said }) => said.length > 0);
  f.notes.push(...new Set(held.flatMap(({ one, said }) => said.map((why) => `${one.step}: ${why}`))));
  return new Set(held.map(({ one }) => one));
});

/** The uses of the session or the command of step `name`. */
const ownUses = (f: Filing, name: string) => stepUses(name, stepNamed(f, name)).filter(({ by }) => by.kind === 'Step');

/** The uses of the checks of step `name`, or of the one named. */
const checkUses = (f: Filing, name: string, check: string | undefined) =>
  stepUses(name, stepNamed(f, name)).filter(({ by }) => by.kind === 'Check' && (check === undefined || by.name === `${name}/${check}`));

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
  const held = yield* waiting<{ readonly step: string; readonly uses: ReturnType<typeof ownUses> }>(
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

/**
 * Those of the checks `checks` of step `name` that wait for no key, each other noted on `f`.
 * @param f The pass's filing.
 * @param name The step.
 * @param checks Its checks due to be filed.
 */
export const checksReady = Effect.fnUntraced(function* (f: Filing, name: string, checks: readonly CheckSpec[]) {
  const asked = checks.map((check) => ({ step: name, check }));
  const held = yield* waiting(f, asked, ({ check }) => checkUses(f, name, check.name));
  return asked.filter((one) => !held.has(one)).map(({ check }) => check);
});
