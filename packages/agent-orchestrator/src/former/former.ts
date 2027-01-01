/**
 * The names a key had before it was renamed, and every place one is still read or written back: `FORMER_KEYS`, the frontmatter read under
 * either name (`readKeys`), a line written in the form the file has (`formerKeyWritten`, `codexModeWritten`), a Codex sandbox named by
 * `permissionMode:` (`codexSandboxNamed`, `formerSandbox`), `workspace: folder` read as `place: folder` (`placeSpelled`), the fence a
 * step asks for under either key (`modeOf`), an agent's own key renamed and its
 * words (`FORMER_OWN_KEYS`, `harnessPromptNamed`), and a step frozen on a run record under an old name (`asNamed`).
 */
import type { FieldShape } from 'objects';
import {
  LIST_KEYS,
  refuse,
  type ChangeAction,
  type FileCause,
  type Gathered,
  splitFrontmatter,
  type HarnessPassed,
  type PassedOption,
  type StepAgent,
  type NodeKey,
  type StepSpec,
} from '../step/step.ts';
import {
  flatValue,
  frontmatterOrNull,
  readFrontmatter,
  withKey,
  type FrontmatterEntry,
  type FrontmatterValue,
} from '../frontmatter/frontmatter.ts';
import { ALLOW_EXAMPLE, BUDGET_EXAMPLE, DISALLOW_EXAMPLE, TOOLS_EXAMPLE } from '../keys/index.ts';
import type { AgentOwnKey, HarnessPrompt, RoleKey } from '../agents/agents.ts';
import { DEFAULT_HARNESS, fenceKeyOf, fenceKeysOf, HARNESS_FENCE_KEYS } from '../harness/harness.ts';
import { HARNESS_KNOBS, passRefusal } from 'agent-runtime/vocabulary';

/**
 * The fence keys a file once wrote at the top level, each now under its harness's block: `permissionMode:`, `tools:`, `allowedTools:` and
 * `disallowedTools:` under the default harness's block, `<harness>: { fence: … }`, and `sandbox:` under the sandboxed one's
 * (`fenceKeysOf`). A top-level line is still read as the key in the block of the file's harness (`readKeys`); `nemia start` names each
 * file that writes one (`formerFenceLine`), and `nemia frontmatter rewrite` moves it (`fenceMoved`). Nothing writes one anew: `renderStep`
 * and `renderAgent` write the block (`fencedPairs`), and a step's write leaves one it does not change where it is (`stepTextKept`).
 */
const FORMER_FENCE_KEYS: readonly string[] = HARNESS_FENCE_KEYS;

/**
 * Whether `key` names a harness, whose block a file's frontmatter may hold.
 * @param key A frontmatter key.
 */
export const isHarnessBlock = (key: string) => fenceKeysOf(key) !== undefined;

/** The harness block a frontmatter holds, `<harness>: { fence: … }`: the harness, the line it opens on and the fence keys it sets. */
export type FenceBlock = { harness: string; line: number; keys: string[]; passed?: HarnessPassed };

/**
 * A key's former name, and the name it has now: `disallow:` and `allow:` are the former names of `disallowedTools:` and `allowedTools:`,
 * Claude Code's `--disallowedTools` and `--allowedTools` — a subagent's `disallowedTools:` and `allowedTools:`. A former name is read as
 * the key it is now (`readKeys`), in step files and agent files alike; `nemia start` says which files still use one (`formerKeyLine`);
 * nothing writes one (`renderStep`, `renderAgent`); and a run record whose steps hold the former fields is read under the current ones
 * (`asNamed`). A key renamed adds its line here, and `asNamed` carries it.
 */
export const FORMER_KEYS: Readonly<Record<string, NodeKey & RoleKey>> = { disallow: 'disallowedTools', allow: 'allowedTools' };

/**
 * An agent's own key's former name, and the name it has now: `systemPrompt:` is the former name of `harnessPrompt:`, what becomes of
 * Claude Code's own prompt. No step has the key, so it is not one of `FORMER_KEYS`: `parseAgent` reads either line, its words through
 * `harnessPromptNamed`; `nemia start` names a file still using it (`harnessPromptLine`); nothing writes it (`renderAgent`, the api); and a
 * run record whose agents hold the former field is read under the new one (`asNamed`).
 */
export const FORMER_OWN_KEYS: Readonly<Record<string, AgentOwnKey>> = { systemPrompt: 'harnessPrompt' };

/** The former words of `systemPrompt:`, each the word `harnessPrompt:` says now; `no-coding` kept its name. */
export const FORMER_HARNESS_PROMPTS: Readonly<Record<string, HarnessPrompt>> = { default: 'keep', own: 'replace' };

/**
 * The word a former `systemPrompt:` line says under `harnessPrompt:` (`FORMER_HARNESS_PROMPTS`): `default` is `keep`, `own` is
 * `replace`, any other word is itself, for the reader to judge. For code outside the package that reads a former line the parser did
 * not, as the api's picture of an agent that does not load. Pure.
 * @param word The word the former `systemPrompt:` line says.
 */
export const harnessPromptNamed = (word: string) =>
  (Object.hasOwn(FORMER_HARNESS_PROMPTS, word) ? FORMER_HARNESS_PROMPTS[word] : undefined) ?? word;

/** The mode key a sandboxed file once named its sandbox under, as a cause's `field` names it. */
const MODE_KEY = 'permissionMode';

/**
 * A step's or an agent's lines with a codex `permissionMode:` read as the `sandbox:` it names — `bypassPermissions`, which the engine takes
 * for the widest sandbox, as `danger-full-access` — for a step or agent that runs on `harness`. So a folder, or an agent, that names a
 * codex sandbox under the former key still loads, and `nemia start` names the line to rename (`codexModeLine`). Refused when `sandbox:` is
 * written beside it: on codex the two are one key. Whether the word is a sandbox is the runtime's to say at `nemia start`. Pure.
 * @param file The file the lines are read from, as a refusal names it.
 * @param meta The step's or the agent's lines, by key.
 * @param harness The harness the step or agent runs on, or undefined for the default.
 */
export function codexSandboxNamed<K extends string>(
  file: string,
  meta: Partial<Record<K | 'permissionMode' | 'sandbox', string>>,
  harness: string | undefined,
) {
  const word = meta.permissionMode;
  if (fenceKeyOf(harness) !== 'sandbox' || word === undefined) return meta;
  if (meta.sandbox !== undefined) {
    refuse({
      reason: 'FieldValueDuplicate',
      field: MODE_KEY,
      message: `${file}: \`permissionMode: ${word}\` and \`sandbox: ${meta.sandbox}\` are both set, and on codex they are one key: \`permissionMode:\` is the former name of a codex step's sandbox, and \`sandbox:\` is Codex's own name for it. Keep the \`sandbox:\` line and delete the other.`,
    });
  }
  const { permissionMode: _, ...rest } = meta;
  return { ...rest, sandbox: sandboxNamed(word) } as Partial<Record<K | 'permissionMode' | 'sandbox', string>>;
}

