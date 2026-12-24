/**
 * What a detached session's output says, as a spec's `readOutput` reads it: a Claude Code session's one result line, and its stream
 * of events — its closeout, what it consumed and cost, whether it spent its budget, what it was denied, and, off the stream,
 * the skills it loaded and the files it touched. Pure functions of the lines `printedLinesOf` (`harness/claude/stream.ts`) decodes:
 * an output it refuses is thrown in its words, never read as saying nothing. Codex's `exec --json` stream is read by `codexOutput`
 * (`harness/codex/stream.ts`).
 */
import path from 'node:path';
import { Predicate } from 'effect';
import { firstPiece, type Denial, type Usage } from '../../core/index.ts';
import {
  initLineText,
  initRanIn,
  partialMarksOf,
  printedKindOf,
  printedLinesOf,
  statusLineText,
  statusRanIn,
  type PrintedKind,
  type PrintedLine,
  type Printed,
} from '../claude/stream.ts';
import { uncheckedAfter } from '../claude/unchecked.ts';
import type { InitKept, InitRead } from '../../../contracts/capture.contract.ts';
import type { RefusalNamed, UncheckedReason } from '../../../contracts/unchecked.contract.ts';
import type { HarnessOutput } from './detached.ts';
import type { PartialMark } from './follow.ts';

/** The lines of `kinds` in `output`, decoded; throws an `Error` whose message is `printedLinesOf`'s `wrong` when one does not decode. */
const decoded = (output: string, kinds: readonly PrintedKind[]) => {
  const read = printedLinesOf(output, kinds);
  if ('wrong' in read) throw new Error(read.wrong);
  return read.lines;
};

/** A denied call as a result's `permission_denials` or a `permission_denied` event names it. */
type DeniedEntry = { tool_name: string; tool_use_id?: string; tool_input?: unknown; auto_mode_unchecked?: string };

/** Why nobody judged a refused call, by the call's id: one a result says was judged, or that no result names, has no entry. */
type UncheckedCalls = Map<string, UncheckedReason>;

/** What `unchecked` holds of the calls `entries` name, once a line `by` a result or an event names them (`uncheckedAfter`). */
const nameRefused = (unchecked: UncheckedCalls, by: RefusalNamed['by'], entries: readonly DeniedEntry[]) => {
  for (const { tool_use_id: id, auto_mode_unchecked: word } of entries) {
    if (!id) continue;
    const reason = uncheckedAfter(unchecked.get(id), by === 'event' ? { by } : { by, word });
    if (reason === undefined) unchecked.delete(id);
    else unchecked.set(id, reason);
  }
};

/**
 * What a Claude Code session's `result` line says, read alone — the reading of the result a job's stream ends with
 * (`claudeStreamOutput`), and of the one object `claude -p --output-format json` printed for a run a former runtime stored. No shipped
 * harness reads its output with it now; it is kept as that reading's own door, and pinned among the shipped readers
 * (`SAID_VERSION`). The last result line is taken and every other line skipped — the worker captures stderr beside it.
 *
 * The final answer is its `structured_output`, which Claude Code fills when it was given `--json-schema` and the session
 * answered in that shape. No result, a result without the field, or one whose field is `null`, is no answer.
 *
 * What the session cost is its `total_cost_usd`, and the time it waited on the API its `duration_api_ms`. The cost of
 * a `--resume` is not the process's own: it carries its parent's total on, to the digit. Read here as printed; a spec
 * that knows the parent takes it off (`resumeCostCarried`). The result counts no tool time, and its turns are not read
 * here: `num_turns` counts prompts' turns, not responses.
 *
 * Its tokens are its `modelUsage`'s, every model of the session together, subagents included, each class summed —
 * `inputTokens` uncached, `cacheCreationInputTokens` written, `cacheReadInputTokens` read — where every model gives every
 * class: `usage` counts the main thread alone. A `--resume`'s `modelUsage` carries its parent's on, as its cost does, so
 * the process's own `usage` is kept beside it (`ownTokens`) for a reader that cannot take the parent's off. A `modelUsage`
 * missing, or partial, gives the `usage`'s counts in their classes — `input_tokens` uncached, `cache_creation_input_tokens`
 * written, `cache_read_input_tokens` read — as the tokens. A count whose input sums to 0 is not a count — every response
 * reads its prompt — and gives none: Claude Code can print a `usage` so beside a `modelUsage` that counts thousands. No
 * peak: `usage.iterations` holds the last response alone, not the largest.
 *
 * A session that stopped at its `--max-budget-usd` says so as its `subtype`, `error_max_budget_usd`, and exits 1 with
 * `is_error`, `terminal_reason: budget_exhausted` and "Reached maximum budget ($0.01)" for a $0.01 cap. Its
 * `total_cost_usd` can pass the cap: the cap is checked after the response that crosses it.
 *
 * What it was denied is its `permission_denials`, one `{tool_name, tool_use_id, tool_input}` for each tool call Claude
 * Code refused without asking — in every permission mode: under `-p` nothing waits on a prompt, and the session carries
 * on past the refusal. A `--resume`'s result names only what the resume was denied, though its cost is its session's.
 * Read as `denialOf` words it, one per call, in the order given, with why nobody judged it where the result says so (`uncheckedAfter`).
 *
 * Throws an `Error` naming the line, its field and the fix when a `result` line does not decode (`printedLinesOf`).
 * Exported only for the tests that import it.
 * @param output What the session printed: its stream or its one JSON object, stderr beside it.
 */
