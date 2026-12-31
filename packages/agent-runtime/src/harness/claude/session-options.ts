/**
 * What a Claude Code session on the Agent SDK is given, a job's and a held one's alike (`Options`): its fence, folders, settings, servers,
 * model, budget and closing statement, each on the SDK's own option where it has one, and on `extraArgs` where it has none. Pure but for
 * the agent's own prompt, which it reads, and it writes no file: the servers ride `Options.mcpServers`
 * and the prompt `Options.systemPrompt`.
 *
 * **`mcpServers` here is the one site that names the SDK's shape for a server, so the one that says where the shape and ours part.** A
 * recorded server carries `oauth: { clientId, callbackPort }` (`mcpServerOf`), and `oauth` is still not declared on the SDK's type for
 * an HTTP server (`sdk.d.ts:1466-1482`), and nor is `headersHelper`, which Claude Code documents and `withTokenHelpers` lays on a server
 * signed in to by a code, so the cast is what lets them through and no typecheck reads it. What it does is measured rather
 * than typed: on 0.3.308, and again on 0.3.316 (its schema re-read unchanged on 0.3.322, 0.3.323, 0.3.325,
 * 0.3.333, 0.3.336, 0.3.337, 0.3.353, 0.3.354 and 0.3.358), the SDK's own schema for an http server declares `oauth` and
 * the server comes back with it echoed on
 * `McpServerStatus.config` (`seam.ts`, `docs/harness.md`). An SDK
 * that renamed the field would break every sign-in silently — the server would simply come back `needs-auth` for ever — so it is
 * re-measured at each bump, not carried.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Options } from '@anthropic-ai/claude-agent-sdk';
import type { SpawnRequest } from '../seam.ts';
import {
  CODE_MODE_TOOL,
  CODE_MODE_VARIABLE,
  CLAUDE_DEFAULT_MODE,
  claudeAllows,
  claudeDenies,
  claudeFlagName,
  worktreeName,
  type ClaudeFlags,
} from './vocabulary.ts';
import { admittedFlags } from './admission.ts';
import { memorylessSettings } from './memory.ts';
import { keptTranscripts } from './retention.ts';
import { claudeTelemetryEnv } from './telemetry.ts';
import { CLAUDE_JOB_ENV } from './job-env.ts';
import { withTokenHelpers } from '../mcp-token.ts';
import { serversGiven } from '../secret-env.ts';
import { claudeFolderEnv } from './folder.ts';
import { harnessMounts } from '../pass.ts';

/** The options of `Options` this file sets: what `query()` is given, beside its prompt and the runner's own callbacks. */
type AttachedOptions = Pick<
  Options,
  | 'cwd'
  | 'tools'
  | 'allowedTools'
  | 'disallowedTools'
  | 'additionalDirectories'
  | 'permissionMode'
  | 'settingSources'
  | 'settings'
  | 'settingsDelivery'
  | 'systemPrompt'
  | 'mcpServers'
  | 'strictMcpConfig'
  | 'model'
  | 'effort'
  | 'maxBudgetUsd'
  | 'outputFormat'
  | 'resume'
  | 'plugins'
  | 'extraArgs'
  | 'env'
  | 'includePartialMessages'
  | 'skills'
>;

/** One flag's value as `extraArgs` takes it: a string, or null for a switch; refused where it repeats the flag. */
const extraValueOf = (key: string, value: string | number | true | string[]) => {
  if (value === true) return null;
  if (!Array.isArray(value)) return String(value);
  const [only, ...more] = value;
  if (only !== undefined && more.length === 0) return only;
  throw new Error(
    `\`config.claude.${key}\` gives ${value.length} values, and an attached session takes one per flag. Give one value, or two keys that each name one.`,
  );
};

/**
 * The text of the prompt file `key` names, read from the session's own `cwd` where the path is relative — as Claude Code resolved the
 * flag's path from inside the child's cwd, and as the plugin folders are resolved — and refused, saying what to do, where it cannot be
 * read.
 */
const promptText = (key: string, cwd: string, file: string) => {
  const at = path.resolve(cwd, file);
  try {
    return fs.readFileSync(at, 'utf8');
  } catch (e) {
    throw new Error(
      `\`config.claude.${key}\` names ${at}, which cannot be read (${(e as Error).message}), and an attached session is given the prompt's text on the SDK's \`systemPrompt\`, not the file's path. Write the file before the task is spawned, or take the key off the task.`,
      { cause: e },
    );
  }
};

