/**
 * A factory's harness settings: the settings of a harness a factory names once, given to every session of its runs' steps on that harness
 * on top of the repository's own (its arguments' `settings`, which the runtime hands the Agent SDK as `Options.settings`). Keyed by
 * harness as the runtime keys its arguments; the default harness alone today (`SETTINGS_HARNESS`), the one whose settings the runtime
 * carries. The harness's own names stay the runtime's: this file says the default harness, never its name.
 *
 * A factory sets only the keys of a closed list (`SETTABLE`). Each changes what a session writes or says, but `autoMode`, which changes
 * what the harness's safety check reads as routine: lines of prose the check weighs, never a rule, so no rule that denies a call yields
 * to one. None changes a fence, a folder or a program a session may reach. The rest are refused, because the harness's settings keep
 * growing and many of their keys run a program or widen a fence: a list of what is allowed makes each new key a decision, where a list
 * of what is refused lets it through unjudged. A key that widens keeps its own field or fence (`OWNED_ELSEWHERE`), which the refusal
 * names. Pure.
 */
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { refuse } from '../step/step.ts';
import { isObject } from 'effect/Predicate';
import type { AutoModeLines } from '../../contracts/auto-mode-lines.contract.ts';

/** The harness a factory may name settings of: the default one, whose settings the runtime carries to its sessions. */
export const SETTINGS_HARNESS = DEFAULT_HARNESS;

/**
 * The settings a factory may set, each with the type of its value: `attribution` (the trailer of a session's commits and the line of its
 * pull requests: `false`, or `{ commit?, pr?, sessionUrl? }`), `includeGitInstructions` (whether its system prompt holds the harness's
 * git instructions), `language` (the language it answers in) and `autoMode` (the lines auto mode's safety check reads: `allow`, what is
 * routine here, and `environment`, what it works in, each a list).
 */
const TAKES = { attribution: 'attribution', autoMode: 'autoMode', includeGitInstructions: 'boolean', language: 'string' } as const;

/** The settings a factory may set, by name (`TAKES`). */
const SETTABLE = Object.keys(TAKES) as readonly FactorySetting[];

type FactorySetting = keyof typeof TAKES;

/** How a session marks the commits and pull requests it writes: `false` for not at all, or each mark, an empty one for none. */
type Attribution = boolean | { commit?: string; pr?: string; sessionUrl?: boolean };

/** The lists of lines a factory may write for auto mode's safety check. */
const AUTO_MODE_LISTS = ['allow', 'environment'] as const;

/** The lines a factory writes for auto mode's safety check, by list (`AUTO_MODE_LISTS`). */
type AutoMode = Partial<Record<(typeof AUTO_MODE_LISTS)[number], readonly string[]>>;

/** The line that keeps the harness's own rules in a list, which the harness otherwise replaces by the list. */
const DEFAULTS = '$defaults';

/** The settings a factory names of its harness (`SETTABLE`). */
type FactorySettings = { attribution?: Attribution; autoMode?: AutoMode; includeGitInstructions?: boolean; language?: string };

/** A factory's harness settings, by harness (`HarnessSettings`): the default harness's alone, once judged. */
export type HarnessSettings = Readonly<Record<string, FactorySettings>>;

/** A factory's harness settings as its file holds them, unjudged: the file reads whatever a person wrote, and a start judges it. */
export type SettingsAsRead = Readonly<Record<string, unknown>>;

const SERVERS = "an agent's mcp: line and nemia apply -f server.yaml -n <factory>";
const RUNS = 'a program it runs';
const OWN_SETTINGS = "the repository's own settings file";

/** Where a setting a factory may not set is owned instead, for the refusal to name. */
const OWNED_ELSEWHERE: Readonly<Record<string, string>> = {
  permissions: "a step's fence, its allowed and denied tools",
  hooks: OWN_SETTINGS,
  disableAllHooks: OWN_SETTINGS,
  enableAllProjectMcpServers: SERVERS,
  enabledMcpjsonServers: SERVERS,
  disabledMcpjsonServers: SERVERS,
  sandbox: "a step's harness and its fence",
  env: "the step's environment, which the run files",
  apiKeyHelper: RUNS,
  awsCredentialExport: RUNS,
  otelHeadersHelper: RUNS,
  processWrapper: RUNS,
  statusLine: RUNS,
  fileSuggestion: RUNS,
  model: "a step's model: line",
  outputStyle: "a step's agent, which renders it",
  autoMemoryEnabled: 'the runtime, which turns it off for every session',
};

