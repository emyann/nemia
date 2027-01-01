/**
 * Claude Code's vocabulary — the permission modes, efforts and context windows it takes — and what it refuses to be
 * asked for, as sentences. Harness vocabulary, so it lives beside the runners
 * that speak it and never in `domain.ts`.
 */
import type { FenceReach, FenceWordMeaning, HarnessDeclaration, HarnessNeeds } from '../declaration.ts';
import type { SpawnRequest } from '../seam.ts';
import type { CodeModeStartOf } from '../../../contracts/code-mode.contract.ts';
import type { VariableNames } from '../../../contracts/inherited-env.contract.ts';
import { CLAUDE_RULES } from './rules.ts';
import { CLAUDE_JOB_ENV } from './job-env.ts';
import { TELEMETRY_PREFIXES, TELEMETRY_VARIABLES } from '../telemetry.ts';
import { harnessMounts, passRefusal } from '../pass.ts';

/**
 * Claude Code's long-lived token, for a machine with no browser: the subscription token `claude setup-token` prints (`maker`), which
 * Claude Code reads from `CLAUDE_CODE_OAUTH_TOKEN` (`variable`); on a machine with one, the browser sign-in (`login`). The default
 * harness's (`DEFAULT_SIGN_IN`, declaration.ts).
 */
export const CLAUDE_SIGN_IN = {
  variable: 'CLAUDE_CODE_OAUTH_TOKEN',
  maker: 'claude setup-token',
  login: 'claude auth login',
} as const;

/**
 * The Claude Code this release was tested with: the Agent SDK's own platform package at the SDK's version (`CLAUDE_SDK_VERSION`), whose
 * `claude` answers `CLAUDE_PIN` (the SDK's `claudeCodeVersion`). Both move with the SDK's exact pin, held equal to its `package.json`
 * by `test/harness-needs.test.ts`.
 */
export const CLAUDE_SDK_VERSION = '0.3.358';
export const CLAUDE_PIN = '2.1.358';

/**
 * Claude Code's needs: the SDK's platform package for this machine (`@anthropic-ai/claude-agent-sdk-<platform>-<arch>`, the package the
 * SDK resolves its bundled binary by) at `CLAUDE_SDK_VERSION`, installed by npm under the tools folder and its `claude` linked into the
 * folder's `bin/`; signed in by its own login, which the engine drives from a page (`account`), or by a long-lived token
 * (`CLAUDE_SIGN_IN`) typed by the person on the server, since it asks for what a task cannot read.
 */
function claudeNeeds() {
  const home = `"$NEMIA_TOOLS/harnesses/claude/${CLAUDE_PIN}"`;
  const pkg = `@anthropic-ai/claude-agent-sdk-$p`;
  return {
    program: 'claude',
    title: 'Claude Code',
    pin: CLAUDE_PIN,
    version: 'claude --version',
    check: 'command -v claude >/dev/null',
    install: `p=$(node -p 'process.platform+"-"+process.arch') && mkdir -p ${home} "$NEMIA_TOOLS/bin" && npm install --no-save --no-package-lock --no-audit --no-fund --prefix ${home} "${pkg}@${CLAUDE_SDK_VERSION}" && ln -sfn ${home}/node_modules/${pkg}/claude "$NEMIA_TOOLS/bin/claude"`,
    remove: `rm -f "$NEMIA_TOOLS/bin/claude" && rm -rf "$NEMIA_TOOLS/harnesses/claude"`,
    signIn: {
      check: 'claude auth status >/dev/null',
      fixes: [
        {
          command: CLAUDE_SIGN_IN.login,
          message: 'sign in with your Claude subscription (Pro or Max, not an API key) from this page',
          account: true,
        },
        {
          command: CLAUDE_SIGN_IN.maker,
          message: 'make a long-lived token where no browser can sign in, then keep it on the server',
          typed: true,
        },
      ],
    },
    turnModel: 'haiku',
  } satisfies HarnessNeeds;
}

/**
 * The permission modes Claude Code takes. Harness vocabulary, so it lives beside the runner that
 * speaks it and never in `domain.ts`.
 *
 * Claude Code's `--permission-mode` refuses any other word while it parses its arguments, and takes
 * `default`, which its help does not list. `file()` asks before a task is journalled: refused at
 * spawn instead, a bad mode would fail the whole tick, on every pass.
 */