/**
 * A step's lines with `workspace: folder` read as `place: folder`, the key where a step works now: so a folder that says the former line
 * still loads, its step's own keys say `place`, and `nemia start` names the line to rename (`placeLine`). Refused when `place:` is written
 * beside it: the two say one thing, and the file keeps one line. Pure.
 * @param file The step file the lines are read from, as a refusal names it.
 * @param meta The step's lines, by key.
 */
export function placeSpelled<K extends string>(file: string, meta: Partial<Record<K | 'workspace' | 'place', string>>) {
  if (meta.workspace !== 'folder') return meta;
  if (meta.place !== undefined) {
    refuse({
      reason: 'FieldValueDuplicate',
      field: 'workspace',
      message: `${file}: \`workspace: folder\` and \`place: ${meta.place}\` are both set, and they say one thing: \`workspace: folder\` is the former spelling of \`place: folder\`. Delete the \`workspace: folder\` line, and keep \`place:\`.`,
    });
  }
  const { workspace: _, ...rest } = meta;
  return { ...rest, place: 'folder' } as Partial<Record<K | 'workspace' | 'place', string>>;
}

/**
 * What `nemia start` says of a step file that still says `workspace: folder` (`placeSpelled`). The one writer of it.
 * @param file The step file, as the line names it.
 */
export const placeLine = (file: string) =>
  `${file}: \`workspace: folder\` is read as \`place: folder\`, where the step works. The former line is still read; rename it, or save the file from the board, which writes \`place:\`.`;

/** The sandbox a codex permission mode named: itself, or `danger-full-access` for `bypassPermissions`, the engine's alias for it. */
const sandboxNamed = (word: string) => (word === 'bypassPermissions' ? 'danger-full-access' : word);

/**
 * The sandbox a codex file's former `permissionMode: <word>` is read as. For code outside the package that reads a file's lines the
 * parser did not read — the api's picture of an agent that does not load — so it reads the former line as the parser would. Pure.
 * @param word The word the former mode line says.
 */
export const formerSandbox = (word: string) => sandboxNamed(word);

/**
 * The fence a step asks its harness for: the engine's task calls both `permissionMode`, Claude Code's permission mode and Codex's sandbox,
 * and a step has at most one of the two (`wordOf`). What the tick files as `config.permissionMode`. Pure.
 * @param step The step, with its permission mode and its sandbox where it sets them.
 */
export const modeOf = (step: Pick<StepSpec, 'permissionMode' | 'sandbox'>) => step.sandbox ?? step.permissionMode;

/** The name a key was written under, for a key read under a former one (`FORMER_KEYS`), by the key it is now. */
export type Spelled = Partial<Record<string, string>>;

/** The key a frontmatter line names: its own, or the one its former name is now (`FORMER_KEYS`). */
const keyNamed = (written: string) => (Object.hasOwn(FORMER_KEYS, written) ? FORMER_KEYS[written] : undefined) ?? written;

/**
 * The frontmatter as key → value: every key a key `refusal` does not refuse — a key a step has, or an agent — set once, to something. The
 * block is read as YAML (`readFrontmatter`), which refuses one in the former line form, naming its line and the YAML to write; a list on a
 * key that holds one (`LIST_KEYS`) reads as the comma string, `tools: [Read, Grep]` as `Read, Grep`, and a list on any other key is refused
 * (`flatValue`). A key under its former name (`FORMER_KEYS`) is read as the key, and `spelled` says under which name, so a refusal quotes
 * the line as written. A key set twice, under either name, is refused rather than last-one-wins: both values are something the author
 * meant, and a step would wait on half of what it was written to wait on.
 *
 * A harness's block, `<harness>: { fence: { permissionMode: <mode>, tools: [Read] } }`, is read into the same keys, each a key of that
 * harness's fence (`fenceKeysOf`), and handed back as `block`: whether it is the file's harness is the caller's to judge
 * (`fenceBlockRefusal`). A fence key at the top level is its former spelling (`FORMER_FENCE_KEYS`), still read; one written both ways is
 * refused, naming both. A block holding anything but `fence`, a fence key the harness does not take, and two blocks are refused.
 *
 * The block also holds `env:`, a map of variables of the harness's environment, and `options:`, a map of flags of the harness's own,
 * handed back in `block.passed` (`blockPassed`): neither is a key of a step, so no word of them is Nemia's, and the runtime says which it
 * refuses (`passRefusal`). What is wrong inside a block is refused at the block's own key, `<harness>`, the line of the file it is under.
 *
 * A key in `maps` may hold a map, kept as its JSON text for its own reader (`route:`, `routeOf` in `step-file.ts`).
 * @param step The file the block is read from, as a refusal names it.
 * @param block The frontmatter's text, between its fences.
 * @param refusal Why a key is refused in this file, given the key and the block's own entries: its words, and the word it is about with
 *   those near it where the file's reader suggests any; undefined for a key it takes.
 * @param maps The keys that may hold a map; none when not given.
 * @param gather Where the problems of the lines are kept, a line refused being left out and the rest read on; none, and the first problem
 *   of a line is thrown.
 */
export function readKeys<K extends string>(
  step: string,
  block: string,
  refusal: (key: string, entries: readonly FrontmatterEntry[]) => Pick<FileCause, 'message' | 'about'> | undefined,
  maps: readonly string[] = [],
  gather?: Gathered,
) {
  const meta: Partial<Record<K, string>> = {};
  const spelled: Spelled = {};
  let fenced: FenceBlock | undefined;
  const { entries } = readFrontmatter(step, block);
  const place = { line: 0, column: 1 };
  const setLine = (entry: FrontmatterEntry, written: string, inBlock: string | undefined) => {
    const key = keyNamed(written);
    place.line = entry.line;
    const refused = refusal(key, entries);
    if (refused !== undefined) refuse({ reason: 'FieldValueNotSupported', field: key, ...place, ...refused });
    if (Object.hasOwn(meta, key)) {
      const first = spelled[key] ?? key;
      const blocked = inBlock ?? (fenced?.keys.includes(key) ? fenced.harness : undefined);
      if (blocked !== undefined)
        refuse({ reason: 'FieldValueDuplicate', field: key, ...place, message: bothSpellings(step, key, blocked) });
      if (first !== written) {
        refuse({
          reason: 'FieldValueDuplicate',
          field: key,
          ...place,
          message: `${step}: \`${key}\` is set twice, as \`${first}:\` and as \`${written}:\` — \`${first === key ? written : first}:\` is its former name, and reads as \`${key}:\`. Keep the \`${key}:\` line and delete the other.`,
        });
      }
      refuse({
        reason: 'FieldValueDuplicate',
        field: key,
        ...place,
        message: `${step}: \`${written}\` is set twice, and a step that says two things says nothing. Keep one line${key === 'after' ? ' and list every step on it: `after: a, b`' : ''}.`,
      });
    }
    const value = keyValue(step, { ...entry, key }, maps);
    if (!value) refuse({ reason: 'FieldValueRequired', field: key, ...place, message: noValue(step, key, written) });
    meta[key as K] = value;
    if (written !== key) spelled[key] = written;
    if (inBlock !== undefined) fenced?.keys.push(key);
  };
  const set = (entry: FrontmatterEntry, written: string, inBlock: string | undefined) =>
    gather === undefined ? setLine(entry, written, inBlock) : gather.run(() => setLine(entry, written, inBlock));
  for (const entry of entries) {
    if (!isBlockEntry(entry)) {
      set(entry, entry.key, undefined);
      continue;
    }
    if (fenced !== undefined) {
      const twice = () =>
        refuse({
          reason: 'FieldValueDuplicate',
          field: entry.key,
          line: entry.line,
          column: 1,
          message: twoBlocks(step, fenced?.harness ?? '', entry.key),
        });
      if (gather === undefined) twice();
      gather?.run(twice);
      continue;
    }
    fenced = { harness: entry.key, line: entry.line, keys: [], ...passedOf(blockPassed(step, entry)) };
    for (const [key, value] of blockFence(step, entry)) set({ key, value, line: entry.line }, key, entry.key);
  }
  return { meta, spelled, ...(fenced && { block: fenced }) };
}

