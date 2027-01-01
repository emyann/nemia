/**
 * The readers of a step's keys, one each: a value as written in the frontmatter in, the value the step carries out, or a
 * `WorkflowError` that names the fix (`harnessOf`, `wordOf`, `contextOf`, `budgetOf`, `denialsOf`, `slotOf`,
 * `outputOf`, …); and what a step and an agent are both judged by: skills or a system prompt a step's sessions cannot reach
 * (`composedRefusal`). The tool rules are `tools.ts`'s.
 */
import path from 'node:path';
import { memoryBytesOf, memoryQuantityRefusal } from 'agent-runtime/vocabulary';
import { CLOSEOUT_FIELDS, COUNTS, type OutputSchema, refuse, shapesKept, type StepSpec, type StepView } from '../step/step.ts';
import { declarationOf, DEFAULT_HARNESS, fenceKeyOf, HARNESSES, isRemoteHarness, REMOTE_NAME, remoteNameOf } from '../harness/harness.ts';
import { looseAt } from '../closeout/index.ts';
import { expandShapes, SHAPE_KEY } from '../question/index.ts';
import type { HarnessPrompt } from '../agents/agents.ts';
import { nearTo } from '../near/near.ts';
import { bareSkillOf, GIVEN_SKILL_FORMS, givenSkillOf, ONE_BARE_NAME, sameBareIn } from './given-skill.ts';
import type { PlaceKind, TriggerRule } from 'objects';
import type { GateFiles } from '../../contracts/gate-files.contract.ts';
import { isObject } from 'effect/Predicate';

/**
 * `harness:` as written: one of `HARNESSES`, or `a2a:<name>`, or refused. `claude-detached`, retired, is refused by its name: every session
 * of ours runs on the Agent SDK, as the default harness.
 * @param step The step's name, which a refusal starts with.
 * @param harness The `harness:` line's value, undefined where the step has none.
 */
export function harnessOf(step: string, harness: string | undefined) {
  if (harness === undefined || HARNESSES.includes(harness)) return harness;
  if (harness === 'claude-detached') {
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'harness',
      message: `${step}: \`harness: claude-detached\` is retired: every session of ours runs on the Agent SDK now, as the default harness. Delete the line: the step runs as a job on the Agent SDK.`,
    });
  }
  const name = remoteNameOf(harness);
  if (name !== undefined) {
    if (REMOTE_NAME.test(name)) return harness;
    refuse({
      reason: 'FieldValueNotFound',
      field: 'harness',
      message: `${step}: \`harness: ${harness}\` names a remote A2A agent, and \`${name}\` is not a name one is declared under: lowercase words joined by dashes, as \`a2a-agents.json\` in the store declares them — \`harness: a2a:reviewer\`.`,
    });
  }
  if (harness === 'check') {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'harness',
      message: `${step}: \`harness: check\` is the run's own harness — it executes a step's \`check:\` command, and no step runs on it. Put the command in \`check:\` and run the step on one of: ${HARNESSES.join(', ')}.`,
    });
  }
  return refuse({
    reason: 'FieldValueNotSupported',
    field: 'harness',
    message: `${step}: \`harness: ${harness}\` is not a harness a step can run on. The harnesses are: ${HARNESSES.join(', ')}, and \`a2a:<name>\` for a remote A2A agent the store's \`a2a-agents.json\` declares. Without the line, the step runs on ${DEFAULT_HARNESS}.`,
    about: { of: 'value', word: harness, near: nearTo(harness, HARNESSES) },
  });
}

/**
 * A permission mode, a sandbox or an effort as written: the harness's own word, which the runtime judges against the harness the step runs
 * on when `nemia start` asks it (`configRefused` in start.verb.ts). Refused here: `sandbox:` on a step that does not run on codex, since a
 * step files its sandbox as its harness's permission mode, and a sandbox read as a mode is a fence nobody asked for.
 * @param step The step's name, which a refusal starts with.
 * @param key The key the word is written under.
 * @param word The line's value, undefined where the step has none.
 * @param harness The step's `harness:`, undefined for the default harness.
 */
export function wordOf(step: string, key: 'permissionMode' | 'sandbox' | 'effort', word: string | undefined, harness: string | undefined) {
  const on = harness ?? DEFAULT_HARNESS;
  if (key === 'sandbox' && word !== undefined && fenceKeyOf(on) !== 'sandbox') {
    const where = harness ? '' : ` (there is no \`harness:\` line, so the step runs on ${on})`;
    refuse({
      reason: 'FieldValueInvalid',
      field: 'sandbox',
      message: `${step}: \`sandbox: ${word}\` is a codex step's sandbox, and this step runs on ${on}${where}, which is fenced by its permission mode, \`permissionMode:\`, with \`tools:\`, \`disallowedTools:\` and \`allowedTools:\`: the line would be filed as a mode. Write \`permissionMode:\` instead, or run the step on codex.`,
    });
  }
  return word;
}

/**
 * `codeMode:` as written: `true` or `false`, or refused. A word the run would have to interpret is refused rather than read either way.
 * @param step The step's name, which a refusal starts with.
 * @param codeMode The `codeMode:` line's value, undefined where the step has none.
 */
export function codeModeOf(step: string, codeMode: string | undefined) {
  if (codeMode === undefined) return undefined;
  if (codeMode === 'true') return true;
  if (codeMode === 'false') return false;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'codeMode',
    message: `${step}: \`codeMode: ${codeMode}\` is not \`true\` or \`false\`. \`codeMode: true\` gives the step's sessions the harness's experimental Code Mode. Write one of the two, or delete the line.`,
  });
}

/**
 * `tracing:` as written: `true` or `false`, or refused, as `codeMode:` is.
 * @param step The step's name, which a refusal starts with.
 * @param tracing The `tracing:` line's value, undefined where the step has none.
 */
export function tracingOf(step: string, tracing: string | undefined) {
  if (tracing === undefined) return undefined;
  if (tracing === 'true') return true;
  if (tracing === 'false') return false;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'tracing',
    message: `${step}: \`tracing: ${tracing}\` is not \`true\` or \`false\`. \`tracing: false\` keeps a session's cost and token figures and drops its spans. Write one of the two, or delete the line.`,
  });
}

/**
 * `remote:` as written: `true` or `false`, or refused. Anything else — `yes`, `on` — is a word the run would have to interpret, and reading
 * it either way is wrong: as true it lets a session be driven from a phone nobody meant to reach it, as false it drops a setting without a
 * word. Which harnesses bridge a session is the runtime's to say, so `remote: true` where it bridges none is refused at `nemia start`
 * (`configRefused` in start.verb.ts).
 * @param step The step's name, which a refusal starts with.
 * @param remote The `remote:` line's value, undefined where the step has none.
 */