/**
 * The session's system prompt, as `Options.systemPrompt` takes it (`sdk.d.ts:2869-2874`): Claude Code's own preset with the agent's prompt
 * appended to it (`appendSystemPromptFile`), the prompt file's text alone in place of Claude Code's (`systemPromptFile`), or the bare
 * preset where the task names neither — asked for even then, because the SDK sends an empty system prompt when `systemPrompt` is unasked,
 * and a session of Claude Code's own has Claude Code's. The prompt reaches the CLI as `appendSystemPrompt` on the `initialize` request,
 * never as `--append-system-prompt-file`. A resumed session keeps the prompt it was recorded with (the option's own `snapshot`, which
 * defaults on, `sdk.d.ts:2768-2874`), so a prompt file edited mid-session reaches no live session until it is compacted.
 *
 * Refused, naming both keys, where a task gives both: the SDK has the one option where the CLI had two flags, and what Claude Code
 * does given both is unmeasured, so the runtime does not choose for the person.
 */
const promptOf = (cwd: string, append: string | undefined, replace: string | undefined) => {
  if (append !== undefined && replace !== undefined) {
    throw new Error(
      "`config.claude.appendSystemPromptFile` and `config.claude.systemPromptFile` are both given, and an attached session carries the one `systemPrompt` the Agent SDK takes: a prompt appended to Claude Code's own, or a prompt in place of it, never both. Give one of the two: put the text of the other in it, or leave the other out.",
    );
  }
  if (replace !== undefined) return promptText('systemPromptFile', cwd, replace) satisfies Options['systemPrompt'];
  return {
    type: 'preset',
    preset: 'claude_code',
    ...(append === undefined ? {} : { append: promptText('appendSystemPromptFile', cwd, append) }),
  } satisfies Options['systemPrompt'];
};

/**
 * The settings with `env` laid in their own `env`, over any they hold, and Code Mode's variable over those where it is asked. Measured on
 * Claude Code 2.1.333: a variable in the process environment (`Options.env`) is not read by headless Claude Code for Code Mode, and the
 * settings object's `env` is the one way the SDK's `settings` option takes it. A settings file's path is left as it is: `claudeRefuses`
 * refused that ask at filing.
 */
const withEnv = (settings: Options['settings'], env: Readonly<Record<string, string>>) =>
  typeof settings === 'object' && Object.keys(env).length > 0 ? { ...settings, env: { ...settings.env, ...env } } : settings;

/**
 * `config.claude` as `extraArgs` takes it, each flag by its name without `--`, with its plugin folders apart, its settings apart
 * with the session's auto-memory off in them (`memorylessSettings`), as the SDK's own `settings` option takes them (an object, or a
 * file's path as given, which the runtime does not rewrite), and its prompt files apart as the SDK's own `systemPrompt`
 * (`promptOf`), each of those paths taken from `cwd` where it is relative. `remoteControl` is no flag: the bridge it asks for is opened
 * on the SDK's control request at the session's first message (`session-bridge.ts`), so it is left off the command line.
 *
 * The settings go apart because `Options.settings` overwrites a `settings` left on `extraArgs`, and `extraArgs` stringifies its
 * values (`sdk.mjs`): an object left in that bag would reach the CLI as `[object Object]`.
 */
const extraOf = (cwd: string, flags: ClaudeFlags | undefined) => {
  const {
    pluginDir,
    settings,
    appendSystemPromptFile,
    systemPromptFile,
    remoteControl: _bridge,
    codeMode,
    env,
    tracing: _tracing,
    ...rest
  } = flags ?? {};
  const given = Object.entries(rest).filter((e): e is [string, string | number | true | string[]] => e[1] !== undefined);
  return {
    extra: Object.fromEntries(given.map(([key, value]) => [claudeFlagName(key).slice(2), extraValueOf(key, value)])),
    plugins: pluginDir ?? [],
    settings: withEnv(memorylessSettings(settings) ?? settings, { ...env, ...(codeMode ? { [CODE_MODE_VARIABLE]: '1' } : {}) }),
    systemPrompt: promptOf(cwd, appendSystemPromptFile, systemPromptFile),
  } satisfies {
    extra: Record<string, string | null>;
    plugins: string[];
    settings: Options['settings'];
    systemPrompt: Options['systemPrompt'];
  };
};

