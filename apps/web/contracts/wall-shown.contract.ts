/**
 * What the board says of the machine's wall and what the person's switch does there (`wallShown`, src/lib/wall.ts), from the api's answer
 * (`GET /api/wall`): whether the machine walls its sessions, and whether a person's word that they may run bare stands.
 *
 * - `word`: `walled`, each session runs inside the wall; `missing`, the machine cannot wall and no session starts; `bare`, it cannot wall
 *   and a person let sessions run without. The frame's mark is drawn at `bare` alone.
 * - `press`: what the switch does: `allow` bare, `takeBack` the word that stands, or `none`, where there is no switch.
 *
 * Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { WallState } from 'objects';

/** What the board calls the machine's wall: a word, drawn on Setup, in the gauges and, at `bare`, in the machine bar. */
export type WallWord = 'walled' | 'missing' | 'bare';

/** What the person's switch does: allow bare, take the word back, or nothing, there being no switch. */
export type WallPress = 'allow' | 'takeBack' | 'none';

/** The word and the switch, as the board draws them. */
export type WallShown = { readonly word: WallWord; readonly press: WallPress };

const wallShownSpec = spec<(state: WallState, allowed: boolean) => WallShown>({
  ensures: {
    bareIsAlwaysSaid: {
      description: 'The board says bare exactly while sessions run with no wall: the machine cannot make one and a person allowed it',
      condition: ({ input: [state, allowed], output }) => (output.word === 'bare') === (state === 'missing' && allowed),
    },
    walledOnlyByAWall: {
      description: 'The board says walled exactly where the machine makes the wall, whatever a person allowed',
      condition: ({ input: [state], output }) => (output.word === 'walled') === (state === 'walls'),
    },
    aStandingWordIsTakenBack: {
      description: "The switch takes a person's word back exactly while one stands, on a machine that walls too",
      condition: ({ input: [, allowed], output }) => (output.press === 'takeBack') === allowed,
    },
    bareIsOfferedWhereItIsNeeded: {
      description: 'The switch allows bare exactly where the machine cannot wall and no word stands',
      condition: ({ input: [state, allowed], output }) => (output.press === 'allow') === (state === 'missing' && !allowed),
    },
  },
});

/** `wallShown`'s type, which src/lib/wall.ts takes. */
export type WallShownOf = Implementation<typeof wallShownSpec>;
