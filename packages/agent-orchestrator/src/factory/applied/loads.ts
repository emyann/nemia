/**
 * Whether the workflows of a factory's rendered tree load, pure: each read as a start reads it (`parseFolder`), with the agents the
 * tree holds and the ones its wiring hires. The template's own check reads each file by itself; this reads the steps together, so a
 * product nobody reads, a handoff an agent does not offer or a step an add-on left without its kind is said before anything is written.
 * A skill is taken as found: the check has held each name to the packages.
 */
import path from 'node:path';
import { parseAgent, type Agents } from '../../agents/agents.ts';
import { parseFolder, stepFiles } from '../../folder/folder.ts';
import { AGENTS_FOLDER, WorkflowError } from '../../step/step.ts';
import type { Settings } from './settings.ts';

/** A file of a rendered tree: its path, and its bytes. */
type TreeFile = { readonly path: string; readonly bytes: Uint8Array };

/** The folder of a tree that holds its workflows. */
const WORKFLOWS = 'workflows';

/** The lines of what `read` refuses as a workflow; none where it reads. Anything else thrown is thrown on. */
function refusedLines(workflow: string, read: () => unknown) {
  try {
    read();
    return [];
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return err.causes.map((cause) => `${WORKFLOWS}/${workflow}: ${cause.message}`);
  }
}

/** An agent as the tree holds it, or why it cannot be read, which refuses the steps that name it alone. */
function agentOf(name: string, text: string, read: (file: string) => string | undefined) {
  try {
    return parseAgent(name, text, read);
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return err;
  }
}

/**
 * Why each workflow of the tree `files` does not load, a line each; none where all do.
 * @param files The files of the tree, as rendered.
 * @param hires The agent of each `<workflow>/<step>` the wiring fills.
 * @param settings The factory's settings, which the steps are filled with.
 */
export function loadRefusals(files: readonly TreeFile[], hires: Readonly<Record<string, string>>, settings: Settings) {
  const bytes = new Map(files.map((file) => [file.path, file.bytes]));
  const textAt = (folder: string) => (file: string) => {
    const found = bytes.get(path.posix.join(WORKFLOWS, folder, file));
    return found === undefined ? undefined : Buffer.from(found).toString('utf8');
  };
  const inside = (folder: string) =>
    [...bytes.keys()].flatMap((file) =>
      path.posix.dirname(file) === path.posix.join(WORKFLOWS, folder) ? [path.posix.basename(file)] : [],
    );
  const readAgent = textAt(AGENTS_FOLDER);
  const agents: Agents = new Map(
    stepFiles(inside(AGENTS_FOLDER)).map((file) => {
      const name = path.posix.basename(file, '.md');
      return [name, agentOf(name, readAgent(file) ?? '', readAgent)];
    }),
  );
  const skills = { at: { get: (name: string) => name }, all: new Map<string, string>(), looked: [] };
  const workflows = [...bytes.keys()].flatMap((file) => /^workflows\/([^/]+)\/WORKFLOW\.md$/.exec(file)?.[1] ?? []).sort();
  return workflows.flatMap((workflow) => {
    const read = textAt(workflow);
    const steps = stepFiles(inside(workflow)).map((file) => [path.posix.basename(file, '.md'), read(file) ?? ''] as const);
    const own = Object.entries(hires).flatMap(([at, agent]) =>
      at.startsWith(`${workflow}/`) ? [[at.slice(workflow.length + 1), agent] as const] : [],
    );
    const fills = { factory: 'factory', workflow, agents: Object.fromEntries(own), settings };
    return refusedLines(workflow, () => parseFolder(steps, read, agents, skills, fills, undefined, (name) => textAt(name)('WORKFLOW.md')));
  });
}