export const claudeResultOutput = (output: string) => {
  const results = decoded(output, ['result']).flatMap((l) => (l.kind === 'result' ? [l.line] : []));
  const unchecked: UncheckedCalls = new Map();
  for (const result of results) nameRefused(unchecked, 'result', result.permission_denials ?? []);
  return readClaude(results.at(-1), { events: [], inputs: new Map(), unchecked }) satisfies HarnessOutput as HarnessOutput;
};

/** A result's token counts, in their classes, when it gives every class and its input sums to more than 0; else none. */
const tokensOf = (usage: Printed<'result'>['usage']) => {
  const { input_tokens: uncachedTokens, cache_creation_input_tokens: cacheWriteTokens } = usage ?? {};
  const { cache_read_input_tokens: cacheReadTokens, output_tokens: outputTokens } = usage ?? {};
  if (uncachedTokens === undefined || cacheWriteTokens === undefined || cacheReadTokens === undefined || outputTokens === undefined)
    return {};
  const inputTokens = uncachedTokens + cacheWriteTokens + cacheReadTokens;
  return inputTokens > 0 ? { inputTokens, uncachedTokens, cacheWriteTokens, cacheReadTokens, outputTokens } : {};
};

/**
 * Every model's token counts in a `modelUsage` together, in their classes, when each model gives every class and their input sums
 * to more than 0; else none. A class a model left out sums to `NaN`, which no comparison passes.
 * @param modelUsage The `modelUsage` of a `result` line, each model's counts by its id; undefined where the line has none.
 */
export const sessionTokensOf = (modelUsage: Printed<'result'>['modelUsage']) => {
  const models = Object.values(modelUsage ?? {});
  const sum = (key: keyof (typeof models)[number]) => models.reduce((n, m) => n + (m[key] ?? NaN), 0);
  const [uncachedTokens, cacheWriteTokens, cacheReadTokens, outputTokens] = [
    sum('inputTokens'),
    sum('cacheCreationInputTokens'),
    sum('cacheReadInputTokens'),
    sum('outputTokens'),
  ];
  const inputTokens = uncachedTokens + cacheWriteTokens + cacheReadTokens;
  return models.length && inputTokens > 0 && outputTokens >= 0
    ? { inputTokens, uncachedTokens, cacheWriteTokens, cacheReadTokens, outputTokens }
    : {};
};

/**
 * `claudeResultOutput`'s reading of `result`, with the denials a stream named before its result (`claudeStreamOutput`) joined
 * ahead of the result's own. Everything else is the result's alone, and a stream with no result says only what it denied. A result
 * says its denials even when there are none (`[]`): it lists every call refused.
 */
const readClaude = (result: Printed<'result'> | undefined, stream: Pick<StreamFacts, 'events' | 'inputs' | 'unchecked'>) => {
  const denials = deniedCalls([...stream.events, ...(result?.permission_denials ?? [])], stream);
  if (!result) return denials.length ? { denials } : {};
  const { total_cost_usd: costUsd, duration_api_ms: apiMs } = result;
  const own = tokensOf(result.usage);
  const session = sessionTokensOf(result.modelUsage);
  const whole = Object.keys(session).length > 0;
  const usage: Usage = {
    ...(whole ? session : own),
    ...(costUsd !== undefined ? { costUsd } : {}),
    ...(apiMs !== undefined ? { apiMs } : {}),
  };
  return {
    ...(result.structured_output != null ? { closeout: { payload: result.structured_output } } : {}),
    ...(Object.keys(usage).length ? { usage } : {}),
    ...(whole ? { ownTokens: own } : {}),
    ...(result.subtype === 'error_max_budget_usd' ? { limit: 'budget' } : {}),
    denials,
  };
};

