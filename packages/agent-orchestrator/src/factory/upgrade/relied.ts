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

/** How a tree is read past its frontmatters: the needs a page's text declares, and the hires of the tree, by `<workflow>/<step>`. */
export type TreeRead = {
  readonly needsOf: (page: string) => { readonly needs: readonly { readonly name: string; readonly message: string }[] };
  readonly hires: Readonly<Record<string, string>>;
};

/** The servers the sessions of a step load, `hired` to fill it or filled by the agent it names: its agent's, then its own. */
function serversOf(hired: string | undefined, step: Readonly<Record<string, unknown>>, files: ReadonlyMap<string, Buffer>) {
  const agent = hired ?? (typeof step.agent === 'string' ? step.agent : undefined);
  const held = agent === undefined ? {} : keysOf(files.get(`workflows/${AGENTS_FOLDER}/${agent}.md`));
  return [...namesIn(held.mcp), ...namesIn(step.mcp)];
}

/**
 * What the steps and pages of `now` that `base` has not rely on, each thing once, with every workflow that does: a repository first,
 * then the servers, then the machine needs, in the order met.
 * @param base The files the factory's base holds; none for a factory that had no base.
 * @param now The files of the render it is to take.
 * @param has What the factory has already.
 * @param read The needs a page declares, and the hires of `now`.
 */
export function reliedBy(base: readonly TreeFile[], now: readonly TreeFile[], has: FactoryHas, read: TreeRead) {
  const files = new Map(now.map(({ path, bytes }) => [path, bytes]));
  const before = new Set(base.map(({ path }) => path));
  const found = { repository: new Map<string, Relied>(), server: new Map<string, Relied>(), need: new Map<string, Relied>() };
  const met = (one: Relied) => {
    const held = found[one.kind].get(one.name);
    found[one.kind].set(one.name, { ...one, workflows: [...new Set([...(held?.workflows ?? []), ...one.workflows])] });
  };
  for (const [path, bytes] of files) {
    const [, workflow, leaf] = IN_WORKFLOW.exec(path) ?? [];
    if (workflow === undefined || leaf === undefined || workflow === AGENTS_FOLDER || before.has(path)) continue;
    const workflows = [workflow];
    if (isWorkflowPage(leaf)) {
      for (const { name, message } of read.needsOf(bytes.toString('utf8')).needs) met({ kind: 'need', name, workflows, message });
      continue;
    }
    const step = keysOf(bytes);
    if (step.place === 'git') met({ kind: 'repository', name: 'repository', workflows, has: has.repository });
    for (const name of serversOf(read.hires[`${workflow}/${leaf.slice(0, -'.md'.length)}`], step, files))
      met({ kind: 'server', name, workflows, has: has.servers.includes(name) });
  }
  return [...found.repository.values(), ...found.server.values(), ...found.need.values()];
}
