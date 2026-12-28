/**
 * The Agent door's memory stand-in: a fresh layer of `AgentDoor` per call, its agents held in a map by folder and a person's custom
 * instructions by name, built by `agentDoorOver` as the files layer is, so the writes are checked the one way on both. A test gives it
 * its program — `Effect.provide(program, agentDoorMemory())` — where it needs an agent to exist and nothing of the disk; the walks of
 * `test/agent-walks.ts` hold it to what the files answer. Its paths are under `MEMORY_ROOT`, named as the files name them under the
 * store's root: your agents are in `<MEMORY_ROOT>/workflows/agents`, your custom instructions in `<MEMORY_ROOT>/custom-instructions`.
 *
 * Which place an agent is found in is decided as the files decide it, by `lookedUp` over the same roots (`lookupRoots`), never a copy. An
 * agent is held as its draft renders (`renderAgent`) and read back as its file is (`parseAgent`), with the files sent beside it; no step
 * names it here, and its version counts no skill: a step and a skill are the files layer's to read.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Layer } from 'effect';
import { AlreadyExists, Invalid, NotFound } from '../refusal/refusal.ts';
import { AGENTS_FOLDER, WorkflowError } from '../step/step.ts';
import { frontmatterKey } from '../former/former.ts';
import { BESIDE, viewsJudged, type AgentBeside, type AgentSidecar } from './beside/beside.ts';
import { customInstructionsRefusal, parseAgent, renderAgent, type Agent } from './agents.ts';
import { lookedUp } from '../skills/index.ts';
import { addedIn, libraryRootOf, lookupOf, lookupRoots, type Places } from '../skills/read.store.ts';
import { customInstructionsFile } from './read.store.ts';
import { isStoreAgent } from '../custom/custom.store.ts';
import { AgentDoor, agentDoorOver, type AgentAt, type AgentLayer } from './agent-door.store.ts';

/** Where the stand-in says an agent's folder is: the root its paths are named under, as the files' are under the store's root. */
export const MEMORY_ROOT = '/memory';

/** Yours, under the stand-in's root: the folder of your agents, as `<home>/workflows/agents` is on disk. */
export const MEMORY_AGENTS = path.posix.join(MEMORY_ROOT, 'workflows', AGENTS_FOLDER);

/** An agent held: its file's text, and the files beside it its lines name. */
type Held = { readonly text: string; readonly beside: readonly AgentSidecar[] };

/** The version of what is held: a digest of its file and those beside it, as `agentVersion` digests an agent's files. */
const versionOf = (held: Held) =>
  createHash('sha256')
    .update(JSON.stringify([held.text, held.beside]))
    .digest('hex')
    .slice(0, 16);

/** What a stand-in holds: each folder's agents by name, and your custom instructions by agent name. */
type Holding = { readonly folders: Map<string, Map<string, Held>>; readonly custom: Map<string, string> };

/** The agents the folder `dir` holds, by name: a new map for one that holds none. */
const folderOf = (held: Holding, dir: string) => held.folders.get(path.posix.resolve(dir)) ?? new Map<string, Held>();

/** An agent held, read back as its file is, with the files beside it. */
const parsed = (name: string, held: Held) => parseAgent(name, held.text, (file) => held.beside.find((one) => one.file === file)?.text);

/** An agent as a write would hold it, read back and its views judged (`viewsJudged`). */
const judged = (name: string, held: Held) => {
  const agent = parsed(name, held);
  viewsJudged(agent);
  return agent;
};

/**
 * The files beside the agent whose file reads `text` once a write sent `sent`: each sent, and each held before that a line still names, as
 * the folder keeps the file a write leaves out.
 */
const besideKept = (text: string, before: Held | undefined, sent: AgentBeside | undefined) =>
  BESIDE.flatMap(({ key }) => {
    const named = frontmatterKey(text, key);
    return sent?.[key] ?? before?.beside.find((one) => one.file === named) ?? [];
  });

/** Refuse, as `Invalid`, a folder the stand-in lists no agents from: yours, or the `repo` given's, unless `anywhere`. */
function placeRefused(at: AgentAt) {
  const dir = path.posix.resolve(at.dir);
  const repo = at.repo === undefined ? undefined : path.posix.join(path.posix.resolve(at.repo), 'workflows', AGENTS_FOLDER);
  if (path.posix.basename(dir) !== AGENTS_FOLDER || !(dir === MEMORY_AGENTS || dir === repo || at.anywhere === true))
    throw new Invalid({
      message: `${dir} is not a folder of agents the stand-in lists: write to ${MEMORY_AGENTS}, or pass anywhere.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
    });
}

/** Every agent a workflow at `dir` may name, as `agentsFor` finds them: the first root that has a name wins (`lookedUp`). */
function foundIn(held: Holding, dir: string, places: Places) {
  const roots = lookupRoots(dir, places);
  const folders = roots.map((root) => folderOf(held, path.posix.join(root, AGENTS_FOLDER)));
  const out = new Map<string, Agent | WorkflowError>();
  for (const name of new Set(folders.flatMap((one) => [...one.keys()]))) {
    const looked = lookedUp(
      lookupOf(roots, (at) => folders[at]?.has(name) === true, libraryRootOf(places)),
      addedIn(places, 'agents', name),
    );
    if (looked.kind === 'none') continue;
    const one = folders[looked.at]?.get(name);
    if (one === undefined) continue;
    const file = (at: number) => path.posix.join(roots[at] ?? '', AGENTS_FOLDER, `${name}.md`);
    const agent: Agent | WorkflowError =
      looked.kind === 'both'
        ? new WorkflowError([
            {
              reason: 'FieldValueDuplicate',
              message: `${name} is an agent in both ${file(looked.at)} and ${file(looked.again)}, one repository's two places for agents. Keep one.`,
            },
          ])
        : parsed(name, one);
    const words = places.home === undefined ? undefined : held.custom.get(name);
    out.set(name, words === undefined || agent instanceof Error ? agent : { ...agent, customInstructions: words });
  }
  return out;
}

