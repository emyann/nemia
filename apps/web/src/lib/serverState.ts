/**
 * What a factory server's state means on the board: the harness's own word — `connected`, `needs-auth`, `failed`, `pending`,
 * `disabled` — or none read, drawn in the one meaning each carries. One writer, read by the factory's MCP page.
 *
 * A colour means one of five things here: `needs-auth` is **yours**, the one state that waits on a person; `connected` is **alive**;
 * `failed` is **failure**; `pending` and `disabled` are **rest**, and so is a state that could not be read, which is a note and not a
 * caution — an absence read off a failed look is not an absence.
 */
import type { McpState, ServerInstallPhase } from 'objects';
import type { Hue } from 'ui/facts/meaning';

/** The word shown for a state, and the word for none read. */
const UNREAD_STATE = 'unread';

/** A state's hue, and what its title says of it. */
type Drawn = { readonly hue: Hue; readonly title: string };

/** Each of `objects`' `McpState` drawn, the harness's words. */
const STATES: Readonly<Record<McpState, Drawn>> = {
  connected: { hue: 'alive', title: 'Reached; its tools are listed.' },
  'needs-auth': { hue: 'yours', title: 'Sign in to reach its tools.' },
  failed: { hue: 'failure', title: 'The harness could not reach it.' },
  pending: { hue: 'grey', title: 'Still connecting.' },
  disabled: { hue: 'grey', title: 'Loaded for no session.' },
};

/** `STATES` looked up by any word the harness says, which may be none of them. */
const DRAWN: Readonly<Record<string, Drawn>> = STATES;

/**
 * How the state `state` is drawn: its word, its hue and its title. `null`, and any word this board does not know — a newer harness
 * grew one — are drawn as unread, in rest: a word read as a state it is not would be worse than one read as nothing.
 * @param state The harness's word for the server's state, or null where none was read.
 */
export const stateDrawn = (state: string | null) => {
  const known = state === null ? undefined : DRAWN[state];
  if (known) return { word: state!, ...known } satisfies { word: string } & Drawn;
  return {
    word: state ?? UNREAD_STATE,
    hue: 'grey',
    title: state === null ? 'Could not be read. Press Check again.' : `The harness says "${state}".`,
  } satisfies { word: string } & Drawn;
};

/**
 * Each phase of a local server's install drawn: an install at work waits on nobody. One fails where its package did not install, which is
 * tried again, or has no program to start, which waits on a corrected record: the message beside the chip says which.
 */
const INSTALLS: Readonly<Record<ServerInstallPhase, Drawn>> = {
  installing: { hue: 'grey', title: 'Nemia is installing its package.' },
  installed: { hue: 'alive', title: 'Its package is on this machine.' },
  failed: { hue: 'failure', title: 'It cannot start. Its message says why.' },
};

/**
 * How the install of a local server's package is drawn: its phase, its hue and its title.
 * @param phase Where the install stands.
 */
export const installDrawn = (phase: ServerInstallPhase) => ({ word: phase, ...INSTALLS[phase] }) satisfies { word: string } & Drawn;
