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
 * 53 lines in 16 files today, after the narrowing and the api's and the board's tests moved to codes. It was 1,263
 * lines in 244 files, as the sweep read them the day the rule was written, 801 of them in the orchestrator, which the card that moved
 * the repository's guards took to none: what is left is the web's. An assertion whose subject, read with its literals blanked, names a
 * stderr, a why or a reason is counted; so is what an `assert.throws` or an `assert.rejects` expects through a helper. An
 * assertion over a page's heading, a rendered line or a brief the test wrote itself is not counted for holding the word "refused"
 * inside the sentence it expects.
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
  'apps/web/test/asks.test.ts': 3,
  'apps/web/test/chat.test.ts': 3,
  'apps/web/test/components-agent.test.ts': 1,
  'apps/web/test/components-workflow.test.ts': 2,
  'apps/web/test/conversation.test.ts': 6,
  'apps/web/test/e2e-instant.test.ts': 1,
  'apps/web/test/factory.test.ts': 9,
  'apps/web/test/follow.test.ts': 1,
  'apps/web/test/following.test.ts': 4,
  'apps/web/test/inbox.test.ts': 11,
  'apps/web/test/outcome.test.ts': 2,
  'apps/web/test/run-words.test.ts': 1,
  'apps/web/test/say.test.ts': 4,
  'apps/web/test/skills.test.ts': 1,
  'apps/web/test/time-of-day.test.ts': 3,
  'apps/web/test/transcript.test.ts': 1,
};

