/**
 * A workflow folder's files read as the spec a Workflow object carries (`WorkflowSpec` of objects): each step, a `.md` file that is not
 * its page or a README, by its name, its frontmatter's keys in the form the spec carries them (`servedKeys`) and its body, in the
 * order of their names; its page, WORKFLOW.md, as `description`, `needs`, `takes`, `handsBack`, `settings` and `body`; and the folder's
 * other text files (`files`), sorted by name. One reading for the folder on disk (`workflowSpecAt`,
 * `current.verb.ts`) and for a folder composed from an upgrade's merge (`nemia factory resolve`); and the other way, a step of the spec as
 * the draft a write takes (`stepDraftOf`), a step sent as its whole file as its text (`nodeDraftOf`). Pure.
 */
import { isReadme, isWorkflowPage, splitFrontmatter, type StepText } from '../step/step.ts';
import { isMarkdown, pageHanding, pageSettingsListed, workflowPageParts } from '../folder/folder.ts';
import { frontmatterValues, isTextKey, MAP_KEYS, readFrontmatter } from '../frontmatter/frontmatter.ts';
import { NODE_KEY_FORM, type Need, type WorkflowNode, type WorkflowNodeText } from 'objects';
import type { StepDraft } from '../workflow/index.ts';
import { tokensOf } from '../keys/index.ts';
import { isHarnessBlock, keptAsJson } from '../former/former.ts';
import { isMap } from '../template/index.ts';

/** A text file directly in a workflow's folder: its name and its text. */
export type FolderText = { readonly name: string; readonly text: string };

/** A workflow's spec as a proposal carries it. */
export type WorkflowSpecRead = {
  description?: string;
  needs?: Need[];
  body?: string;
  nodes: { name: string; keys: Record<string, unknown>; body: string }[];
  files?: { path: string; text: string }[];
};

/**
 * `keys` with a harness's block, `<harness>: { fence: { … } }`, read into its fence keys as the parser reads it (`readKeys`), each at the
 * top level, where a Workflow's spec carries a step's fence and from where its write puts it back under the block (`fencedPairs`). A
 * block that holds anything but a fence map, or a fence key also set at the top level, is carried as it reads, for the write to refuse
 * in the parser's words; so is a key that names no harness.
 * @param keys The keys of a step or an agent, as its frontmatter reads.
 */
export const fenceRead = (keys: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(keys).flatMap(([key, value]) => {
      if (!isHarnessBlock(key) || !isMap(value)) return [[key, value]];
      const { fence, ...rest } = value;
      if (Object.keys(rest).length > 0 || !isMap(fence) || Object.keys(fence).some((k) => Object.hasOwn(keys, k))) return [[key, value]];
      return Object.entries(fence);
    }),
  );

/**
 * The frontmatter of a file's text as a record, and its body.
 * @param name The name a refusal of the frontmatter calls the file by: a step's or a skill's.
 * @param text The file's text.
 */
export const fileParts = (name: string, text: string) => {
  const { block, body } = splitFrontmatter(name, text);
  const keys: unknown = block === null ? {} : frontmatterValues(block);
  return { keys: typeof keys === 'object' && keys !== null ? (keys as Record<string, unknown>) : {}, body };
};

/** The form a Workflow's spec carries `key` in (objects' `NODE_KEY_FORM`), undefined for a key no step has. */
const formOf = (key: string) => (NODE_KEY_FORM as Readonly<Record<string, string>>)[key];

/**
 * The keys of a step's `block` the loader reads as text though they hold a map (`MAP_KEYS`), or a list of maps (`checks:`), by the
 * loader's own rule (`keptAsJson`): the block read as the loader reads it (`readFrontmatter`, every scalar the string written), whether
 * the file writes it in flow or as a block. Each is the JSON text `readKeys` keeps of it, but a `gate:` and an `env:`, which a spec
 * carries as the map itself, its expressions as written. A key written as a line is left out, carried as it reads.
 */
const mapsRead = (name: string, block: string | null) =>
  block === null
    ? {}
    : Object.fromEntries(
        readFrontmatter(name, block).entries.flatMap(({ key, value }) =>
          keptAsJson(key, value, MAP_KEYS) ? [[key, ['gate', 'env'].includes(formOf(key) ?? '') ? value : JSON.stringify(value)]] : [],
        ),
      );

