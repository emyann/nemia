/**
 * The files beside an agent: the result schema its `output:` names and the two views of its closeout its `view:` and `gateView:` name.
 * One list of them (`BESIDE`), one shape for the three (`AgentBeside`, each file with its text under the agent's own key), and which of
 * them an agent as parsed holds (`besideOf`). Pure: the store beside it reads and writes them.
 */
import type { Agent } from './agents.ts';

/**
 * A file beside an agent, which one of the agent's own keys names: its name, a plain `.json` in the agent's folder with no folder of its
 * own (`besideName`), and its text.
 */
export type AgentSidecar = { readonly file: string; readonly text: string };

/** The keys of an agent that name a file beside it. */
export type BesideKey = 'output' | 'view' | 'gateView';

/** The files beside an agent, each under the key that names it; null or absent where none is given, which a write reads as kept. */
export type AgentBeside = { readonly [K in BesideKey]?: AgentSidecar | null | undefined };

/**
 * The agent keys that name a file beside the agent, what a refusal calls each and the name it suggests. `card:` is not one: an agent's
 * card is generated from its skills, and the load refuses a `card:` line, naming the file it points at as nobody's (`cardRetired`).
 */
export const BESIDE = [
  { key: 'output', what: 'result schema', suggest: (name: string) => `${name}.schema.json` },
  { key: 'view', what: 'closeout view', suggest: (name: string) => `${name}.view.json` },
  { key: 'gateView', what: 'gate view', suggest: (name: string) => `${name}.gate-view.json` },
] as const satisfies readonly { key: BesideKey; what: string; suggest: (name: string) => string }[];

/**
 * Whether `file` is a name a write gives a file beside an agent: a `.json` with no folder, not hidden.
 * @param file The file's name, as a key of the agent writes it.
 */
export const besideName = (file: string) => /^[^\\/]+\.json$/.test(file) && !file.startsWith('.');

/**
 * The files beside `agent` its `read` finds, each under its key: a key that names none, one not there and one named with a folder left
 * out.
 * @param agent The agent as parsed: the keys that name its files, and the read of them.
 */
export const besideOf = (agent: Pick<Agent, 'keys' | 'read'>) =>
  Object.fromEntries(
    BESIDE.flatMap(({ key }) => {
      const file = agent.keys[key];
      const text = file === undefined || /[\\/]/.test(file) ? undefined : agent.read(file);
      return file === undefined || text === undefined ? [] : [[key, { file, text }] as const];
    }),
  ) satisfies AgentBeside as { [K in BesideKey]?: AgentSidecar };