/** The keys in `maps` whose value is a list of maps, kept as its JSON text too: `checks:`. */
const LIST_OF_MAPS: readonly string[] = ['checks'];

/**
 * Whether the loader keeps the value `value` of the key `key` as its JSON text, left to the key's own reader: a map on a key in
 * `maps`, or a list on one of them that holds a list of maps (`checks:`). The one rule for every reading of a step's keys, the
 * loader's and a Workflow's spec (`workflowSpecOf`, which carries a `gate:` as the map itself), so the two never disagree on a key's shape.
 * @param key The frontmatter key.
 * @param value Its value as the frontmatter reads it.
 * @param maps The keys whose value may be a map.
 */
export const keptAsJson = (key: string, value: unknown, maps: readonly string[]) =>
  maps.includes(key) && typeof value === 'object' && (!Array.isArray(value) || LIST_OF_MAPS.includes(key));

/** A key's value as a line holds it (`flatValue`), or the JSON text of a map on a key in `maps`, left to its own reader. */
const keyValue = (step: string, entry: FrontmatterEntry, maps: readonly string[]) =>
  keptAsJson(entry.key, entry.value, maps) ? JSON.stringify(entry.value) : flatValue(step, entry, LIST_KEYS.includes(entry.key));

/** Refused: a fence key written both at the top level, its former spelling, and under its harness's block. */
const bothSpellings = (step: string, key: string, harness: string) =>
  `${step}: \`${key}\` is set twice, at the top level and under \`${harness}: { fence: … }\` — the top-level line is its former spelling, and reads as the block's. Keep the block's and delete the other line: nemia frontmatter rewrite <folder> moves a top-level fence key into its block.`;

/** Whether a frontmatter entry is a harness's block: a key naming a harness, holding a map. */
const isBlockEntry = (entry: FrontmatterEntry) =>
  isHarnessBlock(entry.key) && typeof entry.value === 'object' && !Array.isArray(entry.value);

/**
 * The fence keys and values a harness's block `entry` holds, or refused: a key of the block other than `fence`, a `fence` that is not a
 * map, and a key the harness's fence does not take (`fenceKeysOf`).
 */
function blockFence(step: string, entry: FrontmatterEntry) {
  const harness = entry.key;
  const map = entry.value as Readonly<Record<string, FrontmatterValue>>;
  const other = Object.keys(map).find((key) => key !== 'fence' && key !== 'env' && key !== 'options');
  if (other !== undefined) refuse({ reason: 'FieldValueNotSupported', field: harness, message: blockKeyRefused(step, harness, other) });
  const fence = map.fence;
  if (fence === undefined) return [];
  const takes = fenceKeysOf(harness);
  if (takes === undefined)
    refuse({
      reason: 'FieldValueRequired',
      field: harness,
      message: `${step}: \`${harness}:\` names no harness, so its block holds no fence: delete the block, or name a harness`,
    });
  if (typeof fence !== 'object' || Array.isArray(fence))
    refuse({ reason: 'FieldValueInvalid', field: harness, message: fenceNotMap(step, harness, takes) });
  const keys = Object.entries(fence as Readonly<Record<string, FrontmatterValue>>);
  const untaken = keys.find(([key]) => !takes.includes(key));
  if (untaken !== undefined)
    refuse({ reason: 'FieldValueNotSupported', field: harness, message: fenceKeyRefused(step, harness, untaken[0], takes) });
  return keys;
}

/** `passed` as a block's own field, or nothing where it passes nothing. */
const passedOf = (passed: HarnessPassed | undefined) => (passed === undefined ? {} : { passed });

/** The variables Nemia sets on every session itself, by family: the session's own token and memory, its files, where it is served. */
export const NEMIA_VARIABLE_PREFIXES: readonly string[] = ['WF_', 'NEMIA_'];

/** The keys of a block's `options` that a word of Nemia's gives, each with the word to write instead. */
export const NEMIA_OPTIONS: Readonly<Record<string, string>> = {
  appendSystemPromptFile: '`harnessPrompt:` on the agent',
  systemPromptFile: '`harnessPrompt:` on the agent',
  codeMode: '`codeMode:`',
  tracing: '`tracing:`',
  env: "the block's `env:` map",
};

/** A variable's name as a shell and `env` take one: a letter or an underscore first, then letters, digits and underscores. */
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A flag's key as the runtime takes it: camelCase, two letters or more. */
const OPTION_KEY = /^[a-z][a-zA-Z0-9]+$/;

/** The runtime's refusal of passing `name` through to `harness`, or `undefined` where it passes or the harness has no knobs. */
function passedRefusal(harness: string, kind: 'env' | 'option', name: string) {
  const knobs = Object.hasOwn(HARNESS_KNOBS, harness) ? HARNESS_KNOBS[harness] : undefined;
  return knobs === undefined ? undefined : passRefusal(knobs, kind, name);
}

/** The line a refusal about `name`, an entry of the block `key` of `harness`, names. */
const entryAt = (step: string, harness: string, key: string, name: string) => `${step}: \`${harness}: { ${key}: { ${name}: … } }\``;

/** The entries of the map `key` of a harness's block `entry`, or none; refused where it is no map. */
function mapOf(step: string, entry: FrontmatterEntry, key: 'env' | 'options') {
  const value = (entry.value as Readonly<Record<string, FrontmatterValue>>)[key];
  if (value === undefined) return [];
  if (typeof value !== 'object' || Array.isArray(value))
    refuse({
      reason: 'FieldValueInvalid',
      field: entry.key,
      message: `${step}: \`${entry.key}: { ${key}: … }\` is a map, each entry on a line of its own, indented under \`${key}:\`.`,
    });
  return Object.entries(value as Readonly<Record<string, FrontmatterValue>>);
}