export const CLAUDE_PERMISSION_MODES: readonly string[] = [
  'acceptEdits',
  'auto',
  'bypassPermissions',
  'default',
  'dontAsk',
  'manual',
  'plan',
];

/**
 * How wide each of Claude Code's permission modes is, for a session nobody answers, wider higher and equal as wide: `plan` changes
 * nothing; `default`, `manual` and `dontAsk` run what the rules allow and deny the rest, since a job denies whatever they would ask;
 * `acceptEdits` writes in its directory unasked; `auto` lets a classifier allow what it judges safe; `bypassPermissions` asks about
 * nothing. Every word of `CLAUDE_PERMISSION_MODES` has one (`test/fence-reach.test.ts`).
 */
const CLAUDE_MODE_RANK = {
  plan: 0,
  dontAsk: 1,
  default: 1,
  manual: 1,
  acceptEdits: 2,
  auto: 3,
  bypassPermissions: 4,
} satisfies Readonly<Record<string, number>>;

/**
 * The permission modes a job runs what its allow rules reach in, and refuses every other call in rather than stopping to ask: every mode
 * from the narrowest that runs anything up to the widest that still decides by rule alone — the one that writes in its directory
 * unasked — since a job denies whatever a mode would ask. Under one of them a tool a session is given that neither a rule names nor the
 * mode itself grants (`CLAUDE_UNFENCED`, `CLAUDE_GRANTED`) can never be called. Above them a classifier (`auto`) or the mode itself
 * (`bypassPermissions`) allows what no rule names, which no list can model; `plan` refuses by its own kind, and what it does with a tool
 * that neither reads nor writes is unmeasured, so neither is here.
 */
const CLAUDE_REFUSING_MODES: readonly string[] = ['default', 'dontAsk', 'manual', 'acceptEdits'];

/**
 * The tools a session calls inside its own directory with no allow rule naming them, in every permission mode: the three that only read,
 * and the load of a skill. Every other tool is refused under a mode of `CLAUDE_REFUSING_MODES` until a rule allows it or the mode grants
 * it (`CLAUDE_GRANTED`) — `Bash` among them, whose built-in read-only commands run with no rule without making the tool itself unruled.
 */
const CLAUDE_UNFENCED: readonly string[] = ['Read', 'Grep', 'Glob', 'Skill'];

/**
 * The tools a mode grants with no allow rule naming them, beyond `CLAUDE_UNFENCED`, by the mode that grants them; a mode that grants
 * none is absent. `acceptEdits` approves a write in the session's directory itself, so the Edit tool's family needs no rule there — and
 * nothing else does: a command it would ask about is still denied a job.
 */
const CLAUDE_GRANTED: Readonly<Record<string, readonly string[]>> = {
  acceptEdits: ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'],
};

/** The permission mode a Claude Code session runs in when its task names none: `--permission-mode` is always given. */
export const CLAUDE_DEFAULT_MODE = 'auto';

/** The permission mode a session held to its directory runs in: what its rules allow, and nothing it would ask about. */
const CLAUDE_HELD_MODE = 'dontAsk';

/**
 * The permission modes a session runs in without stopping to ask a person, the held mode first: every other mode can stop on a
 * prompt, which a session nobody watches leaves waiting for someone to answer it.
 */
const CLAUDE_UNASKING_MODES: readonly string[] = [CLAUDE_HELD_MODE, 'bypassPermissions'];

/**
 * The efforts Claude Code takes. Refused here rather than left to the CLI, because the CLI does not
 * refuse one: it prints a warning for an unknown `--effort` and runs at its default effort — a knob
 * that silently does nothing.
 */
export const CLAUDE_EFFORTS: readonly string[] = ['low', 'medium', 'high', 'xhigh', 'max'];

/**
 * The context windows Claude Code takes, in tokens: `--autocompact`'s range, both ends included. The CLI refuses any other
 * value while it parses its arguments ("It must be 'auto', or between 100k and 1M"), so a spawn given one would fail on every
 * pass; `file()` asks first. 100000 and 1000000 are taken, 99999 and 1000001 refused. A value is handed over as its digits, never
 * `200k` — and never below 1000, which the CLI reads as thousands (`200` is 200k).
 */
export const CLAUDE_CONTEXT_TOKENS: { least: number; most: number } = { least: 100_000, most: 1_000_000 };

