/**
 * The one writer of a condition, for the landing's programs (`land.ts`, `ci-watch.ts`): what a program says of a step's try, given to
 * `nemia condition`, unless the api serves just that already. Whether it is written is `writeDue`'s (`ci-write.ts`), the fixes compared
 * here, blind to the order of their keys. A write Nemia refuses is an unread, said on stderr, and the next pass asks again.
 *
 * It imports `ci-write.ts` and `exec.ts`, and the types of `remedies.ts`, beside it: the run freezes the carried folder whole.
 */
import { isDeepStrictEqual } from 'node:util';
import { type Said, writeDue } from './ci-write.ts';
import { Unread, run } from './exec.ts';
import type { At, Remedies } from './remedies.ts';

/** What a program writes of a condition: its words, and with a False who unblocks it and the fixes it leaves to a person. */
type Word = Said & {
  readonly status: 'True' | 'False' | 'Unknown';
  readonly reason: string;
  readonly message: string;
  readonly unblock?: string;
  readonly remedies?: Remedies;
};

/** A condition as the api serves it for a step's try: its words, and the fixes its writer gave. */
export type Standing = Said & { readonly remedies?: readonly unknown[] };

/** A flag and its value, or nothing where there is none. */
const flagged = (flag: string, value: string | undefined | null) => (value ? [flag, value] : []);

/**
 * Writes what is said of the condition for the step's try, unless the api serves just that already, and says on stdout that it did.
 * @param program The program that writes, as its lines name it.
 * @param at The step, and the try the word speaks of.
 * @param name The condition.
 * @param was What the api serves of it; undefined where it serves none.
 * @param said What is written.
 */
export function write(program: string, at: At & { tried: number }, name: string, was: Standing | undefined, said: Word) {
  if (!writeDue(was, said, isDeepStrictEqual(was?.remedies ?? [], said.remedies ?? []))) return;
  const { id, step, tried } = at;
  const ran = run('nemia', [
    'condition',
    id,
    step,
    name,
    '--status',
    said.status,
    '--message',
    said.message,
    '--try',
    String(tried),
    ...flagged('--unblock', said.unblock),
    ...flagged('--reason', said.reason),
    ...flagged('--subject', said.subject),
    ...flagged('--link', said.link),
    ...flagged('--remedies', said.remedies && JSON.stringify(said.remedies)),
  ]);
  if (ran.status !== 0) throw new Unread(`\`nemia condition ${id} ${step} ${name}\` failed: ${ran.err}`);
  process.stdout.write(`nemia ${program}: ${id} ${step} ${name}: ${said.status} for try ${tried}\n`);
}