/** The variable `name` of a block's `env`, valued `value`, as text, or refused: Nemia's own, then the runtime's (`passRefusal`). */
function variableOf(step: string, harness: string, name: string, value: FrontmatterValue) {
  const at = entryAt(step, harness, 'env', name);
  if (!VARIABLE_NAME.test(name))
    refuse({
      reason: 'FieldValueInvalid',
      field: harness,
      message: `${at} is no variable's name: a letter or an underscore, then letters, digits and underscores. Correct the name.`,
    });
  if (typeof value !== 'string')
    refuse({
      reason: 'FieldValueInvalid',
      field: harness,
      message: `${at} holds a list or a map, and a variable is text. Give its value as text — \`${name}: '1'\` — or delete the line.`,
    });
  if (NEMIA_VARIABLE_PREFIXES.some((prefix) => name.startsWith(prefix)))
    refuse({
      reason: 'FieldValueInvalid',
      field: harness,
      message: `${at} is a variable Nemia sets on every session (\`WF_…\`, \`NEMIA_…\`): the session's token, memory, files and place. Delete the line.`,
    });
  const refused = passedRefusal(harness, 'env', name);
  if (refused !== undefined) refuse({ reason: 'FieldValueInvalid', field: harness, message: `${at} is refused. ${refused.message}` });
  return value;
}

/** The flag `name` of a block's `options`, valued `value`, as a flag takes it, or refused: Nemia's own, then the runtime's. */
function optionOf(step: string, harness: string, name: string, value: FrontmatterValue) {
  const at = entryAt(step, harness, 'options', name);
  if (!OPTION_KEY.test(name))
    refuse({
      reason: 'FieldValueNotSupported',
      field: harness,
      message: `${at} is no flag's name in camelCase: \`--fallback-model\` is \`fallbackModel\`. Correct the key.`,
    });
  if (Object.hasOwn(NEMIA_OPTIONS, name))
    refuse({
      reason: 'FieldValueInvalid',
      field: harness,
      message: `${at} is a word Nemia has: write ${NEMIA_OPTIONS[name]} instead, and delete the line.`,
    });
  const list = Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string' && v !== '');
  if (!(typeof value === 'string' && value !== '' && value !== 'false') && !list)
    refuse({
      reason: 'FieldValueRequired',
      field: harness,
      message: `${at} gives no value a flag takes: text, \`true\` for the flag alone, or a list of text. \`false\`, an empty line and a map are not flags — delete the line.`,
    });
  const refused = passedRefusal(harness, 'option', name);
  if (refused !== undefined) refuse({ reason: 'FieldValueInvalid', field: harness, message: `${at} is refused. ${refused.message}` });
  return list ? (value as string[]) : value === 'true' ? true : (value as string);
}

/**
 * The `env` and `options` a harness's block `entry` holds, each a map the runtime's own refusal judges (`passRefusal`) after Nemia's
 * own: a variable the layers above set (`NEMIA_VARIABLE_PREFIXES`) or a flag a word of Nemia's gives (`NEMIA_OPTIONS`). Undefined where it
 * holds neither. A value of `env` is text; a value of `options` is text, `true` for the flag alone, or a list of text — `false` and a map
 * are refused, since the harness's command line has no form for them.
 * @param step The file, as a refusal names it.
 * @param entry The harness's block, a map.
 */
function blockPassed(step: string, entry: FrontmatterEntry) {
  const harness = entry.key;
  const env: Record<string, string> = {};
  for (const [name, value] of mapOf(step, entry, 'env')) env[name] = variableOf(step, harness, name, value);
  const options: Record<string, PassedOption> = {};
  for (const [name, value] of mapOf(step, entry, 'options')) options[name] = optionOf(step, harness, name, value);
  const passed = {
    ...(Object.keys(env).length > 0 && { env }),
    ...(Object.keys(options).length > 0 && { options }),
  } satisfies HarnessPassed;
  if (Object.keys(passed).length > 0 && !Object.hasOwn(HARNESS_KNOBS, harness))
    refuse({
      reason: 'FieldValueRequired',
      field: harness,
      message: `${step}: \`${harness}:\` names no harness whose environment and flags a step passes through. Name a harness, or delete \`env\` and \`options\`.`,
    });
  return Object.keys(passed).length > 0 ? passed : undefined;
}

/** Refused: two harness blocks in one file, which runs on one harness. */
const twoBlocks = (file: string, first: string, second: string) =>
  `${file}: \`${first}:\` and \`${second}:\` are both set, and a file runs on one harness, whose block holds its fence. Keep the block of the harness it runs on — its \`harness:\` line, \`${DEFAULT_HARNESS}\` without one — and delete the other.`;

/** Refused: a key under a harness's block other than `fence`. */
const blockKeyRefused = (file: string, harness: string, key: string) =>
  `${file}: \`${harness}: { ${key}: … }\` — a harness's block in a step or agent file holds its \`fence\`, its \`env\` and its \`options\` alone. Write \`${key}:\` at the top level, or delete it.`;

/** Refused: a harness's `fence` that is not a map of its keys. */
const fenceNotMap = (file: string, harness: string, takes: readonly string[]) =>
  `${file}: \`${harness}: { fence: … }\` is a map of the harness's fence keys — ${takes.join(', ')} — each on a line of its own, indented under \`fence:\`.`;

/** Refused: a key in a harness's fence that the harness does not take. */
const fenceKeyRefused = (file: string, harness: string, key: string, takes: readonly string[]) =>
  `${file}: \`${harness}: { fence: { ${key}: … } }\` — ${harness}'s fence takes ${takes.map((k) => `\`${k}\``).join(', ')}, and not \`${key}\`. Correct the key, or move it into the block of the harness that takes it.`;

/**
 * Why a file's harness block (`readKeys`) is refused, or `undefined` when it is the block of `harness`, the harness the file runs on — its
 * own `harness:` line, its agent's, or the default. A block for another harness would fence a session that never starts.
 * @param file The file, as the refusal names it.
 * @param block The harness block its frontmatter holds, or undefined for none.
 * @param harness The harness the file runs on.
 */
function fenceBlockRefusal(file: string, block: FenceBlock | undefined, harness: string) {
  if (block === undefined || block.harness === harness) return undefined;
  const takes = fenceKeysOf(harness);
  return `${file}:${block.line}: \`${block.harness}: { fence: … }\` fences a session on ${block.harness}, and this file runs on ${harness}. Name the block \`${harness}:\` with ${harness}'s fence keys${takes ? ` (${takes.join(', ')})` : ''}, or set \`harness: ${block.harness}\`.`;
}

/**
 * Refuses a file's harness block that is not the block of the harness it runs on (`fenceBlockRefusal`): the first of `harnesses` given —
 * its own `harness:` line, its agent's — else the default.
 * @param file The file, as the refusal names it.
 * @param block The harness block its frontmatter holds, or undefined for none.
 * @param harnesses The harnesses the file may name, first its own `harness:` line, then its agent's; each undefined where none is said.
 */
export function refuseFenceBlock(file: string, block: FenceBlock | undefined, ...harnesses: Array<string | undefined>) {
  const runsOn = harnesses.map((harness) => harness?.trim()).find(Boolean) ?? DEFAULT_HARNESS;
  const why = fenceBlockRefusal(file, block, runsOn);
  if (why !== undefined) refuse({ reason: 'FieldValueInvalid', field: block?.harness, message: why });
}

