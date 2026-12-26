/**
 * What a step has for a person who opens its session (`sessionStandOf`, src/lib/sessionStand.ts): the session's page draws its talk, a
 * quiet line or no composer by it, and the step's page offers `Open the session` by it, so the two cannot disagree. Whether words can be
 * said to a session is another rule (`sayable`, src/lib/say.ts), asked only of a step that runs one.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { NodeKind } from 'objects';

/** A step as its session is judged. */
export type SessionRead = {
  /** What its node is in the run's graph: `step` for one the graph does not name. */
  readonly kind: NodeKind;
  /** Whether it is given an agent, as a condition a session judges is; a judge may be given none, and is then known once filed. */
  readonly agent: boolean;
  /** Whether its checks are all there is of it, laid with no task before them (`runsNoSession`, src/lib/runView.ts). */
  readonly checksAlone: boolean;
  /** Whether a task of it is filed. */
  readonly filed: boolean;
  /** Whether a session of that task started, so there is a conversation to read (`sessionToRead`, src/lib/transcript.ts). */
  readonly started: boolean;
};

/** `none` for a step that runs no session, then a session `unfiled`, filed and `unstarted`, or `started`, with a conversation to read. */
export type SessionStand = 'none' | 'unfiled' | 'unstarted' | 'started';

/** Whether a session runs the node: a step's, and a judge's, a condition with an agent or a task; one that reads a table has neither. */
const bySession = (read: SessionRead) => read.kind === 'step' || (read.kind === 'condition' && (read.agent || read.filed));

/** Whether the step runs a session at all, now or later. */
const runsOne = (read: SessionRead) => bySession(read) && !read.checksAlone;

const sessionStandOfSpec = spec<(read: SessionRead) => SessionStand>({
  requires: ({ input: [read] }) => read.filed || !read.started,
  ensures: {
    noneWhereNoSessionRuns: {
      description: 'A step has no session exactly where none ever runs it, though a task of it is filed and at work, as a command’s is',
      condition: ({ input: [read], output }) => (output === 'none') === !runsOne(read),
    },
    startedHasAConversation: {
      description: 'There is a conversation to read exactly where a step that runs a session has started one',
      condition: ({ input: [read], output }) => (output === 'started') === (runsOne(read) && read.started),
    },
    unfiledUntilATaskIs: {
      description: 'A step that runs a session is said not filed exactly until a task of it is',
      condition: ({ input: [read], output }) => (output === 'unfiled') === (runsOne(read) && !read.filed),
    },
  },
});

/** `sessionStandOf`'s type, which src/lib/sessionStand.ts takes. */
export type SessionStandOf = Implementation<typeof sessionStandOfSpec>;
