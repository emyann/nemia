/**
 * The words the builder writes by. The names, judged before a byte is written: a workflow's, one folder directly in the store's
 * `workflows/`, and a schema's, a `.json` file directly in that folder, each refusal a sentence naming the fix (400). And the words a
 * key of a fixed list may be set to (`WORDS`); how each key is set is objects' (`NODE_KEY_FORM`).
 */
import { AGENTS_FOLDER, DENIALS, NODE_BRIEFS, SKILLS_FOLDER, SLOTS, workflowNameReason, type NodeKey } from 'agent-orchestrator/workflow';
import { NODE_KINDS, PLACE_KINDS, TRIGGER_RULES, type NodeKeyForm } from 'objects';

/**
 * Why `name` cannot be a folder of yours (400), or undefined: a name the listing would show, one folder directly in the store's
 * `workflows/`.
 * @param name The name as sent, of any type.
 */
export function workflowNameRefusal(name: unknown) {
  const fix = 'Name it as its folder is named — dev, say.';
  if (typeof name !== 'string' || !name.trim()) return `A workflow has no name, and a workflow is named by its folder. ${fix}`;
  const as = `\`${name}\` is not a workflow's name:`;
  if (/[\\/]/.test(name)) return `${as} a workflow is one folder in yours, and a slash names a folder inside another. ${fix}`;
  // oxlint-disable-next-line no-control-regex -- a name holding a control character is refused, so the class must name them
  if (/[\u0000-\u001f\u007f]/.test(name)) return `${as} it holds a control character — ${JSON.stringify(name)}. ${fix}`;
  if (name.startsWith('.'))
    return `${as} a folder whose name starts with a dot is hidden, and the board lists no hidden folder as a workflow. ${fix}`;
  if (name !== name.trim()) return `${as} a name with spaces around it is a folder nobody can type. Write it without them.`;
  if (new TextEncoder().encode(name).length > 255) return `${as} it is longer than a folder's name may be, 255 bytes. ${fix}`;
  if (workflowNameReason(name) === 'Reserved') {
    const files = name === AGENTS_FOLDER || name === SKILLS_FOLDER ? name : 'shared files';
    return `${as} ${name}/ is the folder of the ${files} the workflows beside it name, and its files are ${files}, not steps. ${fix}`;
  }
  return undefined;
}

/**
 * Why `file` cannot be a schema beside the steps (400), or undefined: a `.json` file directly in the folder, not hidden.
 * @param file The schema's file name as sent.
 */
export function schemaNameRefusal(file: string) {
  const fix = 'Name it beside its step — review.schema.json, say.';
  const as = `\`${file}\` is not a schema's file:`;
  if (/[\\/]/.test(file)) return `${as} a schema lives in the workflow's folder, and a slash names a file in another. ${fix}`;
  // oxlint-disable-next-line no-control-regex -- a name holding a control character is refused, so the class must name them
  if (/[\u0000-\u001f\u007f]/.test(file)) return `${as} it holds a control character — ${JSON.stringify(file)}. ${fix}`;
  if (file.startsWith('.')) return `${as} a file whose name starts with a dot is hidden, and nobody listing the folder sees it. ${fix}`;
  if (!file.endsWith('.json') || file === '.json')
    return `${as} a JSON Schema's file ends in .json, which is what the builder lists beside the steps. ${fix}`;
  if (new TextEncoder().encode(file).length > 255) return `${as} it is longer than a file's name may be, 255 bytes. ${fix}`;
  return undefined;
}

/** How a key is set on a step's form: objects' word (`NodeKeyForm`, each key's in `NODE_KEY_FORM`), under the name the board reads. */
export type KeyKind = NodeKeyForm;

/** A flag that says either word. */
const EITHER = ['true', 'false'] as const;

/**
 * What a flag may be set to, as the parser reads it: `remote:` says either, and `gate:` only `true` beside a map, since `false` is a
 * step without the line.
 */
const FLAGS: Readonly<Partial<Record<NodeKey, readonly string[]>>> = { remote: EITHER, codeMode: EITHER, tracing: EITHER, gate: ['true'] };

/** The words a key of a fixed list may be set to, the flags' among them; the harness and the agent are offered as the store has them. */
export const WORDS: Readonly<Partial<Record<NodeKey, readonly string[]>>> = {
  ...FLAGS,
  kind: NODE_KINDS,
  place: PLACE_KINDS,
  slot: SLOTS,
  triggerRule: TRIGGER_RULES,
  denials: DENIALS,
  brief: NODE_BRIEFS,
};