/**
 * The tool that loads a deferred tool's definition when the session asks for it: Claude Code sends an MCP server's tools as names alone,
 * each definition fetched on demand, only when the session has this tool. A task's closed `tools` list that leaves it out has every
 * server's tools sent whole on every request instead — Playwright's 23 were 4.1k tokens of a design session's first request, on
 * Claude Code 2.1.308 — so it is added to a closed list wherever the session has a server (`fenceOf`). A deny of it still wins.
 */
const TOOL_SEARCH = 'ToolSearch';

/**
 * The fence: the tools, the denies and allows (`claudeDenies`, `claudeAllows`), the mounts it is told of as added folders
 * (`harnessMounts`), and the skills when the task
 * closes them (`enabledSkills`): the SDK hides every skill off the list and its Skill tool refuses one, and it allows `Skill(<name>)` for
 * each on the list itself. `'default'`, or none, leaves `skills` out, which is Claude Code's own set, never `'all'`. A closed `tools`
 * list is given `TOOL_SEARCH` beside it where the session has a server (`served`), so the servers' tools load on demand.
 */
const fenceOf = (c: SpawnRequest['config'], served: boolean) => {
  const mounts = harnessMounts(c?.mounts);
  const denies = claudeDenies(c);
  const allows = claudeAllows(c);
  const withSearch = c?.tools && served && !c.tools.includes(TOOL_SEARCH) ? [...c.tools, TOOL_SEARCH] : c?.tools;
  const tools =
    withSearch && c?.claude?.codeMode === true && !withSearch.includes(CODE_MODE_TOOL) ? [...withSearch, CODE_MODE_TOOL] : withSearch;
  return {
    ...(tools ? { tools } : {}),
    ...(denies.length ? { disallowedTools: denies } : {}),
    ...(allows.length ? { allowedTools: allows } : {}),
    ...(mounts.length ? { additionalDirectories: mounts.map((m) => m.path) } : {}),
    ...(Array.isArray(c?.enabledSkills) ? { skills: c.enabledSkills } : {}),
  };
};

/** The model, the effort, the closing statement's schema handed on unread, the session to resume, and the spend cap. */
const askedOf = (r: SpawnRequest) =>
  ({
    ...(r.config?.model ? { model: r.config.model } : {}),
    ...(r.config?.effort ? { effort: r.config.effort as Options['effort'] } : {}),
    ...(r.closeoutSchema ? { outputFormat: { type: 'json_schema', schema: r.closeoutSchema as Record<string, unknown> } } : {}),
    ...(r.resumeFrom ? { resume: r.resumeFrom } : {}),
    ...(r.config?.budgetUsd !== undefined ? { maxBudgetUsd: r.config.budgetUsd } : {}),
  }) satisfies AttachedOptions;

/**
 * `r` as the SDK takes it, in this order:
 *
 * - the tools, with `TOOL_SEARCH` added to a closed list where the session has a server, the denies and allows (`claudeDenies`,
 *   `claudeAllows`), the mounts as `additionalDirectories`;
 * - `config.claude` with the admission's hook (`admittedFlags`) on `extraArgs`, its plugin folders as `plugins`, its settings on
 *   the SDK's own `settings`, the session's auto-memory off in them (`memorylessSettings`), and
 *   its prompt files as `systemPrompt`;
 * - the partial messages, always asked for: the SDK emits a `stream_event` for each piece of a block only when
 *   `includePartialMessages` is set (`sdk.d.ts:2202`, `--include-partial-messages` to its CLI), and a follow of the session reads
 *   their `text_delta`s and nothing else (`attached-follow.ts`); the capture goes on dropping them;
 * - the mode, `auto` unless the task names one; the servers on `Options.mcpServers` (`sdk.d.ts:2302`) and nothing but them
 *   (`Options.strictMcpConfig`, `sdk.d.ts:2767`) — the SDK sends that map on the `initialize` request
 *   (the SDK's default delivery from 0.3.333, `--await-initialize`), which keeps a server's `env` and `headers` off the command
 *   line, and Claude Code expands a `${NAME:-default}` in a server's arguments there as it did from an argv config (measured
 *   2.1.306 on argv, `test/live.test.ts` holds it on the new delivery), so the
 *   checkout's own `--output-dir` still resolves — no Chrome; `--setting-sources project`; Claude
 *   Code's own system prompt as the preset `claude_code`, which Claude Code has by default and the SDK leaves empty when
 *   unasked, with the agent's own prompt appended to it (`promptOf`) and not to nothing;
 * - the model, the effort, the context window as `Settings.autoCompactWindow` in those same settings (`sdk.d.ts:11125`), how long
 *   transcripts are kept beside it (`keptTranscripts`), the closing statement's schema (`outputFormat`, handed on as it was given,
 *   unread), the session to resume, the worktree, and the spend cap;
 * - the environment: what the session inherits (`inherited`), with the session's config folder (`claudeFolderEnv`),
 *   its `env`, the values of its `secretEnv` (`SpawnRequest.secretEnv`), `CLAUDE_JOB_ENV` and the
 *   session's own telemetry laid over it, as a job's; a value of `mcpSecrets` is on its server's own `env` or `headers`
 *   alone (`serversGiven`), which the SDK sends on its `initialize` request.
 *
 * Throws, in words that say what to do, for a flag of `config.claude` given more than one value, which `extraArgs` cannot repeat, and
 * for the two prompt files given together or a prompt file that cannot be read (`promptOf`).
 * @param r The spawn request whose task's options are translated.
 * @param inherited The environment everything the task gives is laid over: what a held session inherits of the engine's
 *   (`claudeInherited`), or a job's own process's, whole, which its spawn has cut already and laid its temp folder on.
 */
