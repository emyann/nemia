/**
 * The debt the pinned-words rule of `test-rules.test.ts` opens, counted per file, the list only shrinking.
 *
 * `PINNED_WORDS`: every line of a test whose assertion over what the code said — a process's `stderr`, the reason a verb gives, a
 * `why` or `words` — that is not an error's `message` (`REFUSAL_WORDS` counts those) expects a whole sentence, a string or a
 * pattern of 60 characters or more. Root `CLAUDE.md`, *Rules the code
 * keeps*, has said all along that "its words are nobody's to check": such an assertion owns the sentence, so the day a message is
 * made clearer the test fails with nothing about the behaviour changed.
 *
 * 100 lines in 40 files today, after the narrowing: a line that holds an error's message moved wholly to `REFUSAL_WORDS`. It was
 * 1,263 lines in 244 files, as the sweep read them the day the rule was written, 801 of them in the orchestrator, which
 * the card that moved the repository's guards took to none: what is left is the runtime's, the api's and the web's. Two shapes
 * are counted: an assertion over what the code said whose subject, read with its literals blanked, names a message, a stderr or a
 * reason; and what an `assert.throws` or an `assert.rejects` expects of the error — its second argument, whose subject is the error
 * by construction, and the most common shape of the two. The card that opened this counted in tests — "at least 412 orchestrator
 * tests pin a whole sentence" — and in that unit this sweep finds 417: the same measure, read by a machine. An assertion over a
 * page's heading, a rendered line or a brief the test wrote itself is not counted for holding the word "refused" inside the
 * sentence it expects.
 *
 * A floor at a bound the shipped code owns has no list here: none is left, so `test-rules.test.ts` refuses every one. A test that
 * needs a bound shorter adds a seam to the code — as `remoteOps`'s `requestMs`, `withFeedLock`'s bound and `ClaudeOptions.sayTimeoutMs`
 * are — never a line here.
 *
 * The list only shrinks: an assertion unpinned takes its line away, a count cut is lowered here, and a file it does not name holds none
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
  'apps/web/test/pause.test.ts': 2,
  'apps/web/test/run-words.test.ts': 1,
  'apps/web/test/say.test.ts': 4,
  'apps/web/test/skills.test.ts': 1,
  'apps/web/test/time-of-day.test.ts': 4,
  'apps/web/test/transcript.test.ts': 1,
};

/**
 * The debt the refusal-words rule of `test-rules.test.ts` opens, counted per file, the list only shrinking.
 *
 * `REFUSAL_WORDS`: every line of a test that matches an error's message against words, at any length — a pattern, a `message` or a
 * function an `assert.throws` or an `assert.rejects` expects, and any other read of an error's `.message` (`err.message.includes(…)`,
 * `assert.equal(e.message, words)`, a helper that returns it or takes it as a parameter). Root `CLAUDE.md` says "its words are nobody's
 * to check", and `packages/objects/CLAUDE.md` that "a caller switches on `reason` and `causes[0].reason`, never on `message`". The fix
 * the sweep prints: assert the reason, its causes and its details, never the message.
 *
 * 442 lines in 133 files, as the sweep reads them the day the rule was written. `packages/agent-orchestrator/` is not swept
 * (`WORDS_NOT_SWEPT`
 * in `test-rules.test.ts`): nine parts of `errors-the-orchestrator-s-re-hqf2` are moving its tests to codes now, and its part of
 * this cut seeds
 * what is left here; it holds 310 such lines in 154 files today. A few counted reads are no assertion (a guard building its own
 * finding) or an
 * approval's `message`; the part that moves the file asserts it otherwise or lowers the count.
 */