export function remoteOf(step: string, remote: string | undefined) {
  if (remote === undefined) return undefined;
  if (remote === 'true') return true;
  if (remote === 'false') return false;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'remote',
    message: `${step}: \`remote: ${remote}\` is not \`true\` or \`false\`. \`remote: true\` bridges every session of the step to claude.ai, where anyone signed in to the account can drive it from a browser or a phone; \`remote: false\`, or no line, does not. Write one of the two, or delete the line.`,
  });
}

/**
 * A count (`COUNTS`) as written, refused unless a whole number of at least its least, in digits. A `deadlineSeconds:` written with a unit —
 * `5m` — would read as NaN and stop the step on its first tick: its refusal does the arithmetic, `deadlineSeconds: 300`.
 * @param step The step's name, which a refusal starts with.
 * @param key The count's key, among `COUNTS`.
 * @param value The line's value, undefined where the step has none.
 */
export function countOf(step: string, key: keyof typeof COUNTS, value: string | undefined) {
  if (value === undefined) return undefined;
  const { least, counts, example } = COUNTS[key];
  const n = /^\d+$/.test(value) ? Number(value) : NaN;
  if (Number.isSafeInteger(n) && n >= least) return n;
  const unit = key === 'deadlineSeconds' ? /^(\d+)\s*([smh])$/.exec(value) : null;
  const instead = unit
    ? `\`${key}: ${Math.max(least, Number(unit[1]) * { s: 1, m: 60, h: 3600 }[unit[2] as 's' | 'm' | 'h'])}\``
    : `for example \`${key}: ${example}\``;
  return refuse({
    reason: 'FieldValueInvalid',
    field: key,
    message: `${step}: \`${key}: ${value}\` is not a count. \`${key}\` is ${counts}: a whole number ${least ? 'above zero' : 'of zero or more'}, in digits${unit ? ' with no unit' : ''} — ${instead}.`,
  });
}

const CONTEXT_EXAMPLE = '`context: 200k`, or `context: 150000`';

/**
 * Tokens as a person writes them — `200k`, `150000`, `1M` — or undefined for anything else: digits, and thousands (`k`) or millions (`m`)
 * after them, either case. What `context:` takes.
 * @param written The tokens as written.
 */
export function tokensOf(written: string) {
  const m = /^(\d+)([km])?$/i.exec(written.trim());
  if (!m) return undefined;
  const n = Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1_000 : 1_000_000) : 1);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/**
 * A context window as `renderStep` writes it, whatever the file said: thousands with `k` when it is a whole number of them, digits
 * otherwise.
 * @param tokens The context window, in tokens.
 */
export const contextText = (tokens: number) =>
  Number.isSafeInteger(tokens) && tokens > 0 && tokens % 1_000 === 0 ? `${tokens / 1_000}k` : String(tokens);

/** The scopes of a subagent's own `memory:`, which a step file copied from a subagent's may say. */
const SUBAGENT_MEMORY: readonly string[] = ['user', 'project', 'local'];

/**
 * `memory:` as written, refused where the runtime reads no limit off it (`memoryQuantityRefusal`, in its words): a Kubernetes quantity,
 * `4Gi`, `512Mi`, `4G`, which the session is filed under as its `resources.limits.memory`.
 * @param step The step's name, which a refusal starts with.
 * @param memory The `memory:` line's value, undefined where the step has none.
 */
export function memoryOf(step: string, memory: string | undefined) {
  if (memory === undefined) return undefined;
  const why = memoryQuantityRefusal(memory);
  if (why === undefined) return memory;
  if (SUBAGENT_MEMORY.includes(memory.trim()))
    return refuse({
      reason: 'FieldValueInvalid',
      field: 'memory',
      message: `${step}: \`memory: ${memory}\` is a subagent's own memory, which a run does not carry: what a step knows is its brief, its workspace and the session it continues. A step's \`memory\` is the most memory each of its sessions may use, a Kubernetes quantity — for example \`memory: 4Gi\` — or delete the line.`,
    });
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'memory',
    message: `${step}: \`memory: ${memory}\` is not a memory limit: ${why} \`memory\` is the most memory each session of the step may use, a container's limit, as a Kubernetes quantity — for example \`memory: 4Gi\`.`,
  });
}

/**
 * `memoryRequest:` as written, refused where the runtime reads no request off it (`memoryQuantityRefusal`, in its words), and refused above
 * the step's own `memory:`, which the runtime refuses at filing: a Kubernetes quantity, `1Gi`, which each session of the step is filed
 * under as its `resources.requests.memory`.
 * @param step The step's name, which a refusal starts with.
 * @param memoryRequest The `memoryRequest:` line's value, undefined where the step has none.
 * @param memory The step's `memory:` line, undefined where it has none.
 */
export function memoryRequestOf(step: string, memoryRequest: string | undefined, memory: string | undefined) {
  if (memoryRequest === undefined) return undefined;
  const why = memoryQuantityRefusal(memoryRequest);
  if (why !== undefined)
    return refuse({
      reason: 'FieldValueInvalid',
      field: 'memoryRequest',
      message: `${step}: \`memoryRequest: ${memoryRequest}\` is not a memory request: ${why} \`memoryRequest\` is the memory each session of the step asks of the machine, a container's request, as a Kubernetes quantity — for example \`memoryRequest: 1Gi\`.`,
    });
  const asked = memoryBytesOf(memoryRequest);
  const held = memory === undefined ? undefined : memoryBytesOf(memory);
  if (asked !== undefined && held !== undefined && asked > held)
    return refuse({
      reason: 'FieldValueInvalid',
      field: 'memoryRequest',
      message: `${step}: \`memoryRequest: ${memoryRequest}\` asks more than the step's own \`memory: ${memory}\`, the most each session may use. Lower \`memoryRequest:\` to \`${memory}\` or under, or raise \`memory:\`.`,
    });
  return memoryRequest;
}

/**
 * `checkMemory:` as written, refused where the runtime reads no request off it (`memoryQuantityRefusal`, in its words), and refused on a
 * step with no `check:` to ask it for: a Kubernetes quantity, `256Mi`, which the step's check is filed under as its
 * `resources.requests.memory`.
 * @param step The step's name, which a refusal starts with.
 * @param checkMemory The `checkMemory:` line's value, undefined where the step has none.
 * @param check The step's `check:` line, undefined where it has none.
 */
export function checkMemoryOf(step: string, checkMemory: string | undefined, check: string | undefined) {
  if (checkMemory === undefined) return undefined;
  if (check === undefined)
    return refuse({
      reason: 'FieldValueInvalid',
      field: 'checkMemory',
      message: `${step}: \`checkMemory:\` is the memory the step's \`check:\` asks of the machine, and this step has none. Add \`check: <command>\`, or delete the line.`,
    });
  const why = memoryQuantityRefusal(checkMemory);
  if (why === undefined) return checkMemory;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'checkMemory',
    message: `${step}: \`checkMemory: ${checkMemory}\` is not a memory request: ${why} \`checkMemory\` is the memory the step's check asks of the machine, a container's request, as a Kubernetes quantity — for example \`checkMemory: 256Mi\`.`,
  });
}

