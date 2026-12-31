# Claude Code, as a harness

What Claude Code does as the steps meet it, measured at the version each line names: its fences and how a rule is matched, what a job
has, trust, the bridge to claude.ai, and what it exports. A measurement here is a floor read on a
release, never a promise of the next one — re-measure before you lean on it, and name the version and the day beside what you read.

Since 2026-10-24 every Claude Code session of this runtime runs on the Agent SDK: a step as a job, in a process of its own whether or
not a process holds sessions (since 2026-11-03), and a long-lived session attached while a process holds it (`nemia up`). A line below about `claude -p` or a `--bg` session is the record of a road this runtime no longer runs,
kept for what it measured of Claude Code itself.

- **A job's `PreToolUse` hook holds its call, and `interrupt()` then the end of the prompt prints the cut turn's result with its
  cost** (SDK 0.3.316, on the stand-in Claude Code of `test/job-hold.boundary.test.ts`, 2026-11-03): with `permissionPrompts: 'none'`
  and the job's hooks on its options, the SDK registers them at `initialize`, and an unanswered `PreToolUse` callback keeps the call
  waiting; a turn cut by `interrupt()` prints `error_during_execution` with its `total_cost_usd`, and the CLI saves its total as it
  leaves. On a real Claude Code 2.1.336 the same two facts hold for an attached session: its unanswered `PreToolUse` callback kept
  its call waiting, and a let-go's `interrupt()`, then the end of its input, printed the cut turn's result and saved its total in 496 ms
  (*What a session's cost does across its processes*, below). A job's road under `--permission-prompts=none`, and what Claude Code does
  when a hook outlives its `timeout` (`HOOK_HOLD_S`, 24 h), are unmeasured (`docs/open-issues.md`, *A job's hold is measured on the
  stand-in alone*): `JOB_HOLD_MS` parks an hour before that timeout.
- **An attached session's turn cut by `Query.interrupt()` under the sessions' drain leaves it answering under its id** (SDK 0.3.316, on
  the stand-in Claude Code of `test/attached.boundary.test.ts`, 2026-11-04): a call in flight past the drain's grace is cut by the
  SDK's `interrupt` control request, one per cut however many looks read it; the turn ends with an `error_during_execution` result,
  the Claude Code process lives on with its input open, and the words pushed once the drain is lifted (`cutWords`) begin a turn of
  their own on the same process and session id, no resume. On a real Claude Code, `cutWords` answered as a turn of the same session is
  unmeasured (`docs/open-issues.md`, *A job's hold is measured on the stand-in alone*).

`CLAUDE.md`, *Claude Code, as a harness*, forwards here, and the five documents that point at that heading resolve through it. Where
the orchestrator's code holds a fact today, it is named beside it.

- **A step's fence is one word per harness**: Claude Code's `permissionMode`, Codex's `sandbox` (in the orchestrator today: `modeOf` in
  `former/former.ts`, filed through `agent-orchestrator/test/rendering.test.ts`).
- **A deny `mcp__<server>__<tool>(param:glob)` on `--disallowedTools` refuses a call whose parameter the glob covers, compared as
  written, and no other** (2.1.296, `url:*:8787*`); `(filename:*)` refuses every call that gives the parameter and none that omits
  it. A tool denied bare is not in the session at all, so it is never listed as a denial. Such a rule in an allow list is unmeasured.
- **A Bash deny with a leading `*` is honoured, and a deny is matched against a part as typed, its leading assignment kept** (2.1.296,
  `Bash(*:4318*)` in `--settings`' `permissions.deny`): `echo http://localhost:4318` and `X=http://localhost:4318 true` were each
  refused, and `true` ran. An allow is still read against the part with its wrappers stripped (`deniedPartsOfCall` in
  `agent-orchestrator/test/agent-fences.test.ts`).
- **A `--resume` given flags forks a new session** (measured on `--bg`); whether the fork's copies of its parent's lines keep their
  uuids is unmeasured (2026-10-07), and nothing reads either way on it: a `moved` starts the board's conversation afresh.
- **A job never waits on a prompt** (`permissionPrompts: 'none'`, measured on `claude -p`, M1); a `--bg` session in a folder nobody
  opened blocked in any mode that can ask, and the modes that ask nobody are this package's answer (`unasking` in `fenceReach`,
  `src/harness/reach.ts`).
- **`auto` on haiku is `auto`** (the SDK's Claude Code 2.1.316, `claude-haiku-5-5`, 2026-11-09): a job filed at the runtime's
  default mode ran in `auto` (its transcript's `permissionMode`), and the classifier allowed a write outside its folder, a `curl`
  and a fetch, where on 2.1.280 haiku ran `auto` as `default` and was denied all three. A job meant to be denied by asking is
  filed in `default` (`test/live.test.ts`, M1 and M7). Measured again on **SDK 0.3.322, Claude Code 2.1.322, 2026-11-11**, by
  `test/live-sdk.boundary.test.ts`'s third case, one job per model filed in `auto` and read off its `init` line: `haiku`
  (`claude-haiku-5-5`), `sonnet` (`claude-sonnet-5-5`), `opus` (`claude-opus-5-5`) and `fable` (`claude-fable-5-2`) ran in `auto`, and
  `claude-haiku-4-5` and `claude-sonnet-4-5` in `default`, so the list Nemia kept then (replaced since by the harness's own `supportsAutoMode`, read through `models`) stood as it was. The case makes this measurement
  again at every bump, and hands each line over as `sdk-<version>-auto-<model>.json`. Measured ten times a model the same day, after
  two runs' checks failed on the case and a third passed: `claude-haiku-4-5` and `claude-sonnet-4-5` ran in `default` in all ten, and
  `haiku` and `sonnet` in `auto` in all ten, so no model's answer varies. What varied is the `init` line: in one run of ten each listed
  model's said `auto`, and a `{"type":"system","subtype":"status","permissionMode":"default"}` line after it said the mode the
  session ran in, which Claude Code settles after printing `init` (its bundled code refuses `auto` on a model before
  `claude-opus-4-6` in its list, a local check, no flag fetched). So `ranIn` is the last mode an `init` or a `status` line names
  (`claudeStreamOutput`), and the case reads it so. A case that fails is a change of Claude Code's: measure the model ten times, as
  here, before a list of the models that drop `auto` is kept again, on a card of its own. Read again on **SDK 0.3.323, Claude Code 2.1.323, 2026-11-13**,
  off the `init` line the bundled binary prints for each model asked with `--permission-mode auto`, before it refuses to run unsigned
  in the implement step's session: `claude-haiku-4-5` and `claude-sonnet-4-5` say `default`, `haiku` (`claude-haiku-5-5`), `sonnet`
  (`claude-sonnet-5-5`), `opus` (`claude-opus-5-5`) and `fable` (`claude-fable-5-2`) say `auto`; the list stands. The live case
  makes the same measurement on a signed-in run of the step's check. Read again the same way on **SDK 0.3.325, Claude Code 2.1.325,
  2026-11-14** (`sdk-0.3.325-auto-<model>.json`, each `claude_code_version` 2.1.325): `claude-haiku-4-5` and `claude-sonnet-4-5` say
  `default`, `haiku` (`claude-haiku-5-5`), `sonnet` (`claude-sonnet-5-5`), `opus` (`claude-opus-5-5`) and `fable`
  (`claude-fable-5-2`) say `auto`, and `ranIn` reads the same; the list stands.
- **A session reads neither user settings nor `settings.local.json`** (`settingSources: ['project']`): what a step needs goes on the step, its
  agent or the checkout's `.claude/settings.json`.
- **A tool's error is exact in the log events, not the spans** (2.1.296, 2026-10-11): `tool_result` with `success="false"` carries
  `tool_name`; the errored `claude_code.tool.execution` span carries none, and Tempo's join to its parent found 68 of 174. A skill whose
  load fails is one for `Skill`; a `Skill` call for a skill that is not there exports no event and no span.
- **A write is matched against `Edit` rules only**: write `allowedTools: Edit(**)`, never `Write(path)` (in the orchestrator today:
  `fileRuleRefusal`).
- **`--add-dir` grants writes where the mode writes, and lists the folder's `.claude/skills`** (not its `CLAUDE.md`); an `Edit(//<path>/**)`
  deny holds it read-only in `dontAsk`, `acceptEdits`, `auto` and `bypassPermissions`, a Bash `>` included (`claudeDenies`). Writable,
  `dontAsk` refuses both the Write tool and an allowed Bash `>` there, `Edit(**)` given, until an `Edit(//<path>/**)` allow names it;
  `auto` writes both with no allow (2.1.288, a trusted checkout and not; `claudeAllows`). `dontAsk` reads a file, a picture
  included, under a read-only added folder with no `Read` allow, and refuses it without the folder; a folder that is not
  there is no error (2.1.289).
- **An `Edit(//**/<file>)` deny in an `auto` job refuses the Write tool, a Bash `>` and a `cp` to that file in any folder, by the rule**
  (2.1.291, 2026-10-06); a `node -e` write of it is judged by the classifier alone, which refused it once and let it through unruled
  once.
- **`Bash(claude *--bg*)`, `Bash(claude *--background*)` and `Bash(claude *remote-control*)` refuse an `auto` job's own session, a
  `cd … &&` before it included, by the rule** (2.1.291, 2026-10-06): a step starts a probe through `packages/templates/sdlc/workflows/build/probe.ts` alone.
- **A path inside `Read(//…)` or `Edit(//…)` carries a space, a comma and braces; `*`, `?` and `[` widen it, and a `\` misses its own
  folder** (2.1.291, 2026-10-06, allow and deny alike): `CLAUDE_UNRULED` holds the set, with `(`/`)` the runtime's `fileableRule` refuses;
  `\*` is read as an escape, unused yet.
- **A project's allow rules are dropped in a directory Claude Code has not trusted**: measure a rule in a trusted checkout. A run's
  frozen home is trusted by the orchestrator before its first session, so its settings' allows apply, and its records are taken back at
  `nemia delete runs` (`untrustFolder`; *A session in one folder, working on another*).
- **`--bg` in a folder nobody opened is refused at spawn** ("Workspace not trusted. Run `claude` in <dir> once…", 2.1.289); trust is
  kept per path in `.claude.json` (`src/harness/claude/trust.ts`): read by `trustedFolder`, written by `trustFolder`, one key, under
  the main checkout's root the caller names, and taken back by `untrustFolder`, every key at or under a folder Nemia made and is
  removing; never by a session.
- **A `--bg` session stays in `--permission-mode auto`, and an `ask` rule in `--settings` outranks its classifier** (2.1.289,
  2026-10-05): `Bash(x:*)` prompts ("Ask rule … overrides auto mode"), listed `waitingFor: "permission prompt"`; `Edit(//<file>)`
  prompts the Write tool, unruled it writes unasked. No `Edit` or `Write` ask reaches a Bash `>` there: the classifier judges it.
- **A `*` inside a Bash rule is any run of characters, none included** (2.1.290): `Bash(x *--flag*)` asks `x --flag a` and `x a --flag`
  over an allow of `Bash(x:*)`, which still lets `x a` through; so a verb that reads bare is asked only with a flag that sets.
- **An `ask` prompt of a `--bg --remote-control` session in auto is answered on claude.ai** (2.1.289, 2026-10-05): a No there reaches
  it as "Denied by user", and the session works on; the call never runs.
- **A `PreToolUse` hook runs in a `--bg` session, and its `ask` prompts over every allow** (2.1.290, 2026-10-05): over an allow rule in
  `--settings` and one in the folder's `settings.local.json` alike, listed `waitingFor: "permission prompt"`, and offers Yes and No
  alone. Its `allow` does not lift an `ask` rule, and a `deny` rule stands over it (`src/harness/claude/admission.ts`).
- **An `ask` rule in `--settings` outranks the same rule allowed in the folder's `settings.local.json`** (2.1.290, 2026-10-05): a
  `--bg --remote-control` session in auto, `Bash(probe:*)` asked there and allowed in a trusted folder's local settings, is still
  asked, and its prompt offers Yes and No alone, no "don't ask again"; a prompt widened by a person is an ask taken out at filing.
- **`--settings`' `env.PATH` is a `--bg` session's Bash PATH** (2.1.289): a folder first there is first to `command -v`.
- **A session under `~/.claude/` cannot write there in any mode**: put a probe store elsewhere.
- **A path a fenced step's brief names is inside its own folder**; a rule offered for the next run names no path of this one (in the
  orchestrator today: `givenPlan`, `folderPlace.make`, `allowRuleOf`, `disallowedBy`).
- **A job runs with background tasks off and a call's default timeout at 10 minutes** (`CLAUDE_JOB_ENV`, `src/harness/claude/job-env.ts`),
  a task's `env` laid under it and the telemetry, never over (`test/telemetry.test.ts`):
  measured on 2.1.289, a bare 130 s call completes (cut at 120 s
  with background tasks off alone, moved to the background with neither), and a shell `&` still detaches, its `$!` alive to `kill -0`.
  On 2.1.358 the Bash tool has no `run_in_background`, and a call that gives it is refused.
- **An action auto mode could not check ends the run in error from SDK 0.3.337** (its changelog; `CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR` read in `sdk.mjs` and the bundle): `query()` then throws. `CLAUDE_JOB_ENV` sets the opt-out, so a session whose check never ran or gave no verdict has the call refused and goes on, as on 0.3.336, and a task cannot unset it. The result's `permission_denials` entry of such a call carries `auto_mode_unchecked`, which the runtime reads as `Denial.unchecked` (`src/harness/claude/unchecked.ts`); the live `permission_denied` event has no such field (`sdk.d.ts` of 0.3.358), so a refusal seen while a session works reads as judged until its result. Not measured: a step's session is not signed in.
- **A session Claude Code refuses to start says why on a result of its own only where the host sets
  `CLAUDE_CODE_STARTUP_FAILURE_RESULTS`** (2.1.337, read in its bundle again on 2.1.353, 2.1.354 and 2.1.358): without it, every reason but `org_config_required_unavailable`,
  `org_config_refused`, `config_file_invalid` and `org_signin_ended` ends on stderr alone, which the SDK does not hand on. `CLAUDE_JOB_ENV`
  sets it, and a job ends with the reason in words on stderr (`startupRefusalOf`, `src/harness/claude/startup-failure.ts`). The updated
  Consumer Terms unanswered (`consumer_terms_review_in_terminal`, `consumer_terms_accept_on_web`, SDK 0.3.334) refuse every start of the
  account until a person answers them, in a terminal with `claude` or on claude.ai, as the reason says.
- **A job exports logs, metrics and traces from its environment over `http/json`, flushed at exit, and joins `TRACEPARENT`** — an
  environment `attachedOptions` composes onto `Options.env` inside the job's bin, since the SDK replaces the child's environment
  entirely (`sdk.d.ts:1990`), so the engine's own telemetry is off the bin's process and the session's is on the CLI's; a job's Bash
  tool sees no `OTEL_*`, but `TRACEPARENT` (2.1.291, 2026-10-06, then `claude -p`; `claudeTelemetryEnv`).
- **`OTEL_LOG_TOOL_DETAILS=1` puts a tool's inputs on its `claude_code.tool` span (`full_command`, `file_path`) and on the
  `tool_decision` and `tool_result` events (`tool_parameters`, `tool_input`, `error`)** (2.1.293, 2026-10-07, `claude -p`): without it no
  command, path or error text is exported, only `bash_argv0`, `bash_command_class` and an error's class (`toolDetails`, `claudeTelemetryEnv`).
- **`claude -p --include-partial-messages` prints each block as `stream_event` lines, its whole `assistant` line before the block's
  `content_block_stop`** (2.1.292, 2026-10-07, Haiku, one short answer): 42 lines and 20 KB against 5 and 9 KB, 27 `text_delta`s; the
  process's CPU and RSS the same within 10 %. `message_start`'s `message.id` is the `assistant` line's, whose `uuid` the transcript keeps
  (`followOf`, `harness/detached/follow.ts`).
- **A Bash deny reaches each part of `&&`, `||`, `;`, `|`, `&`, a `$(…)`, and a part behind `timeout`, `nohup` or `VAR=`** (2.1.288),
  but not `bash -c '…'` or `/usr/bin/pkill`; `partsOf` (`agent-orchestrator/test/agent-fences.test.ts`) models the parts. `Bash(pkill:*)`
  leaves `kill $(pgrep …)`, `pgrep … | xargs kill` and `kill -1` open, a known gap.
- **The Agent SDK takes `NODE_OPTIONS` out of the environment it gives Claude Code**, so an `--import` load hook that makes a race in
  the stand-in happen on demand (`test/fixtures/stand-in-claude.ts`) reaches it only by patching `child_process.spawn` in the test's own
  process — through `createRequire`, before an ESM import binds the name — to put `NODE_OPTIONS` back on the stand-in's spawn.
- **A session asking for the model alias `opus` starts on what its own Claude Code resolves it to, which moves with the version**
  (SDK 0.3.308, Claude Code 2.1.308, 2026-10-22, `test/live-sdk.boundary.test.ts`): `claude-opus-5-5`, where the SDK the factory ran
  before — 0.3.270, bundling 2.1.270 — resolved it to `claude-opus-5`, so for 140 step sessions the team asked for one model and got
  another with nothing failing. The alias is resolved inside Claude Code and said once, on the session's
  `{"type":"system","subtype":"init",…}` line, which the runtime now reads and carries onto the attempt as `ranOn`
  (`harness/detached/output.ts`, `core/domain.ts`): which model a session ran on is a fact of the record, not a grep of a kept stdout.
  `test/sdk-pin.ts`'s `OPUS_TODAY` is what was measured, and an alias can move under a version that did not, so it is measured again
  at each bump and never carried. Measured again on **SDK 0.3.316, Claude Code 2.1.316, 2026-11-01**: still `claude-opus-5-5`, alike
  on the `init` line of `bin/ae-claude-job.ts` run on the bundled Claude Code (`live-sdk.boundary.test.ts`, which keeps that line as
  `sdk-0.3.316-init.json`), on the attempt the engine recorded (`ranOn`), and on the owner's own `claude -p --model opus` at 2.1.316.
  Measured again on **SDK 0.3.322, Claude Code 2.1.322, 2026-11-11**: still `claude-opus-5-5`, on the bundled Claude Code's `init`
  line (`sdk-0.3.322-init.json`, `claude_code_version` 2.1.322), on the attempt (`ranOn`, `harnessVersion` 2.1.322), and on the
  owner's own `claude -p --model opus --output-format stream-json --verbose`, whose `claude --version` said 2.1.322 and whose `init`
  line said `claude-opus-5-5`. Measured again on **SDK 0.3.323, Claude Code 2.1.323, 2026-11-13**: still `claude-opus-5-5`, on the
  `init` line of `bin/ae-claude-job.ts` run on the bundled Claude Code (`sdk-0.3.323-init.json`, `claude_code_version` 2.1.323),
  which the implement step's session printed unsigned; the attempt's `ranOn` and `harnessVersion` are the live case's, on a signed-in
  run of the step's check. Measured again on **SDK 0.3.325, Claude Code 2.1.325, 2026-11-14**: still `claude-opus-5-5`, on the
  `init` line of `bin/ae-claude-job.ts` run on the bundled Claude Code with `config: { model: 'opus' }` (`sdk-0.3.325-init.json`,
  `claude_code_version` 2.1.325, printed unsigned in the implement step's session before the job refused to run), and on the owner's
  own Claude Code, measured by the operator on their machine the same day: `claude --version` said 2.1.325, and `claude -p --model
  opus --output-format stream-json --verbose 'ok'` printed an `init` line with `model` `claude-opus-5-5` and `claude_code_version`
  2.1.325. The attempt's `ranOn` and `harnessVersion` are the live case's, on a signed-in run of the step's check. Measured again on
  **SDK 0.3.333, Claude Code 2.1.333, 2026-12-01**: still `claude-opus-5-5`, on the `init` line of `bin/ae-claude-job.ts` run on the
  bundled Claude Code with `config: { model: 'opus', effort: 'low', tools: [] }` (`sdk-0.3.333-init.json`, `claude_code_version` 2.1.333,
  printed unsigned in the implement step's session, which the job then ended on "Not logged in"). The attempt's `ranOn` and
  `harnessVersion` are the reader's unit test's, and the live case's on a signed-in run, which the operator runs before the landing. Measured again on **SDK 0.3.336, Claude Code 2.1.336, 2026-12-04**: still `claude-opus-5-5`, on the
  `init` line of `bin/ae-claude-job.ts` run on the bundled Claude Code with `config: { model: 'opus', effort: 'low', tools: [] }`
  (`sdk-0.3.336-init.json`, `claude_code_version` 2.1.336, printed unsigned in the implement step's session, which the job then ended on
  "Not logged in"); the reader the engine uses (`claudeStreamOutput`) read that stdout as `ranOn` `claude-opus-5-5` and `harnessVersion` 2.1.336
  (`sdk-0.3.336-recorded.json`). On the owner's own Claude Code 2.1.336, `claude -p --model opus --output-format stream-json --verbose 'ok'`
  started on `claude-opus-5-5`, as the owner measured on their machine. The attempt's `ranOn` on a signed-in engine run is read from the
  first `opus` step after the release. Measured again on **SDK 0.3.337, Claude Code 2.1.337, 2026-12-05**, the same way: still `claude-opus-5-5`
  (`sdk-0.3.337-init.json`, `claude_code_version` 2.1.337, printed unsigned, the job then ended on "Not logged in"), and `claudeStreamOutput` read
  that stdout as `ranOn` `claude-opus-5-5` and `harnessVersion` 2.1.337 (`sdk-0.3.337-recorded.json`). Measured again on **SDK 0.3.353, Claude Code 2.1.353, 2026-12-20**,
  the same way (the bundled binary named by `AE_CLAUDE_EXECUTABLE`, which a session of the factory has set to its installed one): still `claude-opus-5-5` (`sdk-0.3.353-init.json`, `claude_code_version` 2.1.353,
  printed unsigned, the job then ended on "Not logged in"), and `claudeStreamOutput` read that stdout as `ranOn` `claude-opus-5-5` and `harnessVersion` 2.1.353
  (`sdk-0.3.353-recorded.json`). The owner's own CLI on 2.1.353 and a signed-in live run are the operator's to record.
  Measured again on **SDK 0.3.354, Claude Code 2.1.354, 2026-12-22**, by the list the bundled Claude Code gives (`supportedModels()`,
  which calls no model): `opus` and `default` now resolve to `claude-opus-5-6` and `sonnet` to `claude-sonnet-5-6`, while `fable` and
  `haiku` stay `claude-fable-5-2` and `claude-haiku-5-5`. The list names no Opus or Sonnet 5.5 any more, so a `model:` that names
  `claude-opus-5-5` or `claude-sonnet-5-5` is unlisted on this harness. 0.3.354 is the first SDK whose Claude Code knows the two 5.6
  ids; 0.3.353's bundle names neither. The `init` line of a signed-in session and the owner's own CLI on 2.1.354 are the operator's to
  record.
  Measured again on **SDK 0.3.358, Claude Code 2.1.358, 2026-12-27**, by `bin/ae-claude-job.ts` on the SDK's own binary, with an empty
  `CLAUDE_CONFIG_DIR` and none of the session's `CLAUDE_*` and `AE_*` variables: still `claude-opus-5-6` (`sdk-0.3.358-init.json`,
  `claude_code_version` 2.1.358, printed unsigned, the job then ended on "Not logged in"), and `claudeStreamOutput` read that stdout as
  `ranOn` `claude-opus-5-6` and `harnessVersion` 2.1.358 (`sdk-0.3.358-recorded.json`). The models it lists and their aliases are those of
  0.3.354 (`sdk-0.3.358-models.json`). The type files are byte for byte 0.3.354's, and `sdk.mjs` differs in its version alone. A signed-in
  session and the owner's own CLI on 2.1.358 are the operator's to record.
- **Auto-compact's default window changed in Claude Code 2.1.334** (SDK 0.3.334, from its changelog, not measured here): per model, it is
  near 400K on most current 1M models (rolling out), where it was the model's whole window. A task that carries `contextTokens` is
  unaffected, since the runtime always sets `autoCompactWindow`; a task with none gets the new default. A
  `modelSettings.<model>.autoCompactWindow` in the same `config.claude.settings` object overrides the top-level window (the doc of
  `modelSettings` in `sdk.d.ts`), as it did on 0.3.333.
- **MCP servers reach Claude Code on the `initialize` request from SDK 0.3.333** (`Options.mcpServersDelivery`, whose default became
  `'initialize'` there; `'argv'`, one `--mcp-config` flag, was deprecated at 0.3.326). The SDK then starts Claude Code with
  `--await-initialize` and sends `mcpServers` as a field of the `initialize` control request, so a server's `env` and `headers` stay off
  the command line; `--strict-mcp-config` is still on the argv. The response says `mcp_servers_applied`, and the SDK ends the session
  with an error where a Claude Code older than 2.1.326 does not say it. The runtime sets no delivery. Not yet measured live on this
  delivery, and held by `test/live.test.ts` on a signed-in run: that a `${NAME:-default}` in a server's arguments is expanded, and that
  an HTTP server's `oauth` is echoed on `McpServerStatus.config` (both measured on the argv delivery, through 2.1.325).
- **A local server's secrets** (`config.mcp.<name>.secretEnv`, a variable to a secret's name) are given by a harness that declares
  `serverSecrets`: Claude Code, over that request. The task's config, journalled, holds the names; the engine asks for each value at
  every spawn and every take-up of a held session (`secretsGiven`, `src/harness/secret-env.ts`), on `SpawnRequest.mcpSecrets`, which no
  request file and no run file keeps. A job's worker carries each in its environment as `AE_MCP_SECRET_<n>`, one a value, and the job
  takes them out before it builds an option, so the session's own environment, a copy of the job's, holds none. Another process of the
  same user can still read the worker's and the job's first environment (`/proc/<pid>/environ`), and the server's own. Codex takes its
  servers on its command line (`-c mcp_servers=…`), which other users of the machine read, so it does not declare the word, and a task
  that asks it there is refused. Claude Code documents that it expands `${VAR}` in a server's `env`
  (https://code.claude.com/docs/en/mcp): a value holding `${` may not arrive as given, and the engine that answers a secret keeps none.
- **A remote server's secrets** (`config.mcp.<name>.secretHeaders`, a header to a secret's name) go the same way, each value a whole header,
  laid in the server's `headers` before the `initialize` request. A sign-out writes such a header on the command line of `claude mcp add` as
  `${AE_MCP_HEADER_<n>}`, the value in that child's environment: Claude Code 2.1.358 keeps the variable's name in its `.claude.json` and
  computes the key from the value, so the remove clears the sign-in (measured on a sign-in it wrote itself against a stub provider; with the
  variable unset the sign-in stays). Held by `test/claude-handed.boundary.test.ts`.
- **The transcript is Claude Code's own file, and is never rewritten**: it resumes from it, and a read's cursor hashes its bytes. A secret's
  value a session said stays there as it was said, in a folder of the user's alone, and is masked as the engine serves it (`transcript`,
  `follow`, `src/service/masked.ts`), by the values the task's secrets have then: one replaced or removed since is served as it stands. A
  Codex rollout is the same.
- **Claude Code exports its telemetry straight to the collector**, past anything of ours that could mask it. So a session given a secret
  the engine marks `undetailed` is started without `OTEL_LOG_TOOL_DETAILS` (`secretsGiven`), and exports none of what that adds (above).
- **The mode a session ran in is its `init` line's `permissionMode`** (`sdk.d.ts:7434`), and the runtime reads it as the attempt's
  `ranIn` (`harness/detached/output.ts`): what was asked is the task's `permissionMode`, what ran is what Claude Code printed. The SDK
  prints one `init` per turn, so the last one is read, as `claude_code_version` is, and the capture keeps a later `init` that names
  another mode (`initKept`): on a model that drops `auto` the mode can change from one turn to the next (`auto` on haiku ran as
  `default` on 2.1.280, and as `auto` on 2.1.316 and 2.1.322, above), and only that line says which one a turn ran in.
- **A job's bin prints the SDK's `command_lifecycle` lines for the queued prompt ahead of `system`/`init`** (SDK 0.3.308 and 0.3.316,
  2026-11-01): `queued`, then `started`, each with the `session_id`, then `init`; and a `result` line does not open with its `type`.
  The worker passes over every line before the start event (`HarnessSpec.start`, `bin/ae-worker.ts`), so it reads the id all the same.
- **A settings file left out of `settingSources` no longer supplies auto-mode rules or saved permission consents** (Claude Code 2.1.314,
  SDK 0.3.314, from their changelogs, not measured here): a session runs `settingSources: ['project']`, so an `auto` step no longer
  inherits a user-level consent; the first sign of what that changes is the runs' denials after the daemon restarts.
- **Auto mode with telemetry or feature flags off asks about or denies what its server cannot check, with no fallback to the built-in
  classifier** (Claude Code 2.1.319, from its changelog, not measured here; `CLAUDE_CODE_AUTO_MODE_SERVER=0` keeps the classifier). The
  runtime takes only the variables of a process's own telemetry export out of a child (`TELEMETRY_VARIABLES` and `TELEMETRY_PREFIXES`, `harness/telemetry.ts`), and nothing
  here sets `DISABLE_TELEMETRY` or `CLAUDE_CODE_DISABLE_FEATURE_FLAGS`; a daemon whose own environment sets one would see every `auto`
  step's calls asked about, so denied, after it restarts.
- **The `fable` alias is `claude-fable-5-2`** (Claude Code 2.1.321 from its changelog, measured on 2.1.322 on the `init` line of
  `sdk-0.3.322-auto-fable.json`, 2026-11-11, on 2.1.323, 2026-11-13, and on 2.1.325, 2026-11-14), where it was Fable 5.1 before; it keeps `auto`.
- **While a hook holds a call, Claude Code prints a `tool_progress` heartbeat** (SDK 0.3.323, Claude Code 2.1.323, from its changelog,
  not measured here): a line typed `SDKToolProgressMessage` whose `tool_name` is the hook's event, whose `tool_use_id` begins `hook-`
  and whose `heartbeat` is `true`. A job held at its `PreToolUse` hook by a drain prints one each beat; the runtime reads it as no
  kind it reads (`printedKindOf`: `other`) and the kept capture drops it (`claudeStreamKept`, `test/compact.test.ts`). The live
  capture holds them as printed, and the changelog gives no cadence.
- **A `PreToolUse` allow whose permission check then fails with an error goes to `canUseTool`, or is refused where there is none**
  (SDK 0.3.323, from its changelog, not measured here). A job has no `canUseTool`, so a call its admission hook allowed and whose
  check then errs is now refused, where it ran before: the first sign would be a run's denials after the server upgrades.
- **`canUseTool`'s suggestions no longer carry a Bash allow rule for a command that writes `.git` or `.claude`** (SDK 0.3.323, from
  its changelog, not measured here): the permission ask a person answers offers "always allow" less often for such a command.
- **`canUseTool`'s suggestions for Bash and Monitor are a list of rules alone only where saving it would allow that command again**
  (SDK 0.3.325, Claude Code 2.1.325, from their changelogs, not measured here). `permissionAskOf` offers "always" only when it is
  handed suggestions (`harness/claude/permission.ts`), so a held session's ask offers it less often, with nothing here changed.
- **Read-only git commands ask first in a repository that is not the session's folder, an added directory or a trusted one**
  (SDK 0.3.325, Claude Code 2.1.325, from their changelogs, not measured here; before, they were allowed with no rule). Claude Code
  takes a folder named by `--add-dir` and not one named by the `additionalDirectories` setting; the SDK writes its
  `additionalDirectories` option as `--add-dir` (read off `sdk.mjs` 0.3.325), which is how a task's mounts reach it. A step that reads
  git in a folder outside its worktree and its mounts, leaning on the built-in read-only set, is now asked, so denied in `dontAsk`.
- **Some Bash commands now meet the deny and ask rules they missed, a compound command that ran without asking now asks, and an
  allow rule no longer runs a program other than the one it names** (Claude Code 2.1.325, from its changelog, not measured here).
  A step may be refused a call it ran before; no test here sees it (`agent-fences.test.ts` models the rules without Claude Code),
  and the first sign is the runs' denials once the server runs 2.1.325.
- **A `PreToolUse` hook that cannot run or answer, or times out, without refusing its call, prints a `system/informational` line
  tagged `hook_no_verdict`** (SDK 0.3.325, from its changelog, not measured here). The runtime reads it as no kind it reads
  (`printedKindOf`: `other`), and `system/init` gains `plugin_errors[].managed_lock`, a key the stream reader does not decode.
- **`claude -p` with no cached account data waits for it before its first request** (Claude Code 2.1.325, from its changelog, not
  measured here): a job's first run in a clean home starts a few seconds later, inside every deadline the runtime sets.
- **What else 0.3.325 changed reaches nothing here** (from its changelog and its `sdk.d.ts`, read 2026-11-14): `archiveSession` and
  `unarchiveSession`, `refuseIfBusy` on `reloadPlugins`, `applyFlagSettings` rejecting, the `sandbox` option's
  `autoAllowBashIfSandboxed`, `invalid_config_file` on a startup failure, `supportedEffortLevels`, deny rules on an in-process SDK MCP
  tool and `ProposeSkillsInput`: the runtime calls none of these methods, sets no `sandbox`, makes no in-process MCP server, and
  reads none of these fields. 0.3.324 only moved to Claude Code 2.1.324, which has no section of its own in Claude Code's changelog.
- **A hook matcher takes `onFailure`** (SDK 0.3.317, read off `sdk.d.ts` on 0.3.322): `continue`, the default, reports a callback that
  throws or answers nothing valid and lets the action go on; `block` blocks it. The runtime's hold hooks leave the default
  (`harness/claude/job-hooks.ts`): a hold is not a fence, and a failed read of the drain must not stop every call of a step. A
  callback that returns nothing counts as failing, so each returns on every path.
- **A job resumed on the bundled Claude Code is started with `--await-initialize`** (SDK 0.3.321, read off `sdk.mjs` on 0.3.322,
  2026-11-11, on 0.3.323, 2026-11-13, on 0.3.325, 2026-11-14, on 0.3.333, 2026-12-01, on 0.3.336, 2026-12-04, on 0.3.337, 2026-12-05, on 0.3.353, 2026-12-20, on 0.3.354, 2026-12-22, and on 0.3.358, 2026-12-27, unchanged): the SDK adds it where a resume or a continue runs the bundled binary with no `pathToClaudeCodeExecutable` and no
  `spawnClaudeCodeProcess`, so a job on the stand-in (`AE_CLAUDE_EXECUTABLE`) and an attached session, which spawns its own child,
  never see it. On 0.3.323 the SDK also adds it for a new option, `managedSettingsViaInitialize`, which nothing here sets.
- **A session's inline settings ride the `initialize` request, never Claude Code's command line** (`settingsDelivery: 'initialize'`, `attachedOptions`; SDK 0.3.345 deprecated leaving it unset, with one `DeprecationWarning` per process for a host that sets `pathToClaudeCodeExecutable` or `spawnClaudeCodeProcess`, and a later release defaults to it; read in `sdk.d.ts` and `sdk.mjs` 0.3.353 and again in 0.3.354 and 0.3.358, and run against the bundled 2.1.353: `init` came back the same under both deliveries). A task's `config.claude.env`, laid in the settings, is thus off the process list. The SDK then starts Claude Code with `--await-initialize --initialize-fields=settings`, and holds the first prompt until Claude Code answers `settings_applied`, so a stand-in must answer it (both do). It applies only to an inline settings object: a settings file's path (`config.claude.settings`) stays `--settings`. `extraArgs` carries no `settings`, which `'initialize'` would refuse.
- **0.3.347 (breaking): a read-only or `acceptEdits` Bash command with `$`, brackets, a comment, an assignment, a newline or a non-ASCII letter goes to `canUseTool`**, and a `dontAsk` session, or one with no callback, denies it. A job runs `permissionPrompts: 'none'`, and the stats review (`dontAsk`) may see new denials: read its first run after the release. 0.3.340 took `mv` out of `acceptEdits`: it goes to `canUseTool` unless a rule such as `Bash(mv *)` allows it (sdlc's agents run `auto`). 0.3.347 also ignores a last line of Claude Code's output with no newline: both stand-ins end every line with one. 0.3.346 refuses control messages on a prompt stream: the runtime pushes only user messages.
- **The SDK joins most of the flags it builds for Claude Code as `--flag=value`, and a few as two arguments** (0.3.308, read off
  `sdk.mjs`, 2026-10-22, and re-read on 0.3.316, 2026-11-01, and on 0.3.322, 2026-11-11, on 0.3.323, 2026-11-13, on 0.3.325, 2026-11-14, on 0.3.333, 2026-12-01, on 0.3.336, 2026-12-04, on 0.3.337, 2026-12-05, on 0.3.353, 2026-12-20, on 0.3.354, 2026-12-22, and on 0.3.358, 2026-12-27, unchanged; the change landed in 0.3.295): joined for the mode,
  the prompts, the tool lists, the setting sources,
  `--add-dir`, `--plugin-dir`, `--resume`, `--model`, `--effort`; two arguments for `--managed-settings` and every
  `extraArgs` key, `--settings` among them — those it joins only where the value itself opens with a dash — beside the four it opens
  with (`--output-format stream-json --verbose --input-format stream-json`). A test that read such a value as
  `argv[argv.indexOf(flag) + 1]` answered `argv[0]` without failing, since `indexOf` gives -1; both packages that read an SDK-written
  argv now read it through a `sdkArgValue` that takes either form and refuses an absent flag (`test/sdk-argv.ts`).
- **Fork subagents are on by default in an SDK session from 0.3.302, as in the terminal**, so a step's `Agent` call forks the parent's
  context rather than starting fresh, and costs tokens the run's budgets were measured without. The factory keeps the SDK's default, by
  the operator's decision at this bump; `CLAUDE_CODE_FORK_SUBAGENT=0` in `CLAUDE_JOB_ENV` (`harness/claude/job-env.ts`) turns it off, and
  no test here watches it — the first evidence is the spend after the daemon restarts.

- **A dontAsk session allowed `cat`, `head`, `tail`, `wc`, `cut` or `ls` is refused it on a path outside its working folders, by
  Claude Code's own check before any rule** (2.1.308, 2026-10-22: `/etc/…`, `../…`, `~`, `$HOME`, `<`, a link out), and not on the paths
  `wc --files0-from=<list>` reads (`CLAUDE_KEEPS_INSIDE` in `agent-orchestrator/test/agent-fences.test.ts`).
- **Under a mode that refuses what no allow rule reaches, only `Read`, `Grep`, `Glob` and `Skill` run with no rule**
  (`CLAUDE_UNFENCED`, `CLAUDE_REFUSING_MODES`): `Read` was measured (2.1.289, the added-folder line above); the other three are read
  off the shipped team, whose `dontAsk` steps grep the checkout and load their skills with no allow naming either, while the only calls
  their feeds show refused are the ones no rule named. `Bash` is not among them: a built-in read-only set runs unruled, which does not
  make the tool unruled — a `node -e` was refused.
- **`acceptEdits` refuses by its rules too, granting only a write in the session's directory** (`CLAUDE_GRANTED`): a job given
  `--permission-mode acceptEdits` wrote a file with no allow rule, where the same job in `dontAsk` was denied it
  (`docs/spike-2026-09-25-agents-skills.md` at the repository's root, F10, rows m2 and m3). `Write` is what was measured; the rest of
  the Edit tool's family rides on it, since a write is matched against `Edit` rules alone; `npm test` is not approved
  (`agent-orchestrator/README.md`, *Permission modes, the hard-won part*).
- **A checkout's own `.claude/settings.json` allow rules reach a job's session in a worktree of it**: 89 `WebFetch` calls of `dontAsk`
  steps succeeded on the checkout's `WebFetch` allow from 2026-10-09, while the same agents were refused every fetch in a repository
  whose settings allow none. So what a step may call depends on the repository the run lands in (`projectAllows`,
  `src/harness/settings.ts`; `unallowedRefusal` in the orchestrator counts them).
- **A `PreToolUse` hook is handed a Bash call's command exactly as typed, and its `deny` stands in a `dontAsk` job** (2.1.308,
  2026-10-22): a `--bg` session in `dontAsk` typed `git … diff --out''put=<file> HEAD`, `Bash(git:*)` allowed in `--settings`; the
  hook's `tool_input.command` held the two quotes as typed, its deny refused the call, and no file was written. So a hook can read a
  line as the shell would; a permission rule only matches the text.
- **A detached session's first stdout line names its id** (2026-10-06): `codex exec --json` (0.154.0) prints `thread.started` first;
  `claude -p` (2.1.291) prints `system`/`init` first under `--output-format stream-json --verbose`, and one `result` line under
  `--output-format json`; a job's bin prints the SDK's messages in order, whose first is that same `system`/`init` but for the `command_lifecycle` lines said above (`readers`,
  `bin/ae-worker.ts`).
- **`Options.skills` as a list closes an attached session's skills to it; Claude Code's command line has no equivalent** (SDK 0.3.308,
  CLI 2.1.310, 2026-10-24, `live.test.ts`): a session given one plugin skill (`nemia-aeprobe:say-the-word`, by `--plugin-dir`) is
  listed that skill alone in its transcript's `skill_listing` (`skillCount: 1`), and its control, identical but on `'default'`, is
  listed it and the 14 built-in ones (`skillCount: 15`). Read the `skill_listing`, not `init`'s `skills`, which lists every skill
  either way. No flag or settings key of the CLI closes the list: `skillOverrides` turns off the names it holds and
  `disableBundledSkills` the bundled ones alone, so the list is the SDK's alone, which every Claude Code session of this runtime runs on.
- **Words pushed into a long-lived attached session while the model writes run as a turn of their own; words pushed while a tool call
  runs are folded into the turn in flight and answered by its one result** (SDK 0.3.270, CLI 2.1.301, 2026-10-16): so a turn is
  answered by the `user_message_uuids` on its result (`answered`, `harness/claude/attached-session.ts`), never by counting;
  `queued_turn_count` was 0 on a result a second turn followed, so nothing reads it.
- **An MCP server's tools are deferred only where the session has `ToolSearch`** (SDK 0.3.308, Claude Code 2.1.308, 2026-11-02): a
  closed `tools` list without it sends every server's tools whole on every request — a design step's 23 Playwright tools, 4.1k tokens
  of its first request — and one with it sends them as names, each definition loaded on demand. So `attachedOptions` adds `ToolSearch`
  to a closed list where the session has a server (`TOOL_SEARCH`, `harness/claude/session-options.ts`). In `dontAsk`, with the tool
  on `allowedTools`, the session loaded it and called it; `ToolSearch` itself needed no allow. Read off the transcript's first
  `api-request-shape`, by `test/live.test.ts` and its control on the code before it.
- **`claudeMdExcludes` in `Options.settings` keeps a folder's `CLAUDE.md` out of a session** (2.1.308, 2026-11-02):
  `**/node_modules/**/CLAUDE.md` left out the `nested_memory` attachment a read under `node_modules/<dep>/` brought, while one beside
  it outside `node_modules` was still attached; without the key, both were, and the dependency's text reached the model. The runtime
  writes no such glob since 2026-11-19 and follows Claude Code's default, a dependency's `CLAUDE.md` included (Effect's is its
  guidance to agents that use it); a task's own `claudeMdExcludes` is passed on whole (`harness/claude/memory.ts`).

## A session in one folder, working on another

A session the orchestrator starts in its factory's home has the folder it works on added beside it (`additionalDirectories`, `--add-dir`),
held by a `ruled` mount: the task's own rules alone decide what it writes there, and the runtime adds neither the `Edit(//<path>/**)`
allow of a writable mount nor the deny of a read-only one (`claudeAllows`, `claudeDenies`). Its servers are its task's `mcp` alone: no
`.mcp.json` of either folder is read (`strictMcpConfig`).

Measured by the operator on **Claude Code 2.1.328, 2026-11-19**, `-p` sessions started in a home with `--add-dir repo`: a nested
`CLAUDE.md` under an added folder (`repo/src/CLAUDE.md`) never loaded — not at start, not after a Read of `repo/src/a.txt`, not after a
Bash `cd repo/src && cat a.txt`, not with `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` set. With the variable, the added folder's
root `CLAUDE.md` loaded at start; without it, none of the added folder's did. A skill in `repo/.claude/skills/` was listed with no
variable.

Measured by live cases of `test/live-sdk.boundary.test.ts`, on the Claude Code the SDK bundles (`CLAUDE_CODE_VERSION`, `test/sdk-pin.ts`),
each run handing its answer over (`sdk-<version>-excludes.json`, `sdk-<version>-untrusted-home.json`); a run that finds either no
longer so fails, and a bump runs them again:

- with the variable set, the settings' `claudeMdExcludes` skips an added folder's `CLAUDE.md` named by `<path>/**`, as the
  orchestrator writes it, while another added folder's loads, beside a control in which both load. Its documentation says it applies
  to User, Project and Local memory, and an added folder's may be none of them: where this stops holding, a volume switched on loads
  every added folder's;
- a job whose `cwd` is a folder Claude Code was never asked to trust applies that folder's `.claude/settings.json` (an output style,
  read off its `init` line) and lists its skills;
- but not its `permissions.allow`: in `dontAsk`, a home allowing `Bash(npm --version)` is refused the command while it is
  untrusted (the result line's `permission_denials`), and runs it once `trustFolder` has written its record, which still reads trusted
  after the session; `untrustFolder` then takes back every record under both homes (`sdk-<version>-trusted-home.json`). The probe is
  no `echo`: a command Claude Code holds read-only runs with no allow at all, in an untrusted home as in a trusted one (seen on the
  bundled 2.1.325 with `echo nemia-trust-probe`), so it cannot show an allow dropped.

Measured by the operator on **Claude Code 2.1.328, 2026-11-19**, `claude -p --setting-sources project --permission-mode dontAsk`
(the card `factory: a run's home is trusted before its first session, so its settings' allows apply`):

- in an untrusted folder, Claude Code prints "Ignoring 2 permissions.allow entries from .claude/settings.json: this workspace has not
  been trusted…", and a command those allows name is refused: `npx oxlint --version` against `Bash(npx oxlint:*)`;
- trusting the parent folder (`projects["<parent>"].hasTrustDialogAccepted: true`) does not cover a child folder outside a git
  repository: the child's allows are still ignored. Claude Code's permissions page, *Project allow rules and workspace trust*, says so
  ("Trusting a parent folder doesn't count for these rules"), and that outside a repository the trust is keyed on the folder itself;
- allows passed as `--allowedTools`, which is how a step's fence arrives, apply in the untrusted folder;
- from a home with the workspace added, a bare `cd <workspace>` held for the session's next Bash call, and `git log` then ran in the
  workspace under `dontAsk`. A compound `cd <workspace> && git …` asks first, as the permissions page says ("`cd` with `git`: prompts
  when the `cd` changes into a different directory");
- a home's `.mcp.json` naming `${WF_WORKSPACE:-.}/node_modules/@playwright/mcp/cli.js` connected, with `WF_WORKSPACE` set, through the
  CLI. Through `Options.mcpServers` it is not measured.

So the orchestrator trusts a run's home (`frozen/<hex>`) under its own record (`trustFolder`) as `nemia start` makes it and again at any filing that
finds it untrusted, refuses the start where the record cannot be written, and takes back every record at or under a home's folder
when the sweep removes it from the frozen store (`untrustFolder`), Claude Code's own records of each folder a session started in
included. The start folder is the home kept once in the store, `frozen/<hex>`, read-only throughout.

Leaned on (the card that added the home, `factory: where a session starts, and the folder it works on`):

- a skill of an added folder's `.claude/skills` is enabled by its bare name in `Options.skills`: measured on Claude Code 2.1.337, 2026-12-06, in 10 of 10 sessions (*A skill of a second repository*, below). Not measured yet: a skill of a plugin loaded from a path, by `<plugin>:<skill>`. The SDK's skills page (read 2026-12-05) says it works, and the filing relies on it (`offeredSkillFolders`); no session has been run to list one.

### A skill of a second repository, found when the session first touches it (2026-12-06)

The question (the card `skills: Measure skills discovered on touch in another repository`): Claude Code lists a nested `.claude/skills` only once the
session touches a file there, while a folder added beside the start folder is listed at once. Nemia adds repositories beside the home, so nothing is
discovered on touch. Would a skill of a second repository, found when the session first touches it, be listed early enough, and loaded where its
description fits?

Measured by `test/live-skills-touch.boundary.test.ts` (`AE_LIVE=1`, alone, from `packages/agent-runtime`), through `attachedSessions`, so the sessions
get the options a step's session gets, on the model `claude-opus-5-5` (`OPUS_TODAY`, named by its id, never the alias), `effort: 'low'`, `permissionMode:
'acceptEdits'`, a cap of $1 each, the tools `Read`, `Edit`, `Write`, `Glob`, `Grep`, `Bash` and `Skill`. The fixture is invented: a git repository `ledger` holding a
`CHANGELOG.md`, `src/rates.ts` and one skill, `changelog-entry`, whose description fits only adding a line to that changelog and whose body gives an entry form
no file of the repository shows (each entry ends with a marker word). The brief names the repository and asks the session to record a change there in its
changelog; it names neither the skill nor the form. Ten rounds of three setups, side by side (30 sessions):

- `nested-closed`: the repository is nested at `<home>/repos/ledger`, below a start folder that is not a repository, and the closed list names the skill, as a
  follow-up that offered it would;
- `nested-open`: the same, the list left open: what a closed list hides;
- `listed`: the control. The repository is a folder mounted beside an empty start folder, the closed list naming the skill: how a run's repository is offered
  today, listed from the first turn.

Each transcript is read by `skillTouchOf` (`test/skill-touch.ts`, tested on planted lines): the call that first touched the repository and the tool that made it,
the call after which an attachment first lists the skill and that attachment's type (undocumented, so recorded, not assumed), the call that loaded it (the `Skill`
tool, or a Read of its `SKILL.md`, a refused `Skill` call counted apart), the first edit of the changelog, and whether the final changelog carries the entry form.
The rows and counts are handed over as `skills-touch-<version>.json`.

**The decision rule, written before the run and not changed after it.** A card follows ("discovery on touch, built") only if `nested-closed` lists the skill in
time in at least 9 of 10 sessions (listed no later than the first touch, and before the first edit) and loads it before the edit in no fewer sessions than the
control's count minus 2. If the control loads it in fewer than 5 of 10, there is no verdict: the skill is not one a session loads even when it is listed. A result
at the edge of the rule is said to be at the edge. Ten sessions tell a large gap from none, not a small one.

**Figures, measured on Claude Code 2.1.337, model `claude-opus-5-5`, 2026-12-06**, run by the operator, 30 sessions, $0.98 in all:

| setup | sessions | listed in time | loaded before the edit | never listed | first touch by | calls a session |
| --- | --- | --- | --- | --- | --- | --- |
| `nested-closed` | 10 | 0 | 0 | 10 | Bash 10 | 3 |
| `nested-open` | 10 | 0 | 0 | 10 | Bash 10 | 3 |
| `listed` (control) | 10 | 10 | 10 | 0 | Read 6, Bash 4 | 4 (round 1) |

- **The control holds**: listed from the first turn (the `skill_listing` attachment, two calls before the first touch at the median), the skill was loaded through
  the Skill tool before the edit and its form used in 10 of 10. So an added folder's skill is enabled by its bare name in `Options.skills`.
- **No late listing was seen**, so no attachment type carried one: in both nested setups the skill was never listed, with the list closed or open.
- **Every nested session touched the repository by Bash alone**: three Bash calls each, and no Read, Edit or Write. Claude Code's docs say a nested skill is listed when
  the session reads or edits a file there, not when it runs a shell command. So these 20 sessions never made the touch that is said to list the skill. They show that a
  session which works a nested repository through the shell never sees its skill. They say nothing about one that reads or edits it with the file tools.
- **The brief may have steered the sessions to the shell.** It gave the repository's absolute path and a one-line task, and named no tool, and the file tools were allowed. But the
  sessions chose Bash every time, and the control, given the same brief, read files in 6 of 10. The run cannot say why the nested sessions chose differently.
- **Verdict by the rule: no build card follows** (0 of 10 listed in time, against the 9 the rule asks). It is not at the rule's edge, but the nested fixture never
  made the documented touch, so the verdict is for sessions that use the shell. Whether sessions that read or edit the nested repository would be listed the skill is not measured.

## A permission prompt, as `canUseTool` is handed it

What Claude Code hands `canUseTool` (`sdk.d.ts:259`) for a call it would prompt for, and what it does with an always allow, measured
on **SDK 0.3.316 / Claude Code 2.1.316, 2026-11-04**, by a throwaway probe kept outside the repository: one `query()` on haiku from
an empty folder under `/tmp`, `settingSources: ['project']`, its `canUseTool` logging every option it was given and answering allow
with `updatedPermissions` set to the `suggestions` it was handed, their destinations as given. The runtime's own always allow sends them
to `session` (the last bullet).

- **A prompt an ask rule forces comes with no suggestion, no `title` and no `decisionReason`**: with `permissions.ask:
  ["Bash(echo nemia-probe*)"]` in the folder's `.claude/settings.json`, each of two `echo nemia-probe` calls was handed `displayName:
  "Bash"`, a `description` that is the call's own `description` input (the words the model wrote, not a subtitle of Claude Code's),
  `decisionReasonType: "rule"` and `serverPolicyAskOnly: false`, and nothing else: no `suggestions`, `title`, `decisionReason`,
  `blockedPath`, `defaultToNo`, `suppressAlwaysAllowRule` or `matchedAskRule` (`sdk.d.ts:365`). So a permission an ask rule forced
  offers no always allow (`permissionAskOf`: always needs a suggestion), and its question is the `displayName`. No rule can be saved
  from it, and none equal to the ask rule: an always never widens a fence an ask rule holds, such as
  `Bash(nemia agents custom *--file*)`.
- **An ask rule prompts each matching call, in the same session**: the second `echo nemia-probe` was handed to `canUseTool` again
  after the first was allowed.
- **A prompt Claude Code's own mode forces comes with suggestions, and an always allow writes the folder's
  `.claude/settings.local.json` under `settingSources: ['project']`**: in a folder with no rules, `mkdir nemia-probe-a` was handed
  `blockedPath` (the folder it would create), `displayName: "Bash"`, the call's `description` input, and three suggestions, as the
  SDK gives them: `addRules` of `Bash(mkdir nemia-probe-a *)` to `localSettings` — the exact command, a space and a `*`, not a
  prefix of it — `addDirectories` of the folder to `session`, and `setMode` `acceptEdits` to `session`. Returned whole, the first was
  written to `<cwd>/.claude/settings.local.json` as `permissions.allow: ["Bash(mkdir nemia-probe-a *)"]`, and the next call,
  `mkdir nemia-probe-b`, which that rule does not match, ran without a prompt, which the `setMode` suggestion to `acceptEdits`
  accounts for (not measured apart). An always allow returns every suggestion, as the SDK's comment on them asks (`sdk.d.ts:259-270`), and so can change
  more than the one rule its choice's description names first.
- **A suggestion returned with the destination `session` holds for the rest of the session, and writes no file** (SDK 0.3.358 / Claude
  Code 2.1.358, 2026-12-30, the bundled CLI against a local stand-in of the Messages API that asked for the same call twice, in `default`
  mode): `touch nemia-probe-a` allowed once prompted twice; answered with its `addRules` suggestion alone, sent to `session`, it
  prompted once, the second call ran, and no `.claude/settings.local.json` was written. In a start folder read-only by its mode it
  prompted once too, the second call was let through without a prompt and no settings file was written, though each `touch` itself failed
  there (`Permission denied`). So `permissionAnswered` sends every suggestion to `session`, and the ask says the rules that would have outlived it (`saves`),
  for the layer that filed the session to keep.

## The quota of a token

**A Claude Code signed in only by `CLAUDE_CODE_OAUTH_TOKEN` — the token `claude setup-token` makes, which `nemia claude-token set`
keeps — answers `get_usage` with no plan limits, and asks the usage service nothing** (SDK 0.3.322, its bundled Claude Code 2.1.322,
2026-11-11). Read off the bundled CLI: a token from that variable is given the scopes `CLAUDE_CODE_OAUTH_SCOPES` names, else
`user:inference` alone; `get_usage` answers `rate_limits_available` as signed in to claude.ai *and* holding `user:profile`, and asks
`/api/oauth/usage` only when it is true; its own schema says it is false for "API key, Bedrock, Vertex, or missing profile scope".
Measured: the bundled CLI, asked through the SDK in a scratch `HOME` and `CLAUDE_CONFIG_DIR` with only a placeholder token in the
variable, answered `{"subscription_type":null,"rate_limits_available":false,"rate_limits":null}` in under half a second — the same
answer, field for field, as with no sign-in at all. The answer is decided from the token's scopes before any request, so a real token
answers the same; none was at hand to confirm it against the service. So the answer cannot tell a token from no subscription: the
quota tells them apart by the environment it hands the ask (`quotaOfUsage`, `TOKEN_VARIABLE`), and reads it as `token`. What would
make it answer is a sign-in that holds `user:profile` — `claude` then `/login` under the same `CLAUDE_CONFIG_DIR` — with the variable
taken away, since a set `CLAUDE_CODE_OAUTH_TOKEN` is read before the stored login. Measured by a throwaway probe kept outside the
repository.

## The plan's utilization a session hears

**A session signed in by that same token is told the plan's utilization with its model turns, in a `rate_limit_event`, whatever the
token's scopes** (Claude Code on SDK 0.3.322, measured on the server on v1.6.0, 2026-11-12). The SDK's type calls it "Rate limit
information for claude.ai subscription users" (`SDKRateLimitEvent`, `sdk.d.ts:6984`). In the last 60 sessions' stdout under
`~/.agent-workflows/engine/runs/claude/` there were 5 such events, each

```
{"status":"allowed","resetsAt":1794999600,"rateLimitType":"seven_day","overageStatus":"rejected",
 "overageDisabledReason":"org_level_disabled","isUsingOverage":false,
 "unifiedWindows":{"seven_day":{"utilization":0.4,"resetsAt":1794999600,"status":"allowed"}}}
```

`unifiedWindows` is in no SDK type (`SDKRateLimitInfo`, `sdk.d.ts:6998`, declares a single `utilization` beside `rateLimitType`), and its
`utilization` is a fraction (0.4 is 40%), where `get_usage`'s is in percent. The event carries no time of its own. So the runtime keeps
the newest event any session of its store received, with when it was received, in one file (`harness/claude/heard.ts`,
`claudeHeardFile`), which no walled session writes: a job's own process keeps what it heard in its run's own folder, from where each look of the
engine copies the newest (`heardCopied`, by `heardTaken`: `contracts/heard-taken.contract.ts`), a session held in the holder keeps it
there itself, and a token's quota carries it as `heard`.
It costs nothing: the factory's sessions spend anyway. A machine where no session has had a turn since has none to show.

The daemon records a heard reading as it records an ask's answer: the api's ask (`harnessQuotaOf` and `daemonQuota` in
`apps/api/src/gauges/quota.ts`) answers its windows once per hearing, a reading whose `at` is no newer than the one last recorded
answered with none, and a window whose reset has passed left out, its percent being of a window that is over. So on a machine signed in
by a token the gauges `quota.used` and `quota.resets_at` hold a sample by harness and window once a session has spent a turn, and the
passes' series hold the quota used, which each keeps until the next hearing.

## What a session has spent

**A session with a dollar cap (`maxBudgetUsd`, which Nemia sets from a step's budget) writes its spend into its transcript before
each request, as an attachment line** (Claude Code 2.1.325, measured by the operator on 2026-11-18). The same figure is handed the
model as a system reminder, `USD budget: $<used>/$<total>; $<remaining> remaining`; in the transcript it is

```json
{"type":"attachment","timestamp":"2026-11-18T23:16:38.018Z",
 "attachment":{"type":"budget_usd","used":0,"total":20,"remaining":20}}
```

The Vitest move's implement session (`tests-every-workspace-s-suit-ljto`) held about 470 of them, about one per request. **`used` is
the attempt's own spend and `total` its own cap**: a session continued with `--resume` counts again from nothing, against the budget
left — that run's try 2 read `$16.26/$23.94`, after a try 1 that cost $16.06, under a step's budget of $40. A session with no cap writes
none. The line is undocumented and the SDK types none of it (`getSessionMessages` gives no attachments), so it may change in any
release: `LINES.attachment` decodes it (`harness/claude/lines.ts`), and a line of it that does not decode is refused as any other is.

The runtime reads the latest one written since the attempt began, from the end of the transcript and afresh on every look
(`claudeTranscriptSpent`, `harness/claude/transcript.ts`), as a job's sighting's `spent`, which the task's view carries while the
attempt is at work (`TaskView.spent`): a figure still growing, never the measured cost, which replaces it once the attempt ends. A
resumed transcript holds its parent's lines, so one written before the attempt began is not read as its own. A run spawned with no cap
(`RunFile.capUsd` absent) has its transcript left unread: it writes no such line. The step transcript the
board and the MCP port read keeps leaving these lines out.

## The claude.ai bridge

**Any Claude Code session's bridge to claude.ai is opened on its `system`/`init` message, through the Agent SDK** (SDK 0.3.308,
Claude Code 2.1.308, 2026-10-24): `enableRemoteControl(true, name, { keepSessionOnExit })`, undeclared on `Query`, read off the object
in `harness/claude/session-bridge.ts` alone (`bridgeDue`, `enableBridge`). A job asked at init (`keepSessionOnExit: false`) was answered
its facts 0.5 s later — `bridge_state: ready` and the answer at 1.5 s, `connected` at 1.7 s — long before its result at 21.1 s, during
a tool call: the answer is not queued behind the turn, and the bridge closes with the job. A long-lived session asked at init
(`keepSessionOnExit: true`) was answered the same way (init 2.8 s, answer 3.3 s, connected 3.4 s), and a second process resuming it
with `reattachSessionId` set to the first `bridge_session_id` was answered the same id and link, connected 0.5 s after its init. A
held session keeps the facts on its run file, a job's process on `bridge` in its run's own folder (`<name>.own/`); both are read by a look.
Measured on haiku, by a throwaway probe kept outside the repository.

## Code Mode

**Code Mode is Claude Code's experimental `REPL` tool, asked as `config.claude.codeMode: true`** (SDK 0.3.333, Claude Code 2.1.333).
`sdk.d.ts` names it nowhere: no `Options` field and no settings key. Measured on 2.1.333, `claude -p` with
`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` in the process environment is refused ("claude -p and Agent SDK apps get it only when
`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` is in the env block of --settings"), and in the `env` of the settings object it gives the session
`REPL`. So `attachedOptions` puts it in `settings.env`, over any `env` the settings hold, and never in `Options.env` (a commit message of
the SDK bump that says `Options.env` is wrong). A closed `tools` list gets `REPL` added, since Claude Code refuses a closed list without it.

Claude Code that cannot give Code Mode does not fail: it says so and starts with the ordinary tools. On a
`system`/`notification` with the key `code-mode-opt-in` (`code_mode_refusal`, a reason word such as `admin_unread`, and a text), written
before `init`. A session that does start in Code Mode writes none, and **its `init`'s `tools` does not list `REPL`** (measured by the operator
on 2.1.333, through `claude -p` and `query()`; the first design read `init`'s tools and was wrong). So the job (`bin/ae-claude-job.ts`) and a
held session judge the start by that notification (`codeModeWatch`, `codeModeStartOf`, `contracts/code-mode.contract.ts`) and end a session
that asked and was refused, with Claude Code's reason and text on stderr (a job leaves 1). A continued session (`resume`) started without
Code Mode is kept out of it by Claude Code, which says so on the same key with no `code_mode_refusal` and `priority: 'medium'` ("Code Mode
is on, but this session isn't using it, so it continues with the ordinary tools. New sessions use Code Mode.", read in 2.1.333's bundle,
where the refusal's notice carries `code_mode_refusal` and `priority: 'high'`): that session goes on, a job's stderr saying so in Claude
Code's words, a held session's notice captured with its messages. So turning `codeMode` on under a run in flight fails no continued try. `claudeRefuses` refuses at filing what cannot hold with it: Remote Control,
settings given as a file path (the runtime rewrites no file), and a deny of `REPL`. Another harness refuses the key by its `claude` block.
A session started in Code Mode resumes only with it on. A program stops after ten minutes unless it runs in the background. Re-check
that the refusal is still said as a `code-mode-opt-in` notification at each SDK bump. Calls a program makes reach Claude Code's permission rules
and a `PreToolUse` hook as ordinary `Bash` calls (measured by the operator).

## Variables and flags passed through

**A harness takes any variable and any flag a caller names, but those it owns or that would widen the session's fence** (`passRefusal`,
`contracts/harness-pass.contract.ts`; the knobs are `HarnessKnobs.env` and `HarnessKnobs.flags`). A caller above never names one: the
orchestrator reads an agent's `env` and `options` and hands them on.

- **Variables.** `config.claude.env` is laid in the `env` of the settings object (`attachedOptions`), the one place headless Claude Code reads
  every variable (Code Mode's, measured on 2.1.333, is read nowhere else); Code Mode's variable lies over it. A Codex task's variables are its
  `config.env`. Refused at filing (`claudeRefuses`): a variable the runtime sets — the job's, Code Mode's, the sign-in token, the telemetry
  by name and the `OTEL_` family — and `env` beside settings given as a file, which the runtime rewrites in none.
- **Flags.** Any flag of `config.claude` but `CLAUDE_OWNED_FLAGS` is taken, and `CLAUDE_FENCED_FLAGS` are refused by the layer above: settings,
  plugins, subagents and the modes and places that would widen the fence or load what the session runs, measured from `claude --help` on
  **2.1.358**, whose `--help` is the same as 2.1.354's; `--allow-account-switch`, new in 2.1.353 (a resume continues under the current sign-in), widens no fence. A flag a later Claude Code adds that does this passes until it is added there, which the SDK bump's card checks again, as it
  checks the tool list. Codex reads `trustFrom` alone, which a caller does not pass through.
- **Tracing.** `config.claude.tracing: false` leaves `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA` and `OTEL_TRACES_EXPORTER` out of a session's
  telemetry (`claudeTelemetryEnv`), keeping its metrics and events, so its cost and token figures stay; `TRACEPARENT` is still handed on. Left
  out or `true`, the session's telemetry is as it was.

A variable changes how a command runs or where it connects as well as what a session may do, and no list here judges what a variable
does: an author who passes one owns that.

## The MCP sign-in affordances

What the five things the factory's MCP sign-in rests on do, measured on **SDK 0.3.308 / Claude Code 2.1.308, 2026-10-22**, by a
throwaway probe: one `query()` with a held input, `settingSources: []`, a throwaway `CLAUDE_CONFIG_DIR`, and one inline http server —
`{ type: 'http', url: 'https://api.githubcopilot.com/mcp/', oauth: { clientId, callbackPort: 8791 } }` — with the Nemia Factory App's
own (public) client id. It stopped at the authorize URL: no browser, no token exchange, no sign-in, no secret. It supersedes nothing in
`izq1-measurement.md`, which measured the same five on 0.3.270; what moved is said beside each.

| affordance | declared in `sdk.d.ts`? | there? | what it answered |
| --- | --- | --- | --- |
| `Query.mcpServerStatus()` | **yes**, `sdk.d.ts:3744` | yes | one row for the inline server, `status: 'pending'` at the first call |
| `Query.mcpAuthenticate(name, redirectUri)` | no | yes | `{ authUrl, requiresUserAction: true, callbackExpected: true, redirectScheme: 'localhost', state, callbackPort: 8791 }` |
| `Query.mcpSubmitOAuthCallbackUrl(name, url)` | no | yes | refuses a URL with no code or a mismatched state, in a sentence that says to submit the redirect URL from the sign-in's own page |
| `Query.mcpClearAuth(name)` | no | yes | resolves with `{}`, and the sign-in in flight stays in flight |
| the inline http server's `oauth: { clientId, callbackPort }` | **no**, `sdk.d.ts:1466-1482` declares `type`, `url`, `headers`, `tools`, `timeout`, `alwaysLoad` and no `oauth` | yes, and **validated** | echoed back whole on `McpServerStatus.config.oauth`, and the authorize URL is built from it |

What moved from 0.3.270, for the card that designs the GitHub sign-in on this:

- **`oauth` is no longer only tolerated: the SDK's own schema declares it**, on an http and on an sse server, as
  `{ clientId?, callbackPort?, authServerMetadataUrl?, scopes?, xaa? }` (read off `sdk.mjs`). So 0.3.299's and 0.3.301's validation of
  the server map neither strips nor refuses the two keys the runtime sets — the risk the bump was most likely to realise did not
  happen — and a value of the wrong shape (a `callbackPort` that is not a positive integer, an `authServerMetadataUrl` that is not
  https) is now refused rather than ignored. It is still absent from `sdk.d.ts`, so it still rides the untyped seam
  (`harness/seam.ts`'s `RemoteMcpServer`).
- **`McpServerStatus` carries `config`, `scope`, `source` and `tools` beside the five status words.** `config` is how the `oauth`
  above was seen from outside; `source` is where the definition came from — `dynamic` for a server handed inline — and the SDK's own
  note says to key trust on it rather than on the name. The five words are what they were: `connected`, `failed`, `needs-auth`,
  `pending`, `disabled`, which `MCP_STATES` (`harness/mcp-state.ts`) carries unchanged. Nothing here reads `config`, `scope` or
  `source`, and the sign-in card is what `config` is worth reading for.
- **The first `mcpServerStatus()` of a session can answer `pending`,** where the 0.3.270 measurement saw `needs-auth` at once. MCP
  startup is non-blocking, so a caller that needs a settled word must ask again rather than read the first answer as final.
  `mcpServersRead` does: it asks the same session again once a second while any server is `pending` (`settledStatus`), for at most
  `MCP_SETTLE_MS` inside the `MCP_STATE_MS` deadline, and carries the last answer. Measured 2026-11-26 on the hosted GitHub server
  handed with no token: `pending` at 0.4 s, `needs-auth` at 3.4 s and on every ask after, in one session. A read that asked once
  read `pending` on every read, so the board offered no sign-in.
- **A server whose connect has failed answers `failed`, with the reason on `error`,** where the same address read `pending` on 0.3.270.
  Measured here against two servers recorded for a factory, an http one at GitHub's MCP address and an sse one at `https://docs.example/mcp`,
  which resolves to nothing: the sse one came back `failed` with `SSE error: getaddrinfo ENOTFOUND docs.example`, and the http one
  `pending` on the first read and `needs-auth` on a second of the same configuration folder. So the two answers are a sequence, not a
  choice: how far a session got before it answered decides the word, and a whole configuration folder the harness has never written in
  answers `pending` for every server — measured with `CLAUDE_CONFIG_DIR` on an empty directory, where both servers read `pending`
  twice. A caller reading a word as a fact about an address reads it after a settled read, never off the first.
  This is what the e2e's `factory-servers` page was pinned to: it held each chip to `pending` or unread, which was true of 0.3.270 and
  is a race on 0.3.308, so it now holds each chip to the state the api answered for that server instead — the board's own promise, and
  true whatever the harness said.
- The three undeclared methods carry the same control-request subtypes as before (`mcp_authenticate`, `mcp_oauth_callback_url`,
  `mcp_clear_auth`), and `mcpAuthenticate`'s answer has the same six keys. The authorize URL still carries PKCE S256 and the scopes
  GitHub's MCP server asks for.
- **The token exchange was not run here**: it was measured since against a stub provider, and a second session finds the sign-in
  (*Claude Code's credentials file*).

What the GitHub sign-in card measured of the CLI, **Claude Code 2.1.308, 2026-10-22**, each with a throwaway `CLAUDE_CONFIG_DIR` and a
scratch cwd, and no browser (`harness/mcp-sign-in.ts`, the browser road, is built on these; a server whose provider offers a code signs in
by `harness/mcp-device.ts` instead, and no longer stores a client secret through `claude mcp add`):

- **`claude mcp add --scope local --transport http --header … --client-id … --callback-port 8791 <name> <url>` files a server under `name|<sha256(JSON.stringify({type,url,headers}))[:16]>`**
  — the same key an inline session computes (finding 6 of `izq1-measurement.md`, there written at `--scope user`; with
  `--client-secret`, which Nemia no longer gives, the CLI also filed a secret under `mcpOAuthClientConfig[<key>]`) — and adds the server to
  `.claude.json`'s `projects[<cwd>].mcpServers` alone, so no session in another folder gains it.
- **`--header` takes many values**: given last before the name, it reads the name as one more header and the add fails, `missing
  required argument 'name'`. So the headers go before the other options.
- **`claude mcp remove --scope local <name>`, from the same cwd, deletes both `mcpOAuthClientConfig[<key>]` and `mcpOAuth[<key>]`**,
  a stored secret and a stored token planted under that key. So a browser sign-out is that remove: a later session handed the same bytes
  finds neither, and reads `needs-auth`.
- **A remove finds the key only through a server added under the name**: with a token planted under `name|<key>` and no server
  added, `claude mcp remove --scope local <name>` exits 1 (`No MCP server named … in local scope`) and leaves the token; `claude mcp
  add --scope local` with no secret, then the remove, deletes it. A browser sign-in adds no server, so a sign-out always adds
  first (`clearSignIn`); where one is already added the CLI refuses the second add, and the remove clears both. `mcpClearAuth` is not used: above, it resolved `{}` and
  left the sign-in in flight, and what it clears of a completed sign-in is unmeasured.
- **Unmeasured still**: the token exchange on 0.3.308, and a task session finding a sign-in made through `--scope local` with a real
  token. Both stand on `izq1-measurement.md`'s 0.3.270 sign-in and its refresh, and on the key above being the one it measured.

**A sign-in by a code, and the token the runtime holds (2026-11-26, Agent SDK 0.3.325).** The SDK runs no OAuth flow itself: its MCP page
(`code.claude.com/docs/en/agent-sdk/mcp`) says a host that completes the flow passes the access token in the server's `headers`
(`McpHttpServerConfig.headers`, `sdk.d.ts:1466-1482`), and a server with no usable token reads `needs-auth`. So for a server whose provider
advertises the device grant (RFC 8628) — read from its protected resource metadata (RFC 9728) then its authorization server's (RFC 8414),
GitHub's at `https://api.githubcopilot.com/.well-known/oauth-protected-resource/mcp/` and
`https://github.com/.well-known/oauth-authorization-server/login/oauth` — the runtime asks the provider's device endpoint for a code with
the client id alone, polls the token endpoint (adding 5 s on `slow_down`), holds the token and its refresh token in
`<root>/mcp-tokens/<name>-<hash>.json` (mode 0600, the hash that of the server's `type`, `url` and `headers`), refreshes it with the client
id and no secret, keeps the access token alone beside it for the sessions in `<root>/mcp-tokens/<name>-<hash>/token.json`, and lays a `headersHelper` on the server where it builds `Options.mcpServers` (`withTokenHelpers`) and in the state read (`mcpServersRead`'s `tokenFiles`).
GitHub's doc lists no client secret for a device poll or for refreshing a device-flow token.

**A session that outlives its token (2026-11-27).** A GitHub App user token lives 8 hours (`expires_in` is always 28800), and using a
refresh token ends both it and the old access token at once, so a refresh by any process ends the token of every session running with a
fixed header: three step sessions of 63 to 70 minutes lost the server that way. So the session is given no token. Each remote server with
a token held gets `headersHelper: '<node>' '<runtime>/bin/ae-mcp-headers.ts' '<token.json>'` (`SpawnRequest.mcpTokenFiles`: paths only, never
in `config`, a run file, a request file or argv). `code.claude.com/docs/en/mcp`, *Use dynamic headers for authentication*, says Claude Code
runs the helper on each connection and reconnection with no cache, and on a tool call's 401 or 403 runs it again, reconnects and retries the
call once; that the helper must print one JSON object of strings on stdout and is given up on after 10 seconds; that its `Authorization` is
the server's credential, with no fall-back to OAuth; and that for a server from the SDK's `mcpServers` it runs in the session's working
directory with no trust dialog. `headersHelper` is not declared on `McpHttpServerConfig` (`sdk.d.ts:1466-1482`), so it rides the cast `oauth`
rides: re-measure it at each SDK bump. The helper only reads (`mcp-handed.ts`), since a walled session can
neither see the host's lock nor replace the file. The host refreshes a due token (`heldToken`): before a session starts or is taken up again, before a
state read, and on the engine's tick while a session that uses it runs (`service/mcp-refresh.ts`), so with no engine ticking a token lapses and
its server reads `needs-auth` until one does. It does so under `<record>.lock` (an exclusive create of `{pid, start, id}`; a lock whose holder
is gone is broken; `refreshLockOf`, proved by `contracts/mcp-token.contract.ts`), reads the record again once it holds the lock, and bounds itself
(`REFRESH_BOUNDS`). While it asks, `token.json` says until when (`refreshingUntil`), and a helper run then waits for the new token, inside the 10
seconds (`HANDED_BOUNDS`, `tokenHandOf`). **Measured:** by `test/mcp-token-helper.boundary.test.ts`, that a call after expiry carries the token the
tick refreshed, with a stand-in that runs the helper as the docs say, and that the SDK carries the key on the `initialize` request, never on a command line.
**Not measured:** the real Claude Code's re-run on a 401 and its acceptance of the key on an inline server; the first long session after this
lands is that measurement, and a difference is written here.

What the paste-back of a sign-in rests on, read **2026-11-11 on Agent SDK 0.3.322 and the Claude Code it bundles, 2.1.322**, and again on
0.3.323 and 2.1.323, 2026-11-13, and on 0.3.325 and 2.1.325, 2026-11-14, with the same bodies, off the installed files and not by a probe (`harness/mcp-sign-in.ts`, `harness/mcp-callback.ts`):

- **`Query.mcpSubmitOAuthCallbackUrl(name, callbackUrl)` is now relied on**, for a browser that runs on another machine than the
  daemon, whose redirect to `http://localhost:<callbackPort>/callback` never reaches the Claude Code child listening there: the person
  pastes the address the browser was sent to, and the held sign-in hands it on. It is read in `sdk.mjs` 0.3.322, 0.3.323 and 0.3.325
  (`mcpSubmitOAuthCallbackUrl(e,t)`, a control request of the subtype `mcp_oauth_callback_url` carrying `serverName` and
  `callbackUrl`), and it is absent from `sdk.d.ts` and from the SDK's TypeScript reference, so it is called through the one
  `Authenticating` type, as `mcpAuthenticate` is, and a missing method throws naming `sdk.mjs`. The table above measured it refusing a
  URL with no code or a mismatched state on 0.3.308; the runtime refuses, before handing it on, an address that is not the sign-in's
  redirect or carries no code or no state (`callbackRefusal`, proved by `contracts/mcp-callback.contract.ts`), and leaves the state's
  match to the harness. A whole exchange by paste, with a real token, is unmeasured, as the token exchange above is.
- **`mcpAuthenticate`'s third argument, `{ redirectUriOnly }`, is refused for a server with a client id**: the bundled Claude Code says
  `MCP OAuth refused: redirectUriOnly with a configured client` where the server's config sets `oauth.clientId` (or `oauth.xaa`),
  since such a sign-in may need a callback on the child's own computer. Every server a factory signs in to names a client id, so the
  runtime never gives it, and the paste-back is the callback the child listens for, handed on by the SDK.

What a session's cost does across its processes, measured **2026-10-23 on Agent SDK 0.3.308 and the Claude Code it bundles,
2.1.308**, with Haiku, by a script on `query()` and again through `attachedSessions` (`test/live.test.ts`, *an attached session's
cost*, `AE_LIVE=1`). `total_cost_usd` is the running total of one `query()` call, and a resumed one "continues from the total its
transcript saved, when it has one" (`sdk.d.ts:7040-7042`); this is what that saving takes:

- **A process that ends cleanly saves its total, and a resumed query carries it on.** A session that ran to its result and whose
  input was closed exited 0 and appended a `cost-state` line (`totalCostUSD` equal to its result's `total_cost_usd`) to its
  transcript; a second `query()` with `resume` printed, on its first result, that total plus its own turn (0.00366 → 0.00518; through
  `attachedSessions`, 0.00466 → 0.00512, `carried` taking the parent's off). So the SDK road carries the parent on as `claude -p
  --resume` did, and `resumeCostCarried` holds for it.
- **An `interrupt` and then the end of the input end a session at work with its total saved.** Cut in a `sleep 120` call, it printed
  an `error_during_execution` result with its running total, saved a `cost-state` of the same, and exited (code 1) 313 ms after the
  interrupt was sent; through the let-go, the whole let-go took 276 ms past its wait for the call. The SDK's iterator throws on that
  error result once the input is closed (`Claude Code returned an error result`). Resumed, its first result carried the cut total on
  (0.00111 → 0.00182).
- **A process killed (`SIGKILL`) prints no result and saves nothing, and its resume counts from nothing**: the resume's first result
  was 0.00037, its own turn alone. So a holder that kills its sessions' Claude Code loses what they spent, which is why the let-go ends
  them through the SDK (`parked`, `harness/claude/attached.ts`) and kills only what outlives its bound.
- **A session let go while its next call is held at its `PreToolUse` hook ends at once, with its total saved: Claude Code does not
  wait for the pending hook's answer.** Measured **2026-12-04 on Agent SDK 0.3.336 and Claude Code 2.1.336**, with Haiku, by the
  operator on a signed-in laptop (case (c) of the same live test). The sessions' drain held the session's first Bash call at its hook, then
  the holder let go with a 30 s budget, so `parked` sent `interrupt` while the hook's callback was still pending. The session was
  `parked` with no `calling`, printed one result (0.00122852), saved a `cost-state` of the same, and the whole let-go took 496 ms.
  So the quiet case loses nothing, and `parked` needs no change for it. The stand-in facts at the top of this page say what is still
  unmeasured on a real Claude Code. In the same run, a session cut in a `sleep 120` call
  (case (b)) still printed and saved its total (0.001237), and its resume carried it on (0.0019041), as on 2.1.308.

## A config folder per factory (2026-12-03)

Claude Code keeps what it remembers of a server that needs a sign-in in `<config folder>/mcp-needs-auth-cache.json`, keyed by the server's name
alone: an entry under 15 minutes old makes an http or sse server read `needs-auth` before any helper or credential is consulted. Two factories
that record a server of one name, with different headers, shared one entry in `~/.claude`, so one factory's unsigned server held the other's.
So a task of a named factory carries `harnessFolder` (`HarnessArgs`, declared as the capability `harnessFolder`), and the runtime runs its
sessions, its server-state reads and its sign-ins as `CLAUDE_CONFIG_DIR=<harnessFolder>` with `CLAUDE_SECURESTORAGE_CONFIG_DIR` set to the
engine's own Claude folder (`claudeFolderEnv`, `src/harness/claude/folder.ts`). Read off the 0.3.333 binary: that second variable, which
Claude Code does not document, places `.credentials.json` apart from the config folder, an empty value meaning `~/.claude`, and the file is
opened with `O_NOFOLLOW`, so a symlinked credentials file is refused. So the login and every MCP credential stay in the one file they are in
today, and no refresh token is held twice (a walled session is given copies with none: *Claude Code's credentials file*); the needs-auth cache, `.claude.json` (trust of folders, a local-scope server) and `projects/`
(transcripts) are the folder's. Since 2026-12-24 a walled session runs under a folder of its own instead (*A config folder per walled session*). **Measured:** `test/claude-folder.boundary.test.ts`, on the bundled binary, that `claude auth status` finds a login
planted in the store only when it is given. A bump that drops the variable fails that test, and the folder per factory waits until it is designed
again; on macOS the variable also changes the keychain item's name, so this is declared and measured for Linux only.

What follows from it: before each session, a folder's `.claude.json` is given the trust of each folder the engine's own file trusts and it says
nothing of (`claudeSeeded`; made holding them where there is none), so a place the machine trusts reads trusted in every factory's folder, however
late either trust came, and the read (`folderTrust`) falls back on the engine's file for such a folder until then; a place the machine does not trust,
or one the folder's file says `false` of, is given nothing (the runtime's own folder for walled sessions, `claude-folder`, holds the engine's trust
and no more, a trust taken back included: `claudeTrustFollowed`); the transcript of a session is looked for in the task's folder, then the engine's own, and the run file
keeps the folder (`RunFile.harnessFolder`, an attached session's `request.config`); a sign-in's progress is kept by server name and folder
(`signInKeyOf`); and before a session or a state read, the entries of servers whose token the runtime holds are taken out of that folder's
needs-auth cache (`forgetHeldNeedsAuth`), since a read made before the sign-in wrote them. A state read hands the helper of a held token
(`withTokenHelpers`, after `mcpServerOf`) as a step's session is handed it: before 2026-12-03 it dropped it, so a server signed in by a code never
read `connected` there, though the line above says it did.

## A config folder per walled session (2026-12-24)

What a walled session wrote in its factory's folder was there for the next session and for each `claude` the engine runs. Measured on the
bundled Claude Code **2.1.354** with a scratch folder, `settingSources: ['project']` and strict servers: a session obeys no `settings.json`,
no server and no instructions of its config folder, but sources the shell snapshot of a session still running and runs an installed plugin the
project enables; and `claude auth status` reads the folder's `settings.json`, so an `apiKeyHelper` planted there runs outside the wall. With
the folder read-only Claude Code runs but writes no transcript, so nothing could be read or resumed. A resume needs only
`projects/<project>/<id>.jsonl` in a new folder: the id and the cost carry on, and the file begins with the carried bytes.

So the folder has two roles. The host's (`harnessFolder`) holds the trust, what is remembered of a server's sign-in, and the transcripts; a
session's own (`sessionFolder`, `src/harness/claude/taken.ts`) is made for one run and removed after it. A transcript is looked for in the
session's folder, then the host's, then the engine's own, so a follow or a cursor goes on across the take-back. Its run file alone says
the first two, so an ended session, which is asked by its Claude Code's id, is asked with its name beside it. The needs-auth cache is not
given to a session, which has none to read. A run started before this has no `sessionFolder` in its run file and is read in its
`harnessFolder` to its end; a held one taken up is given a folder of its own then. A plugin installed in the factory's folder is found by no
walled session: the task names it (`config.claude.pluginDir`).

The credentials folder follows the SDK's own order (read in `sdk.mjs` 0.3.358): `CLAUDE_SECURESTORAGE_CONFIG_DIR`, else
`CLAUDE_CONFIG_DIR`, else empty, which alone names the default Keychain item on macOS, any path giving one of another name. Not measured on a
Mac: a server signed in through a browser under a named factory may ask for its sign-in once more there.

## Claude Code's own temp files (2026-12-30)

Claude Code keeps its own temp files, a Bash call's captured output among them, in `claude-<uid>` under a folder it chooses: `/tmp` on macOS,
whatever `TMPDIR` says, and the system's temp folder on Linux, unless `CLAUDE_CODE_TMPDIR` names another
([its variables](https://code.claude.com/docs/en/env-vars)).

- **Behind the wall on macOS it did not start.** The wall gives a session nothing of `/tmp` to write, and the bundled **2.1.358** ended before
  its first request, on GitHub's macOS runner: `temp_dir_unusable`, `EPERM` on `mkdir '/tmp/claude-501'`. No Bash call and no subagent was
  reached. A machine where that folder was already there was not measured.
- **So a walled session is told of its own temp folder** (`claudeTempEnv`, `src/harness/claude/folder.ts`), a job's and a held one's, over the
  daemon's own `CLAUDE_CODE_TMPDIR`; a task that names the variable in its `env` or `secretEnv` keeps its own. On Linux the wall answers no
  such folder and nothing is set. `test/wall.boundary.test.ts` holds both on the real Claude Code, its API a stand-in on the machine.
- **`config.claude.env` wins over the environment** for this variable (2.1.358, on Linux): with both set, Bash calls are given the
  settings' folder, and `claude-<uid>` is made in each.
- **The path is long for Claude Code's Bash sandbox alone.** Past 44 bytes (read in the bundle of 2.1.333), `/claude-<uid>` included, a command
  in that sandbox gets a short `TMPDIR` under `/tmp` instead; a session's is about 75. Claude Code's own files stay in the folder named, and a
  command outside that sandbox, which the runtime turns on for no session, keeps the session's `TMPDIR`.

## Claude Code's credentials file (2026-12-23)

What the copies a walled session reads rest on (`src/harness/claude/handed.ts`), measured on the bundled Claude Code **2.1.354** with scratch
folders, a stub provider and a stub MCP server on this machine. None of it is documented, so `test/claude-handed.boundary.test.ts` holds the
key, the refresh on connect and the login's copy on the bundled binary.

- **One file for every sign-in.** `.credentials.json` holds `claudeAiOauth` (the account's login) and `mcpOAuth["<name>|<hash>"]` for each
  server signed in to by the browser, refresh tokens included. Claude Code replaces it by rename.
- **The hash** is the first 16 hex digits of the sha256 of `JSON.stringify({ type, url, headers })`, the headers in the order the session is
  handed them, and `{}` where there are none (`mcpKeyOf`). `oauth` is outside it. A server only discovered has an entry with an empty
  `accessToken`.
- **A server given a `headersHelper` does not use its stored sign-in**: it sends the helper's token.
- **A server's token is refreshed as Claude Code connects**, with 4 minutes left and not with 15. A state read of that one server is enough, and
  the file then holds the new refresh token.
- **A session runs on a login with no refresh token, from a folder it cannot write.** It takes up a file replaced there on its next turn, and
  recovered from a refused token once a new file came 1.5 s later; a longer gap is unmeasured. The folder was made read-only by its mode, not
  by a wall. There a server that is not signed in takes about 15 s to read `needs-auth`, not 0.5 s.
- **The usage question asks the login's token host for a refresh** where the login has lapsed or has 4 minutes left, and not with 20.
  A refresh the token host refuses (a login planted with a made-up refresh token) is answered in under a second: Claude Code empties the
  login in its file, and the copy is taken back. A real login's
  refresh completes (2.1.354, 2026-12-23, unwalled): made due 4 minutes ahead and handed out, its file held a new access token and a new
  refresh token, its expiry 8 hours on, in 2.2 s, and a turn ran on the copy, which holds no refresh token.
- **macOS** keeps these in the Keychain: nothing there is read, copied or measured.

## Codex's home, per walled session (2026-12-30)

Measured on Codex **0.154.0**, the pin, on Linux, with scratch homes and a stand-in server on this machine. No real account was used. What it
does with the mode `chatgptAuthTokens` in `auth.json` is read from its source and documented nowhere, so `test/codex-pin.test.ts` refuses a
new pin until this section is measured again on it.

| Question | Answer |
| --- | --- |
| What does a session write in its home? | `sessions/<y>/<m>/<d>/rollout-*.jsonl`, five or so SQLite files, `skills/.system`, `shell_snapshots`, lock folders and `installation_id`, about 1 MB |
| What does a later session of the same home obey? | A planted `config.toml` started its server and its `notify` program; `AGENTS.md` and a skill reached the model; a planted `rules/default.rules` let a `workspace-write` session write a file outside its sandbox. A planted `hooks.json` did not run, as it was written |
| Does it run on a token it cannot renew? | Yes: with `auth_mode: "chatgptAuthTokens"` and an empty refresh token it asks for no renewal and does not touch the file |
| Does it see a token the host replaces? | Yes: on a 401 it reads `auth.json` again and goes on, also behind bubblewrap with `auth.json` a link into a folder it may only read. Where the host replaces nothing, the turn fails with `401 Unauthorized` after its retries |
| And in the mode `chatgpt` with an empty refresh token? | It runs, but near the expiry it asks the provider with an empty token and logs an error at every request, so the copy is never in that mode |
| Can the host renew with no session? | Yes: `codex app-server`, asked `account/read` with `refreshToken: true`, renews and writes the file in about 0.5 s |
| What does a resume need? | The rollout alone, in a new home: the thread's id stays, and the file begins with the carried bytes |

So a walled session's home is a new folder in its run's own (`sessionFolder`, `src/harness/codex/home.ts`), and the host's home is the host's
alone. `--worktree` puts the worktree inside the home, which goes with the session, so a walled task that asks for one is refused. A rollout is
looked for in the session's home, then the host's its run file names, then the host's now; a run started before this has no `sessionFolder` in
its run file and is read in the host's home to its end.

## Installing a harness

What a harness's declared install puts on a machine (`HarnessNeeds.install`, `src/harness/claude/vocabulary.ts` and
`src/harness/codex/vocabulary.ts`), and where the runtime then finds it (`EngineOptions.harnessBin`, `claudeExecutableOf`,
`codexProgramOf`). Measured **2026-11-12 on Linux x64 (kernel 6.8), Node 24.16.0, npm 11.13.0**, by the implement step: each
install run as declared, by `bash -c`, under an environment of `HOME`, `NEMIA_TOOLS` (a scratch folder) and a `PATH` of
`$NEMIA_TOOLS/bin`, Node's own folder, `/usr/bin` and `/bin` alone, once with npm's cache of the machine and once with an empty one
(`npm_config_cache`); then removed by its declared `remove`, and the scratch folder deleted. No sign-in was run.

- **Claude Code 2.1.322**: the Agent SDK's platform package `@anthropic-ai/claude-agent-sdk-linux-x64@0.3.322` installed by npm into
  `$NEMIA_TOOLS/harnesses/claude/2.1.322`, exit 0, 2 s with the machine's cache and 6 s with an empty one; it takes **327 MB** on
  disk, nearly all of it the native `claude`. `$NEMIA_TOOLS/bin/claude` is a link to it, and `claude --version` answers
  `2.1.322 (Claude Code)`: the pin is the SDK's `claudeCodeVersion` (`test/harness-needs.test.ts`).
- **Claude Code 2.1.323**, the same way on 2026-11-13: `@anthropic-ai/claude-agent-sdk-linux-x64@0.3.323` into
  `$NEMIA_TOOLS/harnesses/claude/2.1.323`, exit 0, 4 s with the machine's cache and 4 s with an empty one, **346 MB** on disk, and
  `claude --version` answers `2.1.323 (Claude Code)`; its remove exits 0 and leaves `bin/` empty.
- **Claude Code 2.1.325**, the same way on 2026-11-14: `@anthropic-ai/claude-agent-sdk-linux-x64@0.3.325` into
  `$NEMIA_TOOLS/harnesses/claude/2.1.325`, exit 0, 12 s with the machine's cache and 8 s with an empty one, **349 MB** on disk, and
  `claude --version` answers `2.1.325 (Claude Code)`; its remove's two commands, run as written, exit 0 and leave `bin/` empty.
- **Codex 0.154.0**: `npm install -g --prefix "$NEMIA_TOOLS/harnesses/codex/0.154.0" @openai/codex@0.154.0`, exit 0, 6 s with the
  machine's cache and 4 s with an empty one (npm said `added 2 packages`: the CLI and its platform binary); **324 MB** on disk.
  `$NEMIA_TOOLS/bin/codex` links to the prefix's `bin/codex`, a Node script, and `codex --version` answers `codex-cli 0.154.0`.
- **Both removes** (`rm -f "$NEMIA_TOOLS/bin/<program>" && rm -rf "$NEMIA_TOOLS/harnesses/<name>"`) exit 0 and leave the other
  harness's link and folder as they were.
- **The runtime finds what was installed**: `claudeExecutableOf(undefined, "$NEMIA_TOOLS/bin")` answered `$NEMIA_TOOLS/bin/claude`
  and `codexProgramOf("$NEMIA_TOOLS/bin")` `$NEMIA_TOOLS/bin/codex`, on this checkout, whose SDK bundles its own Claude Code: the
  activated one is run over the bundled one.

Codex's device-code line at 0.154.0 (what `codex login --device-auth` prints, which its fix's `code` pattern reads) is unmeasured
here: no sign-in is run by a step.

### mise, which a repository's toolchain is installed by

Not a harness, but installed by the same road (a need's fix into the tools folder), so its facts sit here. Each value the git place
relies on (`packages/agent-orchestrator/place/git/declared.ts`), pinned at **mise v2026.11.5** (`MISE_PIN`), and where it was taken
from. **None of it is measured**: running mise's installer on this machine was refused to the implement step, so each is read from mise's
documentation or its source at that tag, read 2026-11-12.

| Value | Relied on by | Read from | Measured |
| --- | --- | --- | --- |
| The installer takes `MISE_INSTALL_PATH` (the executable's path) and `MISE_VERSION` (the release) | the `mise` need's fix | https://mise.jdx.dev/installing-mise.html | no |
| The release `v2026.11.5` exists, with Linux x64 and arm64 assets | `MISE_PIN` | https://github.com/jdx/mise/releases/tag/v2026.11.5 | no |
| `MISE_DATA_DIR` holds installed tools, plugins and shims, the shims in its `shims/` | `toolsEnv: {MISE_DATA_DIR: 'mise'}`, `toolsPath: ['mise/shims']` | https://mise.jdx.dev/directories.html | no |
| `mise install --dry-run-code` exits 1 where a tool the config requests is not installed, and 0 where all are, or where the config requests none | the `repository-toolchain` check, and a checkout with no version file reading met | https://mise.jdx.dev/cli/install.html, and the source `src/cli/install.rs` at `v2026.11.5` (`install_missing_runtimes`: `has_work = !requests.is_empty()`, exit 1 only with work) | no |
| A bare `mise install` installs every tool the config requests that is missing, and trusts its active config itself | the `repository-toolchain` fix | https://mise.jdx.dev/cli/install.html, https://mise.jdx.dev/cli/trust.html | no |
| `.tool-versions` loads with no `mise trust` outside paranoid mode | the fix is `mise install`, not `mise trust --yes && mise install` | https://mise.jdx.dev/paranoid.html | no |
| mise reads `.nvmrc` and other tools' files only once a language is enabled (`idiomatic_version_file_enable_tools`) | a repository says its tools in `.tool-versions` or `mise.toml` | https://mise.jdx.dev/configuration.html | no |

A machine with mise confirms them by: the installer's fix into a scratch `NEMIA_TOOLS`, then `mise --version`; `ls
"$MISE_DATA_DIR/shims"` after a `mise install` of a `.tool-versions` holding `node 24.16.0`; `mise install --dry-run-code; echo $?` in
that folder before the install (1), after it (0), and in a folder with no version file (0).

## `claude auth status`

What tells, without starting a session, whether this machine's Claude Code holds a credential: what a job's spawn asks
(`harness/claude/sign-in.ts`). Measured on the SDK's bundled Claude Code **2.1.322, 2026-11-12**, by the operator and again by the
implement step:

- **Signed in through claude.ai**: JSON on stdout, `loggedIn: true`, `authMethod: claude.ai`, exit 0.
- **Signed out** (a `CLAUDE_CONFIG_DIR` with no login, no token in the environment): `loggedIn: false`, `authMethod: none`, exit 1.
- **A placeholder `CLAUDE_CODE_OAUTH_TOKEN`** under that same empty config: `loggedIn: true`, `authMethod: oauth_token`,
  `loginExpiresAt: null`, exit 0. The command reads a credential's presence, never its validity: a setup-token that has expired (they
  last a year), been revoked or mistyped reads signed in, and fails at the session's first request.

The CLI reference documents it (<https://code.claude.com/docs/en/cli-reference>, read 2026-11-12): "Show authentication status as JSON
… Exits with code 0 if logged in, 1 if not", `authMethod` one of `none`, `claude.ai`, `oauth_token`, `api_key`, `api_key_helper`,
`third_party`. The SDK's own reads do not answer it: `Query.accountInfo()` needs a query, so a session started, and has no
`loggedIn`. Whether a claude.ai login whose refresh fails reads `loggedIn: false` is unmeasured.

## An account sign-in through the SDK

How the board signs Claude Code in to a person's subscription (`harness/claude/login.ts`). Read off `sdk.mjs` 0.3.358 (the three methods still there) and the bundled Claude Code
2.1.353, **not measured with a real account**: the first real sign-in on a server is the measurement.

- `query()`'s object has three methods `sdk.d.ts` does not declare: `claudeAuthenticate(loginWithClaudeAi)`, answering `{ manualUrl, automaticUrl }`;
  `claudeOAuthCallback(authorizationCode, state)`; and `claudeOAuthWaitForCompletion()`, answering once the sign-in is stored. They are typed in
  one place (`ClaudeLoginSdk`) and `test/claude-login-sdk.test.ts` fails, naming the method, where the installed SDK has dropped one.
- The board shows `manualUrl`, which ends on claude.ai showing a code; `automaticUrl` sends the browser to a localhost port only the server
  reaches. The bundled CLI splits a pasted code at its first `#` into code and state.
- Claude Code reads `CLAUDE_CODE_OAUTH_TOKEN` before a stored sign-in (code.claude.com/docs/en/authentication, *Authentication precedence*), so
  the session runs without it and the orchestrator takes a kept token away once the sign-in connects.
- A claude.ai sign-in ends on a date `claude auth status` shows; using Claude Code does not extend it.

## A memory limit, held by a scope

Not Claude Code's own, but the host every harness runs on: what a scope of systemd's user manager does to a limited task's process
tree (`resources.limits.memory`, `src/harness/cgroup.ts`), measured **2026-11-05 on systemd 255, kernel 6.6 (WSL2), Node 24.20**.

- **Inside a user service's cgroup (the engine's daemon run as a unit of the user manager), `systemd-run --user --scope … -p MemoryMax=67108864 -p MemorySwapMax=0 -p OOMPolicy=continue -- sh -c
  '<node allocating forever>'` ends the node child alone**: it is `Killed` (137), the shell lives on and reads its scope's
  `memory.events` `oom_kill 1` and `memory.peak` 67108864. The scope is `/user.slice/…/app.slice/run-r<id>.scope`, outside the
  service's cgroup; a `--slice=<new>.slice` is made on demand.
- **The worker in the scope beside its harness is the OOM killer's pick unless it is told otherwise**: at 64Mi, the worker
  (`node bin/ae-worker.ts`) running a `node -e` harness whose child allocates 16 MB at a time was itself `Killed`, its run file left
  `working` until the lease called it dead. With the harness given `oom_score_adj` 500 (its children inherit it; raising one's own
  needs no privilege), the child was killed, the worker wrote the end — exit 137, `memory: { limitBytes: 67108864, peakBytes: 67108864,
  oomKills: 1 }` — and exited 0. On GitHub's runner the same 64Mi task ended by its worker with another exit than its child's kill:
  three Node processes of some 40 MB each start near 64Mi, so which the kernel picks is the machine's. The boundary test runs at 256Mi,
  where the runaway child is the largest process by far (`test/memory-limit.boundary.test.ts`).

### A session's scope, ended whole

What ends a scope a session left a process in (`scopeToEnd`, `scopeLeftIn`, `endScopeIn`, `src/harness/cgroup.ts`), measured
**2026-11-13 on systemd 255 (255.4-1ubuntu8.18), kernel 6.8.0 (Ubuntu 24.04), Node 24.16**, in a throwaway scope started for the
measurement alone (`systemd-run --user --scope --quiet --collect -- sh -c '…'`, no property), the user manager's own `app.slice`:

- **A detached child keeps the scope alive after its parent exits**: the scope's `sh` started `setsid sh -c "trap '' TERM HUP; sleep
  600" &` and exited; the scope `/user.slice/user-1000.slice/user@1000.service/app.slice/run-r<id>.scope` stayed, its `cgroup.procs`
  listing the two processes left (the setsid shell and its `sleep`). A SIGTERM to the one listed first changed nothing: it ignores it.
- **The user may write `cgroup.kill` in the scopes of its own user manager's tree**: the file is there (`--w-------`, owned by the
  user), and `echo 1 > …/cgroup.kill` from outside the scope, by a process of another scope of the same user, succeeded with no
  privilege.
- **`cgroup.kill` ended the scope whole, and systemd collected it**: every process listed was gone, and half a second later the scope's
  folder was too (`--collect`).

So the runtime ends what a finished session left by SIGTERM to each pid listed, then, past the stop grace, one write of `1` to
`cgroup.kill`, which the kernel applies to every process of the cgroup at once, one forked meanwhile included; where the file is missing
(a kernel before 5.14) or refuses the write, by SIGKILL to each pid listed, and the next pass's release asks again for what a fork slipped
past. `test/session-scope.boundary.test.ts` holds it on this host: a job's child out of its group and deaf to SIGTERM, unlimited and
limited, and a held session's, ended with the scope.

## When Claude Code removes transcripts

Measured on 2026-12-30, Claude Code 2.1.358 through the Agent SDK 0.3.358, each session under a scratch home and config folder, against a
local stand-in for the Messages API, with transcripts planted 5, 40 and 5,000 days old. Settings went by `settingsDelivery: 'initialize'`.

| setting sources | retention given | what was left |
| --- | --- | --- |
| `project`, as the runtime gives a session | none | all three |
| `user, project, local`, a person's | none | 5 days |
| `project` | ours, 3650 | 5 and 40 days |
| `project` | the checkout's `.claude/settings.json`, 1 | none |
| `project` | the checkout's, 1, and ours, 36500 | all three |
| `project` | an organisation's managed settings, 10, and ours, 36500 | 5 days |

- It runs once a session, about 5 s after its process starts, and reaches only the config folder the session runs under.
- With the `user` source off and no source giving `cleanupPeriodDays`, it does not run: a session of the runtime's removes nothing today
  unless its checkout's settings say to. So the runtime's own word (`src/harness/claude/retention.ts`) guards against that one case.
- A session resumed with no transcript ends in an error result, "No conversation found with session ID", so the runtime refuses it first.
- An organisation's managed settings (`/etc/claude-code/managed-settings.json`) win over the runtime's word: on a machine whose
  organisation sets a retention, Claude Code removes older transcripts itself, and they read as `missing`, never as removed.
- Not measured: `claude auth` and `claude mcp`.
