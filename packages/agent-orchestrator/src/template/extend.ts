/**
 * What an add-on adds to one step of the template (`extended`): its instructions, its closeout, its checks, its skills, its MCP
 * servers, what it reads and what it is denied. Each is an addition: a name the step has already is refused, and nothing of the step is
 * changed or taken out.
 * Pure, on the files' texts.
 */
import { frontmatterValues, type FrontmatterValue } from '../frontmatter/frontmatter.ts';
import { HARNESS_KNOBS } from 'agent-runtime/vocabulary';
import type { Extend } from './add-on.ts';
import { isMap } from './layout.ts';
import { keysIn, namesIn, withNames, withSection, withStepKey } from './step-text.ts';

/** The step an add-on extends: its workflow's folder, its name, the harness it runs on, and the closeout fields its agent declares. */
export type Extended = { workflow: string; step: string; harness: string; agentFields: readonly string[] };

/** The files an extension reads and writes: the factory's being assembled, and the add-on's own by the path its manifest names. */
export type Files = { read: (path: string) => string | undefined; own: (path: string) => string };

/** What extending gives: the files written, by path, and why each part that could not be added was not. */
export type Extension = { written: ReadonlyMap<string, string>; refused: readonly string[] };

/** `value`, as the manifest's YAML gives it, as a step's frontmatter holds it: every scalar the string written. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function frontmatterValue(value: unknown): FrontmatterValue {
  if (Array.isArray(value)) return value.map(frontmatterValue);
  if (isMap(value)) return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, frontmatterValue(held)]));
  return String(value);
}

/** The text of a step being extended, and why a part was not added to it. */
type Draft = { text: string; refused: string[] };

/** Adds `names` to the list key `key` of the step, refusing one it holds already. */
function addNames(draft: Draft, file: string, key: string, names: readonly string[] | undefined) {
  if (names === undefined || names.length === 0) return;
  const held = keysIn(file, draft.text).get(key);
  const twice = names.filter((name) => namesIn(held).includes(name));
  draft.refused.push(...twice.map((name) => `\`${key}:\` of the step holds ${name} already`));
  if (twice.length === 0) draft.text = withStepKey(file, draft.text, key, withNames(held, names));
}

/** Adds `checks` after the step's own, its one `check:` line written as the first of them, refusing a name one has already. */
function addChecks(draft: Draft, file: string, checks: Extend['checks']) {
  if (checks === undefined || checks.length === 0) return;
  const keys = keysIn(file, draft.text);
  const line = keys.get('check');
  const listed = keys.get('checks');
  const own: FrontmatterValue[] = line === undefined ? (Array.isArray(listed) ? [...listed] : []) : [{ name: 'check', run: line }];
  const names = own.map((check) => (typeof check === 'object' && 'name' in check ? check.name : undefined));
  const twice = checks.filter((check) => names.includes(check.name));
  draft.refused.push(...twice.map((check) => `the step has a check named ${check.name} already`));
  if (twice.length) return;
  if (line !== undefined) draft.text = withStepKey(file, draft.text, 'check', undefined);
  draft.text = withStepKey(file, draft.text, 'checks', [...own, ...checks.map(frontmatterValue)]);
}

/** The list of `harness`'s fence that denies, among those the runtime gives it; undefined for a harness fenced by a word alone. */
const denyList = (harness: string) => HARNESS_KNOBS[harness]?.fence.lists.find((key) => key.startsWith('disallow'));

/** Adds `rules` to what the step is denied: its own list where it writes one, else its harness's fence, beside its agent's denies. */
function addDenies(draft: Draft, file: string, harness: string, rules: readonly string[] | undefined) {
  if (rules === undefined || rules.length === 0) return;
  const list = denyList(harness);
  if (list === undefined) {
    draft.refused.push(`it runs on ${harness}, whose fence has no list of denied tools`);
    return;
  }
  const keys = keysIn(file, draft.text);
  if (keys.has(list)) {
    addNames(draft, file, list, rules);
    return;
  }
  const block = keys.get(harness);
  const held = isMap(block) ? block : {};
  const fence = isMap(held.fence) ? held.fence : {};
  const own = namesIn(fence[list]);
  const added = rules.filter((rule) => !own.includes(rule));
  draft.text = withStepKey(file, draft.text, harness, { ...held, fence: { ...fence, [list]: [...own, ...added] } });
}