/**
 * Flags handed to Claude Code as they are, by a caller that knows them (`config.claude`): `{ appendSystemPromptFile: 'a.md',
 * pluginDir: ['p'] }` is `--append-system-prompt-file a.md --plugin-dir p`. A key is the flag in camelCase; `true` is the
 * flag alone, a string or a number the flag and its value, and a list the flag once per entry. The four named are the ones
 * agent-orchestrator gives; any other the CLI has is taken, and one it does not have ends the session at its start, exit 1,
 * with the CLI's words on its stderr, which the attempt's logs keep. What the runtime gives itself is refused
 * (`CLAUDE_OWNED_FLAGS`).
 */
export type ClaudeFlags = {
  /** A file whose text is appended to Claude Code's own system prompt, which is kept. */
  appendSystemPromptFile?: string;
  /** A file whose text replaces Claude Code's system prompt. */
  systemPromptFile?: string;
  /** Directories each loaded as a plugin for the session alone: its skills are named `<plugin>:<skill>`. */
  pluginDir?: string[];
  /** Settings for the session alone, as a file or as JSON: `{"outputStyle":"<plugin>:<style>"}`. */
  settings?: string;
  /**
   * Bridge the session to claude.ai, where anyone signed in to the account can drive it — type into it, answer its prompts, stop
   * it — from a browser or a phone. Never a default, for that reason. Opened on the SDK's control request at the session's first
   * message (`session-bridge.ts`), never as a flag: a job's bridge ends with the job, a long-lived session's outlives its holder and
   * is re-attached by the next. A journal an older runtime wrote may carry it as a harness argument of its own, which `upgrade` moves
   * here (`FORMER_ARGS`). Taken on any `'claude'` task, and refused on a `HarnessSpec`; a harness brought as a `RunnerOps` is handed
   * it on the spawn, and asked only its own `refuses`.
   */
  remoteControl?: true | string;
  /**
   * Claude Code's experimental Code Mode: the session gets the `REPL` tool, with which the agent writes one JavaScript program that makes
   * many tool calls, each passing the fence a direct call passes. Never a flag: it is `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` in the `env` of
   * the session's settings (`attachedOptions`), the one place headless Claude Code takes it. A session that asked and that Claude Code
   * refuses (its `code-mode-opt-in` notice) is ended (`codeModeStartOf`).
   */
  codeMode?: true;
  /**
   * Variables of Claude Code's environment, passed as they are: laid in the `env` of the session's settings (`attachedOptions`), the one
   * place headless Claude Code reads them all. No flag. What the runtime sets itself is refused (`CLAUDE_ENV_KNOBS`).
   */
  env?: Readonly<Record<string, string>>;
  /**
   * Whether the session exports Claude Code's tracing beta beside its metrics and events, where the process names a collector: absent
   * or `true` as the runtime does by default, `false` leaves the beta and the span exporter off, so its cost and token figures stay.
   * No flag (`claudeTelemetryEnv`).
   */
  tracing?: boolean;
  [flag: string]: string | number | boolean | Readonly<Record<string, string>> | string[] | undefined;
};

/**
 * The flags the runtime gives Claude Code itself, or that change how it reads the session, in `config.claude`'s camelCase:
 * a task that gave one there would have it twice, or the session printing what no reader of it expects. Each is given its
 * own way — `model`, `permissionMode`, `tools`, `budgetUsd` and the rest are harness arguments of their own. The argv of
 * every Claude Code spawn is held to this list (`test/claude-code.test.ts`), so a flag the runtime starts giving is added.
 * `settingSources` is given to every session, which reads its checkout's shared settings and neither the operator's nor the
 * checkout's local file (`attachedOptions`). `print`, `p` and the stream flags stay refused: a session the runtime runs on the
 * Agent SDK prints its own stream, and a task that named one would ask for another.
 * Exported only for the tests that import it.
 */
export const CLAUDE_OWNED_FLAGS: readonly string[] = [
  'print',
  'p',
  'name',
  'inputFormat',
  'outputFormat',
  'verbose',
  'includePartialMessages',
  'resume',
  'continue',
  'sessionId',
  'forkSession',
  'permissionPrompts',
  'permissionMode',
  'dangerouslySkipPermissions',
  'allowDangerouslySkipPermissions',
  'model',
  'effort',
  'tools',
  'disallowedTools',
  'allowedTools',
  'mcpConfig',
  'strictMcpConfig',
  'noChrome',
  'chrome',
  'autocompact',
  'jsonSchema',
  'worktree',
  'maxBudgetUsd',
  'settingSources',
  'addDir',
  'systemPrompt',
  'appendSystemPrompt',
];

