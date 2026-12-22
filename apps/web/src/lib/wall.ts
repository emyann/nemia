/**
 * What the board says of the machine's wall: its word and what the person's switch does (`wallShown`, proved by
 * `contracts/wall-shown.contract.ts`), and how each word is drawn (`WALL_WORDS`), the one table Setup's row, the gauges and the
 * machine bar's mark read. Pure.
 */
import type { Wall } from 'objects';
import type { WallShownOf, WallWord } from '../../contracts/wall-shown.contract.ts';
import type { Hue } from './meaning.ts';

/**
 * The word for the machine's wall and what the switch does there.
 * @param state Whether the machine walls its sessions, as the api answers it.
 * @param allowed Whether a person's word that sessions may run bare stands.
 */
export const wallShown: WallShownOf = (state, allowed) => ({
  word: state === 'walls' ? 'walled' : allowed ? 'bare' : 'missing',
  press: allowed ? 'takeBack' : state === 'missing' ? 'allow' : 'none',
});

/**
 * `wallShown` of the api's whole answer.
 * @param wall The machine's wall and the person's word, as the api answers them.
 */
export const shownOf = (wall: Wall) => wallShown(wall.state, wall.bare !== null);

/** How a word is drawn: its text, its meaning's hue, its glyph by name, and the sentence its hover says. */
type WallDrawn = { readonly text: string; readonly hue: Hue; readonly glyph: 'shield' | 'alert' | 'shieldOff'; readonly hover: string };

/** Each word as it is drawn: a wall that stands is done, and one that is missing or done without waits on the person. */
export const WALL_WORDS: Readonly<Record<WallWord, WallDrawn>> = {
  walled: { text: 'Walled', hue: 'sage', glyph: 'shield', hover: 'Each session stays in its folders.' },
  missing: { text: 'Missing', hue: 'yours', glyph: 'alert', hover: 'No session starts.' },
  bare: { text: 'Bare', hue: 'yours', glyph: 'shieldOff', hover: 'Sessions run with no wall.' },
};
