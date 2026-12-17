/**
 * The debt the two words rules of `test-rules.test.ts` open, counted per file in two records, each only shrinking. A line is in one
 * record only: `pinnedWords` leaves out what `refusalWords` finds.
 *
 * `PINNED_WORDS`: every line of a test whose assertion over what the code said — a process's `stderr`, the reason a verb gives, a
 * `why` or `words`, or a helper's pattern a throws expects (`refusedWith(/…/)`) — expects a whole sentence, a string or a pattern of
 * 60 characters or more, and holds no error's `message` (`REFUSAL_WORDS` counts those). Root `CLAUDE.md`, *Rules the code keeps*, has
 * said all along that "its words are nobody's to check": such an assertion owns the sentence, so the day it is made clearer the test
 * fails with nothing about the behaviour changed.
 *
 * 100 lines in 40 files today, after the narrowing. It was 1,263 lines in 244 files, as the sweep read them the day the rule was
 * written, 801 of them in the orchestrator, which the card that moved the repository's guards took to none: what is left is the
 * runtime's, the api's and the web's. An assertion whose subject, read with its literals blanked, names a stderr, a why or a reason is
 * counted; so is what an `assert.throws` or an `assert.rejects` expects through a helper. An assertion over a page's heading, a
 * rendered line or a brief the test wrote itself is not counted for holding the word "refused" inside the sentence it expects.
 *
 * A floor at a bound the shipped code owns has no list here: none is left, so `test-rules.test.ts` refuses every one. A test that
 * needs a bound shorter adds a seam to the code — as `remoteOps`'s `requestMs`, `withFeedLock`'s bound and `ClaudeOptions.sayTimeoutMs`
 * are — never a line here.
 *
 * The lists only shrink: an assertion unpinned takes its line away, a count cut is lowered here, and a file it does not name holds none
 * at all. The sweep refuses a new file by name, a count that has grown — a new assertion, or a number lowered while the lines are
 * still there — and a count that names more than are there, so a cut is the diff of both files and never of the number alone.
 */

/** Each test file by its path from the repository root, and the lines of it that expect a whole sentence of what the code said. */
export const PINNED_WORDS: Readonly<Record<string, number>> = {
  'apps/api/src/asks/gate.test.ts': 2,
  'apps/api/src/decide/decision.test.ts': 1,
  'apps/api/src/factory/factories.test.ts': 1,
  'apps/api/src/gauges/feed.test.ts': 1,
  'apps/api/src/gauges/quota.test.ts': 1,
  'apps/api/src/inbox/inbox.test.ts': 1,
  'apps/api/src/inbox/queue.test.ts': 1,
  'apps/api/src/runs/prune.test.ts': 2,
  'apps/api/src/skills/skills.test.ts': 3,
  'apps/api/src/step/step.test.ts': 1,
  'apps/api/src/steps/transcript.test.ts': 6,
  'apps/api/src/workflows/builder.test.ts': 1,
  'apps/api/src/workflows/workflows.test.ts': 1,
  'apps/api/test/app.test.ts': 6,
  'apps/api/test/auto.test.ts': 1,
  'apps/api/test/harness.test.ts': 1,
  'apps/api/test/nemia-chat.test.ts': 1,
  'apps/api/test/remote.test.ts': 2,
  'apps/web/test/asks.test.ts': 3,
  'apps/web/test/chat.test.ts': 3,
  'apps/web/test/components-agent.test.ts': 1,
  'apps/web/test/components-workflow.test.ts': 2,
  'apps/web/test/contrast.test.ts': 1,
  'apps/web/test/conversation.test.ts': 6,
  'apps/web/test/e2e-headline.test.ts': 4,
  'apps/web/test/e2e-instant.test.ts': 1,
  'apps/web/test/e2e-print.test.ts': 1,
  'apps/web/test/e2e-runs-times.test.ts': 1,
  'apps/web/test/e2e/visit.test.ts': 4,
  'apps/web/test/factory.test.ts': 9,
  'apps/web/test/follow.test.ts': 1,
  'apps/web/test/following.test.ts': 4,
  'apps/web/test/inbox.test.ts': 11,
  'apps/web/test/outcome.test.ts': 2,
  'apps/web/test/run-words.test.ts': 1,
  'apps/web/test/say.test.ts': 4,
  'apps/web/test/skills.test.ts': 1,
  'apps/web/test/time-of-day.test.ts': 4,
  'apps/web/test/transcript.test.ts': 1,
};

