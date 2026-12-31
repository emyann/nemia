/**
 * What a session at work is told where the rules of its factory changed after its prompt was written: whether it is owed any
 * (`rulesOwed`, proved by `contracts/rules-owed.contract.ts`), when its session can be told without a wait (`tellAt`), and the words
 * (`rulesWords`). Pure: `rules-told.verb.ts` says them.
 */
import { fenced } from '../record/record.ts';
import { patchOf } from '../line-diff/index.ts';
import type { RulesOwed } from '../../contracts/rules-owed.contract.ts';

/**
 * The rules a session is to be told now, or null for none: those of its factory as they stand where it follows revisions, else those its
 * run took, unless the session holds them or its harness refused them for having no way in.
 * @param seen What the pass read of the step's session and of the rules it could be told.
 */
export const rulesOwed: RulesOwed = ({ atWork, follows, file, frozen, held, refused }) => {
  if (!atWork) return null;
  const due = follows ? file : frozen;
  return due === null || due === held || due === refused ? null : due;
};

/**
 * The instant the session of a task's last attempt can be told without waiting for it to be there: now for a task that has begun none,
 * whose words are kept for its brief; once the engine no longer looks for a session just started; null once the attempt ended, since
 * another may begin or the task settle.
 * @param attempt The task's last attempt, undefined where it has begun none.
 * @param now The instant the pass is at, in milliseconds since the epoch.
 * @param looksMs How long after an attempt's start the engine waits for its session, in milliseconds.
 */
export const tellAt = (
  attempt: { readonly startedAt: string; readonly ended: string | null } | undefined,
  now: number,
  looksMs: number,
) => {
  if (attempt === undefined) return now;
  return attempt.ended === null ? Math.max(now, Date.parse(attempt.startedAt) + looksMs) : null;
};

/** The unified diff from `held` to `owed`, or null where it is cut, cannot be made, or is no shorter than the rules it leads to. */
const diffOf = (held: string, owed: string) => {
  const patch = patchOf(`${held}\n`, `${owed}\n`);
  return patch === null || patch.cut || patch.diff.length >= owed.length ? null : patch.diff;
};

/**
 * What a session is told of its factory's changed rules: the lines that moved, as a unified diff, or the whole rules where it held none or
 * the diff says no less; or that they were cleared. In the factory's name, and with what to do with them.
 * @param factory The factory's name.
 * @param held The rules the session holds, empty for none.
 * @param owed The rules it is to hold now, empty for none.
 */
export const rulesWords = (factory: string, held: string, owed: string) => {
  const changed = `The rules of the factory ${factory} changed while you work.`;
  const goOn = 'Go on with your work under them: this asks for no answer.';
  if (owed === '')
    return `${changed} They were cleared: those you were given no longer hold. Go on with your work: this asks for no answer.`;
  const diff = held === '' ? null : diffOf(held, owed);
  const [how, quoted] =
    diff === null
      ? ['These are its rules now, in place of any you were given.', fenced(owed, 'markdown')]
      : [
          'A line marked `-` no longer holds, a line marked `+` holds from now on, and the rest stand as you were given them.',
          fenced(diff, 'diff'),
        ];
  return [`${changed} ${how} ${goOn}`, '', ...quoted].join('\n');
};