/** The tools whose calls name one file, and the key of their input that names it. */
const FILE_KEYS: Readonly<Record<string, string>> = {
  Read: 'file_path',
  Write: 'file_path',
  Edit: 'file_path',
  MultiEdit: 'file_path',
  NotebookEdit: 'notebook_path',
};

/**
 * The one key of each tool's input a reader reads: a command (`denialOf` reads its first word, after the redaction), a skill,
 * and each file tool's path
 * (`FILE_KEYS`). Every other key of a call's input, and every key of another tool's, is read by none.
 * Exported only for the tests that import it.
 */
export const READ_INPUT_KEYS: Readonly<Record<string, string>> = { Bash: 'command', Skill: 'skill', ...FILE_KEYS };

/** The key of `tool`'s input a reader reads (`READ_INPUT_KEYS`), or none. */
const readKeyOf = (tool: string) => (Object.hasOwn(READ_INPUT_KEYS, tool) ? READ_INPUT_KEYS[tool] : undefined);

/** The first word of a command, as `denialOf` names a denied one. */
const firstWord = (command: string) => firstPiece(command.trim(), /\s+/);

const COMMAND_CAP = 300;

/**
 * A denied command's text as the journal keeps it: trimmed; the value of each shell assignment (`NAME=value`, also after a `?`
 * in a URL) replaced by `…`; the
 * value of each flag whose name holds token, secret, password, passwd, key, auth or credential (`--x=v`, `--x v`) replaced by `…`; URL
 * credentials (`scheme://user:pass@`) replaced; what follows `Authorization:` or `Bearer` replaced; and cut at 300 characters, ending
 * `…` where cut. A secret passed as a bare argument can still pass.
 * @param command The command a Bash call was denied.
 */