/**
 * Pairs a writer hands `renderFrontmatter`, with each fence key (`FORMER_FENCE_KEYS`) moved under the block of the harness whose fence
 * takes it (`fenceKeysOf`) — `permissionMode` and the tool lists under one harness's, `sandbox` under the other's — written where the
 * first of them was: `[harness, { fence: { … } }]`. Each value is as the pair had it. What `renderStep` and `renderAgent` write. Where the
 * file says the harness it runs on (`runsOn`), a key of another harness's fence is left at the top level, so the parser refuses it in the
 * words of the key's reader, which name the draft's own line, rather than a block the person never wrote.
 * @param pairs The key and value pairs a writer would write, in order.
 * @param runsOn The harness the file says it runs on, or undefined where it says none.
 * @param passed The variables and flags the file passes through, written as the block's `env` and `options` of the harness it runs on
 *   (the default harness where it says none).
 */
export function fencedPairs(pairs: ReadonlyArray<readonly [string, FrontmatterValue]>, runsOn?: string, passed?: HarnessPassed | null) {
  const blocks = new Map<string, Record<string, FrontmatterValue>>();
  const out: Array<readonly [string, FrontmatterValue]> = [];
  for (const [key, value] of pairs) {
    const harness = FORMER_FENCE_KEYS.includes(key) ? harnessTaking(key) : undefined;
    if (harness === undefined || (runsOn !== undefined && fenceKeysOf(runsOn) !== undefined && harness !== runsOn)) {
      out.push([key, value]);
      continue;
    }
    let fence = blocks.get(harness);
    if (fence === undefined) {
      fence = {};
      blocks.set(harness, fence);
      out.push([harness, { fence }]);
    }
    fence[key] = value;
  }
  const given = passedBlock(passed);
  if (given === undefined) return out satisfies Array<readonly [string, FrontmatterValue]>;
  const harness = runsOn !== undefined && fenceKeysOf(runsOn) !== undefined ? runsOn : DEFAULT_HARNESS;
  const at = out.findIndex(([key]) => key === harness);
  const block = at < 0 ? undefined : out[at]?.[1];
  if (at >= 0 && typeof block === 'object' && !Array.isArray(block))
    out[at] = [harness, { ...(block as Record<string, FrontmatterValue>), ...given }];
  else out.push([harness, given]);
  return out satisfies Array<readonly [string, FrontmatterValue]>;
}

/** What a block holds of `passed`: its `env` and its `options`, each as the file writes it (`true` as the word), or nothing for none. */
const passedBlock = (passed: HarnessPassed | null | undefined) => {
  const env = passed?.env === undefined || Object.keys(passed.env).length === 0 ? undefined : passed.env;
  const options =
    passed?.options === undefined || Object.keys(passed.options).length === 0
      ? undefined
      : Object.fromEntries(Object.entries(passed.options).map(([key, value]) => [key, value === true ? 'true' : value]));
  return env === undefined && options === undefined ? undefined : { ...(env && { env }), ...(options && { options }) };
};

/** The harness whose fence takes key `key` (`fenceKeysOf`): each fence key is one harness's. */
const harnessTaking = (key: string) => Object.keys(HARNESS_KNOBS).find((harness) => fenceKeysOf(harness)?.includes(key));

/** Why a key written with no value is refused, and what to write: the command, the tools or the dollars it takes, or the line deleted. */
const noValue = (step: string, key: string, written: string) =>
  key === 'check'
    ? `${step}: \`check\` has no value. Give the command that must exit 0 in the step's workspace — \`check: npm test\` — or delete the line, and the step runs no check.`
    : key === 'tools'
      ? `${step}: \`tools\` has no value, which reads as every tool to one person and as none to another. Name the tools the session may have — ${TOOLS_EXAMPLE} — or delete the line, and the step has the harness's own set.`
      : key === 'disallowedTools'
        ? `${step}: \`${written}\` has no value, which denies nothing and reads as a fence. Name what the session may not have — ${DISALLOW_EXAMPLE} — or delete the line, and the step is denied nothing beyond the checkout's settings.`
        : key === 'allowedTools'
          ? `${step}: \`${written}\` has no value, which allows nothing and reads as a permission. Name what the session may do without being asked — ${ALLOW_EXAMPLE} — or delete the line, and the step may do only what its \`permissionMode\` allows by itself.`
          : key === 'budget'
            ? `${step}: \`budget\` has no value, which reads as no cap to one person and as nothing to spend to another. Give the most the step's tries may cost together, in dollars — ${BUDGET_EXAMPLE} — or delete the line, and the step has no budget.`
            : `${step}: \`${key}\` has no value. Delete the line rather than leaving it blank — an empty key is not the same as an absent one.`;

/** A file's frontmatter as it reads (`readFrontmatter`), or null for a file with none, one that never closes, or one it refuses. */
function frontmatterOf(text: string) {
  try {
    const { block } = splitFrontmatter('', text);
    return block === null ? null : frontmatterOrNull(block);
  } catch {
    return null;
  }
}

/**
 * The value a file's frontmatter gives `key`, read as the parser reads it (`readFrontmatter`): its text, a list as the comma string — or
 * `undefined` for a file with no such key, an empty one, one that holds a map, or whose frontmatter never closes or reads in neither form
 * (the parser refuses it). A fence key (`FORMER_FENCE_KEYS`) is read under a harness's block, `<harness>: { fence: … }`, where the top
 * level has none, unless `top` asks for the top-level line alone. Never throws: for a listing, which names what a file says before the
 * parser judges it. `agent : coder` names `coder`.
 * @param text The file's whole text.
 * @param key The key whose value is read.
 * @param top Whether to read the top-level line alone, never a harness's block; false when not given.
 */
export function frontmatterKey(text: string, key: string, top = false) {
  const entries = frontmatterOf(text)?.entries ?? [];
  const found = entries.find((entry) => entry.key === key)?.value;
  const value =
    found !== undefined || top || !FORMER_FENCE_KEYS.includes(key)
      ? found
      : entries.flatMap((entry) => (isHarnessBlock(entry.key) ? [fenceOfBlock(entry.value)?.[key]] : [])).find((v) => v !== undefined);
  if (typeof value === 'string') return value || undefined;
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value.join(', ') || undefined;
  return undefined;
}

/**
 * What a file's harness block passes through (`env` and `options`), read as the parser reads it — or `undefined` for a file with none,
 * or one the parser refuses. Never throws: for `writeAgent`, which keeps what a draft that does not say leaves as the file has it.
 * @param text The file's whole text.
 */
export function passedIn(text: string) {
  try {
    const { block } = splitFrontmatter('', text);
    return block === null ? undefined : readKeys('', block, () => undefined).block?.passed;
  } catch {
    return undefined;
  }
}