/**
 * `REFUSAL_WORDS`: every line of a test that matches an error's message against words, at any length — a pattern or a `message` an
 * `assert.throws` or an `assert.rejects` expects, a function it expects that reads one, and any other read of an error's `.message`
 * (`err.message.includes(…)`, `assert.equal(e.message, words)`, a helper that returns it or takes it as a parameter). Root `CLAUDE.md`
 * says "its words are nobody's to check", and `packages/objects/CLAUDE.md` that "a caller switches on `reason` and
 * `causes[0].reason`, never on `message`". The fix the sweep prints: assert the reason, its causes and its details, never the message.
 *
 * 437 lines in 132 files, as the sweep reads them the day the rule was written. `packages/agent-orchestrator/` is not swept
 * (`WORDS_NOT_SWEPT` in `test-rules.test.ts`): nine parts of `errors-the-orchestrator-s-re-hqf2` are moving its tests to codes now,
 * and its part of this cut seeds what is left here; it holds 311 such lines in 154 files today. A few counted reads are no assertion
 * (a guard building its own finding) or an approval's `message`; the part that moves the file asserts it otherwise or lowers the count.
 *
 * `packages/agent-runtime/` is down to 27 lines in 11 files, each one whose subject is a message and not a refusal: the words a driver
 * or a party said, passed through the runtime unchanged (`a2a.test.ts`, `a2a-handler.test.ts`, `served.test.ts`, `bodies.test.ts`);
 * the bound and cut of a quoted party's content (`remote-quotes.test.ts`); paths that must give one refusal, compared word for word
 * (`said.test.ts`, `refusal.test.ts`, `mounts.test.ts`); two refusals of one reason told apart only by their words, where the order of
 * two checks is the thing held (`refusal.test.ts`' `remoteControl` rows, `brief.test.ts`' order of values); the sentence that
 * `refusalWords` composes from a verb and a refusal (`verb-refusals.test.ts`); and the report `waits.ts` writes of what it saw
 * (`waits.test.ts`). The rest assert each refusal's tag, its closed `reason`, its `exitCode` or its class.
 */
