/**
 * Whether a hold of a role stands at an instant (objects, src/hold-end.ts, `holdStands`): a binding may name a user until an end
 * (`expiresAt`), and from that instant on the user holds nothing by it, though the binding still names them, with no pass and nobody
 * having to take it back. One judgement with two readers: the orchestrator, which hands every judgement of access the holds that stand
 * now, and the board, which says who holds a role by its own clock between two reads. The caller reads the end as milliseconds. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const holdStandsSpec = spec<(end: number | null, now: number) => boolean>({
  ensures: {
    noEndStandsUntilTakenBack: {
      description: 'A hold with no end stands, whatever the time',
      condition: ({ input: [end], output }) => end !== null || output,
    },
    standsBeforeItsEnd: {
      description: 'A hold with an end stands at every instant before it',
      condition: ({ input: [end, now], output }) => end === null || !(now < end) || output,
    },
    endsAtItsEnd: {
      description:
        'A hold with an end stands at no other instant: from the very instant of its end on it stands no more, and one that does not read never stands',
      condition: ({ input: [end, now], output }) => end === null || now < end || !output,
    },
  },
});

/** `holdStands`' type: whether a hold that ends at `end`, in milliseconds (null: only when taken back), stands at `now`. */
export type HoldStands = Implementation<typeof holdStandsSpec>;