/** The fence map a harness block's value holds, or `undefined` for one that holds none. */
const fenceOfBlock = (value: FrontmatterValue) => {
  if (typeof value !== 'object' || Array.isArray(value)) return undefined;
  const fence = (value as Readonly<Record<string, FrontmatterValue>>).fence;
  return typeof fence === 'object' && !Array.isArray(fence) ? (fence as Readonly<Record<string, FrontmatterValue>>) : undefined;
};

/**
 * The fence keys a file's frontmatter still writes at the top level (`FORMER_FENCE_KEYS`), in the order it writes them.
 * @param text The file's whole text.
 */
export function formerFenceIn(text: string) {
  return (frontmatterOf(text)?.entries ?? []).flatMap(({ key }) => (FORMER_FENCE_KEYS.includes(key) ? [key] : []));
}

/**
 * What `nemia start` says of a file that still writes fence key `key` at the top level (`formerFenceIn`). The one writer of it.
 * @param file The file, as the line names it.
 * @param key The fence key it writes at the top level.
 */
export const formerFenceLine = (file: string, key: string) =>
  `${file}: \`${key}:\` at the top level is read as the fence of the file's harness, \`<harness>: { fence: { ${key}: … } }\`. The former line is still read; move it into the block: nemia frontmatter rewrite <folder>.`;

/**
 * What `nemia start` says of an agent file with no `overridable:` line, whose steps may override everything a step may change of its agent
 * (`offerRefusal`). The one writer of it.
 * @param file The agent file, as the line names it.
 */
export const overridableLine = (file: string) =>
  `${file}: no \`overridable:\` line, so a step may override every key it takes from this agent, its fence narrowed, skills and MCP servers added; the harness's properties (model, effort, context, harness) it always may. Say what a step may override of the rest — \`overridable: [output, fence, skills]\` — and a step that writes anything else is refused at load.`;

/**
 * The block a top-level fence key moves into: the harness whose fence takes it (`harnessTaking`), and for the mode key one harness takes
 * and another reads as its former spelling (`codexSandboxNamed`), the harness the file runs on, whose own mode key it becomes. Undefined
 * for that key where the file's harness is not known: it stays where it is.
 */
function movedTo(key: string, value: FrontmatterValue, harness: string | undefined) {
  if (key !== MODE_KEY) {
    const block = harnessTaking(key);
    return block === undefined ? undefined : { block, key, value };
  }
  const takes = harness === undefined ? undefined : fenceKeysOf(harness);
  if (harness === undefined || takes === undefined) return undefined;
  if (takes[0] !== 'sandbox') return { block: harness, key, value };
  return { block: harness, key: 'sandbox', value: typeof value === 'string' ? sandboxNamed(value) : value };
}

/**
 * A file's text with each top-level fence key (`FORMER_FENCE_KEYS`) moved into the block of the harness whose fence takes it (`movedTo`),
 * every value as it was, and `changed`; `kept`, the keys left at the top level because the harness they belong to is not known — the
 * mode key two harnesses read, where `harness` is undefined. A file whose fence is already in its block is returned as it is. What
 * `nemia frontmatter rewrite` writes after the line form. Refused where the block cannot be written so it reads back the same.
 * @param name The file's name, as a refusal names it.
 * @param text The file's whole text.
 * @param harness The harness the file runs on, or undefined where it is not known.
 */
export function fenceMoved(name: string, text: string, harness: string | undefined) {
  const { block } = splitFrontmatter(name, text);
  if (block === null) return { text, changed: false, kept: [] };
  const read = readFrontmatter(name, block);
  const top = read.entries.filter(({ key }) => FORMER_FENCE_KEYS.includes(key));
  if (!top.length) return { text, changed: false, kept: [] };
  const fences = new Map<string, Record<string, FrontmatterValue>>();
  const blocks = new Map<string, FrontmatterValue>();
  for (const entry of read.entries.filter(({ key }) => isHarnessBlock(key))) {
    fences.set(entry.key, { ...fenceOfBlock(entry.value) });
    blocks.set(entry.key, entry.value);
  }
  const kept: string[] = [];
  const touched = new Set<string>();
  let moved = block;
  for (const { key, value } of top) {
    const to = movedTo(key, value, harness);
    if (to === undefined) {
      kept.push(key);
      continue;
    }
    fences.set(to.block, { ...fences.get(to.block), [to.key]: to.value });
    touched.add(to.block);
    moved = withKey(name, moved, key, undefined);
  }
  if (moved === block) return { text, changed: false, kept };
  for (const at of touched) {
    const fence = fences.get(at);
    const held = blocks.get(at);
    const beside = typeof held === 'object' && !Array.isArray(held) ? held : {};
    if (fence !== undefined) moved = withKey(name, moved, at, { ...(beside as Record<string, FrontmatterValue>), fence });
  }
  const open = text.indexOf(block);
  return { text: `${text.slice(0, open)}${moved}${text.slice(open + block.length)}`, changed: true, kept };
}

/**
 * The former key names (`FORMER_KEYS`) a file's frontmatter still uses, in the order it uses them — none for a file whose frontmatter never
 * closes, or reads in neither form.
 * @param text The file's whole text.
 */
export function formerKeysIn(text: string) {
  return (frontmatterOf(text)?.entries ?? []).flatMap(({ key }) => (Object.hasOwn(FORMER_KEYS, key) ? [key] : []));
}

/**
 * Why a former name is not written: read from a file, it is never put in one (`renderStep`, `renderAgent`). What sends one is a stale form
 * — a board page drawn when the key had its former name — and its save is refused rather than written under a name the file would then
 * carry on.
 * @param file The file the save was sent for.
 * @param former The key's former name, as the save sent it.
 */
export const formerKeyWritten = (file: string, former: string) =>
  `${file}: \`${former}\` is \`${renamed(former)}\`'s former name, which a file may still say but nothing writes. Send \`${renamed(former)}\` — a page that sends the former name is stale: reload it, and save again.`;

/** The key a former name is now, a step's (`FORMER_KEYS`) or an agent's own (`FORMER_OWN_KEYS`). */
const renamed = (former: string) => FORMER_KEYS[former] ?? FORMER_OWN_KEYS[former];

/**
 * The cause of a codex `permissionMode` (`formerSandbox`) that is written, on that key, as `formerKeyWritten` says of a former name: read
 * from a file, it is `sandbox:` on the step (`codexSandboxNamed`), and nothing puts it in one — `renderStep`, `renderAgent`, and
 * `writeWorkflow` for a step whose harness is its agent's. What sends one is a stale form that still names a codex sandbox as
 * `permissionMode`, or a step moved onto codex that kept its Claude Code mode, which a file would read as its sandbox. It names no word for
 * the sandbox: which words are one is the runtime's to say at `nemia start`.
 * @param file The file the save was sent for.
 * @param word The mode the save sent in the fence's mode key.
 */
export const codexModeWritten = (file: string, word: string) =>
  ({
    reason: 'FieldValueNotSupported',
    field: MODE_KEY,
    message: `${file}: \`permissionMode: ${word}\` on a step that runs on codex is the former name of \`sandbox:\` there, which a file may still say but nothing writes. Send the sandbox as \`sandbox:\` instead: a page that sends the former name is stale — reload it, and save again; and a step moved onto codex from Claude Code keeps its permission mode — clear it, and set the sandbox.`,
  }) satisfies FileCause;