/**
 * `context:` as tokens, refused unless a number of them (`tokensOf`). The windows a harness takes, and whether it has the knob, are the
 * runtime's to say at `nemia start` (`configRefused` in start.verb.ts).
 * @param step The step's name, which a refusal starts with.
 * @param context The `context:` line's value, undefined where the step has none.
 */
export function contextOf(step: string, context: string | undefined) {
  if (context === undefined) return undefined;
  const tokens = tokensOf(context);
  if (tokens !== undefined) return tokens;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'context',
    message: `${step}: \`context: ${context}\` is not a number of tokens. \`context\` is the session's context window, in tokens: digits, or thousands with \`k\` — for example ${CONTEXT_EXAMPLE}.`,
  });
}

/**
 * The context window a step's sessions run on: its own, or — for a step that continues another's session (`resume:`) — the window that
 * session was started with, since Claude Code's resumed copy keeps only the flags it is given, and one given another window would compact
 * where the session it continues did not. `validate` refuses a `resume:` step whose own `context:` differs; one without the line inherits.
 * @param step The step whose sessions are asked of.
 * @param steps The workflow's steps, where the step a `resume:` names is found.
 */
export function sessionContext(
  step: Pick<StepSpec, 'name' | 'resume' | 'context'>,
  steps: readonly Pick<StepSpec, 'name' | 'resume' | 'context'>[],
) {
  const seen = new Set<string>();
  let at: Pick<StepSpec, 'name' | 'resume' | 'context'> | undefined = step;
  while (at?.resume && !seen.has(at.name)) {
    seen.add(at.name);
    const resume: string = at.resume;
    const next: Pick<StepSpec, 'name' | 'resume' | 'context'> | undefined = steps.find((s) => s.name === resume);
    if (!next) break;
    at = next;
  }
  return at?.context;
}

export const BUDGET_EXAMPLE = '`budget: 5`, or `budget: 2.50`';

/**
 * Dollars as a person writes them — `5`, `2.50` — or undefined for anything else: digits, and a point with digits after it, above
 * zero. What `budget:` takes, and `nemia retry --budget` and `nemia retry --round --budget` too. The same rule as `objects`' `dollarsOf`,
 * which the command line's parser reads an amount by: kept here because `agent-orchestrator/run` and `/workflow` load no more of
 * effect than `effect/Data` (`test/refusal.test.ts`), and `objects`' entry loads its Schemas; `src/command/command.test.ts` holds the two
 * equal.
 * @param written The amount as written.
 */
