/**
 * The comparisons of a registered lifecycle with a word that code outside the type's own files still makes (`machines.test.ts`, rule
 * (b)): each type of a glossary row that registers a lifecycle, and each file that compares a field or a variable of its words with a
 * word (`===`, `!==`, `==`, `!=`, a `case`), with how many times. A count only shrinks: a change that asks the type's move or reader
 * function instead lowers its count in the same commit, and takes the entry off where none is left; a machine's part of the run empties
 * its own type's entry. The counts are written from a measure, never by hand: `node tools/guards/test/machines.ts` prints them. The
 * inbox card's counts stay as measured: its lifecycle is implicit for now.
 */
export const COMPARED_COUNTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  CardState: {
    'apps/web/src/components/inbox/CardActions.tsx': 3,
    'apps/web/src/components/inbox/InboxCard.tsx': 1,
    'apps/web/src/lib/inbox.ts': 7,
    'packages/agent-orchestrator/contracts/card-phase.contract.ts': 16,
    'packages/agent-orchestrator/contracts/card-state.contract.ts': 5,
    'packages/agent-orchestrator/contracts/resend.contract.ts': 5,
    'packages/agent-orchestrator/src/inbox/card-phase.ts': 10,
    'packages/agent-orchestrator/src/inbox/resend.ts': 5,
    'packages/agent-orchestrator/src/inbox/resend.verb.ts': 1,
  },
  FeedStatus: {
    'apps/web/src/lib/footer.ts': 3,
    'apps/web/src/lib/useFeed.ts': 1,
  },
  PauseState: {
    'apps/web/src/components/frame/PauseButton.tsx': 9,
  },
  RunPhase: {
    'apps/web/src/routes/labels.$key.$value.tsx': 5,
    'packages/agent-orchestrator/contracts/card-state.contract.ts': 8,
    'packages/agent-orchestrator/src/inbox/inbox.ts': 1,
    'packages/agent-orchestrator/src/inbox/resend.ts': 1,
  },
  RunStatusWord: {
    'apps/web/src/lib/decide.ts': 2,
    'apps/web/src/lib/factory.ts': 1,
    'apps/web/src/lib/firstCard.ts': 4,
    'apps/web/src/lib/hold.ts': 3,
    'apps/web/src/lib/prune.ts': 1,
    'apps/web/src/lib/runResult.ts': 3,
    'packages/agent-orchestrator/contracts/slot-settled.contract.ts': 3,
    'packages/agent-orchestrator/contracts/waited-run.contract.ts': 6,
    'packages/agent-orchestrator/src/branches/branches.ts': 4,
    'packages/agent-orchestrator/src/cancel/cancel.ts': 2,
    'packages/agent-orchestrator/src/decide/decide.ts': 1,
    'packages/agent-orchestrator/src/decide/decision.verb.ts': 1,
    'packages/agent-orchestrator/src/ending/ending.ts': 3,
    'packages/agent-orchestrator/src/feed/feed.ts': 2,
    'packages/agent-orchestrator/src/forget/prune/prune.ts': 2,
    'packages/agent-orchestrator/src/phase/phase.ts': 2,
    'packages/agent-orchestrator/src/rest/rest.ts': 1,
    'packages/agent-orchestrator/src/summary/judgement.verb.ts': 1,
    'packages/agent-orchestrator/src/tick/advance.verb.ts': 1,
    'packages/agent-orchestrator/src/tick/told.verb.ts': 2,
    'packages/agent-orchestrator/src/wait/release.verb.ts': 1,
    'packages/agent-orchestrator/src/wait/wait.ts': 3,
    'packages/agent-orchestrator/src/wait/wait.verb.ts': 1,
  },
  SignInStateWord: {
    'apps/web/src/components/factory/ServerSignIn.tsx': 5,
    'apps/web/src/lib/api/factories.ts': 1,
    'packages/agent-runtime/src/service/test-sign-in.ts': 1,
  },
  StepPhase: {
    'apps/web/.storybook/fixtures/steps.ts': 4,
    'apps/web/src/components/look/RunPanel.tsx': 1,
    'apps/web/src/lib/status.ts': 2,
    'apps/web/src/lib/stepPart.ts': 3,
    'packages/agent-orchestrator/src/phase/phase.ts': 2,
    'packages/objects/src/codes.ts': 1,
  },
  StepStatus: {
    'apps/web/src/components/gate/Raise.tsx': 1,
    'packages/agent-orchestrator/src/adopt/run-adopt.verb.ts': 1,
    'packages/agent-orchestrator/src/brief/brief-sections.ts': 5,
    'packages/agent-orchestrator/src/decide/decide.ts': 5,
    'packages/agent-orchestrator/src/ending/ending.ts': 1,
    'packages/agent-orchestrator/src/forget/forget.ts': 1,
    'packages/agent-orchestrator/src/gate/form.verb.ts': 1,
    'packages/agent-orchestrator/src/gate/gate.ts': 2,
    'packages/agent-orchestrator/src/gate/holds-open/holds-open.ts': 3,
    'packages/agent-orchestrator/src/list/list.ts': 15,
    'packages/agent-orchestrator/src/merge/merge.ts': 1,
    'packages/agent-orchestrator/src/meter/step.ts': 1,
    'packages/agent-orchestrator/src/retry/retry-refusal.ts': 6,
    'packages/agent-orchestrator/src/retry/retry.ts': 28,
    'packages/agent-orchestrator/src/round/round.ts': 10,
    'packages/agent-orchestrator/src/route/route.ts': 2,
    'packages/agent-orchestrator/src/route/routed/routed-lines.ts': 7,
    'packages/agent-orchestrator/src/route/routed/routed-words.ts': 3,
    'packages/agent-orchestrator/src/status/status.ts': 8,
    'packages/agent-orchestrator/src/tick/assess.ts': 8,
    'packages/agent-orchestrator/src/tick/told.verb.ts': 3,
  },
  TaskPhase: {
    'packages/agent-orchestrator/src/nemia/her-state.verb.ts': 1,
    'packages/agent-orchestrator/src/views/views-words.ts': 2,
  },
};
