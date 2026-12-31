/**
 * What a harness declares it can do, once: one list of capability words (`can`) and the data it carries for the checks that read it —
 * its knobs, its context range, what its fence words reach, the config its neutral asks become. A new harness is its declaration and
 * its driver. Every check that used to name a harness reads a declaration here instead: whether a task asks of its harness something it
 * does not declare (`misplacedOf`), which harnesses take a capability, for the fix a refusal names (`takersOf`), and which harness an
 * Engine verb that is not a task's goes to (`verbHarnessOf`). Their laws are `contracts/capability.contract.ts`'s.
 *
 * Pure: it imports the harnesses' vocabulary files alone, so `agent-runtime/vocabulary` carries it (`test/vocabulary-door.test.ts`).
 */
import type { MisplacedOf, TakersOf, VerbHarnessOf } from '../../contracts/capability.contract.ts';
import type { PassKnobs } from '../../contracts/harness-pass.contract.ts';
import type { VariableNames } from '../../contracts/inherited-env.contract.ts';
import type { ClaudeRules } from './claude/rules.ts';
import { CLAUDE_DECLARATION, CLAUDE_SIGN_IN } from './claude/vocabulary.ts';
import { CODEX_DECLARATION } from './codex/vocabulary.ts';
import { COMMAND_DECLARATION } from './command/vocabulary.ts';
import type { Capability } from '../../contracts/capability.contract.ts';

export type { Capability, HarnessDeclared, VerbHarness } from '../../contracts/capability.contract.ts';

/** Every capability word, in the order `Capability` lists them: what a declaration's `can` is checked against where it is read whole. */
export const CAPABILITIES: readonly Capability[] = [
  'contextTokens',
  'claudeFlags',
  'codexArgs',
  'commandArgs',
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
];

/**
 * One harness's knobs, as a caller writing settings for it names them:
 * - `effort`: the words its effort takes;
 * - `fence`: the key its fence is named by (a mode's or a sandbox's), that key's words, and the tool lists the fence also takes, none
 *   where its fence is one word;
 * - `context`: whether it takes a context window;
 * - `flags`: the flags of its own handed to it as they are — any but those the runtime gives itself (`owned`) or that would widen its
 *   fence (`fenced`), or only those it reads (`only`);
 * - `env`: the variables the runtime sets on its sessions, by name (`owned`) and by family (`ownedPrefixes`), which are not passed through.
 */
export type HarnessKnobs = {
  readonly effort: readonly string[];
  readonly fence: { readonly key: 'permissionMode' | 'sandbox'; readonly words: readonly string[]; readonly lists: readonly string[] };
  readonly context: boolean;
  readonly flags: PassKnobs['flags'];
  readonly env: PassKnobs['env'];
};

/**
 * A harness's fence, as the words that set it: `by` is what fences a session, a permission mode or a sandbox; `rank` how wide each word
 * is, wider higher and equal as wide; `given` the word a task naming none runs in; `writes` the lowest rank that writes in the session's
 * directory unasked; `held` the word a session held to its directory runs in, where the harness has one; `unasking` the words a
 * background session runs in without stopping to ask a person, `held` first; `autoMode` the word of the mode its models'
 * `supportsAutoMode` speaks of, where it lists models and has one; `refusing` the words a session refuses in what no allow rule
 * reaches, rather than asking about it, so that a tool
 * the session is given and neither a rule nor the word itself grants can never be called; `unfenced` the tools it calls inside its own
 * directory with no rule naming them, whatever the word; and `granted` the tools one word alone runs with no rule, by that word, a word
 * granting none being absent. The last three are empty for a harness whose fence takes no allow rule.
 */
export type FenceReach = {
  by: 'mode' | 'sandbox';
  rank: Readonly<Record<string, number>>;
  given: string;
  writes: number;
  held?: string;
  unasking: readonly string[];
  autoMode?: string;
  refusing: readonly string[];
  unfenced: readonly string[];
  granted: Readonly<Record<string, readonly string[]>>;
};

/** The config a harness's own key carries for what was asked of it neutrally (`ownArgsOf`). */
export type OwnArgs = {
  readonly claude?: {
    readonly remoteControl?: true;
    readonly env?: Readonly<Record<string, string>>;
    readonly tracing?: false;
    readonly [flag: string]: string | number | boolean | Readonly<Record<string, string>> | readonly string[] | undefined;
  };
  readonly codex?: { readonly trustFrom: string };
  readonly env?: Readonly<Record<string, string>>;
};

/**
 * A fix of a harness's sign-in: its command, what it does in words, the pattern of a code its output shows a person (a device code), and
 * `typed` where a person types it on the server themselves, since it asks them for what a task cannot read (a code pasted back), and
 * `account` where the engine's own account sign-in fills it (`harnessSignIn`), from a page, with no command typed.
 */
export type HarnessSignInFix = {
  readonly command: string;
  readonly message: string;
  readonly code?: string;
  readonly typed?: true;
  readonly account?: true;
};