export const attachedOptions = (r: SpawnRequest, inherited: NodeJS.ProcessEnv) => {
  const c = r.config;
  const { extra, plugins, settings, systemPrompt } = extraOf(r.cwd, admittedFlags(c));
  const servers = withTokenHelpers(serversGiven(r), r.mcpTokenFiles);
  const window = c?.contextTokens;
  const windowed = window !== undefined && typeof settings === 'object';
  return {
    cwd: r.cwd,
    ...fenceOf(c, Object.keys(servers).length > 0),
    ...(plugins.length ? { plugins: plugins.map((p) => ({ type: 'local' as const, path: path.resolve(r.cwd, p) })) } : {}),
    includePartialMessages: true,
    permissionMode: (c?.permissionMode ?? CLAUDE_DEFAULT_MODE) as Options['permissionMode'],
    settingSources: ['project'],
    settings:
      typeof settings === 'object' ? { ...settings, ...keptTranscripts(r), ...(windowed ? { autoCompactWindow: window } : {}) } : settings,
    /**
     * Inline settings ride the `initialize` request, which keeps a task's `config.claude.env` (laid in them) off Claude Code's command
     * line, where other users of the machine read it. Unset is deprecated since 0.3.345 (a future release defaults to this). A settings
     * file's path is not inline, so it stays `--settings`; `extraArgs` holds no `settings` (`extraOf`), which `'initialize'` would refuse.
     */
    settingsDelivery: 'initialize' as const,
    systemPrompt,
    ...(Object.keys(servers).length ? { mcpServers: servers } : {}),
    strictMcpConfig: true,
    ...askedOf(r),
    /**
     * What is left of Claude Code's command line: `config.claude`'s own flags, and the two the Agent SDK 0.3.358 has no `Options`
     * for — `--no-chrome`, because Claude in Chrome, switched on by a user setting (`claudeInChromeDefaultEnabled`), connects even in
     * a strict session, and a session that needs a browser names one in `mcp`; and `--worktree`. Looked
     * for in `sdk.d.ts` and not there; everything else a task gives here is a flag only Claude Code has. Look for an `Options`
     * before adding another, and say in this note when there is none.
     *
     * `--autocompact` beside them for the one task that cannot carry `autoCompactWindow`: where `config.claude.settings` is a
     * file's path there is no settings object of ours to put the window in, and the runtime rewrites no settings file
     * (`memorylessSettings`). The two reach the same window, measured on 0.3.270 against the real Claude Code and carried, both
     * options still there on 0.3.358: 150000 asked each
     * way gave `rawMaxTokens: 150000`, where a session asked for neither got the model's 200000.
     */
    extraArgs: {
      ...extra,
      'no-chrome': null,
      ...(window !== undefined && !windowed ? { autocompact: String(window) } : {}),
      ...(c?.worktree ? { worktree: worktreeName(r) } : {}),
    },
    env: {
      ...inherited,
      ...claudeFolderEnv(r.sessionFolder ?? c?.harnessFolder, r.credentialsFolder),
      ...c?.env,
      ...r.secretEnv,
      ...CLAUDE_JOB_ENV,
      ...claudeTelemetryEnv(r),
    },
  } satisfies AttachedOptions as AttachedOptions;
};