/** Why `value` is no `attribution`: neither a boolean nor an object of `commit`, `pr` (strings) and `sessionUrl` (a boolean). */
function attributionRefusal(value: unknown) {
  if (typeof value === 'boolean') return undefined;
  if (!isObject(value)) return 'is a boolean or { "commit": <text>, "pr": <text>, "sessionUrl": <boolean> }';
  for (const [key, mark] of Object.entries(value)) {
    const wants = key === 'sessionUrl' ? 'boolean' : key === 'commit' || key === 'pr' ? 'string' : undefined;
    if (wants === undefined) return `holds ${key}, where it takes commit, pr and sessionUrl alone`;
    if (typeof mark !== wants) return `holds ${key} ${JSON.stringify(mark)}, where it takes a ${wants}`;
  }
  return undefined;
}

/** Why `value` is no list of lines for auto mode's safety check: each a line of text, one at least besides `$defaults`. */
function linesRefusal(list: string, value: unknown) {
  if (!Array.isArray(value)) return `holds ${list} ${JSON.stringify(value)}, where it takes a list of lines`;
  if (!value.every((line) => typeof line === 'string' && line.trim() !== '')) return `holds a line of ${list} that is no text`;
  return value.some((line) => line !== DEFAULTS) ? undefined : `holds no line in ${list} besides ${DEFAULTS}, which is kept without it`;
}

/** Why `value` is no `autoMode`: not an object of `allow` and `environment` alone, one at least, each a list of lines. */
function autoModeRefusal(value: unknown) {
  if (!isObject(value) || Array.isArray(value)) return 'is { "allow": [<line>], "environment": [<line>] }, either or both';
  const other = Object.keys(value).find((key) => !AUTO_MODE_LISTS.some((list) => list === key));
  if (other !== undefined) return `holds ${other}, where it takes ${AUTO_MODE_LISTS.join(' and ')} alone`;
  const given = Object.entries(value);
  if (!given.length) return `holds nothing, where it takes ${AUTO_MODE_LISTS.join(', ')} or both`;
  return given.map(([list, lines]) => linesRefusal(list, lines)).find((why) => why !== undefined);
}

/** Why `value` is not what the allowed setting `key` takes, or undefined. */
function valueRefusal(key: FactorySetting, value: unknown) {
  const takes = TAKES[key];
  if (takes === 'attribution') return attributionRefusal(value);
  if (takes === 'autoMode') return autoModeRefusal(value);
  return typeof value === takes ? undefined : `is a ${takes}`;
}

const isAllowed = (key: string): key is FactorySetting => (SETTABLE as readonly string[]).includes(key);

/**
 * Why `settings`, a factory's `harnessSettings` as it was written, cannot be given to its runs: not an object; a harness other than the
 * default one; a key off `SETTABLE`, naming where a widening one is owned; a value of the wrong type. Each names the fix, by
 * `nemia edit factories/<factory>`. Undefined: none, or every key allowed.
 * @param settings The factory's harness settings as written, or undefined where it names none.
 * @param factory The factory's name, as a refusal names it.
 */
export function harnessSettingsRefusal(settings: unknown, factory: string) {
  if (settings === undefined) return undefined;
  if (!isObject(settings)) return `the harness settings of ${factory} are no object: write them with nemia edit factories/<factory>`;
  for (const [harness, keys] of Object.entries(settings)) {
    if (harness !== SETTINGS_HARNESS)
      return `the harness settings of ${factory} name ${harness}, where only ${SETTINGS_HARNESS} takes settings from a factory: remove ${harness} from its file`;
    if (!isObject(keys)) return `the ${harness} settings of ${factory} are no object: write them with nemia edit factories/<factory>`;
    const refused = Object.entries(keys)
      .map(([key, value]) => keyRefusal(key, value, factory))
      .find((why) => why !== undefined);
    if (refused) return refused;
  }
  return undefined;
}