/**
 * `REFUSAL_WORDS`: every line of a test that matches an error's message against words, at any length — a pattern or a `message` an
 * `assert.throws` or an `assert.rejects` expects, a function it expects that reads one, and any other read of an error's `.message`
 * (`err.message.includes(…)`, `assert.equal(e.message, words)`, a helper that returns it or takes it as a parameter). Root `CLAUDE.md`
 * says "its words are nobody's to check", and `packages/objects/CLAUDE.md` that "a caller switches on `reason` and
 * `causes[0].reason`, never on `message`". The fix the sweep prints: assert the reason, its causes and its details, never the message.
 *
 * 437 lines in 132 files, as the sweep read them the day the rule was written, outside `packages/agent-orchestrator/`. The orchestrator
 * is swept too: it was seeded with 277 such lines in 142 files, and the five area parts of the errors cut (runs, workflows,
 * definitions, planning, operations) walk those entries down. A few counted reads are no assertion (a guard building its own finding)
 * or an approval's `message`; the part that moves the file asserts it otherwise or lowers the count.
 *
 * The workflows, step files, starts, routes, decisions and checks of the orchestrator are down to 10 lines in 4 files, each one whose
 * subject is the words and not the refusal: `workflow.test.ts` keeps the sentence that names the workflows a folder holds (line
 * 280), the sentence that says which key a node kind takes (`NODE_KEY_MEANINGS`, 461), the rows of `workflowFolder` told apart only
 * by where they say they looked (762), the agent file's own line a refusal says, which its cause cannot (the cause stands on the
 * step's `agent:` line, 790), the words a person reads, kept free of a date, a card or a version (910), and the three
 * `rules.json` refusals of one cause at `skills` (952); `start-place.boundary.test.ts` keeps a place's own words passed through
 * unchanged (135), as the runtime's kept lines are;
 * `gap.test.ts`' helper (53) tells the gap's kinds apart by their words, since the gap's cause names no field and a later card gives
 * it one; and `factory-start.test.ts`' `refusedBy` (87, 88) still names the fix of the fifteen refusals that carry no cause
 * (`Schedule`, `Volume`, `Factory` details only) and hands the sentence on to the three callers that assert what it does not say.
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
  'apps/api/src/mcp/tools.test.ts': 4,
  'apps/api/test/defect.boundary.test.ts': 1,
  'apps/docs/test/generated.test.ts': 1,
  'apps/docs/test/glossary.test.ts': 1,
  'apps/docs/test/mermaid.test.ts': 1,
  'packages/agent-orchestrator/src/adopt/adopt.verb.test.ts': 1,
  'packages/agent-orchestrator/src/agents/agents.test.ts': 1,
  'packages/agent-orchestrator/src/archive/archive.test.ts': 2,
  'packages/agent-orchestrator/src/branches/merges.verb.test.ts': 1,
  'packages/agent-orchestrator/src/cli/main.test.ts': 1,
  'packages/agent-orchestrator/src/command/command.test.ts': 2,
  'packages/agent-orchestrator/src/command/labels-selected.test.ts': 2,
  'packages/agent-orchestrator/src/config/config.store.test.ts': 2,
  'packages/agent-orchestrator/src/config/root.store.test.ts': 1,
  'packages/agent-orchestrator/src/daemon/daemon.store.test.ts': 7,
  'packages/agent-orchestrator/src/daemon/run-main.boundary.test.ts': 1,
  'packages/agent-orchestrator/src/disk/disk.store.test.ts': 1,
  'packages/agent-orchestrator/src/factory/applied/applied.verb.test.ts': 3,
  'packages/agent-orchestrator/src/factory/applied/render.test.ts': 2,
  'packages/agent-orchestrator/src/factory/applied/settings.test.ts': 1,
  'packages/agent-orchestrator/src/factory/factory.store.test.ts': 1,
  'packages/agent-orchestrator/src/factory/move/move.verb.test.ts': 6,
  'packages/agent-orchestrator/src/factory/servers/servers.test.ts': 1,
  'packages/agent-orchestrator/src/factory/upgrade/upgrade.verb.test.ts': 4,
  'packages/agent-orchestrator/src/factory/words.verb.test.ts': 1,
  'packages/agent-orchestrator/src/folder/folder.test.ts': 2,
  'packages/agent-orchestrator/src/folder/lookup.store.test.ts': 1,
  'packages/agent-orchestrator/src/folder/version.store.test.ts': 1,
  'packages/agent-orchestrator/src/former/passed.test.ts': 1,
  'packages/agent-orchestrator/src/frontmatter/frontmatter.test.ts': 3,
  'packages/agent-orchestrator/src/frozen/steps.store.test.ts': 1,
  'packages/agent-orchestrator/src/gate/gate.test.ts': 1,
  'packages/agent-orchestrator/src/harness/a2a.store.test.ts': 3,
  'packages/agent-orchestrator/src/inbox/inbox.store.test.ts': 2,
  'packages/agent-orchestrator/src/inbox/inbox.test.ts': 3,
  'packages/agent-orchestrator/src/keyspace/keyspace.store.test.ts': 1,
  'packages/agent-orchestrator/src/labels/labels.verb.test.ts': 2,
  'packages/agent-orchestrator/src/needs/fix.verb.test.ts': 2,
  'packages/agent-orchestrator/src/needs/readiness.verb.test.ts': 1,
  'packages/agent-orchestrator/src/nemia/nemia.store.test.ts': 1,
  'packages/agent-orchestrator/src/pause/pause-timeout.store.test.ts': 1,
  'packages/agent-orchestrator/src/pause/pause-timeout.verb.test.ts': 1,
  'packages/agent-orchestrator/src/pause/pause.store.test.ts': 1,
  'packages/agent-orchestrator/src/place/place.store.test.ts': 2,
  'packages/agent-orchestrator/src/plan/plan.test.ts': 1,
  'packages/agent-orchestrator/src/question/question.test.ts': 1,
  'packages/agent-orchestrator/src/record/record.store.test.ts': 2,
  'packages/agent-orchestrator/src/release/upgrade.archive.boundary.test.ts': 1,
  'packages/agent-orchestrator/src/release/upgrade.verb.test.ts': 1,
  'packages/agent-orchestrator/src/rest/informer.verb.test.ts': 1,
  'packages/agent-orchestrator/src/rest/kept.test.ts': 1,
  'packages/agent-orchestrator/src/service/service.verb.test.ts': 2,
  'packages/agent-orchestrator/src/skills/read.store.test.ts': 6,
  'packages/agent-orchestrator/src/skills/skills.test.ts': 1,
  'packages/agent-orchestrator/src/steps/steps.verb.test.ts': 5,
  'packages/agent-orchestrator/src/summary/reads.verb.test.ts': 1,
  'packages/agent-orchestrator/src/template/door/templates.store.test.ts': 1,
  'packages/agent-orchestrator/src/template/template.store.test.ts': 1,
  'packages/agent-orchestrator/src/tick/working-set.test.ts': 1,
  'packages/agent-orchestrator/src/try/try.store.test.ts': 1,
  'packages/agent-orchestrator/src/views/viewed-once.test.ts': 1,
  'packages/agent-orchestrator/src/wait/wait.test.ts': 1,
  'packages/agent-orchestrator/src/workflow/gap.test.ts': 1,
  'packages/agent-orchestrator/test/after-elsewhere.boundary.test.ts': 2,
  'packages/agent-orchestrator/test/agent-fences.test.ts': 2,
  'packages/agent-orchestrator/test/agent-session.test.ts': 2,
  'packages/agent-orchestrator/test/agents-cli.test.ts': 2,
  'packages/agent-orchestrator/test/agents-copy.test.ts': 2,
  'packages/agent-orchestrator/test/artifacts-git.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/auto-rules.test.ts': 1,
  'packages/agent-orchestrator/test/broken-runs.test.ts': 1,
  'packages/agent-orchestrator/test/card-files.test.ts': 1,
  'packages/agent-orchestrator/test/child.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/closeouts.test.ts': 1,
  'packages/agent-orchestrator/test/database-schema.test.ts': 2,
  'packages/agent-orchestrator/test/faces.test.ts': 11,
  'packages/agent-orchestrator/test/factory-nodes.test.ts': 1,
  'packages/agent-orchestrator/test/factory-rules.test.ts': 1,
  'packages/agent-orchestrator/test/factory-start.test.ts': 2,
  'packages/agent-orchestrator/test/fence.test.ts': 1,
  'packages/agent-orchestrator/test/filing-keys.test.ts': 1,
  'packages/agent-orchestrator/test/folder.boundary.test.ts': 5,
  'packages/agent-orchestrator/test/forget.test.ts': 4,
  'packages/agent-orchestrator/test/gate.test.ts': 4,
  'packages/agent-orchestrator/test/hold-git.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/hold.test.ts': 5,
  'packages/agent-orchestrator/test/mcp-config.test.ts': 1,
  'packages/agent-orchestrator/test/model-lists.test.ts': 1,
  'packages/agent-orchestrator/test/mounts.test.ts': 4,
  'packages/agent-orchestrator/test/moved-commands.test.ts': 1,
  'packages/agent-orchestrator/test/nemia-keeper.test.ts': 5,
  'packages/agent-orchestrator/test/observe-render.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/old-store.test.ts': 1,
  'packages/agent-orchestrator/test/overrides.test.ts': 1,
  'packages/agent-orchestrator/test/pass-reads.boundary.test.ts': 3,
  'packages/agent-orchestrator/test/pause.test.ts': 2,
  'packages/agent-orchestrator/test/plugin-install.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/pool.test.ts': 1,
  'packages/agent-orchestrator/test/proposals.test.ts': 2,
  'packages/agent-orchestrator/test/prune.test.ts': 7,
  'packages/agent-orchestrator/test/queue-store.test.ts': 2,
  'packages/agent-orchestrator/test/refusal.test.ts': 1,
  'packages/agent-orchestrator/test/remote.boundary.test.ts': 2,
  'packages/agent-orchestrator/test/rendering.test.ts': 1,
  'packages/agent-orchestrator/test/retry.test.ts': 2,
  'packages/agent-orchestrator/test/rm-held.boundary.test.ts': 2,
  'packages/agent-orchestrator/test/rm-walk.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/rounds.test.ts': 1,
  'packages/agent-orchestrator/test/run-models.test.ts': 1,
  'packages/agent-orchestrator/test/runtime-client.test.ts': 3,
  'packages/agent-orchestrator/test/servers-listed.test.ts': 1,
  'packages/agent-orchestrator/test/service-restart.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/settings.test.ts': 2,
  'packages/agent-orchestrator/test/skill-catalog.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/skill-folders.test.ts': 2,
  'packages/agent-orchestrator/test/skill-install.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/skill-life.test.ts': 2,
  'packages/agent-orchestrator/test/slots.test.ts': 1,
  'packages/agent-orchestrator/test/start-judged.test.ts': 2,
  'packages/agent-orchestrator/test/start-place.boundary.test.ts': 1,
  'packages/agent-orchestrator/test/stats-review.test.ts': 1,
  'packages/agent-orchestrator/test/steered.test.ts': 1,
  'packages/agent-orchestrator/test/step-skills.test.ts': 2,
  'packages/agent-orchestrator/test/store-install.boundary.test.ts': 3,
  'packages/agent-orchestrator/test/store.test.ts': 2,
  'packages/agent-orchestrator/test/template-trip.test.ts': 1,
  'packages/agent-orchestrator/test/test-place.test.ts': 1,
  'packages/agent-orchestrator/test/unasked.test.ts': 1,
  'packages/agent-orchestrator/test/upgrade-conflict.test.ts': 1,
  'packages/agent-orchestrator/test/upgrade-switch.test.ts': 2,
  'packages/agent-orchestrator/test/waiting.test.ts': 3,
  'packages/agent-orchestrator/test/workflow.test.ts': 6,
  'packages/agent-orchestrator/test/write-agent.test.ts': 1,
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