/**
 * The flags that would widen a session's fence or load what it runs, which are not passed through (`passRefusal`): settings and
 * subagents, which carry permissions and hooks, plugins, another place to run the session, and the modes that drop what the checkout's
 * settings hold. Measured from `claude --help` on 2.1.358, the same as 2.1.354's (`--allow-account-switch`, new in 2.1.353, lets
 * a resumed session continue under another sign-in and widens no fence); a flag a later Claude Code adds that does this is added here
 * at the SDK's bump. A settings object and a plugin are the checkout's own files (`.claude/settings.json`), which every session of it
 * reads.
 */
const CLAUDE_FENCED_FLAGS: readonly string[] = [
  'settings',
  'pluginDir',
  'pluginUrl',
  'agents',
  'agent',
  'bare',
  'restricted',
  'safeMode',
  'file',
  'bg',
  'background',
  'cloud',
  'environment',
  'teleport',
  'fromPr',
  'tmux',
  'desktop',
  'debugFile',
  'remoteControl',
  'remoteControlSessionNamePrefix',
];

/** The variable that switches Claude Code's experimental Code Mode on: headless Claude Code takes it only in the `env` of its settings. */
export const CODE_MODE_VARIABLE = 'CLAUDE_CODE_EXPERIMENTAL_CODE_MODE';

/**
 * The variables the runtime sets on a Claude Code session and refuses to pass: its job's, Code Mode's, its sign-in token, and its
 * telemetry by name and by family (`OTEL_`). The session's token and memory variables are the layer above's, which refuses them itself.
 */
export const CLAUDE_ENV_KNOBS = {
  owned: [...Object.keys(CLAUDE_JOB_ENV), CODE_MODE_VARIABLE, CLAUDE_SIGN_IN.variable, ...TELEMETRY_VARIABLES],
  ownedPrefixes: TELEMETRY_PREFIXES,
  fixes: [
    { names: [CODE_MODE_VARIABLE], fix: "Write `codeMode: true` in the agent's file, and delete the line" },
    {
      names: TELEMETRY_VARIABLES,
      prefixes: TELEMETRY_PREFIXES,
      fix: "Telemetry is the runtime's: write `tracing: false` in the agent's file to drop the tracing beta, and delete the line",
    },
  ],
};

/**
 * A camelCase key as Claude Code's flag: `appendSystemPromptFile` is `--append-system-prompt-file`.
 * @param key The flag's key in `config.claude`, in camelCase.
 */