/** Refuse, as `NotFound`, custom instructions for an agent `name` a run on `repo` could not name, but the store's own (`isStoreAgent`). */
function refuseNoAgent(held: Holding, name: string, repo: string | undefined) {
  if (isStoreAgent(name)) return;
  const at = repo === undefined ? undefined : path.posix.resolve(repo);
  const places = at === undefined ? { home: MEMORY_ROOT } : { repo: at, home: MEMORY_ROOT };
  if (foundIn(held, path.posix.join(at ?? MEMORY_ROOT, 'workflows', '_'), places).has(name)) return;
  const where = at === undefined ? 'in yours' : `where a run on ${at} looks for one, nor in yours`;
  throw new NotFound({
    message: `no agent named ${name} ${where} (${MEMORY_AGENTS}). Name one that is there.`,
    details: { kind: 'Agent', name },
  });
}

/**
 * The files a write of `to` over `name` writes and removes: each beside it that differs from the one held, the agent's own file, and the
 * file a rename leaves.
 */
const filesOf = (name: string, to: string, before: Held | undefined, beside: readonly AgentSidecar[]) => ({
  written: [
    ...beside.filter((one) => before?.beside.find((was) => was.file === one.file)?.text !== one.text).map((one) => one.file),
    `${to}.md`,
  ],
  removed: to !== name && before !== undefined ? [`${name}.md`] : [],
});

/** A fresh Agent door over maps: no agent held, no custom instructions. */
export function agentDoorMemory() {
  const store: Holding = { folders: new Map(), custom: new Map() };
  const { folders, custom } = store;
  const folder = (dir: string) => folderOf(store, dir);
  const layer: AgentLayer = {
    agents: {
      found: ({ dir, places }) => foundIn(store, dir, places ?? {}),
      list: (holder) => [...folder(holder).keys()].sort(),
      read: (name, at) => {
        const held = folder(at.dir).get(name);
        if (held === undefined)
          throw new NotFound({
            message: `${at.dir}/${name}.md is not there: name an agent the folder has, or write it first.`,
            details: { kind: 'Agent', name },
          });
        return parsed(name, held);
      },
      there: (name, at) => {
        const held = folder(at.dir).get(name);
        return held === undefined ? { kind: 'none' } : { kind: 'held', version: versionOf(held) };
      },
      write: (name, draft, version, at) => {
        placeRefused(at);
        const dir = path.posix.resolve(at.dir);
        const agents = folder(dir);
        if (draft.name !== name && agents.has(draft.name))
          throw new AlreadyExists({
            message: `${AGENTS_FOLDER}/${draft.name}.md is there already, and renaming ${name} to it would write over it.`,
            details: { kind: 'Agent', name: draft.name },
          });
        const text = renderAgent(draft);
        const before = agents.get(name);
        const held: Held = { text, beside: besideKept(text, before, at.beside) };
        const answer = { dir, agent: judged(draft.name, held), text, ...filesOf(name, draft.name, before, held.beside) };
        if (at.dryRun === true) return { ...answer, version: version ?? '' };
        if (answer.removed.length) agents.delete(name);
        agents.set(draft.name, held);
        folders.set(dir, agents);
        return { ...answer, version: versionOf(held) };
      },
      remove: (name, _version, at) => {
        placeRefused(at);
        const dir = path.posix.resolve(at.dir);
        const agents = folder(dir);
        const held = agents.get(name);
        if (held === undefined)
          throw new NotFound({
            message: `${AGENTS_FOLDER}/${name}.md is not there: it was removed already.`,
            details: { kind: 'Agent', name },
          });
        agents.delete(name);
        folders.set(dir, agents);
        return { dir, removed: [`${name}.md`, ...held.beside.map((one) => one.file)] };
      },
    },
    custom: {
      read: (name, repo) => {
        if (repo !== undefined) refuseNoAgent(store, name, repo);
        return custom.get(name);
      },
      write: (name, text, repo) => {
        refuseNoAgent(store, name, repo);
        const refused = customInstructionsRefusal(customInstructionsFile(MEMORY_ROOT, name), text);
        if (refused !== undefined)
          throw new Invalid({
            message: refused,
            details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid', field: 'text' }] },
          });
        custom.set(name, text.trim());
        return customInstructionsFile(MEMORY_ROOT, name);
      },
      clear: (name, repo) => {
        refuseNoAgent(store, name, repo);
        return custom.delete(name);
      },
    },
  };
  return Layer.succeed(AgentDoor)(agentDoorOver(layer));
}