/**
 * What `nemia start` says of a file whose codex step or agent still names its sandbox as `permissionMode:`. The one writer of it.
 * @param file The file, as the line names it.
 * @param word The mode its mode line says.
 */
export const codexModeLine = (file: string, word: string) =>
  `${file}: \`permissionMode: ${word}\` is read as \`sandbox: ${sandboxNamed(word)}\`, Codex's own name for its sandbox. The former line is still read; rename it, or save the file from the board, which writes \`sandbox:\`.`;

/**
 * What `nemia start` says of a file that still writes a key under its former name: that it is still read, as what, and what to write. The
 * one writer of it.
 * @param file The file, as the line names it.
 * @param former The key's former name, as the file writes it.
 */
export const formerKeyLine = (file: string, former: string) =>
  `${file}: \`${former}:\` is read as \`${FORMER_KEYS[former]}:\`, Claude Code's name for it. The former name is still read; rename the line, or save the file from the board, which writes the new name.`;

/**
 * What `nemia start` says of an agent file that still says `systemPrompt:` (`FORMER_OWN_KEYS`), and as what it is read. The one writer of
 * it.
 * @param file The agent file, as the line names it.
 * @param word The word its `systemPrompt:` line says.
 */
export const harnessPromptLine = (file: string, word: string) =>
  `${file}: \`systemPrompt: ${word}\` is read as \`harnessPrompt: ${harnessPromptNamed(word)}\`, what becomes of Claude Code's own prompt. The former line is still read; rename it, or save the file from the board, which writes \`harnessPrompt:\`.`;

/**
 * A step as a record holds it: a `StepSpec` whose agent's `keys` may still name a key by its former name (`FORMER_KEYS`), and whose agent
 * may still hold its harness prompt as `systemPrompt` (`FORMER_OWN_KEYS`), in a former word, and whose place may still be `workspace:
 * 'folder'` (`placeSpelled`).
 */
export type FrozenStep = Omit<StepSpec, 'agent' | 'kind' | 'routes' | 'output'> & {
  kind?: StepSpec['kind'];
  output?: Omit<NonNullable<StepSpec['output']>, 'shapes'> & { shapes?: Readonly<Record<string, FieldShape | 'cards'>> };
  routes?: readonly string[] | Readonly<Record<string, string[]>>;
  when?: readonly string[];
  ends?: readonly string[];
  workspace?: string;
  card?: ChangeAction | 'backlog' | 'given' | 'routed';
  agent?: Omit<StepAgent, 'keys'> & { keys: string[]; systemPrompt?: string };
};

/**
 * Whether a frozen step names no key by a former name (`FORMER_KEYS`): on its fields, in its agent's `keys` or in its agent's `given`; and
 * its agent holds no former `systemPrompt` (`FORMER_OWN_KEYS`); and it says no `workspace`, there (any) or
 * in its agent's `given`.
 */
function isNamed(step: FrozenStep): step is StepSpec {
  if (step.agent && Object.hasOwn(step.agent, 'systemPrompt')) return false;
  if (step.card !== undefined || Object.values(step.output?.shapes ?? {}).some((shape) => (shape as string) === 'cards')) return false;
  if (Object.hasOwn(step, 'workspace') || isFormerWorkspace((step.agent?.given as Record<string, unknown> | undefined)?.workspace))
    return false;
  return [...Object.keys(step), ...(step.agent?.keys ?? []), ...Object.keys(step.agent?.given ?? {})].every((key) => keyNamed(key) === key);
}

/**
 * A frozen agent's harness prompt under its name now: its former `systemPrompt`, in the word it is now (`harnessPromptNamed`), unless it
 * holds `harnessPrompt` too, which is kept.
 */
function harnessPromptAsNamed(agent: NonNullable<FrozenStep['agent']>) {
  const { systemPrompt: former, ...rest } = agent;
  if (former === undefined || rest.harnessPrompt !== undefined) return rest;
  return { ...rest, harnessPrompt: harnessPromptNamed(former) as HarnessPrompt };
}

/** Whether a frozen `workspace` is a former spelling: `folder`, now `place: 'folder'`. */
const isFormerWorkspace = (workspace: unknown) => workspace === 'folder';

/**
 * A step's fields, or its agent's `given`, under the names their keys have now (`FORMER_KEYS`), a `workspace: 'folder'` as `place:
 * 'folder'` (`placeSpelled`) a field under both keeps the new one's.
 */
function renamedFields(fields: object) {
  const renamed = Object.fromEntries(
    Object.entries(fields)
      .filter(([key]) => keyNamed(key) === key || !Object.hasOwn(fields, keyNamed(key)))
      .map(([key, value]) => [keyNamed(key), value]),
  );
  const { workspace, ...rest } = renamed;
  return workspace === 'folder' ? { place: 'folder', ...rest } : rest;
}

/**
 * A step frozen with `card: given` or `card: routed`, retired, read as a node that starts its run with `brief: card`, or with the default
 * brief: the card word is left off, the node's `brief:` says what `given` said. One frozen with `card: backlog`, retired, is read as a card
 * node with no list, which sends the run's own card back as it did. One frozen with `card: create | patch | delete` over a list, retired
 * since each item names its own action, keeps its verb as `formerAction`, the action of an item its closeout wrote with none; with no list
 * it is a node that sends the run's own card back. Removed once no run holds a step frozen with a `card:`.
 */
function cardAsNamed(step: FrozenStep) {
  const { card, ...rest } = step;
  if (card === undefined) return step;
  if (card === 'given') return { ...rest, brief: 'card' as const };
  if (card === 'create' || card === 'patch' || card === 'delete')
    return rest.forEach === undefined ? { ...rest, kind: rest.kind ?? ('card' as const) } : { ...rest, formerAction: card };
  if (card === 'backlog') return { ...rest, kind: rest.kind ?? ('card' as const) };
  return rest;
}

/**
 * A step frozen with a field of the retired shape `cards` read with the shape that replaced it, `changes`: each item of such a list
 * reads with the verb of its node (`cardAsNamed`). Removed with it.
 */
function shapesAsNamed<S extends FrozenStep>(step: S) {
  const { output } = step;
  const shapes = output?.shapes as Record<string, string> | undefined;
  if (!output || !shapes) return step;
  return {
    ...step,
    output: { ...output, shapes: Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, v === 'cards' ? 'changes' : v])) },
  };
}

/**
 * A step read back off a record under the names its keys have now (`FORMER_KEYS`). A run frozen under a key's former name holds the step's
 * field under it, and the former name among its agent's `keys` and `given`: read so, the tick would hand the engine no `allowedTools` and
 * the step would run unfenced, with nothing said; and its agent's harness prompt as `systemPrompt`, in a former word (`FORMER_OWN_KEYS`):
 * read so, `own` would be filed appended to Claude Code's prompt instead of in its place; and its place as `workspace: 'folder'`, which is
 * `place: 'folder'` now, and its agent's `keys` naming `workspace` for it; and a retired `workspace: 'base'`, which is read by nothing,
 * so it is read as one that works in a worktree. Read by `runRecord`, so no reader — the tick, `nemia get runs`, the api — ever
 * sees a former name, and the next pass that writes the record back writes the new ones alone. A field under both names keeps the new one's
 * value. A step with no former name is returned as it is. Pure.
 * @param step The step as the record holds it.
 */
