/**
 * Until when a write of a binding gives its role to someone who did not hold it by that binding for as long (agent-orchestrator,
 * src/role/ends-given.ts, `endsGivenOf`): what the rule against escalation is judged at. A hold may end, and never starts later than now,
 * so a writer who holds a permission at an instant holds it at every instant before: to give a role until an end, they must still hold it
 * just before that end, and to give it with no end, hold it with none. Whoever the binding named already, for as long or longer, is given
 * nothing by the write, so a holder until six may hand the role on until five beside the owner, who holds it with no end.
 *
 * The caller hands who the binding named as it stands (nobody where there is none, or where it granted another role) and who it would
 * name, each by a key of the subject and the instant its hold ends in milliseconds. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One subject of a binding: who it is, by a key, and when its hold ends in milliseconds (null: when it is taken back). */
export type HeldUntil = { readonly who: string; readonly end: number | null };

/** Whether the hold `was` lasts at least as long as `next`, for the same subject. */
const covers = (was: HeldUntil, next: HeldUntil) =>
  was.who === next.who && (was.end === null || (next.end !== null && was.end >= next.end));

/** Whether `was` holds `next`'s subject for as long already. */
const heldAlready = (was: readonly HeldUntil[], next: HeldUntil) => was.some((one) => covers(one, next));

const endsGivenOfSpec = spec<(was: readonly HeldUntil[], next: readonly HeldUntil[]) => readonly (number | null)[]>({
  requires: ({ input: [, next] }) => next.every((one) => one.end === null || !Number.isNaN(one.end)),
  ensures: {
    everyLongerHoldIsGiven: {
      description: 'The end of each hold the binding did not give for as long already is among the ends given',
      condition: ({ input: [was, next], output }) =>
        next.every((one) => heldAlready(was, one) || output.some((end) => end === one.end)),
    },
    nothingElseIsGiven: {
      description: 'Each end given is that of a hold the binding did not give for as long already',
      condition: ({ input: [was, next], output }) =>
        output.every((end) => next.some((one) => one.end === end && !heldAlready(was, one))),
    },
  },
});

/** `endsGivenOf`'s type: the ends of the holds a write of a binding gives, or gives for longer, from who it named to who it would name. */
export type EndsGivenOf = Implementation<typeof endsGivenOfSpec>;