export function dollarsOf(written: string) {
  const value = written.trim();
  const n = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * `budget:` as dollars, refused unless an amount above zero (`dollarsOf`). Which harnesses keep a cap, and beside what, is the runtime's to
 * say at `nemia start` (`configRefused` in start.verb.ts). `$5` and `5 USD` are what the author meant, so the refusal writes the amount
 * back without its unit, as `deadlineSeconds: 5m`'s does the arithmetic.
 * @param step The step's name, which a refusal starts with.
 * @param budget The `budget:` line's value, undefined where the step has none.
 */
export function budgetOf(step: string, budget: string | undefined) {
  if (budget === undefined) return undefined;
  const amount = dollarsOf(budget);
  if (amount !== undefined) return amount;
  const bare = budget.replace(/^\$\s*/, '').replace(/\s*(?:usd|dollars?)$/i, '');
  const unit = dollarsOf(bare) !== undefined;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'budget',
    message: `${step}: \`budget: ${budget}\` is not an amount. \`budget\` is the most the step's tries may cost together, in dollars: a number above zero, in digits${unit ? ` with no unit — \`budget: ${bare}\`` : ` — for example ${BUDGET_EXAMPLE}`}.`,
  });
}

/** The map `gate:` was written as, off the JSON text the reader kept of it (`MAP_KEYS`), or undefined for a value that is no map. */
function gateMap(gate: string) {
  if (!gate.startsWith('{')) return undefined;
  try {
    return JSON.parse(gate) as Readonly<Record<string, unknown>>;
  } catch {
    return undefined;
  }
}

/**
 * The changes of a file a gate may ask a yes for. `objects`' `GATE_FILE_CHANGES` word for word (`packages/objects/src/words.ts`), held
 * equal by `wordsHeld` (`object/run.model.ts`).
 */
export const GATE_FILE_CHANGES = ['modified', 'removed', 'added'] as const;

/** An example of a gate that asks a yes for files, as a refusal shows it. */
const GATE_FILES_EXAMPLE = '`gate: { files: { paths: [docs/**], changes: [modified, removed], added: [docs/api/**] } }`';

/** The first key of `map` that is none of `takes`, refused, or nothing. */
function gateKeyRefused(step: string, at: string, map: Readonly<Record<string, unknown>>, takes: readonly string[]) {
  const other = Object.keys(map).find((key) => !takes.includes(key));
  if (other === undefined) return;
  refuse({
    reason: 'FieldValueNotSupported',
    field: 'gate',
    message: `${step}: \`${at}\` holds \`${other}\`, and takes ${takes.map((key) => `\`${key}\``).join(' and ')} alone. Delete it: \`gate: { role: <name> }\` names who answers the gate, and ${GATE_FILES_EXAMPLE} the files that need a yes.`,
  });
}

/**
 * What a gate's map asks: the role that answers it, the files that need a yes, or both; or refused.
 * @param step The step's name, which a refusal starts with.
 * @param map The gate's map.
 * @param read How its role and its files are read: a file's as the load filled them, or a draft's.
 */
function gateAsked<F>(step: string, map: Readonly<Record<string, unknown>>, read: GateReaders<F>) {
  gateKeyRefused(step, 'gate:', map, ['role', 'files']);
  const asked = {
    ...(map.role === undefined && map.files !== undefined ? {} : read.role(step, map)),
    ...(map.files === undefined ? {} : { files: read.files(step, map.files) }),
  };
  return asked satisfies { readonly role?: string; readonly files?: F };
}

/** A list of a gate's files, written as a list or as one text split on spaces, empty where the text is; undefined for anything else. */
const wordsListed = (written: unknown) =>
  typeof written === 'string'
    ? written.split(/\s+/).filter(Boolean)
    : Array.isArray(written) && written.every((one): one is string => typeof one === 'string' && one.trim() !== '')
      ? written
      : undefined;

/** The files a gate asks a yes for, off its `files:` map, or refused: a key it does not take, no list of paths, an unknown change. */
function gateFilesOf(step: string, files: unknown) {
  const no = (what: string) =>
    refuse({
      reason: 'FieldValueInvalid',
      field: 'gate',
      message: `${step}: ${what}. Name the files that need a yes by path globs from the root of the repository, and the changes of them that do, any of ${GATE_FILE_CHANGES.join(', ')}, and as \`added\`, where there are any, the globs under which an added file needs one whatever the changes say: ${GATE_FILES_EXAMPLE}; each a list, or one text split on spaces.`,
    });
  if (typeof files !== 'object' || files === null || Array.isArray(files)) return no("`gate:`'s `files` is no map");
  const map = files as Readonly<Record<string, unknown>>;
  gateKeyRefused(step, 'gate: { files }', map, ['paths', 'changes', 'added']);
  const paths = wordsListed(map.paths);
  if (paths === undefined) return no("`gate:`'s `files` gives no list of `paths`");
  const changes = wordsListed(map.changes);
  if (changes === undefined) return no("`gate:`'s `files` gives no list of `changes`");
  const known = changes.flatMap((word) => GATE_FILE_CHANGES.filter((change) => change === word));
  if (known.length !== changes.length)
    return no(`\`${changes.find((word) => !(GATE_FILE_CHANGES as readonly string[]).includes(word))}\` is no change of a file`);
  const added = map.added === undefined ? undefined : wordsListed(map.added);
  if (map.added !== undefined && added === undefined) return no("`gate:`'s `files` gives `added` as no list of paths");
  return { paths: [...paths], changes: [...new Set(known)], ...(added === undefined ? {} : { added: [...added] }) } satisfies GateFiles;
}

/** Whether a value a draft writes holds an expression, which only a load fills: a text that does, or a list with one that does. */
const holdsExpression = (written: unknown): written is string | readonly string[] =>
  typeof written === 'string'
    ? written.includes('${{')
    : Array.isArray(written) && written.every((one) => typeof one === 'string') && written.some((one) => one.includes('${{'));

/**
 * The files a draft's gate asks a yes for, read as a file's are (`gateFilesOf`), but for `paths`, `changes` or `added` that hold an
 * expression, kept as written: the load fills it, and refuses there a value the gate cannot take.
 */
function gateFilesDrafted(step: string, files: unknown) {
  const map = (typeof files === 'object' && files !== null ? files : {}) as Readonly<Record<string, unknown>>;
  const kept = {
    ...(holdsExpression(map.paths) ? { paths: map.paths } : {}),
    ...(holdsExpression(map.changes) ? { changes: map.changes } : {}),
    ...(holdsExpression(map.added) ? { added: map.added } : {}),
  };
  const filled = Object.fromEntries(Object.keys(kept).map((key) => [key, '']));
  const read: { readonly paths: string | readonly string[]; readonly changes: string | readonly string[] } = {
    ...gateFilesOf(step, Object.keys(kept).length ? { ...map, ...filled } : files),
    ...kept,
  };
  return read;
}

/** The role a gate's map names, or refused: a role that is no name. */
function gateRoleOf(step: string, map: Readonly<Record<string, unknown>>) {
  const { role } = map;
  if (typeof role !== 'string' || !/^[^\s/]+$/.test(role))
    return refuse({
      reason: 'FieldValueInvalid',
      field: 'gate',
      message: `${step}: \`gate:\` names no role. Name the one whose holders alone answer it, a name with no space and no \`/\`: \`gate: { role: <name> }\`; or write \`gate: true\`, which whoever may approve a run's step answers.`,
    });
  return { role };
}

/** How a gate's map is read: the role it names, and the files it asks about. */
type GateReaders<F> = {
  readonly role: (step: string, map: Readonly<Record<string, unknown>>) => { readonly role: string };
  readonly files: (step: string, files: unknown) => F;
};

/**
 * `gate:` as written: `true`; a map naming the role whose holders alone answer it, `{ role: <name> }`, the files that need a yes each,
 * `{ files: { paths, changes } }`, or both; or refused. `false` is what a step
 * without the line already is, and anything else — `yes`, a step's name — is a word the run would have to interpret, so a role is never
 * read from a bare word. A gate at a step the folder does not gate is said at start: `nemia start --gate <step>`.
 * @param step The step's name, which a refusal starts with.
 * @param gate The `gate:` line's value, a map as its JSON text, undefined where the step has none.
 * @param read How a map's role and files are read.
 */
function gateRead<F>(step: string, gate: string | undefined, read: GateReaders<F>) {
  if (gate === undefined) return undefined;
  if (gate === 'true') return true;
  const map = gateMap(gate);
  if (map !== undefined) return gateAsked(step, map, read);
  if (gate === 'false') {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'gate',
      message: `${step}: \`gate: false\` is what a step without the line already is. Delete the line: a step has no gate unless it says \`gate: true\`, or a run is started with --gate ${step}.`,
    });
  }
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'gate',
    message: `${step}: \`gate: ${gate}\` is not \`true\`. \`gate: true\` holds the step's closeout for a person — nemia approve — before anything after it is filed; \`gate: { role: <name> }\` holds it for who holds that role; ${GATE_FILES_EXAMPLE} holds it while a file the branch changed needs a yes; without the line the step has no gate. To gate one run of the workflow and not every run, delete the line and start it with --gate ${step}.`,
  });
}

/**
 * `gate:` of a step file as a load filled it (`gateRead`).
 * @param step The step's name, which a refusal starts with.
 * @param gate The `gate:` line's value, a map as its JSON text, undefined where the step has none.
 */
export const gateOf = (step: string, gate: string | undefined) => gateRead(step, gate, { role: gateRoleOf, files: gateFilesOf });

/**
 * `gate:` of a draft, whose setting expressions no load has filled yet: read and refused as `gateOf` does, but for a role, `paths` or
 * `changes` that hold an expression, each kept as written.
 * @param step The step's name, which a refusal starts with.
 * @param gate The `gate:` line's value, a map as its JSON text, undefined where the step has none.
 */
export const gateDraftOf = (step: string, gate: string | undefined) =>
  gateRead(step, gate, {
    role: (name, map) => (typeof map.role === 'string' && holdsExpression(map.role) ? { role: map.role } : gateRoleOf(name, map)),
    files: gateFilesDrafted,
  });

/**
 * The words `place:` takes: where a step works. `git`: on branches of a repository. `folder`: in a folder the run makes, in a run that
 * needs no git repository. A step file says one (`placeRequired`); no word is the default. `objects`' `PLACE_KINDS` word for word
 * (`packages/objects/src/words.ts`), held equal by `wordsHeld` (`object/run.model.ts`).
 */
export const PLACES = ['git', 'folder'] as const satisfies readonly PlaceKind[];

