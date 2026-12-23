/**
 * What the foot of Nemia's talk says is under way (`herWait`, src/lib/chatFollowing.ts), from the person's words taken by the api until
 * her answer is drawn: she is being reached while their last words wait to be handed to her, then she is answering. A sign of its own
 * elsewhere is not said twice: a call of hers at work shimmers on its line, and an ask of hers waits on the person, not on her.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What of her chat says whether something is under way. */
export type HerWaitRead = {
  /** Whether her session is open (`presence.up`). */
  readonly up: boolean;
  /** Whether a message starts a session of hers where none is open (`presence.wakes`). */
  readonly wakes: boolean;
  /** Whether a turn of hers is in progress (`presence.answering`). */
  readonly answering: boolean;
  /** Whether words of the person's that the api took are not handed to her yet (a message of theirs whose `delivered` is null). */
  readonly undelivered: boolean;
  /** Whether an ask of hers waits on the person. */
  readonly asking: boolean;
  /** Whether the talk ends on a turn with a call at work, which its own line shows. */
  readonly working: boolean;
};

/** What is under way: `reaching` her, her `answering`, or `none`. */
export type HerWait = 'none' | 'reaching' | 'answering';

/** Whether something else in the talk already says where it stands. */
const saidElsewhere = (read: HerWaitRead) => read.asking || read.working;

const herWaitSpec = spec<(read: HerWaitRead) => HerWait>({
  ensures: {
    answeringWhileHerTurnRuns: {
      description: 'She is said to be answering exactly while a turn of hers runs with no ask and no call at work to show it',
      condition: ({ input: [read], output }) => (output === 'answering') === (read.answering && !saidElsewhere(read)),
    },
    reachingWhileWordsWait: {
      description: 'She is said to be reached exactly while words wait for her, no turn runs, and she is there or can be woken',
      condition: ({ input: [read], output }) =>
        (output === 'reaching') === (!read.answering && read.undelivered && (read.up || read.wakes) && !saidElsewhere(read)),
    },
    nothingWhereNoneCanStartHer: {
      description: 'Where she is down and no message starts her, nothing is said to be under way for words that wait',
      condition: ({ input: [read], output }) => (!read.up && !read.wakes && !read.answering ? output === 'none' : true),
    },
  },
});

/** `herWait`'s type, which src/lib/chatFollowing.ts takes. */
export type HerWaitOf = Implementation<typeof herWaitSpec>;