/**
 * What a harness needs on a machine before a session runs on it, as plain shell a layer above runs with `NEMIA_TOOLS` set to its tools
 * folder and that folder's `bin/` first on `PATH`:
 * - `program`: the name its program is run by, found first in the engine's `harnessBin` (`EngineOptions`), the tools folder's `bin/`;
 * - `title`: its name in words;
 * - `pin`: the version this release was tested with, which `install` puts in place;
 * - `version`: the command that prints the version found;
 * - `check`: whether its program is found;
 * - `install`: puts its program at `pin` into `$NEMIA_TOOLS/harnesses/<name>/<pin>/`, linked as `$NEMIA_TOOLS/bin/<program>`;
 * - `remove`: takes what `install` put away;
 * - `signIn`: the check whose exit 0 says it is signed in as the user that runs it, and the fixes that sign it in;
 * - `turnModel`: the smallest model a check's one tiny turn runs on, in the harness's own words, where it runs one under a spend cap;
 *   absent, it runs none.
 */
export type HarnessNeeds = {
  readonly program: string;
  readonly title: string;
  readonly pin: string;
  readonly version: string;
  readonly check: string;
  readonly install: string;
  readonly remove: string;
  readonly signIn: { readonly check: string; readonly fixes: readonly HarnessSignInFix[] };
  readonly turnModel?: string;
};

/**
 * What one harness declares. `can` is the whole list; the rest is the data a check reads beside it, each absent where the harness has
 * none:
 * - `ownKey`: the key of a task's config its own flags go under (`config.claude`, `config.codex`), carried whole;
 * - `knobs`: its knobs (`HarnessKnobs`), for a caller that writes settings for it;
 * - `contextTokens`: the windows it takes, where `can` lists `contextTokens`;
 * - `reach`: what its fence words reach (`FenceReach`);
 * - `unruled`: the characters its permission rules cannot carry in a path;
 * - `asks`: what each neutral ask becomes in its own config — a function of the repository for `trustRepository`, the config itself for
 *   `remoteControl`, the config itself for `tracingOff`, a function of the variables for `env` — an ask it has none for being dropped;
 * - `runsBrief`: it runs a task's brief as an agent session, as a command or a remote agent does not;
 * - `recordsDenials`: a job of it records the calls its fence denied;
 * - `rules`: how its permission rules are matched and the tool sets measured on it (`ClaudeRules`), for a caller that shows a reach;
 * - `needs`: what it needs on a machine, installed and signed in (`HarnessNeeds`): a harness a person activates, as a command or a
 *   remote agent, which need nothing of their own, is not;
 * - `inherits`: the variables of the engine's environment it signs in by and is found by, by name and by family, which its sessions are
 *   given beside the basics (`inheritedEnv`) and no other harness's are;
 * - `note`: what it is, in one line a person reads, where it runs a brief;
 * - `guarded`: each word of its fence once, most guarded first and never falling in `reach`'s rank, with what it means in one line a
 *   person reads and its rank among them (`FenceWordMeaning`), where it has a fence;
 * - `skillListing`: how its skill listing is budgeted: the share of the session's context window the listing of skill names and
 *   descriptions may fill (`budgetFraction`) before descriptions are cut, and the cap on one skill's description (`descriptionChars`).
 */
export type HarnessDeclaration = {
  readonly can: readonly Capability[];
  readonly ownKey?: 'claude' | 'codex';
  readonly knobs?: HarnessKnobs;
  readonly contextTokens?: { readonly least: number; readonly most: number };
  readonly reach?: () => FenceReach;
  readonly unruled?: RegExp;
  readonly asks?: {
    readonly trustRepository?: (repo: string) => OwnArgs;
    readonly remoteControl?: OwnArgs;
    readonly env?: (env: Readonly<Record<string, string>>) => OwnArgs;
    readonly tracingOff?: OwnArgs;
  };
  readonly runsBrief?: true;
  readonly recordsDenials?: true;
  readonly rules?: ClaudeRules;
  readonly needs?: HarnessNeeds;
  readonly inherits?: VariableNames;
  readonly note?: string;
  readonly guarded?: readonly FenceWordMeaning[];
  readonly skillListing?: { readonly budgetFraction: number; readonly descriptionChars: number };
};

/**
 * One word of a harness's fence, a permission mode or a sandbox, what it means in one line a person reads, and its rank: from 1, the
 * most guarded, rising by one to the least, two names of one mode sharing one rank and one meaning.
 */
export type FenceWordMeaning = { readonly word: string; readonly meaning: string; readonly rank: number };

/**
 * The declarations of the harnesses the runtime ships, by the name each is configured under by default (`DEFAULT_HARNESSES`), the
 * default harness first. A remote agent is configured under a name of the consumer's, and declares `REMOTE_DECLARATION`.
 */
export const HARNESS_DECLARATIONS: Readonly<Record<string, HarnessDeclaration>> = {
  claude: CLAUDE_DECLARATION,
  codex: CODEX_DECLARATION,
  command: COMMAND_DECLARATION,
};