/**
 * `place:` as written: `git`, `folder`, or refused, naming both words. Undefined for a step that says nothing: a step file is refused for
 * it first (`placeRequired`), and a step frozen on a run record before the key reads as `git` (`stepPlace`).
 * @param step The step's name, which a refusal starts with.
 * @param place The `place:` line's value, undefined where the step has none.
 */
export function placeNamed(step: string, place: string | undefined) {
  if (place === undefined) return undefined;
  if ((PLACES as readonly string[]).includes(place)) return place as (typeof PLACES)[number];
  return refuse({
    reason: 'FieldValueNotSupported',
    field: 'place',
    message: `${step}: \`place: ${place}\` is not a place a step works in. \`place: git\` works on branches of a repository; \`place: folder\` works in folders the run makes, with no git repository.`,
    about: { of: 'value', word: place, near: nearTo(place, PLACES) },
  });
}

/**
 * `place:` as a step file writes it, read past its former spelling (`placeSpelled`): the words given, or refused when the file says
 * none, naming both fixes. An agent cannot give a step its place, so a step that names one is refused all the same.
 * @param step The step's name, which a refusal starts with.
 * @param place The `place:` line's value, read past its former spelling; undefined where the file says none.
 */
export function placeRequired(step: string, place: string | undefined) {
  if (place !== undefined) return place;
  return refuse({
    reason: 'FieldValueRequired',
    field: 'place',
    message: `${step}: says no \`place:\`, where the step works, and a step does not work on a repository unless it says so. Write \`place: git\` to work on branches of a repository, or \`place: folder\` to work in folders the run makes, with no git repository — every step of a workflow says the same.`,
  });
}

/** The words `denials:` takes. One: a denied try fails its step's hand-off; without the line, denials are said and decide nothing. */
export const DENIALS: readonly string[] = ['fail'];

/**
 * `denials:` as written: `fail`, or refused — and refused where the run would never read a denial, rather than accepted and never met: on
 * codex, whose `codex exec` records none. A `claude` job, on the Agent SDK, says what it was denied.
 * @param step The step's name, which a refusal starts with.
 * @param denials The `denials:` line's value, undefined where the step has none.
 * @param harness The step's `harness:`, undefined for the default harness.
 */
export function denialsOf(step: string, denials: string | undefined, harness: string | undefined) {
  if (denials === undefined) return undefined;
  if (denials !== 'fail') {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'denials',
      message: `${step}: \`denials: ${denials}\` is not \`fail\`. \`denials: fail\` stops the step when the harness denied its try a call — it reads \`denied\` and waits on a person — rather than passing it on; without the line, what was denied is said beside the step and decides nothing. Write \`denials: fail\`, or delete the line.`,
    });
  }
  const declared = declarationOf(harness);
  if (declared !== undefined && declared.recordsDenials !== true) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'denials',
      message: `${step}: \`denials: fail\` stops the step on a call the harness denied, and \`codex exec\` records none: its fence is the sandbox, and a call it refuses is said nowhere the run reads — so the line would never stop anything. Run the step on claude — delete \`harness: codex\` — or delete \`denials: fail\`.`,
    });
  }
  return 'fail';
}

/** The rules a step may be filed by. Written here, held to their type: this file is read by the pure entries, which load no Schema. */
const RULES = ['all_done_min_one_success'] as const satisfies readonly TriggerRule[];

/**
 * `triggerRule:` as written: a word of `RULES`, or refused, naming it. A step without the line waits until every step before it
 * is done.
 * @param step The step's name, which a refusal starts with.
 * @param rule The `triggerRule:` line's value, undefined where the step has none.
 */
export function triggerRuleOf(step: string, rule: string | undefined) {
  if (rule === undefined) return undefined;
  const named = RULES.find((word) => word === rule);
  if (named !== undefined) return named;
  return refuse({
    reason: 'FieldValueNotSupported',
    field: 'triggerRule',
    message: `${step}: \`triggerRule: ${rule}\` is not a rule a step is filed by. \`triggerRule: ${RULES[0]}\` files it once every step it waits on is over and one of them at least is done. Without the line, it waits until all of them are done.`,
    about: { of: 'value', word: rule, near: nearTo(rule, RULES) },
  });
}

/** The words `slot:` takes. One: a run is counted against the cap on runs in flight, or it is one that watches the counted ones. */
export const SLOTS: readonly string[] = ['none'];

/**
 * `slot:` as written: `none`, or refused. There is one thing to say — that this run is not counted against the cap on runs in flight —
 * and a step without the line is counted, as every step of every run is. `false`, `0` and `off` are words the run would have to
 * interpret into that.
 * @param step The step's name, which a refusal starts with.
 * @param slot The `slot:` line's value, undefined where the step has none.
 */
export function slotOf(step: string, slot: string | undefined) {
  if (slot === undefined) return undefined;
  if (slot === 'none') return 'none';
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'slot',
    message: `${step}: \`slot: ${slot}\` is not \`none\`. \`slot: none\` keeps this step's run out of the cap on runs in flight (WF_MAX_RUNS), for a workflow of one step that watches the other runs rather than doing a run's work. Without the line, the run waits for a slot and holds one, like every other run.`,
  });
}

/**
 * `check:` as written, refused when it is `none`, `""` or `''`: each reads as no check to a person and as a command to the shell, which
 * cannot find it and exits 127 on every try.
 * @param step The step's name, which a refusal starts with.
 * @param check The `check:` line's value, undefined where the step has none.
 */
export function checkOf(step: string, check: string | undefined) {
  if (check !== undefined && ['none', '""', "''"].includes(check)) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'check',
      message: `${step}: \`check: ${check}\` would run \`${check}\` as a shell command, which exits 127 and fails the step every time. Delete the line — a step without \`check:\` runs no check.`,
    });
  }
  return check;
}

/**
 * A command node's `run:` as written, refused when it is `none` or empty, as `check:` is (`checkOf`): the shell would run it as a command
 * it cannot find, and the node would fail every time.
 * @param step The step's name, which a refusal starts with.
 * @param run The `run:` line's value, undefined where the step has none.
 */
export function commandRunOf(step: string, run: string | undefined) {
  if (run !== undefined && ['none', '""', "''"].includes(run.trim()))
    refuse({
      reason: 'FieldValueInvalid',
      field: 'run',
      message: `${step}: \`run: ${run}\` would run \`${run}\` as a shell command, which exits 127 every time. Write the command the node runs, or delete the line.`,
    });
  return run;
}

/**
 * Refuses an `output:` line: a `WorkflowError` of one cause at the key.
 * @param message What is wrong with it, and the fix.
 * @param reason The cause's code: the schema is not there, or it is not one the run can use.
 */
function refuseOutput(message: string, reason: 'FieldValueInvalid' | 'FieldValueNotFound' = 'FieldValueInvalid'): never {
  refuse({ reason, field: 'output', message });
}