export const REFUSAL_WORDS: Readonly<Record<string, number>> = {
  'apps/api/src/agents/agents.test.ts': 1,
  'apps/api/src/agents/instructions.test.ts': 1,
  'apps/api/src/agents/try.test.ts': 6,
  'apps/api/src/asks/accept.test.ts': 1,
  'apps/api/src/asks/gate.test.ts': 2,
  'apps/api/src/asks/say.test.ts': 1,
  'apps/api/src/definitions/install.test.ts': 1,
  'apps/api/src/factory/factories.test.ts': 1,
  'apps/api/src/factory/instruction.test.ts': 2,
  'apps/api/src/factory/parts/hires.test.ts': 1,
  'apps/api/src/factory/parts/mcp-servers.test.ts': 1,
  'apps/api/src/factory/parts/volumes.test.ts': 1,
  'apps/api/src/factory/rules.test.ts': 2,
  'apps/api/src/inbox/inbox.test.ts': 21,
  'apps/api/src/inbox/queue.test.ts': 1,
  'apps/api/src/mcp/port.test.ts': 5,
  'apps/api/src/mcp/tools.test.ts': 4,
  'apps/api/src/objects/run-actions.test.ts': 2,
  'apps/api/src/objects/words.test.ts': 1,
  'apps/api/src/runs/actions.test.ts': 1,
  'apps/api/src/runs/unreadable-try.test.ts': 2,
  'apps/api/src/runs/unreadable.test.ts': 1,
  'apps/api/src/skills/skills.test.ts': 1,
  'apps/api/src/stats/stats.test.ts': 4,
  'apps/api/src/steps/path.test.ts': 1,
  'apps/api/src/workflows/builder.test.ts': 4,
  'apps/api/src/workflows/workflows.test.ts': 1,
  'apps/api/test/app.test.ts': 1,
  'apps/api/test/auto.test.ts': 1,
  'apps/api/test/budget.test.ts': 5,
  'apps/api/test/defect.boundary.test.ts': 1,
  'apps/api/test/harness.test.ts': 1,
  'apps/api/test/hold.test.ts': 1,
  'apps/api/test/main.test.ts': 2,
  'apps/api/test/nemia-chat.test.ts': 3,
  'apps/api/test/nemia.test.ts': 1,
  'apps/api/test/pause.test.ts': 1,
  'apps/api/test/served.test.ts': 1,
  'apps/api/test/subscriptions.test.ts': 9,
  'apps/docs/test/generated.test.ts': 1,
  'apps/docs/test/glossary.test.ts': 1,
  'apps/docs/test/mermaid.test.ts': 1,
  'apps/web/test/api.test.ts': 11,
  'apps/web/test/builder.test.ts': 1,
  'apps/web/test/components-factory.test.ts': 1,
  'apps/web/test/components-frame.test.ts': 2,
  'apps/web/test/e2e-instant.test.ts': 3,
  'apps/web/test/e2e-pages.test.ts': 27,
  'apps/web/test/e2e-serve.boundary.test.ts': 1,
  'apps/web/test/e2e-serve.test.ts': 1,
  'apps/web/test/e2e-workers.test.ts': 1,
  'apps/web/test/e2e/checks.test.ts': 33,
  'apps/web/test/finished.test.ts': 1,
  'apps/web/test/inbox.test.ts': 6,
  'apps/web/test/layout.test.ts': 4,
  'apps/web/test/nemia.test.ts': 4,
  'apps/web/test/read-factory.test.ts': 2,
  'apps/web/test/read-library.test.ts': 1,
  'apps/web/test/read.test.ts': 5,
  'apps/web/test/start-files.test.ts': 1,
  'apps/web/test/storybook-workers.test.ts': 1,
  'apps/web/test/write.test.ts': 7,
  'packages/agent-runtime/src/core/engine/bodies.test.ts': 1,
  'packages/agent-runtime/src/harness/mounts.test.ts': 1,
  'packages/agent-runtime/test/a2a-handler.test.ts': 1,
  'packages/agent-runtime/test/a2a.test.ts': 4,
  'packages/agent-runtime/test/brief.test.ts': 1,
  'packages/agent-runtime/test/refusal.test.ts': 2,
  'packages/agent-runtime/test/remote-quotes.test.ts': 6,
  'packages/agent-runtime/test/said.test.ts': 1,
  'packages/agent-runtime/test/served.test.ts': 3,
  'packages/agent-runtime/test/verb-refusals.test.ts': 5,
  'packages/agent-runtime/test/waits.test.ts': 2,
  'packages/objects/test/command.test.ts': 1,
  'packages/objects/test/commands-answer-reads.test.ts': 1,
  'packages/objects/test/commands-definitions.test.ts': 1,
  'packages/objects/test/commands-inbox.test.ts': 1,
  'packages/objects/test/commands-reads.test.ts': 1,
  'packages/objects/test/commands-refusals.test.ts': 2,
  'packages/templates/test/roles.test.ts': 1,
  'packages/templates/test/sdlc.test.ts': 2,
  'tools/design-system/test/kit.test.ts': 2,
  'tools/guards/test/diagrams.test.ts': 1,
  'tools/guards/test/suite.test.ts': 1,
  'tools/test-kit/test/fence.test.ts': 6,
};
