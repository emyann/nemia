/**
 * A machine need — a command a workflow or a place declares it needs, with the check that says whether it is in place and the fix that
 * puts it there (src/needs/) — judged three ways:
 *
 * - `needStateOf`: what one check's run says of its need. Exit 0 is met, any other exit missing; a check that did not answer in its
 *   time, or whose shell did not start, is `unknown`: an unknown answer is not a missing one, as Codex's sign-in check reads its own
 *   (`signedOutRefusal`, agent-runtime's harness/codex/codex.ts).
 * - `needsHolding`: the needs that hold a run. A run that has filed no task yet waits on every need that is missing, and on none other. A
 *   run that has filed one is held only by a missing need of every session (`everySession`: the machine's wall, without which each next
 *   session would run bare), so a sign-in lapsing mid-run does not stop work in flight. A session at work is never stopped by a need: the
 *   hold is on what the pass would file next. Level-triggered: the pass hands the reading it has now, and a need met on the next moves
 *   the run.
 * - `fixRefusal`: whether a caller may start a need's fix. A place's fix (the builtin places) and a harness's (declared by a runtime
 *   adapter) always; a workflow's, or a repository need's, only where the factory it came with, or whose repository it runs in, has its
 *   places trusted (`nemia factory trust <factory>`), the trust command named otherwise.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a check said of its need. Implement moves it into objects' words, beside the readiness read. */
export type NeedState = 'met' | 'missing' | 'unknown';

/** How a check's run ended: an exit with its code, past its time, or a shell that did not start. */
export type NeedRan =
  | { readonly kind: 'exited'; readonly code: number }
  | { readonly kind: 'timed-out' }
  | { readonly kind: 'unstartable' };

const needStateOfSpec = spec<(ran: NeedRan) => NeedState>({
  ensures: {
    exitZeroIsMet: {
      description: 'A check that exits 0 says its need is met',
      condition: ({ input: [ran], output }) => ran.kind !== 'exited' || ran.code !== 0 || output === 'met',
    },
    anyOtherExitIsMissing: {
      description: 'A check that exits with any other code says its need is missing',
      condition: ({ input: [ran], output }) => ran.kind !== 'exited' || ran.code === 0 || output === 'missing',
    },
    noAnswerIsUnknown: {
      description: 'A check that did not answer in its time, or did not start, says nothing: its need is unknown, never missing',
      condition: ({ input: [ran], output }) => ran.kind === 'exited' || output === 'unknown',
    },
  },
});

/** `needStateOf`'s type, which src/needs/needs.ts takes. */
export type NeedStateOf = Implementation<typeof needStateOfSpec>;

/**
 * A need of a run as this pass read it. `everySession`: the need is of each session the run starts, not of its first alone, so it holds a
 * run already begun too.
 */
export type NeedRead = { readonly name: string; readonly state: NeedState; readonly everySession?: true };

/** Whether `need` may hold a run that has filed a task (`filedAny`) or none: a need of the first session holds only the latter. */
const mayHold = (filedAny: boolean, need: NeedRead) => !filedAny || need.everySession === true;

const needsHoldingSpec = spec<(filedAny: boolean, needs: readonly NeedRead[]) => readonly string[]>({
  ensures: {
    aStartedRunIsHeldByNoNeedOfItsStart: {
      description: 'A run that has filed a task is held by no need but one of every session: a sign-in that lapses stops no work in flight',
      condition: ({ input: [filedAny, needs], output }) =>
        !filedAny || output.every((name) => needs.some((n) => n.name === name && n.everySession === true)),
    },
    aMissingNeedOfEverySessionHoldsAnyRun: {
      description: 'A missing need of every session holds a run whatever it has filed: its next session would start without it',
      condition: ({ input: [, needs], output }) =>
        needs.every((n) => n.state !== 'missing' || n.everySession !== true || output.includes(n.name)),
    },
    aMissingNeedHoldsAFreshRun: {
      description: 'A run that has filed nothing waits on every need of its own that is missing',
      condition: ({ input: [filedAny, needs], output }) => filedAny || needs.every((n) => n.state !== 'missing' || output.includes(n.name)),
    },
    onlyAMissingNeedHolds: {
      description: 'A need met or unknown holds nothing: each name held is a need read missing, which may hold the run',
      condition: ({ input: [filedAny, needs], output }) =>
        output.every((name) => needs.some((n) => n.name === name && n.state === 'missing' && mayHold(filedAny, n))),
    },
  },
});

/** `needsHolding`'s type, which src/needs/needs.ts takes. */
export type NeedsHolding = Implementation<typeof needsHoldingSpec>;

/**
 * Where a fix was declared: a builtin place, a runtime adapter (a harness's install, removal or sign-in), or a workflow of a factory whose
 * places are trusted or not — a repository need's fix, run in a factory's repository, is judged as that factory's workflow's is.
 */
export type FixOrigin =
  | { readonly kind: 'place' }
  | { readonly kind: 'harness' }
  | { readonly kind: 'workflow'; readonly trusted: boolean };

/** Whether a fix may be started, or why not. */
export type FixRefusal = 'allowed' | 'untrusted';

const fixRefusalSpec = spec<(origin: FixOrigin) => FixRefusal>({
  ensures: {
    aPlacesFixIsAllowed: {
      description: 'A fix a builtin place declares may be started by any caller with a person’s token',
      condition: ({ input: [origin], output }) => origin.kind !== 'place' || output === 'allowed',
    },
    aHarnessFixIsAllowed: {
      description: 'A fix a runtime adapter declares for its harness may be started by any caller with a person’s token',
      condition: ({ input: [origin], output }) => origin.kind !== 'harness' || output === 'allowed',
    },
    aTrustedWorkflowsFixIsAllowed: {
      description: 'A fix a workflow declares may be started where its factory’s places are trusted',
      condition: ({ input: [origin], output }) => origin.kind !== 'workflow' || !origin.trusted || output === 'allowed',
    },
    anUntrustedWorkflowsFixIsRefused: {
      description: 'A fix a workflow of an untrusted factory declares is refused until the factory is trusted',
      condition: ({ input: [origin], output }) => origin.kind !== 'workflow' || origin.trusted || output === 'untrusted',
    },
  },
});

/** `fixRefusal`'s type, which src/needs/needs.ts takes. */
export type FixRefusalOf = Implementation<typeof fixRefusalSpec>;