/**
 * The schema of a step's output, read and judged as the run can use it (`outputOf`, which reads it from its file): its schema with each
 * marked field expanded, and the shapes they named; or the first thing wrong with it, said after the schema's name, with the place in the
 * schema it is at, null for the whole.
 * @param schema The schema, of any shape.
 * @param orElse What the reader of a refusal may do instead of giving it fields, said at its end: nothing where there is no more to say.
 */
export function outputJudged(schema: unknown, orElse = '') {
  const refused = (node: string | null, message: string) => ({ node, message });
  if (!isObject(schema) || schema.type !== 'object' || !isObject(schema.properties) || !Object.keys(schema.properties).length)
    return refused(null, `is not a schema of fields. Give it \`"type": "object"\` and at least one field under \`properties\`${orElse}.`);
  const extra = Object.keys(schema).filter(
    (k) => !['type', 'properties', 'required', 'additionalProperties', 'title', 'description', '$schema'].includes(k),
  );
  if (extra.length)
    return refused(
      null,
      `sets ${extra.map((k) => `\`${k}\``).join(', ')} beside its fields, and only its \`properties\` are merged into the closeout — the rest would be dropped on the way to the harness. Inline what the fields refer to, and delete the key.`,
    );
  const taken = Object.keys(schema.properties).filter((k) => (CLOSEOUT_FIELDS as readonly string[]).includes(k));
  if (taken.length)
    return refused(
      taken[0] ?? null,
      `declares ${taken.map((k) => `\`${k}\``).join(', ')}, which every closeout already has. ${CLOSEOUT_FIELDS.map((k) => `\`${k}\``).join(', ')} are the run's envelope, and \`summary\` and \`body\` are the step's own account, for the person who decides. Rename the field.`,
    );
  const shaped = expandShapes(schema.properties);
  if ('error' in shaped)
    return refused(
      shaped.field ?? null,
      `${shaped.error}. A field of a shape is written \`"<field>": { "${SHAPE_KEY}": "questions", "description": "<what it is>" }\`, with \`budgets\`, \`link\` or \`commit\` in place of \`questions\` for another shape, and the run expands it to that shape's schema.`,
    );
  const expanded = { ...schema, properties: shaped.properties };
  const loose = looseAt(expanded, '');
  if (loose && 'ref' in loose)
    return refused(
      loose.at || null,
      `uses \`${loose.ref}\` at ${loose.at || 'the top'}. The run checks a schema is strict by reading it, and does not follow references — an object it did not read would reach the harness unchecked. Inline what it points at, and delete \`${loose.ref}\`.`,
    );
  if (loose)
    return refused(
      loose.at || null,
      `is not strict at ${loose.at || 'the top'}: ${loose.why}. Codex refuses a structured output whose objects do not list every property in \`required\` and set \`"additionalProperties": false\`. A field that may be absent is required and nullable instead — \`"type": ["string", "null"]\`.`,
    );
  return { schema: expanded as unknown as OutputSchema, ...shapesKept(shaped.shapes) };
}

/**
 * The schema an `output:` names, read and refused unless the run can use it.
 *
 * Strict, because the schema is merged into the closeout the step is filed with and Codex refuses a
 * structured output that is not: every object in it lists every property in `required` and sets
 * `additionalProperties: false`. Refused here rather than by the harness at spawn, which is after a
 * run has started and a step has been filed on it.
 *
 * `step` is a step's name, `review`, or an agent's file, `agents/reviewer.md`. A file outside the folder is refused before it is read: a
 * folder is what a run freezes and the builder writes back, and a schema outside it is part of the step that neither carries; read
 * through the api, it would also answer a refusal with the start of whatever it holds.
 * @param step A step's name or an agent's file, which a refusal starts with.
 * @param file The `output:` line's value, a path from the workflow folder; undefined where none is written.
 * @param read Reads a file of the workflow folder by its path, undefined where it is not there; undefined where the step was read
 * without its folder, which refuses an `output:`.
 */
export function outputOf(step: string, file: string | undefined, read: ((file: string) => string | undefined) | undefined) {
  if (file === undefined) return undefined;
  const named = `${step}: \`output: ${file}\``;
  const beside = step.endsWith('.md') ? step : `${step}.md`;
  if (path.isAbsolute(file) || path.normalize(file).split(/[\\/]/)[0] === '..') {
    refuseOutput(
      `${named} names a file outside the workflow folder. A schema is part of what the step is judged by, and lives in the folder with it: write it beside ${beside} and name it from there — \`output: ${path.basename(beside, '.md')}.schema.json\` — or delete the line, and the step declares no output.`,
    );
  }
  if (!read)
    refuseOutput(
      `${named} names a file beside the step, and this step was read without its folder. Read it with its folder, as a start reads one (the Workflow door's \`read\`), which reads the file.`,
    );
  const text = read(file);
  if (text === undefined) {
    refuseOutput(
      `${named} is not there. It is a JSON Schema file, relative to the workflow folder — write it beside ${beside}, correct the path, or delete the line and the step declares no output.`,
      'FieldValueNotFound',
    );
  }
  let schema: unknown;
  try {
    schema = JSON.parse(text);
  } catch (e) {
    refuseOutput(
      `${named} is not JSON (${(e as Error).message}). It is a JSON Schema: an object with \`"type": "object"\` and the fields the step declares under \`properties\`.`,
    );
  }
  const judged = outputJudged(schema, ' — or delete the line, and the step declares no output');
  if ('message' in judged) refuseOutput(`${named} ${judged.message}`);
  return { file, ...judged };
}

/** The keys that name a view beside a step or its agent: how its closeout reads, and what its gate shows of it. */
type ViewKey = 'view' | 'gateView';

/**
 * Refuses with a cause on the key that names the view.
 * @param field The key.
 * @param message What is wrong and the fix.
 * @param reason The cause's code: the file is not there, or it is not one the run can use.
 */
function refuseView(field: ViewKey, message: string, reason: 'FieldValueInvalid' | 'FieldValueNotFound' = 'FieldValueInvalid'): never {
  refuse({ reason, field, message });
}

/**
 * A view as it is written, judged a json-render spec: its `root` and its `elements`, or what is wrong with it, said after the view's name.
 * What its nodes may hold is `viewFaults`'s.
 * @param spec The view, of any shape.
 */
export const viewJudged = (spec: unknown) =>
  isObject(spec) && typeof spec.root === 'string' && isObject(spec.elements)
    ? { root: spec.root, elements: spec.elements }
    : { message: 'is not a view. Give it a `root`, the key of its first node, and `elements`, its nodes by key.' };