/** Why the setting `key` of `factory` cannot be `value`: a key off the list, naming where it is owned, or a wrong value. */
function keyRefusal(key: string, value: unknown, factory: string) {
  const named = `${SETTINGS_HARNESS}.${key}`;
  const rm = `nemia edit factories/${factory}`;
  if (!isAllowed(key)) {
    const owner = OWNED_ELSEWHERE[key];
    const owned =
      owner === undefined ? '' : `, which ${owner === RUNS ? 'runs a program, which no factory setting may' : `is owned by ${owner}`}`;
    return `a factory does not set ${named}${owned}: it sets ${SETTABLE.join(', ')} alone. ${rm}`;
  }
  const wrong = valueRefusal(key, value);
  return wrong && `${named} of ${factory} ${wrong}: ${rm}`;
}

/**
 * Whether `settings` are what a factory may set (`harnessSettingsRefusal`).
 * @param settings The harness settings as written.
 */
export const isHarnessSettings = (settings: unknown): settings is HarnessSettings => harnessSettingsRefusal(settings, '') === undefined;

/**
 * The settings `settings` names, each `<harness>.<key>` with its value: what adopt's plan and a start say of them.
 * @param settings The settings as read, or undefined for none.
 */
export const settingsNamed = (settings: SettingsAsRead | undefined) =>
  Object.entries(settings ?? {}).flatMap(([harness, keys]) =>
    Object.entries(isObject(keys) ? keys : {}).map(([key, value]) => ({ name: `${harness}.${key}`, value })),
  );

/**
 * One list of a factory's auto mode lines as a session is given it: the harness's own rules kept, by `$defaults` put first where the
 * list leaves it out. Proved by its contract (`contracts/auto-mode-lines.contract.ts`).
 * @param lines The lines as the factory wrote them.
 */
export const autoModeLines: AutoModeLines = (lines) => (lines.includes(DEFAULTS) ? lines : [DEFAULTS, ...lines]);

/** The setting `key` of a factory as a session is given it: `value`, each list of `autoMode` keeping the harness's own rules. */
const givenAs = (key: FactorySetting, value: unknown) =>
  key === 'autoMode' && isObject(value)
    ? Object.fromEntries(Object.entries(value).map(([list, lines]) => [list, autoModeLines(lines as readonly string[])]))
    : value;

/** The settings `rendered` holds, its JSON read: none for none given, undefined where it is no JSON object (a settings file's path). */
function ownSettings(rendered: string | undefined) {
  if (rendered === undefined) return {};
  try {
    const read: unknown = JSON.parse(rendered);
    return isObject(read) && !Array.isArray(read) ? read : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The settings a step on the default harness is filed with (its arguments' `settings`, JSON): the allowed keys of the run's frozen
 * settings of that harness (`frozen`) with a valid value, a key a hand-edited record holds off the list never filed, and the step's own
 * rendered settings (`rendered`) laid over them, so what its agent says wins. `rendered` as it was where the run froze none. Throws a
 * `WorkflowError` where the run froze some and `rendered` is no JSON object: the factory's would be lost.
 * @param frozen The run's frozen settings of the default harness, as read.
 * @param rendered The step's own settings, as rendered JSON, or undefined where it has none.
 */
export function filedSettings(frozen: unknown, rendered: string | undefined) {
  const given = isObject(frozen)
    ? Object.fromEntries(
        Object.entries(frozen).flatMap(([key, value]) =>
          isAllowed(key) && valueRefusal(key, value) === undefined ? [[key, givenAs(key, value)]] : [],
        ),
      )
    : {};
  if (!Object.keys(given).length) return rendered;
  const own = ownSettings(rendered);
  if (own === undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'settings',
      message: `the step's own ${SETTINGS_HARNESS}.settings is no JSON object, so its factory's ${Object.keys(given).join(', ')} cannot be laid under it: write the step's settings inline as an object, or take the factory's out with nemia edit factories/<factory>`,
    });
  return JSON.stringify({ ...given, ...own });
}