/** The harness a task that names none runs on: the first of `HARNESS_DECLARATIONS`. */
export const DEFAULT_HARNESS = 'claude';

/**
 * How a person hands the default harness a long-lived token where no browser can: the variable it reads the token from, and the
 * command that prints one. A layer above keeps the person's token and gives it to the sessions it starts by this variable.
 */
export const DEFAULT_SIGN_IN: { readonly variable: string; readonly maker: string } = CLAUDE_SIGN_IN;

/**
 * Whether a declaration lists `capability`: a runner of the consumer's (`undefined`) declares nothing.
 * @param can The capabilities the declaration lists, or undefined for a runner of the consumer's.
 * @param capability The capability looked for.
 */
export const declares = (can: readonly Capability[] | undefined, capability: Capability) => can !== undefined && can.includes(capability);

/**
 * The first capability a task asks of its harness that the harness's declaration does not list, or `undefined`.
 * @param asked The capabilities the task asks of its harness.
 * @param can The capabilities the harness's declaration lists, or undefined for a runner of the consumer's, which declares nothing
 *   and so refuses nothing.
 */
export const misplacedOf: MisplacedOf = (asked, can) => (can === undefined ? undefined : asked.find((c) => !can.includes(c)));

/**
 * The names of the harnesses that declare `capability`, in the engine's order: the fix a refusal offers.
 * @param capability The capability looked for.
 * @param harnesses The engine's harnesses, in its order.
 */
export const takersOf: TakersOf = (capability, harnesses) =>
  harnesses.filter((h) => h.can !== undefined && h.can.includes(capability)).map((h) => h.name);

/**
 * The harness an Engine verb goes to, read off the declarations: the one named, or the first that declares it; or why none.
 * @param verb The Engine verb, as the capability a harness declares to take it.
 * @param name The harness the caller named, or undefined for the first that declares the verb.
 * @param harnesses The engine's harnesses, in its order.
 */
export const verbHarnessOf: VerbHarnessOf = (verb, name, harnesses) => {
  if (name !== undefined) {
    const h = harnesses.find((o) => o.name === name);
    if (h === undefined) return { kind: 'refused', reason: 'unknown' };
    return h.can !== undefined && h.can.includes(verb) ? { kind: 'taken', name: h.name } : { kind: 'refused', reason: 'undeclared' };
  }
  const first = harnesses.find((o) => o.can !== undefined && o.can.includes(verb));
  return first === undefined ? { kind: 'refused', reason: 'none' } : { kind: 'taken', name: first.name };
};

/**
 * The config of its own a harness's declaration says each neutral ask becomes, the asks it has no word for dropped: on Claude Code,
 * `remoteControl` becomes `claude.remoteControl`, `tracing: false` `claude.tracing`, and the variables passed through `claude.env`; on
 * Codex, `trustRepository` becomes `codex.trustFrom` and the variables `env`. The flags passed through (`options`) go under the harness's
 * own key (`ownKey`) as they are, and a harness with no such key is handed none. `repo` is asked only where the declaration takes
 * `trustRepository`, so a caller reads the repository's real path only for a harness that uses it.
 * @param declaration The harness's declaration, or undefined for a runner of the consumer's, which turns no ask into config.
 * @param asked The neutral asks: `trustRepository`, which reads the repository's real path, `remoteControl`, `env`, the variables passed
 *   through; `options`, the flags passed through; and `tracing`, whether the session's tracing is asked off (`false`).
 */
export const ownArgsOf = (
  declaration: HarnessDeclaration | undefined,
  asked: {
    readonly trustRepository?: () => string | undefined;
    readonly remoteControl?: boolean;
    readonly env?: Readonly<Record<string, string>>;
    readonly options?: NonNullable<OwnArgs['claude']>;
    readonly tracing?: boolean;
  },
) => {
  const asks = declaration?.asks ?? {};
  const repo = asks.trustRepository === undefined ? undefined : asked.trustRepository?.();
  const variables = Object.keys(asked.env ?? {}).length > 0 ? asked.env : undefined;
  const given: Array<OwnArgs | undefined> = [
    asked.remoteControl === true ? asks.remoteControl : undefined,
    variables === undefined ? undefined : asks.env?.(variables),
    asked.tracing === false ? asks.tracingOff : undefined,
    repo === undefined ? undefined : asks.trustRepository?.(repo),
  ];
  const flags = declaration?.ownKey === 'claude' ? asked.options : undefined;
  const claude = Object.assign({}, flags, ...given.map((g) => g?.claude));
  const codex = Object.assign({}, ...given.map((g) => g?.codex));
  const env = given.find((g) => g?.env !== undefined)?.env;
  return {
    ...(Object.keys(claude).length > 0 && { claude }),
    ...(Object.keys(codex).length > 0 && { codex: codex as NonNullable<OwnArgs['codex']> }),
    ...(env !== undefined && { env }),
  } satisfies OwnArgs;
};