/**
 * The view a `view:` or a `gateView:` line names, read and refused unless it is a json-render spec (an object with a `root` and its
 * `elements`). What its nodes may hold is checked once the step's fields are known (`viewChecked`).
 * @param step A step's name or an agent's file, which a refusal starts with.
 * @param key The key of the line.
 * @param file The line's value, a path from the folder of the file that writes it; undefined where none is written.
 * @param read Reads a file of that folder by its path, undefined where it is not there; undefined where the step was read without
 * its folder, which refuses the line.
 */
function viewFileOf(step: string, key: ViewKey, file: string | undefined, read: ((file: string) => string | undefined) | undefined) {
  if (file === undefined) return undefined;
  const named = `${step}: \`${key}: ${file}\``;
  if (path.isAbsolute(file) || path.normalize(file).split(/[\\/]/)[0] === '..') {
    refuseView(
      key,
      `${named} names a file outside the folder. A view lives beside what writes it: name a file from there, or delete the line.`,
    );
  }
  if (!read)
    refuseView(
      key,
      `${named} names a file beside the step, and this step was read without its folder. Read it with its folder, as a start reads one.`,
    );
  const text = read(file);
  if (text === undefined)
    refuseView(
      key,
      `${named} is not there. Write the json-render spec beside it, correct the path, or delete the line.`,
      'FieldValueNotFound',
    );
  let spec: unknown;
  try {
    spec = JSON.parse(text);
  } catch (e) {
    refuseView(
      key,
      `${named} is not JSON (${(e as Error).message}). It is a json-render spec: an object with a \`root\` and its \`elements\`.`,
    );
  }
  const judged = viewJudged(spec);
  if ('message' in judged) refuseView(key, `${named} ${judged.message}`);
  return { file, spec: judged } satisfies StepView;
}

/**
 * The views a step's or an agent's keys name, each read (`viewFileOf`) and undefined where its line is not written.
 * @param step A step's name or an agent's file, which a refusal starts with.
 * @param keys The step's or the agent's keys as written.
 * @param read Reads a file of the folder of the file that writes them, undefined where it is not there.
 */
export const viewsNamed = (
  step: string,
  keys: { readonly [K in ViewKey]?: string | undefined },
  read: ((file: string) => string | undefined) | undefined,
) => ({
  view: viewFileOf(step, 'view', keys.view, read),
  gateView: viewFileOf(step, 'gateView', keys.gateView, read),
});

/** Whether harness `harness` is one the runtime declares, taking none of the flags that carry a plugin and a prompt (`claudeFlags`). */
const takesNoFlags = (harness: string | undefined) => {
  const declared = declarationOf(harness);
  return declared !== undefined && !declared.can.includes('claudeFlags');
};

/** The step's keys that say whether its sessions can be given what an agent composes. */
type ComposedFor = Pick<StepSpec, 'harness' | 'tools' | 'disallowedTools' | 'resume'>;

/** The words of `composedRefusal`: each asks of the skills first, so where there are any they are what it refuses. */
function composedWords(named: string, skills: readonly string[] | undefined, harnessPrompt: HarnessPrompt | undefined, step: ComposedFor) {
  const listed = skills?.length ? `\`skills: ${skills.join(', ')}\`` : undefined;
  if (step.resume && (listed || (harnessPrompt ?? 'keep') !== 'keep')) {
    return `${named}: ${listed ?? `\`harnessPrompt: ${harnessPrompt}\``} shapes the prompt of a session the step starts, and \`resume: ${step.resume}\` continues ${step.resume}'s, which keeps the prompt it was started with: it would reach nothing. Name an agent without it, or delete \`resume:\`.`;
  }
  if (isRemoteHarness(step.harness)) {
    if (listed)
      return `${named}: ${listed} gives Claude Code skills from a plugin directory of the step's own, and \`harness: ${step.harness}\` is a remote A2A agent, which has the skills its operator gave it — its card says which — and loads none of ours. Delete the line, or run the step on claude.`;
    if (harnessPrompt !== undefined)
      return `${named}: \`harnessPrompt: ${harnessPrompt}\` shapes Claude Code's own prompt, and \`harness: ${step.harness}\` is a remote A2A agent, which keeps its own: the agent's instructions are sent in the brief. Delete the line, or run the step on claude.`;
    return undefined;
  }
  if (takesNoFlags(step.harness)) {
    if (listed)
      return `${named}: ${listed} gives Claude Code skills from a plugin directory of the step's own, and codex loads none: it is handed its instructions in the brief. Run it on claude, or delete the line.`;
    if (harnessPrompt !== undefined && harnessPrompt !== 'keep')
      return `${named}: \`harnessPrompt: ${harnessPrompt}\` shapes Claude Code's own prompt, and codex is handed its instructions in the brief, beside its own. Run it on claude, or delete the line.`;
    return undefined;
  }
  if (!listed) return undefined;
  const why =
    'the tool a session loads a skill with: Claude Code gives a session only what its tools allow, and a skill it cannot load is a name in its prompt and nothing more';
  if (step.tools !== undefined && !step.tools.includes('Skill')) {
    return `${named}: ${listed} gives the agent skills, and \`tools: ${step.tools.join(', ')}\` has no \`Skill\`, ${why}. Add \`Skill\` to \`tools:\`, or delete \`skills:\`.`;
  }
  if (step.disallowedTools?.includes('Skill')) {
    return `${named}: ${listed} gives the agent skills, and \`disallowedTools: ${step.disallowedTools.join(', ')}\` denies \`Skill\`, ${why}. Take \`Skill\` off the deny list, or delete \`skills:\`.`;
  }
  return undefined;
}

/**
 * Why an agent's skills or harness prompt (`harnessPrompt:`) cannot reach the sessions of a step that runs as `step` does — its harness,
 * tools and deny list — and the line it is about, its skills' where it gives any, or `undefined`. `named` says whose: the agent's file,
 * or a step that names it. Asked of the agent as its file sets them (`parseAgent`), and again of each step that names it once its own
 * keys are merged (`parseWorkflow`), since a step's `tools:`, `disallowedTools:` or `harness:` can take away what the agent's allowed.
 * On a step that continues a session (`resume:`), skills and a harness prompt other than `keep` are refused: a session continued keeps
 * the prompt it was started with, and the plugins with it.
 * @param named Whose the skills and prompt are, as a refusal starts with: the agent's file, or a step that names it.
 * @param skills The skills the agent gives, undefined where it gives none.
 * @param harnessPrompt The agent's `harnessPrompt:`, undefined where it sets none.
 * @param step The step's keys its sessions run with: harness, tools, deny list and `resume:`.
 */
export function composedRefusal(
  named: string,
  skills: readonly string[] | undefined,
  harnessPrompt: HarnessPrompt | undefined,
  step: ComposedFor,
) {
  const message = composedWords(named, skills, harnessPrompt, step);
  return message === undefined ? undefined : { key: skills?.length ? ('skills' as const) : ('harnessPrompt' as const), message };
}