/** The keys of a step's `block` as the loader reads them, every scalar the string written, a harness's fence read out of its block. */
const wordsRead = (name: string, block: string | null) =>
  block === null ? {} : fenceRead(Object.fromEntries(readFrontmatter(name, block).entries.map(({ key, value }) => [key, value])));

/**
 * A step's keys as its frontmatter reads them put in the form a Workflow's spec carries them (objects' `NODE_KEY_FORM`): a
 * list of steps, of names or of skills, which a file writes `a, b`, as its names; a context window written `200k` as its tokens; a text
 * key's word that YAML reads as a boolean, a number or null, `run: true`, as the word the loader reads (`words`). Any
 * other value as it reads, the proposal's check judging it; a map on a key the loader reads as text is `mapsRead`'.
 */
const servedKeys = (keys: Readonly<Record<string, unknown>>, words: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(
    Object.entries(keys).map(([key, yaml]) => {
      const word = words[key];
      const value = isTextKey(key) && ((typeof word === 'string' && word !== '') || Array.isArray(word)) ? word : yaml;
      const form = formOf(key);
      if (typeof value !== 'string') return [key, value];
      if (form === 'steps' || form === 'list' || form === 'skills')
        return [
          key,
          value
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
        ];
      return [key, form === 'tokens' ? (tokensOf(value) ?? value) : value];
    }),
  );

/**
 * `keys` with a `workspace:` in a former word said in today's, as the loader reads it (`placeSpelled`): `folder` as `place:
 * folder`, where `place:` is not written beside it. A spec carries no word nothing writes, so a step read and
 * proposed back is written as the same step, its file kept.
 */
const spelledNow = (keys: Record<string, unknown>) => {
  if (keys.workspace !== 'folder' || keys.place !== undefined) return keys;
  const { workspace: _workspace, ...rest } = keys;
  return { ...rest, place: 'folder' };
};

/**
 * The spec `files`, the text files of a workflow's folder, say: its steps, its page's parts where it has one, and its other files where it
 * has any, so a Workflow written with neither reads back as it was written.
 * @param files The text files directly in the workflow's folder, in any order.
 */
export function workflowSpecOf(files: readonly FolderText[]) {
  const byName = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const page = byName.find((f) => isWorkflowPage(f.name));
  const parts = page === undefined ? undefined : workflowPageParts(page.text);
  const hand = page === undefined ? undefined : pageHanding(page.text);
  const settings = pageSettingsListed(parts?.settings);
  const steps = byName
    .filter((f) => f.name.endsWith('.md') && !isReadme(f.name) && !isWorkflowPage(f.name))
    .map((f) => {
      const name = f.name.slice(0, -'.md'.length);
      const { keys, body } = fileParts(name, f.text);
      const { block } = splitFrontmatter(name, f.text);
      return { name, keys: { ...spelledNow(servedKeys(fenceRead(keys), wordsRead(name, block))), ...mapsRead(name, block) }, body };
    });
  const others = byName.filter((f) => !isMarkdown(f.name)).map((f) => ({ path: f.name, text: f.text }));
  return {
    ...(parts?.description != null && { description: parts.description }),
    ...(Array.isArray(parts?.needs) && parts.needs.length > 0 && { needs: parts.needs as Need[] }),
    ...(hand !== undefined && hand.takes.length > 0 && { takes: hand.takes }),
    ...(hand !== undefined && hand.handsBack.length > 0 && { handsBack: hand.handsBack }),
    ...(settings.length > 0 && { settings }),
    ...(parts?.body != null && { body: parts.body }),
    nodes: steps,
    ...(others.length > 0 && { files: others }),
  };
}

/**
 * A step as the object says it, as the Workflow door takes it: its keys, `output` as the file it names, and its body.
 * @param step The step as the Workflow object says it.
 */
export const stepDraftOf = (step: WorkflowNode) => {
  const draft: Record<string, unknown> = { after: [] };
  for (const [key, value] of Object.entries(step.keys)) {
    if (value === null || value === undefined) continue;
    draft[key] = key === 'output' ? { file: value } : value;
  }
  return { ...draft, name: step.name, body: step.body } as StepDraft;
};

/**
 * A node of a write's spec as the Workflow door takes it: a step sent as its whole file as its text, written byte for byte, any other as
 * the draft its keys and body make (`stepDraftOf`).
 * @param node The node as the write's spec says it: its keys and body, or its file.
 */
export const nodeDraftOf = (node: WorkflowNode | WorkflowNodeText) =>
  'file' in node ? ({ name: node.name, text: node.file } satisfies StepText) : stepDraftOf(node);