/** Each test file by its path from the repository root, and the lines of it that match an error's message against words. */
export const REFUSAL_WORDS: Readonly<Record<string, number>> = {
  'apps/api/src/agents/agents.test.ts': 1,
  'apps/api/src/agents/instructions.test.ts': 1,
  'apps/api/src/agents/try.test.ts': 6,
  'apps/api/src/asks/accept.test.ts': 1,
  'apps/api/src/asks/gate.test.ts': 2,
  'apps/api/src/asks/say.test.ts': 1,
  'apps/api/src/definitions/definitions.boundary.test.ts': 1,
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
  'apps/api/test/auto.test.ts': 5,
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
  'apps/cli/test/decide.test.ts': 1,
  'apps/cli/test/factories.test.ts': 1,
  'apps/cli/test/objects.test.ts': 7,
  'apps/cli/test/ready.test.ts': 1,
  'apps/cli/test/release.test.ts': 1,
  'apps/cli/test/runs-lines.test.ts': 1,
  'apps/cli/test/table.test.ts': 1,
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
  'apps/web/test/structure.test.ts': 2,
  'apps/web/test/write.test.ts': 7,
  'packages/agent-runtime/src/core/engine/bodies.test.ts': 9,
  'packages/agent-runtime/src/core/engine/journal.test.ts': 16,
  'packages/agent-runtime/src/harness/admission.test.ts': 1,
  'packages/agent-runtime/src/harness/claude/lines.test.ts': 2,
  'packages/agent-runtime/src/harness/claude/session-options.test.ts': 1,
  'packages/agent-runtime/src/harness/codex/stream.test.ts': 1,
  'packages/agent-runtime/src/harness/mounts.test.ts': 2,
  'packages/agent-runtime/src/service/mcp-sign-in.test.ts': 8,
  'packages/agent-runtime/src/service/mcp-state.test.ts': 2,
  'packages/agent-runtime/test/a2a-handler.test.ts': 1,
  'packages/agent-runtime/test/a2a.test.ts': 13,
  'packages/agent-runtime/test/admission.test.ts': 2,
  'packages/agent-runtime/test/admit.test.ts': 2,
  'packages/agent-runtime/test/attached-asks.boundary.test.ts': 2,
  'packages/agent-runtime/test/attached.boundary.test.ts': 2,
  'packages/agent-runtime/test/auto-memory.test.ts': 1,
  'packages/agent-runtime/test/brief.test.ts': 2,
  'packages/agent-runtime/test/claude-code.test.ts': 3,
  'packages/agent-runtime/test/claude-login-sdk.test.ts': 1,
  'packages/agent-runtime/test/claude-rules.test.ts': 1,
  'packages/agent-runtime/test/codex-agent.test.ts': 2,
  'packages/agent-runtime/test/codex-follow.test.ts': 2,
  'packages/agent-runtime/test/command.test.ts': 2,
  'packages/agent-runtime/test/compact-verb.test.ts': 1,
  'packages/agent-runtime/test/detached.test.ts': 5,
  'packages/agent-runtime/test/engine-contract.test.ts': 2,
  'packages/agent-runtime/test/engine-verbs.test.ts': 9,
  'packages/agent-runtime/test/engine.test.ts': 13,
  'packages/agent-runtime/test/feed-rotation.test.ts': 5,
  'packages/agent-runtime/test/follow.test.ts': 1,
  'packages/agent-runtime/test/forget.test.ts': 4,
  'packages/agent-runtime/test/harness-args.test.ts': 2,
  'packages/agent-runtime/test/hold-open.test.ts': 2,
  'packages/agent-runtime/test/io.test.ts': 2,
  'packages/agent-runtime/test/listener.test.ts': 1,
  'packages/agent-runtime/test/mcp.test.ts': 2,
  'packages/agent-runtime/test/quota.test.ts': 1,
  'packages/agent-runtime/test/refusal.test.ts': 5,
  'packages/agent-runtime/test/remote-agent.test.ts': 9,
  'packages/agent-runtime/test/remote-follow.test.ts': 4,
  'packages/agent-runtime/test/remote-quotes.test.ts': 6,
  'packages/agent-runtime/test/said.test.ts': 1,
  'packages/agent-runtime/test/say.test.ts': 2,
  'packages/agent-runtime/test/served.test.ts': 6,
  'packages/agent-runtime/test/session-state.test.ts': 3,
  'packages/agent-runtime/test/telemetry.test.ts': 2,
  'packages/agent-runtime/test/transcript.test.ts': 10,
  'packages/agent-runtime/test/usage.test.ts': 3,
  'packages/agent-runtime/test/verb-refusals.test.ts': 8,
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
