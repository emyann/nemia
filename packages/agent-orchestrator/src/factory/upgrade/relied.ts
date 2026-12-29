/**
 * What the steps and workflows an upgrade brings rely on that no package carries: a repository to work on, the MCP servers their
 * sessions load, and the machine needs their pages declare. Worked out from the files, never from an author's words, and said before
 * anything is added. Pure.
 */
import { frontmatterValues } from '../../frontmatter/frontmatter.ts';
import { AGENTS_FOLDER, FRONTMATTER, isWorkflowPage } from '../../step/step.ts';
import type { TreeFile } from './merge.ts';

/**
 * One thing relied on: its kind, its name, the workflows that rely on it, and whether the factory has it. A machine need says what it is
 * (`message`) and not whether it is met, which its check answers once the workflow is in the factory.
 */
export type Relied =
  | { readonly kind: 'repository' | 'server'; readonly name: string; readonly workflows: readonly string[]; readonly has: boolean }
  | { readonly kind: 'need'; readonly name: string; readonly workflows: readonly string[]; readonly message: string };

/** What the factory has of what can be relied on: whether it works on a repository, and the servers a session of it can load. */
export type FactoryHas = { readonly repository: boolean; readonly servers: readonly string[] };

/** Where a step of a tree is read: its files by path, and its hires by `<workflow>/<step>`. */
type Tree = { readonly files: ReadonlyMap<string, Buffer>; readonly hires: Readonly<Record<string, string>> };

/** A file of a workflow, by its place in a tree: the workflow, then the file. */
const IN_WORKFLOW = /^workflows\/([^/]+)\/([^/]+\.md)$/;

/**
 * The frontmatter of a file's bytes, empty where it has none.
 * @param bytes The file's bytes; undefined for a file that is not there.
 */
export function keysOf(bytes: Buffer | undefined) {
  const block = FRONTMATTER.exec(bytes?.toString('utf8') ?? '')?.[1];
  const values: unknown = block === undefined ? undefined : frontmatterValues(block);
  return (values !== null && typeof values === 'object' ? values : {}) as Readonly<Record<string, unknown>>;
}

/**
 * The names an `mcp:` line gives, as a list or as words between commas.
 * @param line The line's value, as its frontmatter reads it.
 */
export const namesIn = (line: unknown) =>
  (Array.isArray(line) ? line.map(String) : typeof line === 'string' ? line.split(',') : []).map((name) => name.trim()).filter(Boolean);

/** How the trees are read past their frontmatters: the needs a page's text declares, and the hires of each, by `<workflow>/<step>`. */
export type TreeRead = {
  readonly needsOf: (page: string) => { readonly needs: readonly { readonly name: string; readonly message: string }[] };
  readonly hires: Readonly<Record<string, string>>;
  readonly baseHires: Readonly<Record<string, string>>;
};

/**
 * The servers the sessions of the step `<workflow>/<step>` load in `tree`, by the agent hired into it or the one it names: its agent's,
 * then its own. None for a step the tree has not.
 */
function serversOf({ files, hires }: Tree, at: string) {
  if (!files.has(`workflows/${at}.md`)) return [];
  const step = keysOf(files.get(`workflows/${at}.md`));
  const agent = hires[at] ?? (typeof step.agent === 'string' ? step.agent : undefined);
  const held = agent === undefined ? {} : keysOf(files.get(`workflows/${AGENTS_FOLDER}/${agent}.md`));
  return [...namesIn(held.mcp), ...namesIn(step.mcp)];
}

/** The workflow of the file at `path` of a tree and its name there; no workflow for a file of none, an agent's among them. */
function placeIn(path: string) {
  const [, workflow, leaf = ''] = IN_WORKFLOW.exec(path) ?? [];
  return { workflow: workflow === AGENTS_FOLDER ? undefined : workflow, leaf };
}

/**
 * What the steps and pages of `now` that `base` has not rely on, and each server a step of both names in `now` alone, each thing once,
 * with every workflow that does: a repository first, then the servers, then the machine needs, in the order met.
 * @param base The files the factory's base holds; none for a factory that had no base.
 * @param now The files of the render it is to take.
 * @param has What the factory has already.
 * @param read The needs a page declares, and the hires of `now` and of `base`.
 */
export function reliedBy(base: readonly TreeFile[], now: readonly TreeFile[], has: FactoryHas, read: TreeRead) {
  const files = new Map(now.map(({ path, bytes }) => [path, bytes]));
  const before = new Map(base.map(({ path, bytes }) => [path, bytes]));
  const found = { repository: new Map<string, Relied>(), server: new Map<string, Relied>(), need: new Map<string, Relied>() };
  const met = (one: Relied) => {
    const held = found[one.kind].get(one.name);
    found[one.kind].set(one.name, { ...one, workflows: [...new Set([...(held?.workflows ?? []), ...one.workflows])] });
  };
  for (const [path, bytes] of files) {
    const { workflow, leaf } = placeIn(path);
    if (workflow === undefined) continue;
    const workflows = [workflow];
    const held = before.has(path);
    const page = isWorkflowPage(leaf);
    const needs = page && !held ? read.needsOf(bytes.toString('utf8')).needs : [];
    for (const { name, message } of needs) met({ kind: 'need', name, workflows, message });
    if (page) continue;
    if (!held && keysOf(bytes).place === 'git') met({ kind: 'repository', name: 'repository', workflows, has: has.repository });
    const at = `${workflow}/${leaf.slice(0, -'.md'.length)}`;
    const named = serversOf({ files: before, hires: read.baseHires }, at);
    for (const name of serversOf({ files, hires: read.hires }, at).filter((one) => !named.includes(one)))
      met({ kind: 'server', name, workflows, has: has.servers.includes(name) });
  }
  return [...found.repository.values(), ...found.server.values(), ...found.need.values()];
}