export function asNamed(step: FrozenStep) {
  if (isNamed(step)) return step satisfies StepSpec;
  const fields = shapesAsNamed(cardAsNamed(renamedFields(step) as FrozenStep)) as StepSpec;
  if (!step.agent) return fields satisfies StepSpec;
  const { keys, given } = step.agent;
  const agent = {
    ...harnessPromptAsNamed(step.agent),
    keys: [...new Set(keys.map((key) => (key === 'workspace' && step.workspace === 'folder' ? 'place' : (keyNamed(key) as NodeKey))))],
    given: renamedFields(given),
  };
  return { ...fields, agent } satisfies StepSpec as StepSpec;
}

/**
 * A node frozen before a file said its kind and a condition said where its routes go: a step with no `kind`, a condition whose `routes` are
 * a list, its followers' `when` and its `ends`.
 */
export type FormerNode = Omit<StepSpec, 'kind' | 'routes'> & {
  kind?: StepSpec['kind'];
  card?: ChangeAction | 'backlog' | 'given' | 'routed';
  routes?: readonly string[] | Readonly<Record<string, string[]>>;
  when?: readonly string[];
  ends?: readonly string[];
  input?: readonly string[];
};

/**
 * The steps of a run frozen before the nodes said their kind, read as the nodes are now, so no reader past this one sees the old shape.
 * The kind is worked out from the keys the step holds, in the order the loader once did (a condition, a workflow node, a card node, a
 * command, a wait node, else a step): the one place that still reads a kind off keys, since a record frozen then holds no other word of it.
 * A condition's list of routes becomes the map: a route in its `ends` starts no node, and any other starts each follower whose `when`
 * names it, or that has none and so ran on every route. `when` and `ends` are gone from every step. A record that freezes steps reading
 * one another by name (`input:`, a `forEach:` or a table's `from:` naming a step that produces nothing): `input` becomes
 * `consumes`, and a step with an `output:` that is read so produces a thing of its own name, so each reads as it did. A step no one
 * reads by its name, and a step already in the new shape, is returned as it is. The agent's keys and given values follow (`agentAsNamed`).
 * Pure.
 * @param steps The run's frozen steps, each as `asNamed` read it.
 */
export function nodesAsNamed(steps: readonly FormerNode[]) {
  const readByName = namesRead(steps);
  return steps.map((step) => {
    const { when: _when, ends: _ends, input, ...held } = step;
    const rest = {
      ...held,
      ...(held.agent === undefined ? {} : { agent: agentAsNamed(held.agent) }),
      ...(input !== undefined && held.consumes === undefined ? { consumes: [...input] } : {}),
      ...(readByName.has(step.name) && held.output !== undefined && held.produces === undefined ? { produces: step.name } : {}),
    };
    const kind = step.kind ?? kindOfKeys(step);
    if (!Array.isArray(step.routes)) return { ...rest, kind } as StepSpec;
    const followers = steps.filter((f) => f.after.includes(step.name));
    const routes = Object.fromEntries(
      step.routes.map((route) => [
        route,
        step.ends?.includes(route) ? [] : followers.filter((f) => f.when === undefined || f.when.includes(route)).map((f) => f.name),
      ]),
    );
    return { ...rest, kind, routes };
  });
}

/**
 * The names of the steps another step reads by name: its `input:`, a `forEach:` or a table's `from:` that names a step no step produces.
 */
const namesRead = (steps: readonly FormerNode[]) => {
  const produced = new Set(steps.flatMap((step) => step.produces ?? []));
  const heads = steps.flatMap((step) => [
    ...(step.input ?? []),
    ...(step.forEach === undefined ? [] : [step.forEach.split('.')[0] ?? '']),
    ...(step.route?.kind === 'table' ? [step.route.from.split('.')[0] ?? ''] : []),
  ]);
  return new Set(heads.filter((head) => !produced.has(head)));
};

/** The keys a step no longer has and no key took the place of, which an agent of a run frozen before them may still name. */
const RETIRED_AGENT_KEYS: ReadonlySet<string> = new Set(['when', 'ends', 'background', 'workspace']);

/**
 * The key a frozen agent's key reads as now: `input` as `consumes`, a key retired with nothing in its place as none
 * (`RETIRED_AGENT_KEYS`).
 */
const agentKeyNamed = (key: string) => (key === 'input' ? 'consumes' : RETIRED_AGENT_KEYS.has(key) ? undefined : key);

/**
 * A frozen agent's keys and given values under the keys a node has now (`agentKeyNamed`), so no reader past this one sees a retired key
 * among them. A value given under `input` beside one given under `consumes` keeps the latter.
 */
function agentAsNamed(agent: StepAgent) {
  const keys = [...new Set(agent.keys.flatMap((key) => agentKeyNamed(key) ?? []))] as NodeKey[];
  const given = Object.fromEntries(
    Object.entries(agent.given).flatMap(([key, value]) => {
      const named = agentKeyNamed(key);
      return named === undefined || (named !== key && Object.hasOwn(agent.given, named)) ? [] : [[named, value]];
    }),
  );
  return { ...agent, keys, given };
}

/** The kind a step with none written holds by its keys, in the order the loader once read them. */
const kindOfKeys = (step: FormerNode) => {
  if (step.routes !== undefined) return 'condition' satisfies StepSpec['kind'];
  if (step.workflow !== undefined) return 'workflow' satisfies StepSpec['kind'];
  if (step.card !== undefined || step.formerAction !== undefined) return 'card' satisfies StepSpec['kind'];
  if (step.run !== undefined) return 'command' satisfies StepSpec['kind'];
  return step.waitsFor !== undefined ? ('wait' satisfies StepSpec['kind']) : ('step' satisfies StepSpec['kind']);
};

/**
 * The gated steps a record froze as the old ending (`workspace: base`, retired), with those it already keeps (`approvedFirst`): a step
 * whose gate held before it was filed, so its closeout waits for no approval. Read before `asNamed` drops the retired word, so the record
 * written back keeps the fact. None on a record that froze none. Pure.
 * @param record The record as its text reads: its frozen steps, the gates it was started with, and the steps it already keeps.
 */
export function approvedFirstIn(record: {
  workflow?: ReadonlyArray<Pick<StepSpec, 'name' | 'gate'>>;
  gates?: readonly string[];
  approvedFirst?: readonly string[];
}) {
  const frozen = (record.workflow ?? []).filter(
    (step) => Reflect.get(step, 'workspace') === 'base' && (step.gate === true || Boolean(record.gates?.includes(step.name))),
  );
  return [...new Set([...(record.approvedFirst ?? []), ...frozen.map((step) => step.name)])];
}
