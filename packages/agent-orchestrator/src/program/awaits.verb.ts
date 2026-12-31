/**
 * What a factory's program waits for of its Secrets (`programAwaits`): each key it names that has no value, in the words a step's wait
 * takes, and when a key it names was last set, which the beat files a settled program again on. Names and times, never a value.
 */
import { Effect, Result } from 'effect';
import { grantCallerOf } from '../caller/index.ts';
import type { Program } from '../factory/factory.ts';
import { grantAnswered } from '../role/grant.verb.ts';
import { awaitedUses, awaitsSaid, FIRST_VALUE, programUses } from '../secret/index.ts';
import { SecretDoor } from '../secret/secret.store.ts';

/** A program a factory declares, as its keys are read. */
type Naming = { readonly name: string; readonly factory: string; readonly program: Pick<Program, 'env'> };

/**
 * What the program `d` waits for: `said`, a line for each key it names with no value, with the command that sets it, or one saying its
 * Secrets do not read; `uses`, the uses that await one; and `setAt`, when the latest of the keys it names was set, null for none. A
 * program that names no key reads nothing.
 * @param d The program, as its factory declares it.
 */
export const programAwaits = Effect.fnUntraced(function* (d: Naming) {
  const uses = programUses({ [d.name]: d.program });
  if (uses.length === 0) return { said: [], uses, setAt: null };
  const read = yield* Effect.result((yield* SecretDoor).secrets.keys(d.factory));
  const unread = Result.isFailure(read) ? read.failure.message : undefined;
  const set = Result.isFailure(read) ? [] : read.success;
  const mine = set.filter((one) => uses.some((use) => use.name === one.name && use.key === one.key)).map(({ setAt }) => setAt);
  return {
    said: awaitsSaid(d.factory, { set, servers: [], ...(unread === undefined ? {} : { unread }) }, uses),
    uses: unread === undefined ? awaitedUses(set, uses) : [],
    setAt: mine.sort().at(-1) ?? null,
  };
});

/**
 * What a person reads of a program that waits for a value (`programAwaits`), none where it waits for none: its lines, and, where its own
 * role lets it set a key it waits for, that a person sets the first value.
 * @param d The program, as its factory declares it.
 */
export const programAwaitsSaid = Effect.fnUntraced(function* (d: Naming) {
  const { said, uses } = yield* programAwaits(d);
  const caller = grantCallerOf({ kind: 'agent', agent: d.name, holds: 'program', factory: d.factory });
  const own = yield* Effect.forEach(uses, ({ name }) =>
    grantAnswered({ verb: 'update', resource: 'secrets', subresource: 'keys', name, factory: d.factory, run: null }, caller),
  );
  return own.some(({ decision }) => decision === 'granted') ? [...said, FIRST_VALUE] : said;
});