/**
 * Why the MCP servers an agent or a step names (`mcp:`) cannot reach the sessions of a step that runs as `step` does, and
 * that key, or `undefined`: a step run by a remote agent, which is filed no configuration and loads what its operator gave it. `named`
 * says whose, as `composedRefusal`'s.
 * @param named Whose the servers are, as a refusal starts with: the agent's file, or a step that names it.
 * @param mcp The server names the `mcp:` line lists, undefined where there is none.
 * @param step The step's harness, which may be a remote agent.
 */
export function serversRefusal(named: string, mcp: readonly string[] | undefined, step: Pick<StepSpec, 'harness'>) {
  if (!mcp?.length || !isRemoteHarness(step.harness)) return undefined;
  return {
    key: 'mcp' as const,
    message: `${named}: \`mcp: ${mcp.join(', ')}\` names servers of the factory for the sessions a run starts here, and \`harness: ${step.harness}\` is a remote A2A agent, which loads the servers its operator configured and none of ours. Delete the line, or run the step on a harness of this machine.`,
  };
}

/** An MCP server's name, as a factory records one: letters, digits, `-` and `_`. */
export const SERVER_NAME = /^[\w-]+$/;

/**
 * `mcp:` as the server names it lists, an agent's line or a step's, refused in `file`'s name unless each is a server's name
 * (`SERVER_NAME`), once.
 * @param file The agent's or the step's file, which a refusal starts with.
 * @param written The `mcp:` line's value, undefined where there is none.
 */
export function serverNamesOf(file: string, written: string | undefined) {
  if (written === undefined) return undefined;
  const named = `${file}: \`mcp: ${written}\``;
  const shape =
    'Each is the name of a server the factory holds — letters, digits, - and _ — comma-separated: `mcp: playwright, docs`. Delete the line where it adds no server.';
  const names = written.split(',').map((s) => s.trim());
  if (!names.length || names.includes(''))
    refuse({
      reason: 'FieldValueRequired',
      field: 'mcp',
      message: `${named} ${written.trim() ? 'has an empty name' : 'names no server'}. ${shape}`,
    });
  const odd = names.find((n) => !SERVER_NAME.test(n));
  if (odd)
    refuse({ reason: 'FieldValueInvalid', field: 'mcp', message: `${named} has \`${odd}\`, which is not a server's name. ${shape}` });
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) refuse({ reason: 'FieldValueDuplicate', field: 'mcp', message: `${named} names \`${twice}\` twice. Name it once.` });
  return names;
}

/**
 * `skills:` as the names it lists, an agent's line or a step's, refused in `file`'s name unless each is a skill's name or a skill named
 * with its folder (`givenSkillOf`), once, and no two are skills of one bare name (`sameBareIn`).
 * @param file The agent's or the step's file, which a refusal starts with.
 * @param written The `skills:` line's value, undefined where there is none.
 */
export function skillNamesOf(file: string, written: string | undefined) {
  if (written === undefined) return undefined;
  const named = `${file}: \`skills: ${written}\``;
  const names = written
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!names.length) refuse({ reason: 'FieldValueRequired', field: 'skills', message: `${named} names no skill. ${GIVEN_SKILL_FORMS}` });
  const odd = names.find((n) => givenSkillOf(n) === undefined);
  if (odd)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'skills',
      message: `${named} has \`${odd}\`, which is not a skill's name. ${GIVEN_SKILL_FORMS}`,
    });
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) refuse({ reason: 'FieldValueDuplicate', field: 'skills', message: `${named} names \`${twice}\` twice. Name it once.` });
  const same = sameBareIn(names);
  if (same)
    refuse({
      reason: 'FieldValueDuplicate',
      field: 'skills',
      message: `${named} gives \`${same[0]}\` and \`${same[1]}\`, two skills named \`${bareSkillOf(same[1])}\`. ${ONE_BARE_NAME} Keep one.`,
    });
  return names;
}

/**
 * `writable:` as the folder names it lists, refused in `file`'s name unless each is a directory's name — not empty, not hidden, with no
 * slash — once. Which folder of the factory each names is the start's to judge (`writableRefusal`).
 * @param file The step's name, which a refusal starts with.
 * @param written The `writable:` line's value, undefined where there is none.
 */
export function writableNamesOf(file: string, written: string | undefined) {
  if (written === undefined) return undefined;
  const named = `${file}: \`writable: ${written}\``;
  const shape =
    "Each is one of the factory's folders by its directory's name, never a path, comma-separated: `writable: web, docs`; nemia get factories lists the folders.";
  const names = written
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!names.length) refuse({ reason: 'FieldValueRequired', field: 'writable', message: `${named} names no folder. ${shape}` });
  const odd = names.find((n) => n.startsWith('.') || /[\\/]/.test(n));
  if (odd)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'writable',
      message: `${named} has \`${odd}\`, which is not a directory's name. ${shape}`,
    });
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) refuse({ reason: 'FieldValueDuplicate', field: 'writable', message: `${named} names \`${twice}\` twice. Name it once.` });
  return names;
}

/**
 * What of the store a step may read by name (`reads:`), and never write: `inbox`, the cards waiting to be started, mounted read-only;
 * and `costs`, what recent finished runs of its workflow in its factory cost, said in its brief.
 */
export const STORE_READS: readonly string[] = ['inbox', 'costs'];

/** What of `STORE_READS` is a folder, filed as a read-only mount; the rest is said in the brief. */
export const MOUNTED_READS: readonly string[] = ['inbox'];

/**
 * `reads:` as what of the store it lists, refused in `file`'s name unless each is one of `STORE_READS`, once: a name, never a path, so
 * no step reads another run's folders.
 * @param file The step's name, which a refusal starts with.
 * @param written The `reads:` line's value, undefined where there is none.
 */
export function readsNamesOf(file: string, written: string | undefined) {
  if (written === undefined) return undefined;
  const named = `${file}: \`reads: ${written}\``;
  const shape = `Each is what of the store a step may read, by its name, never a path, comma-separated: ${STORE_READS.join(', ')}.`;
  const names = written
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!names.length) refuse({ reason: 'FieldValueRequired', field: 'reads', message: `${named} names nothing. ${shape}` });
  const odd = names.find((n) => !STORE_READS.includes(n));
  if (odd)
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'reads',
      message: `${named} has \`${odd}\`, which names nothing of the store a step may read. ${shape}`,
      about: {
        of: 'value',
        word: odd,
        near: nearTo(
          odd,
          STORE_READS.filter((read) => !names.includes(read)),
        ),
      },
    });
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) refuse({ reason: 'FieldValueDuplicate', field: 'reads', message: `${named} names \`${twice}\` twice. Name it once.` });
  return names;
}