export const deniedCommandOf = (command: string) => {
  const redacted = command
    .trim()
    .replace(/(^|[\s;&|(?])([A-Za-z_][A-Za-z0-9_]*)=(?:"[^"]*"|'[^']*'|[^\s&"'])*/g, '$1$2=…')
    .replace(/(--?[\w-]*(?:token|secret|password|passwd|key|auth|credential)[\w-]*)(=|\s+)(?:"[^"]*"|'[^']*'|\S+)/gi, '$1$2…')
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1…@')
    .replace(/(authorization:\s*)(?:"[^"]*"|'[^']*'|[^\s"']+(?:\s+[^\s"']+)?)/gi, '$1…')
    .replace(/(\bbearer\s+)[^\s"']+/gi, '$1…');
  return redacted.length > COMMAND_CAP ? `${redacted.slice(0, COMMAND_CAP - 1)}…` : redacted;
};

/**
 * A denied call as a person reads it, and as a permission rule would name it: a command by its first word
 * (`Bash(pytest)`), a skill by its name (`Skill(look)`), a file tool by its path. Any other tool, or an input that says
 * none of these, is the tool alone — never a guess at what the rest of its input meant.
 */
const denialOf = (tool: string, input: unknown) => {
  const key = readKeyOf(tool);
  const v = key === undefined ? undefined : (input as Record<string, unknown> | null | undefined)?.[key];
  const given = typeof v === 'string' && v.trim() ? v.trim() : undefined;
  if (tool === 'Bash' && given) {
    const command = deniedCommandOf(given);
    return { tool, what: firstWord(command), command };
  }
  return given ? { tool, what: given } : { tool };
};

/**
 * Denied calls, each once by its `tool_use_id`, in the order first given: `{tool_name, tool_use_id, tool_input?}` as a
 * result's `permission_denials` and a `permission_denied` event write them. An entry with no input takes the one its
 * call was made with (`inputs`, by id), or else the one a later entry for the same call gives: a call named again keeps
 * the place of its first naming. Each says why nobody judged it, where the results of the stream said so of its id (`unchecked`). An
 * entry with no id is a call of its own, judged or not by its own word.
 */
const deniedCalls = (entries: readonly DeniedEntry[], { inputs, unchecked }: Pick<StreamFacts, 'inputs' | 'unchecked'>) => {
  const seen = new Map<string, { denial: Denial; input: unknown; reason: UncheckedReason | undefined }>();
  let unnamed = 0;
  for (const { tool_name: tool, tool_use_id: id, tool_input: given, auto_mode_unchecked: word } of entries) {
    const key = id || `(no id ${++unnamed})`;
    const input = given ?? inputs.get(key);
    const first = seen.get(key);
    const reason = id ? unchecked.get(id) : uncheckedAfter(undefined, { by: 'result', word });
    if (!first || (first.input === undefined && input !== undefined))
      seen.set(key, { denial: denialOf(first?.denial.tool ?? tool, input), input, reason });
  }
  return [...seen.values()].map(({ denial, reason }) => (reason === undefined ? denial : { ...denial, unchecked: reason }));
};

/**
 * The kinds of line a stream is read for.
 * Exported only for the tests that import it.
 */
export const STREAM_KINDS: readonly PrintedKind[] = ['result', 'system permission_denied', 'system init', 'system status', 'assistant'];

/** A call an assistant's line makes, as its `tool_use` block decodes. */
type ToolUse = Extract<Exclude<Printed<'assistant'>['message']['content'], string>[number], { type: 'tool_use' }>;

const isCall = (block: Exclude<Printed<'assistant'>['message']['content'], string>[number]): block is ToolUse => block.type === 'tool_use';

/**
 * What a stream says, gathered from its decoded lines in one pass: its last result; its `permission_denied` events, in order; the
 * input each call was made with, by id; whether an `init` line started it, the first folder one names, the first model one
 * names, and the last version and mode one names; its `Skill` calls and its file tools' calls, each once by id, first called
 * first; the ids of the calls an event or a result says were denied; and why nobody judged each a result says so of.
 */
type StreamFacts = {
  result?: Printed<'result'>;
  events: DeniedEntry[];
  inputs: Map<string, unknown>;
  started: boolean;
  cwd?: string;
  /** The model the session really started on, as its `init` line resolved the alias it was asked for. */
  model?: string;
  /**
   * The version of Claude Code its last `init` line names: the SDK prints one per turn, and a resumed process its own, so the
   * last is the process that runs now.
   */
  harnessVersion?: string;
  /**
   * The mode its last `init` or `status` line names: an `init` line per turn, so a turn in another mode than the first is the mode it
   * runs in now, and a `status` line where Claude Code settles a mode the `init` line named before it had (`PRINTED`'s `system status`).
   */
  ranIn?: string;
  skills: Map<string, unknown>;
  files: Map<string, [string, unknown]>;
  denied: Set<string>;
  unchecked: UncheckedCalls;
};

/** What is known of a stream before its first line. */
const noFacts = () =>
  ({
    events: [],
    inputs: new Map(),
    started: false,
    skills: new Map(),
    files: new Map(),
    denied: new Set(),
    unchecked: new Map(),
  }) satisfies StreamFacts as StreamFacts;

/** What `facts` learn from the calls an assistant's line makes. */
const gatherCalls = (facts: StreamFacts, line: Printed<'assistant'>) => {
  const { content } = line.message;
  for (const { id, name, input } of typeof content === 'string' ? [] : content.filter(isCall)) {
    facts.inputs.set(id, input);
    if (name === 'Skill' && !facts.skills.has(id)) facts.skills.set(id, input);
    if (Object.hasOwn(FILE_KEYS, name) && !facts.files.has(id)) facts.files.set(id, [name, input]);
  }
};

/** What `facts` learn from one decoded line of a stream. */
const gather = (facts: StreamFacts, printed: PrintedLine) => {
  if (printed.kind === 'result') {
    facts.result = printed.line;
    const refused = printed.line.permission_denials ?? [];
    for (const { tool_use_id: id } of refused) if (id) facts.denied.add(id);
    nameRefused(facts.unchecked, 'result', refused);
  } else if (printed.kind === 'system permission_denied') {
    facts.events.push(printed.line);
    if (printed.line.tool_use_id) facts.denied.add(printed.line.tool_use_id);
    nameRefused(facts.unchecked, 'event', [printed.line]);
  } else if (printed.kind === 'system init') {
    facts.started = true;
    facts.cwd ??= printed.line.cwd;
    facts.model ??= printed.line.model;
    if (printed.line.claude_code_version) facts.harnessVersion = printed.line.claude_code_version;
    facts.ranIn = initRanIn(printed.line) ?? facts.ranIn;
  } else if (printed.kind === 'system status') facts.ranIn = statusRanIn(printed.line) ?? facts.ranIn;
  else if (printed.kind === 'assistant') gatherCalls(facts, printed.line);
};

/**
 * What a job's stream says (`bin/ae-claude-job.ts`, the SDK's messages one JSON object a line, as
 * `claude -p --output-format stream-json --verbose` printed them): every event of the session, the last of them its `result` — read
 * as `claudeResultOutput` reads it.
 *
 * What it was denied is read off the stream as well as the result, so a session killed before its result still says
 * it: each `{"type":"system","subtype":"permission_denied","tool_name","tool_use_id",…}` event, which names no input —
 * the input is the one the assistant's `tool_use` block of the same id was called with. Joined with the result's
 * `permission_denials`, one per call, in the order the stream first named each. Whether each was judged is a result's to say alone,
 * the last that names the call (`uncheckedAfter`): an event does not, so a session killed before its result reads as judged.
 *
 * The skills it loaded are read off the stream alone (`loadedSkills`), and said only by a stream with its `init` line; the files
 * it read or wrote (`touchedFiles`), only by one whose `init` line names its folder; the model it really started on, only by one
 * whose `init` line names a model, which is the alias — `opus` — already resolved to the model id the harness chose for it; what it
 * answers it `ranOn`, so no field of a recorded fact is spelt as the harness argument that asked for it. The version of Claude
 * Code it runs, `harnessVersion`, is the last `init` line's `claude_code_version`, said only by a stream with one that names it; the
 * mode it ran in, `ranIn`, the mode the last `init` or `status` line names, likewise: Claude Code can print its `init` line before it
 * settles the mode, and says the settled one on a `status` line after it (`PRINTED`'s `system status`). What it was denied is said,
 * `[]` for nothing, by a stream
 * with its `init` line or its result, which measured it; one with neither cannot say.
 *
 * Throws an `Error` naming the line, its field and the fix when a line of a kind it reads does not decode (`printedLinesOf`).
 * @param output The job's stream capture, one JSON object a line, stderr beside it.
 */
export const claudeStreamOutput = (output: string) => {
  const facts = noFacts();
  for (const printed of decoded(output, STREAM_KINDS)) gather(facts, printed);
  const skills = facts.started ? loadedSkills(facts) : undefined;
  const files = facts.cwd === undefined ? undefined : touchedFiles(facts.cwd, facts);
  return {
    ...(facts.started ? { denials: [] } : {}),
    ...readClaude(facts.result, facts),
    ...(skills ? { skills } : {}),
    ...(files ? { files } : {}),
    ...(facts.model ? { ranOn: facts.model } : {}),
    ...(facts.harnessVersion ? { harnessVersion: facts.harnessVersion } : {}),
    ...(facts.ranIn ? { ranIn: facts.ranIn } : {}),
  } satisfies HarnessOutput as HarnessOutput;
};

/** The skill a `Skill` call's input names, after its last `:` — a plugin's skill by its bare name — or none. */
const skillNamed = (input: unknown) => {
  const key = readKeyOf('Skill');
  const v = key === undefined ? undefined : (input as Record<string, unknown> | null | undefined)?.[key];
  const name = typeof v === 'string' ? v.slice(v.lastIndexOf(':') + 1).trim() : '';
  return name || undefined;
};

/**
 * Each skill a stream's session loaded, once per call by its `id`, in the order first called: the input of an assistant's
 * `Skill` `tool_use` block, a subagent's included, named by `skillNamed`. A call the session was denied, by its event or
 * its result, loaded nothing; a call naming no skill is skipped. Read only of a stream with a `system` `init` line: else
 * no session is known to have started.
 */
const loadedSkills = ({ skills, denied }: StreamFacts) =>
  [...skills].flatMap(([id, input]) => (denied.has(id) ? [] : (skillNamed(input) ?? [])));

/** The file a file tool's call names (`FILE_KEYS`), relative to `cwd`, one outside it by its absolute path: none if it names none. */
const fileIn = (cwd: string, tool: string, input: unknown) => {
  const key = readKeyOf(tool);
  const v = key === undefined ? undefined : (input as Record<string, unknown> | null | undefined)?.[key];
  if (typeof v !== 'string' || !v.trim()) return undefined;
  const abs = path.resolve(cwd, v.trim());
  const rel = path.relative(cwd, abs);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : abs;
};

/**
 * Each file a stream's session read or wrote through its file tools (`FILE_KEYS`), a subagent's calls included, once, in the
 * order first touched, relative to the folder its `system` `init` line names (`cwd`), a file outside it by its absolute path. A call
 * the session was denied, by its event or its result, touched nothing. Read only of a stream whose `init` line names a folder:
 * else no session is known to have started, or no path can be read against it.
 */
const touchedFiles = (cwd: string, { files, denied }: StreamFacts) => {
  const touched = [...files].flatMap(([id, [tool, input]]) => (denied.has(id) ? [] : (fileIn(cwd, tool, input) ?? [])));
  return [...new Set(touched)];
};

/** An assistant's `tool_use` block, written again: its id, its tool, and its input whole, or only what a reader reads of it. */
const callKept = ({ id, name, input }: ToolUse, denied: ReadonlySet<string>) => {
  if (input === undefined) return { type: 'tool_use', id, name };
  if (denied.has(id)) return { type: 'tool_use', id, name, input };
  const key = readKeyOf(name);
  if (key === undefined || !Predicate.isObject(input) || !Object.hasOwn(input, key)) return { type: 'tool_use', id, name };
  const v = input[key];
  return { type: 'tool_use', id, name, input: { [key]: name === 'Bash' && typeof v === 'string' ? firstWord(v) : v } };
};

/** An assistant's line cut to the calls it makes (`callKept`), or none when it makes none. */
const assistantKept = (line: Printed<'assistant'>, denied: ReadonlySet<string>) => {
  const { content } = line.message;
  const calls = typeof content === 'string' ? [] : content.filter(isCall);
  return calls.length ? JSON.stringify({ type: 'assistant', message: { content: calls.map((c) => callKept(c, denied)) } }) : undefined;
};

/**
 * What a job's stream capture keeps once its session has ended: what the shipped readers read of it, and nothing of the conversation
 * they do not, in the order printed. Kept whole: a line that is no JSON object (stderr, the worker's own words, a line torn mid-write).
 * A line of a kind `claudeStreamOutput` reads is kept as its schema decodes it (`PRINTED`), every field no reader reads left out: its
 * `result` and its `permission_denied` lines each time, an `init` line only where it changes what a reader reads (`initKept`) —
 * the SDK prints one per turn, each listing every tool and command — and a `status` line only where it names a mode the last did not.
 * An `assistant` line is cut to its `tool_use` blocks, each its id,
 * its tool and its input: whole for a call the stream says was denied, else only the key a reader reads (`READ_INPUT_KEYS`), a command
 * by its first word; one that makes no call is dropped. Every other JSON line is dropped: tool results, partial messages, text and
 * thinking, other `system` lines. A capture kept so keeps the same, and reads the same.
 *
 * Throws, as `claudeStreamOutput` does, when a line of a kind it reads does not decode: a refused capture is kept whole.
 * @param output The job's stream capture, one JSON object a line, stderr beside it.
 */
export const claudeStreamKept = (output: string) => {
  const facts = noFacts();
  for (const printed of decoded(output, STREAM_KINDS)) gather(facts, printed);
  let read: InitRead | undefined;
  return output
    .split('\n')
    .flatMap((text) => {
      const init = initLineKept(text, read) ?? statusLineKept(text, read);
      if (init === undefined) return lineKept(text, facts.denied) ?? [];
      read = init.read;
      return init.kept ?? [];
    })
    .join('\n');
};

/**
 * What a reader reads once `line` follows what `read` already said: the first folder, the first model, the last version and the last
 * mode named.
 */
const readAfter = (read: InitRead | undefined, line: InitRead) => ({
  cwd: read?.cwd ?? line.cwd,
  model: read?.model ?? line.model,
  claude_code_version: line.claude_code_version ?? read?.claude_code_version,
  ranIn: line.ranIn ?? read?.ranIn,
});

/**
 * What a capture keeps of the line `text` when it is an `init` line, after earlier ones that said `read` (none before the first):
 * the line as `initKept` keeps it, or nothing, and what a reader reads once it is read. None when `text` is no `init` line. Throws, as
 * `claudeStreamKept` does, when it does not decode.
 * @param text One line of the capture.
 * @param read What the earlier `init` and `status` lines say to a reader, or undefined before the first.
 */
export const initLineKept = (text: string, read: InitRead | undefined) => {
  if (printedKindOf(text) !== 'system init') return undefined;
  const [printed] = decoded(text, ['system init']);
  if (printed?.kind !== 'system init') return undefined;
  const { cwd, model, claude_code_version } = printed.line;
  const line: InitRead = { cwd, model, claude_code_version, ranIn: initRanIn(printed.line) };
  const kept = initKept(line, read);
  return {
    ...(kept ? { kept: initLineText(kept) } : {}),
    read: readAfter(read, line),
  };
};

/**
 * What a capture keeps of the line `text` when it is a `status` line, after the lines that said `read` (none before the first `init`
 * line): its mode alone (`statusLineText`) where it names one other than the last a reader read, else nothing; and what a reader reads
 * once it is read, the mode it names folded into `read` once an `init` line began it. None when `text` is no `status` line. Throws, as
 * `claudeStreamKept` does, when it does not decode.
 */
const statusLineKept = (text: string, read: InitRead | undefined) => {
  if (printedKindOf(text) !== 'system status') return undefined;
  const [printed] = decoded(text, ['system status']);
  if (printed?.kind !== 'system status') return undefined;
  const mode = statusRanIn(printed.line);
  if (mode === undefined || (read !== undefined && mode === read.ranIn)) return { read };
  return { kept: statusLineText(mode), read: read && { ...read, ranIn: mode } };
};

/**
 * What a capture keeps of its line `text` (`claudeStreamKept`) when it is no `init` or `status` line, the calls `denied` named whole, or
 * nothing.
 */
const lineKept = (text: string, denied: ReadonlySet<string>) => {
  const kind = printedKindOf(text);
  if (kind === undefined) return text;
  if (kind === 'other' || !STREAM_KINDS.includes(kind)) return undefined;
  const [printed] = decoded(text, [kind]);
  if (printed?.kind === 'assistant') return assistantKept(printed.line, denied);
  return printed ? JSON.stringify(printed.line) : undefined;
};

/**
 * What a job's stream says of the text it is writing (the SDK's `includePartialMessages`), in `output`'s whole lines after `before` lines:
 * a message begun, a piece of a text block, a block written whole (`PartialMark`); every other line passes. Or why it is refused (`wrong`),
 * naming the line as numbered in the whole output, when a `stream_event` line does not decode (`printedLinesOf`).
 * @param output The whole lines of the stream read this time.
 * @param before How many lines of the stream came before `output`, so that a refusal numbers its line in the whole output.
 */
export const claudePartials = (output: string, before: number) => {
  const read = printedLinesOf('\n'.repeat(before) + output, ['stream_event']);
  if ('wrong' in read) return read satisfies { marks: PartialMark[] } | { wrong: string } as { marks: PartialMark[] } | { wrong: string };
  return { marks: read.lines.flatMap<PartialMark>(({ line }) => partialMarksOf((line as Printed<'stream_event'>).event)) } satisfies
    | { marks: PartialMark[] }
    | { wrong: string } as { marks: PartialMark[] } | { wrong: string };
};

/**
 * What a capture keeps of an `init` line `line`, given what its earlier `init` lines already say to a reader (`read`, none before the
 * first): the first always, cut to what a reader reads; a later one only where it names a folder or a model none named before, or a
 * version of Claude Code or a mode other than the last; else nothing. Proved by its contract (`contracts/capture.contract.ts`).
 * @param line What the `init` line says that a reader reads.
 * @param read What the earlier `init` and `status` lines say to a reader, or undefined before the first.
 * @public
 */
export const initKept: InitKept = (line, read) => {
  const { cwd, model, claude_code_version: version, ranIn: mode } = line;
  const changes =
    read === undefined ||
    (read.cwd === undefined && cwd !== undefined) ||
    (read.model === undefined && model !== undefined) ||
    (version !== undefined && version !== read.claude_code_version) ||
    (mode !== undefined && mode !== read.ranIn);
  return changes ? { cwd, model, claude_code_version: version, ranIn: mode } : undefined;
};