export const claudeFlagName = (key: string) => `--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/**
 * What a Claude Code session is denied: the task's `disallowedTools`, and an edit anywhere under each read-only mount, `Edit(//<path>/**)`.
 * A mount (`additionalDirectories`, `--add-dir`) grants writes as well as reads where the mode lets a session write, and a deny beats every
 * allow and every mode: it holds the folder read-only under `dontAsk`, `acceptEdits`, `auto` and `bypassPermissions`, a Bash redirection
 * into it included (measured on Claude Code 2.1.288).
 * @param config The task's spawn config, read for its disallowed tools and its mounts; absent, none.
 */
export const claudeDenies = (config: SpawnRequest['config']) => [
  ...(config?.disallowedTools ?? []),
  ...harnessMounts(config?.mounts)
    .filter((m) => m.readOnly && m.ruled !== true)
    .map((m) => `Edit(/${m.path}/**)`),
];

/**
 * What a Claude Code session may do without asking: the task's `allowedTools`, and an edit anywhere under each writable mount,
 * `Edit(//<path>/**)`, but a mount the task's own rules rule (`ruled`), which is given no rule of the runtime's. `dontAsk` refuses a write
 * under an added folder that no allow names, `Edit(**)` included, since it resolves against the session's cwd; the allow lets the Edit tool
 * and a Bash redirection write there. `auto` writes there without it (measured on Claude Code 2.1.288).
 * @param config The task's spawn config, read for its allowed tools and its mounts; absent, none.
 */
export const claudeAllows = (config: SpawnRequest['config']) => [
  ...(config?.allowedTools ?? []),
  ...harnessMounts(config?.mounts)
    .filter((m) => !m.readOnly && m.ruled !== true)
    .map((m) => `Edit(/${m.path}/**)`),
];

/**
 * A character a permission rule cannot carry in a path, `Read(//<path>/**)` or `Edit(//<path>/**)`: a glob's `*`, `?` or `[` widens the
 * rule to a sibling, and `]` with it; a backslash escapes the character after it, so the rule misses its own folder and names the one
 * without it; a parenthesis is refused by the runtime's own grammar of a rule (`fileableRule`, `harness/reach.ts`), though Claude Code
 * reads one; and a whitespace other than a space is not measured. Measured on Claude Code 2.1.291, `claude -p` in `dontAsk` given
 * `--allowedTools 'Edit(**),Read(//<dir>/**)'` as one argument: a space, a comma and braces are carried inside the parentheses, in an
 * allow and in a deny alike, so a folder named with them is read and its sibling is not; a folder named with `*`, `?` or `[ab]` let a
 * sibling the glob matches be read, and one named with a backslash before a letter let the sibling without the backslash be read, and
 * not itself. An escape is read: a rule naming `\*` let the folder named with the `*` be read, and not its sibling.
 */
const CLAUDE_UNRULED = /[()*?[\]\\]|[^\S ]/;

/**
 * Why a task's mount cannot be held by Claude Code — or `undefined`: its path has a character the permission rule that denies an
 * edit there (`claudeDenies`), or allows one (`claudeAllows`), cannot carry (`CLAUDE_UNRULED`). A mount that is the backend's alone
 * is given no rule, so any path of one is taken.
 */
const claudeMountRefusal = (task: Omit<SpawnRequest, 'name'>) => {
  const mount = harnessMounts(task.config?.mounts).find((m) => CLAUDE_UNRULED.test(m.path));
  if (!mount) return undefined;
  const how = mount.readOnly
    ? 'read-only, and Claude Code holds a folder read-only'
    : 'writable, and Claude Code lets a session write a folder beside its own';
  return `\`mounts\` gives the session ${JSON.stringify(mount.path)} ${how} by a permission rule, which cannot name a path with a parenthesis, a glob's character (*, ? or a bracket), a backslash, or a whitespace other than a space. Mount a folder whose path has none of them, or leave the mount off.`;
};

/**
 * Why a task's admission cannot be merged into its Claude Code settings — or `undefined`: settings given as a file, which the runtime
 * does not rewrite, or JSON that is no object.
 */
const claudeAdmissionRefusal = (task: Omit<SpawnRequest, 'name'>) => {
  const settings = task.config?.claude?.settings;
  if (task.config?.callAdmission === undefined || settings === undefined) return undefined;
  if (settingsObject(settings) !== undefined) return undefined;
  return `\`claude.settings\` is given as ${JSON.stringify(settings)}, and admission is merged into the session's settings as a hook: the runtime rewrites no file. Give the settings as a JSON object, like {"env":{"CI":"1"}}, or leave admission off.`;
};

/**
 * Settings given as JSON, as an object; undefined for a file's path or JSON that is no object.
 * @param settings The task's `claude.settings`, as JSON or a file's path.
 */
export const settingsObject = (settings: string) => {
  try {
    const read: unknown = JSON.parse(settings);
    return isJsonObject(read) ? read : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Whether `value`, read from JSON, is an object with keys: no array, no null.
 * @param value What was read.
 */
export const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether a task asks for its session bridged to claude.ai (`config.claude.remoteControl`): opened on the SDK's control request at the
 * session's first message, a job's and a long-lived session's alike (`session-bridge.ts`), and never spelt as a flag.
 * @param task The task, read for its `config.claude.remoteControl`.
 */
export const bridgeAsked = (task: { config?: { claude?: ClaudeFlags } }) => task.config?.claude?.remoteControl !== undefined;

/** The tool a session in Code Mode runs its programs with. */
export const CODE_MODE_TOOL = 'REPL';

/**
 * Whether a task asks for Code Mode (`config.claude.codeMode`).
 * @param task The task, read for its `config.claude.codeMode`.
 */
export const codeModeAsked = (task: { config?: { claude?: ClaudeFlags } }) => task.config?.claude?.codeMode === true;

/**
 * Whether a session started in Code Mode as its task asked, read off what Claude Code says before its `init`: refused where it asked and
 * Claude Code said a refusal (a `system`/`notification` with the key `code-mode-opt-in` and a `code_mode_refusal` reason, then the ordinary
 * tools), never run on without it; going on without it where Claude Code said so with no reason, as it does of a continued session that
 * was started without Code Mode. Measured on 2.1.333: a session in Code Mode lists no `REPL` on its `init`, so the tools are no sign of
 * it. Proved by `contracts/code-mode.contract.ts`.
 * @param asked Whether the task asked for Code Mode.
 * @param said What Claude Code said of why it started without it, or undefined where it said nothing.
 */
export const codeModeStartOf: CodeModeStartOf = (asked, said) => {
  if (!asked) return { kind: 'unasked' };
  if (said === undefined) return { kind: 'on' };
  return said.reason === undefined ? { kind: 'without', text: said.text } : { kind: 'refused', reason: said.reason, text: said.text };
};

/**
 * What a session that asked for Code Mode and goes on without it says: Claude Code kept the continued session out of it, in its own words.
 * @param text What Claude Code said.
 */
export const codeModeWithout = (text: string) =>
  `\`claude.codeMode\` asked for Code Mode, and this continued session runs without it: ${text}`;

/**
 * Why a session that asked for Code Mode was ended: Claude Code refused it, in its own words.
 * @param reason Claude Code's word for the refusal (`code_mode_refusal`).
 * @param text What Claude Code said.
 */
export const codeModeRefusal = (reason: string, text: string) =>
  `\`claude.codeMode\` asked for Code Mode, and Claude Code refused it (${reason}): ${text} Move to a Claude Code, a model and an account that take Code Mode (2.1.333 or later), or take \`codeMode\` off.`;

/**
 * Why Code Mode cannot be asked together with what the task also gives — or `undefined`: Remote Control and settings as a file path
 * (the variable goes in the settings' `env`, which the runtime rewrites in no file), and a deny of `REPL`, which keeps Code Mode off.
 */
const codeModeConflict = (task: Omit<SpawnRequest, 'name'>) => {
  if (!codeModeAsked(task)) return undefined;
  const settings = task.config?.claude?.settings;
  if (task.config?.claude?.remoteControl !== undefined) {
    return '`claude.codeMode` and `claude.remoteControl` are both given, and Claude Code cannot use Remote Control in Code Mode. Give one of the two.';
  }
  if (settings !== undefined && settingsObject(settings) === undefined) {
    return `\`claude.codeMode\` is given with \`claude.settings\` as ${JSON.stringify(settings)}, and Code Mode is switched on in the session's settings object: the runtime rewrites no file. Give the settings as a JSON object, like {"env":{"CI":"1"}}, or take \`codeMode\` off.`;
  }
  const denied = (task.config?.disallowedTools ?? []).find((rule) => /^REPL(\(.*\))?$/.test(rule));
  if (denied !== undefined) {
    return `\`claude.codeMode\` is given, and \`disallowedTools\` denies \`${denied}\`, which keeps Code Mode off. Take the deny of REPL out, or take \`codeMode\` off.`;
  }
  return undefined;
};

/**
 * Why a task's `claude.env` or `claude.tracing` cannot be handed on — or `undefined`: a variable the runtime sets itself, an `env`
 * that is no map of strings, a `tracing` that is no boolean, and an `env` beside settings given as a file, which the runtime does not
 * rewrite.
 */
const claudePassRefusal = (task: Omit<SpawnRequest, 'name'>) => {
  const { env, tracing, settings } = task.config?.claude ?? {};
  if (tracing !== undefined && typeof tracing !== 'boolean')
    return `\`claude.tracing: ${JSON.stringify(tracing)}\` is no boolean. Give \`true\` or \`false\`, or leave it out.`;
  if (env === undefined) return undefined;
  if (!isJsonObject(env) || Object.values(env).some((v) => typeof v !== 'string'))
    return `\`claude.env: ${JSON.stringify(env)}\` is no map of variables to text. Give each variable's value as a string, like { SOME_SWITCH: '1' }, or leave it out.`;
  for (const name of Object.keys(env)) {
    const refused = passRefusal({ env: CLAUDE_ENV_KNOBS, flags: { owned: CLAUDE_OWNED_FLAGS, fenced: CLAUDE_FENCED_FLAGS } }, 'env', name);
    if (refused !== undefined) return `claude.env: ${refused.message}`;
  }
  if (settings !== undefined && settingsObject(settings) === undefined)
    return `\`claude.env\` is given with \`claude.settings\` as ${JSON.stringify(settings)}, and the variables go in the session's settings object: the runtime rewrites no file. Give the settings as a JSON object, like {"env":{"CI":"1"}}, or leave \`env\` out.`;
  return undefined;
};

/**
 * What Claude Code cannot be asked for, Codex's own arguments, a mount whose rule it cannot write and admission beside settings it
 * cannot merge among it, as a sentence that says what to write instead.
 * @param task The task as filed, its name left out.
 */
export const claudeRefuses = (task: Omit<SpawnRequest, 'name'>) => {
  const { permissionMode, effort } = task.config ?? {};
  const owned = Object.keys(task.config?.claude ?? {}).find((key) => CLAUDE_OWNED_FLAGS.includes(key));
  if (task.config?.codex !== undefined) {
    return `\`codex: ${JSON.stringify(task.config.codex)}\` gives Codex arguments of its own, and Claude Code is not Codex. Leave \`codex\` off a Claude Code task.`;
  }
  if (owned) {
    return `\`claude.${owned}\` is a flag the runtime gives Claude Code itself (\`${claudeFlagName(owned)}\`), and the session would have it twice. Give it as the harness argument of its own where there is one — \`model\`, \`permissionMode\`, \`tools\`, \`budgetUsd\` and the rest — or leave it out.`;
  }
  if (permissionMode !== undefined && !CLAUDE_PERMISSION_MODES.includes(permissionMode)) {
    return `\`permissionMode: ${permissionMode}\` is not a mode Claude Code has. Its modes are: ${CLAUDE_PERMISSION_MODES.join(', ')}.`;
  }
  if (effort !== undefined && !CLAUDE_EFFORTS.includes(effort)) {
    return `\`effort: ${effort}\` is not an effort Claude Code has. Its efforts are: ${CLAUDE_EFFORTS.join(', ')}.`;
  }
  return claudeMountRefusal(task) ?? claudeAdmissionRefusal(task) ?? codeModeConflict(task) ?? claudePassRefusal(task);
};

/**
 * A worktree name for this attempt. Derived from the session name when the task did not pick one,
 * so it is stable, greppable, and — the point — never absent.
 * @param r The spawn request, read for its `config.worktree` and its session name.
 */
export const worktreeName = (r: SpawnRequest) =>
  typeof r.config?.worktree === 'string' ? r.config.worktree : r.name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The folders Claude Code reads as its own configuration inside a folder it is given by `--add-dir`: `.claude`, whose `skills` it lists
 * in the session (its `CLAUDE.md` is not read). Taken whole, since what it does with the folder's other subfolders is unmeasured.
 */
export const CLAUDE_CONFIG_FOLDERS: readonly [string, ...string[]] = ['.claude'];

/** Where Claude Code's plugin marketplaces keep their file, from a repository's root: the folder and the file in it. */
export const CLAUDE_MARKETPLACE_FILE = ['.claude-plugin', 'marketplace.json'] as const;

/**
 * What Claude Code reads of a folder added beside a session's own (`--add-dir`): the skills of its `.claude/skills`, listed with no more
 * asked; and its memory files (CLAUDE.md), loaded only where `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD` is set, which loads every
 * added folder's, each one skipped by a glob of the `claudeMdExcludes` setting (code.claude.com/docs/en/memory).
 */
export const CLAUDE_ADDED_FOLDER_READS = {
  skills: ['.claude', 'skills'],
  memory: 'CLAUDE.md',
  memoryEnv: 'CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD',
  memoryExcludes: 'claudeMdExcludes',
} as const;

/** Claude Code's fence, run as a job or a background session alike. */
const claudeReach = () =>
  ({
    by: 'mode',
    rank: CLAUDE_MODE_RANK,
    given: CLAUDE_DEFAULT_MODE,
    writes: CLAUDE_MODE_RANK.acceptEdits,
    held: CLAUDE_HELD_MODE,
    unasking: CLAUDE_UNASKING_MODES,
    autoMode: 'auto',
    refusing: CLAUDE_REFUSING_MODES,
    unfenced: CLAUDE_UNFENCED,
    granted: CLAUDE_GRANTED,
  }) satisfies FenceReach;

/**
 * Claude Code's permission modes, most guarded first, each with what it means to a person and its rank: `plan` changes nothing,
 * `dontAsk` runs what its rules allow and denies the rest without asking, `default` asks before most actions, then the three that act
 * unasked, wider each. `manual` is the CLI's other name for `default` ("The CLI accepts `manual` as an alias for `default`", Claude
 * Code's permission modes page), so it says the same and shares its rank. Ties in `CLAUDE_MODE_RANK` between different modes are
 * ordered by how little each leaves to a person's answer.
 */
const CLAUDE_MODE_MEANINGS = [
  { word: 'plan', meaning: 'Plans, and changes nothing', rank: 1 },
  { word: 'dontAsk', meaning: 'Acts without asking first', rank: 2 },
  { word: 'default', meaning: 'Asks before most actions', rank: 3 },
  { word: 'manual', meaning: 'Asks before most actions', rank: 3 },
  { word: 'acceptEdits', meaning: 'Edits files without asking', rank: 4 },
  { word: 'auto', meaning: 'A classifier approves safe actions', rank: 5 },
  { word: 'bypassPermissions', meaning: 'Skips every permission check', rank: 6 },
] satisfies readonly FenceWordMeaning[];

/**
 * Claude Code's skill listing: by default 1% of the context window (the SDK's Settings, skillListingBudgetFraction) and 1,536
 * characters of one skill's `description` and `when_to_use` together (skillListingMaxDescChars), as `sdk.d.ts` documents them.
 */
const CLAUDE_SKILL_LISTING = { budgetFraction: 0.01, descriptionChars: 1536 } as const;

/**
 * What a Claude Code session inherits of the engine's environment to sign in by and be found by: its long-lived token, the folders its
 * settings and sign-ins are in, the program to run, the switches that choose a cloud provider before any other sign-in, and every
 * `ANTHROPIC_` variable, a key, a profile or an endpoint (https://code.claude.com/docs/en/authentication).
 */
export const CLAUDE_INHERITS: VariableNames = {
  names: [
    CLAUDE_SIGN_IN.variable,
    'CLAUDE_CONFIG_DIR',
    'CLAUDE_SECURESTORAGE_CONFIG_DIR',
    'AE_CLAUDE_EXECUTABLE',
    'CLAUDE_CODE_USE_BEDROCK',
    'CLAUDE_CODE_USE_VERTEX',
    'CLAUDE_CODE_USE_FOUNDRY',
  ],
  families: ['ANTHROPIC_'],
};

/**
 * What Claude Code declares, as the engine runs it (`'claude'`), a job and a long-lived session alike: every key of a task's config
 * but Codex's and a command's, a session kept open and a call held for a person (attached, in the holder), and every Engine verb that is
 * not a task's. Its job's `HarnessSpec` declares the same `can` (`claudeJobSpec`, held equal by `test/declaration.test.ts`).
 */
export const CLAUDE_DECLARATION: HarnessDeclaration = {
  can: [
    'contextTokens',
    'claudeFlags',
    'env',
    'serverSecrets',
    'readOnlyMount',
    'writableMount',
    'callAdmission',
    'harnessFolder',
    'enabledSkills',
    'pictures',
    'memoryLimit',
    'bridge',
    'keepsOpen',
    'holdsCalls',
    'interrupt',
    'answerAsk',
    'quota',
    'models',
    'mcp',
    'hold',
    'drain',
  ],
  ownKey: 'claude',
  knobs: {
    effort: CLAUDE_EFFORTS,
    fence: { key: 'permissionMode', words: CLAUDE_PERMISSION_MODES, lists: ['tools', 'allowedTools', 'disallowedTools'] },
    context: true,
    flags: { owned: CLAUDE_OWNED_FLAGS, fenced: CLAUDE_FENCED_FLAGS },
    env: CLAUDE_ENV_KNOBS,
  },
  contextTokens: CLAUDE_CONTEXT_TOKENS,
  skillListing: CLAUDE_SKILL_LISTING,
  reach: claudeReach,
  unruled: CLAUDE_UNRULED,
  asks: {
    remoteControl: { claude: { remoteControl: true } },
    env: (env) => ({ claude: { env } }),
    tracingOff: { claude: { tracing: false } },
  },
  runsBrief: true,
  recordsDenials: true,
  rules: CLAUDE_RULES,
  needs: claudeNeeds(),
  inherits: CLAUDE_INHERITS,
  note: 'Claude Code, on the Agent SDK',
  guarded: CLAUDE_MODE_MEANINGS,
};
