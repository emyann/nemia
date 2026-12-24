/**
 * The write record's two decisions, each pure:
 *
 * - `auditKept` (agent-orchestrator, src/audit/audit.ts): whether an entry is in a read of the record that asks for one user's
 *   writes (`user`, the username Kubernetes' UserInfo names, as `GET /api/selfsubjectreview` answers it) since a time (`since`, in
 *   milliseconds since the epoch), each left out for every user and every entry kept. Times are numbers here: the verifier does not
 *   model the order of strings.
 * - `writeTakeBack` (src/take-back/take-back.ts, beside `askTakenAt`): the take-back a write has, where one exists: a try asked of
 *   a step (`runs.retry`) is taken back as a try, or as a round where the ask was a round; a merge of the base asked of a loop
 *   (`runs.refresh` with `base`) as a merge of the base; an approval (`runs.approve`) as an approval. A write that was itself a
 *   take-back (`off`) has none, nor does a refresh of the run's revisions, a write naming no run, nor any other endpoint's. The
 *   command the take-back is typed as is `takeBackCommand`'s (`src/take-back/take-back.ts`), over what this answers.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { AskTakenOf } from './ask-take-back.contract.ts';

/**
 * An entry as a read filters it: when it was written or noticed, in milliseconds since the epoch, and the username of who wrote it, null
 * for an edit made outside Nemia, whose author nobody knows, so a read that names a user never holds one.
 */
export type AuditFiltered = { readonly at: number; readonly username: string | null };

/** What a read asks: one user's writes (null: every user's) since a time (null: every entry kept). */
export type AuditAsked = { readonly user: string | null; readonly since: number | null };

const auditKeptSpec = spec<(entry: AuditFiltered, asked: AuditAsked) => boolean>({
  ensures: {
    onlyTheUserAsked: {
      description: 'A read that names a user keeps none of another’s writes',
      condition: ({ input: [entry, asked], output }) => asked.user === null || entry.username === asked.user || !output,
    },
    onlySinceTheTimeAsked: {
      description: 'A read that names a time keeps no write made before it',
      condition: ({ input: [entry, asked], output }) => asked.since === null || entry.at >= asked.since || !output,
    },
    everyOtherIsKept: {
      description: 'A write by the user asked, at or after the time asked, is kept; what a read leaves out does not narrow it',
      condition: ({ input: [entry, asked], output }) =>
        !((asked.user === null || entry.username === asked.user) && (asked.since === null || entry.at >= asked.since)) || output,
    },
  },
});

/** `auditKept`'s type, which `src/audit/audit.ts` takes. */
export type AuditKeptOf = Implementation<typeof auditKeptSpec>;

/**
 * A write as its take-back is read: the endpoint of the `Api` that served it (`<group>.<endpoint>`), the run and the step it names (the
 * path's for a retry and an approval, the body's `step` for a refresh; null where it names none), and the body's `off`, `round` and
 * `base`, false where left out.
 */
export type WriteAsked = {
  readonly endpoint: string;
  readonly run: string | null;
  readonly step: string | null;
  readonly off: boolean;
  readonly round: boolean;
  readonly base: boolean;
};

/** The take-back of a write: the kind of ask it takes back, and the run and step it names. */
export type WriteTakeBack = { readonly of: AskTakenOf; readonly run: string; readonly step: string | null };

/** Whether the write asks of a step by name: a retry or an approval with a run and a step, not itself a take-back. */
const askOfAStep = (w: WriteAsked, endpoint: string) => w.endpoint === endpoint && !w.off && w.run !== null && w.step !== null;

const writeTakeBackSpec = spec<(write: WriteAsked) => WriteTakeBack | null>({
  ensures: {
    aTakeBackHasNone: {
      description: 'A write that was itself a take-back (off) has no take-back',
      condition: ({ input: [w], output }) => !w.off || output === null,
    },
    aWriteNamingNoRunHasNone: {
      description: 'A write that names no run has no take-back',
      condition: ({ input: [w], output }) => w.run !== null || output === null,
    },
    aTryIsTakenBackAsATry: {
      description: 'A try asked of a step is taken back as a try of that step',
      condition: ({ input: [w], output }) => !(askOfAStep(w, 'runs.retry') && !w.round) || (output !== null && output.of === 'try'),
    },
    aRoundIsTakenBackAsARound: {
      description: 'A round asked of a loop is taken back as a round',
      condition: ({ input: [w], output }) => !(askOfAStep(w, 'runs.retry') && w.round) || (output !== null && output.of === 'round'),
    },
    aMergeOfTheBaseIsTakenBack: {
      description: 'A merge of the base asked of a loop is taken back as a merge of the base, its step named or not',
      condition: ({ input: [w], output }) =>
        !(w.endpoint === 'runs.refresh' && w.base && !w.off && w.run !== null) || (output !== null && output.of === 'base'),
    },
    anApprovalIsTakenBack: {
      description: 'An approval of a step is taken back as an approval',
      condition: ({ input: [w], output }) => !askOfAStep(w, 'runs.approve') || (output !== null && output.of === 'gate'),
    },
    aRetryOrApprovalNamingNoStepHasNone: {
      description: 'A retry or an approval that names no step has no take-back',
      condition: ({ input: [w], output }) =>
        !((w.endpoint === 'runs.retry' || w.endpoint === 'runs.approve') && w.step === null) || output === null,
    },
    aRefreshOfTheRevisionsHasNone: {
      description: 'A refresh that brings the run onto new revisions, not a merge of the base, has no take-back',
      condition: ({ input: [w], output }) => !(w.endpoint === 'runs.refresh' && !w.base) || output === null,
    },
    noOtherWriteHasOne: {
      description: 'A write of any other endpoint has no take-back: none is built here',
      condition: ({ input: [w], output }) =>
        w.endpoint === 'runs.retry' || w.endpoint === 'runs.refresh' || w.endpoint === 'runs.approve' || output === null,
    },
    theTakeBackNamesTheWritesRunAndStep: {
      description: 'A take-back names the run and the step the write named',
      condition: ({ input: [w], output }) => output === null || (output.run === w.run && output.step === w.step),
    },
  },
});

/** `writeTakeBack`'s type, which `src/take-back/take-back.ts` takes. */
export type WriteTakeBackOf = Implementation<typeof writeTakeBackSpec>;