/** A file's JSON as a value, read as the YAML it is; undefined where it does not read. */
const jsonIn = (text: string) => {
  try {
    return frontmatterValues(text);
  } catch {
    return undefined;
  }
};

/**
 * A closeout schema's parts, read from its file's text; undefined where it is no object schema of named fields.
 * @param text The schema file's text.
 */
export function schemaIn(text: string) {
  const read = jsonIn(text);
  if (!isMap(read) || !isMap(read.properties)) return undefined;
  const required = Array.isArray(read.required) ? read.required.filter((name) => typeof name === 'string') : [];
  return { whole: read, properties: read.properties, required };
}

/** The step's closeout with the fields of `added` in it, as the schema file the step names, or one written beside it. */
function addOutput(draft: Draft, at: Extended, files: Files, added: string) {
  const file = `workflows/${at.workflow}/${at.step}.md`;
  const named = keysIn(file, draft.text).get('output');
  const path = `workflows/${at.workflow}/${typeof named === 'string' ? named : `${at.step}.schema.json`}`;
  const own = schemaIn(
    typeof named === 'string' ? (files.read(path) ?? '') : '{"type":"object","properties":{},"additionalProperties":false}',
  );
  const more = schemaIn(files.own(added));
  if (own === undefined || more === undefined) {
    draft.refused.push(`${own === undefined ? path : added} is no closeout schema: an object's \`properties\`, each a field`);
    return undefined;
  }
  const twice = Object.keys(more.properties).filter((field) => field in own.properties || at.agentFields.includes(field));
  draft.refused.push(...twice.map((field) => `the step's closeout has a field ${field} already`));
  if (twice.length) return undefined;
  if (named === undefined) draft.text = withStepKey(file, draft.text, 'output', `${at.step}.schema.json`);
  const whole = {
    ...own.whole,
    properties: { ...own.properties, ...more.properties },
    required: [...own.required, ...more.required],
  };
  return [path, `${JSON.stringify(whole, null, 2)}\n`] as const;
}

/**
 * The step `at` with what `extend` adds to it, and the files that takes.
 * @param at The step extended.
 * @param extend What the add-on's manifest adds to it.
 * @param files The files read: the factory's being assembled, and the add-on's own.
 */
export function extended(at: Extended, extend: Extend, files: Files) {
  const file = `workflows/${at.workflow}/${at.step}.md`;
  const draft: Draft = { text: files.read(file) ?? '', refused: [] };
  const kind = keysIn(file, draft.text).get('kind') ?? 'step';
  if (kind !== 'step')
    return {
      written: new Map(),
      refused: [
        `it is a ${typeof kind === 'string' ? kind : 'strange'} node, which no agent works: only a step of kind \`step\` is extended`,
      ],
    } satisfies Extension as Extension;
  addNames(draft, file, 'consumes', extend.consumes);
  addNames(draft, file, 'skills', extend.skills);
  addNames(draft, file, 'mcp', extend.mcp);
  addChecks(draft, file, extend.checks);
  addDenies(draft, file, at.harness, extend.deny);
  const schema = extend.output === undefined ? undefined : addOutput(draft, at, files, extend.output.path);
  const words = typeof extend.instructions === 'object' ? files.own(extend.instructions.path) : extend.instructions;
  if (words !== undefined) draft.text = withSection(draft.text, words);
  const written = new Map([[file, draft.text], ...(schema === undefined ? [] : [schema])]);
  return { written, refused: draft.refused } satisfies Extension as Extension;
}
