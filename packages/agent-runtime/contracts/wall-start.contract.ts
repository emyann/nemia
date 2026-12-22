/**
 * Which backend one local session starts on (agent-runtime, src/harness/chosen-backend.ts, `startsOn`), decided at each start and never
 * once for the engine: a machine given bubblewrap while the engine runs walls its next session, and one whose permission to run bare was
 * taken back starts no other. Three things are read as the session starts: whether the machine can wall (`wallRefusal`), whether the wall
 * is turned off in the engine's environment (`AE_WALL=off`), and whether the layer above lets this session run bare
 * (`EngineOptions.wall.bare`; a caller that gives none lets every session).
 *
 * The order matters: the wall wins wherever there is one, so being allowed to run bare never takes a wall away. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The machine's wall as a start reads it: it walls, it cannot (`missing`), or it is turned off in the engine's environment (`off`). */
export type WallFoundNow = 'walls' | 'missing' | 'off';

/** Where a session starts: inside the wall, on the host with none, or nowhere (its attempt ends `unstartable`, saying what to install). */
export type StartsOn = 'wall' | 'host' | 'refused';

const startsOnSpec = spec<(wall: WallFoundNow, mayRunBare: boolean) => StartsOn>({
  ensures: {
    aWallIsAlwaysUsed: {
      description: 'A session on a machine that can wall starts inside the wall, allowed to run bare or not',
      condition: ({ input: [wall], output }) => wall !== 'walls' || output === 'wall',
    },
    noWallAndNoLeaveIsRefused: {
      description: 'A session on a machine that cannot wall, with no leave to run bare, is not started (fail closed)',
      condition: ({ input: [wall, mayRunBare], output }) => wall !== 'missing' || mayRunBare || output === 'refused',
    },
    leaveGivenItRunsBare: {
      description: 'A session on a machine that cannot wall starts on the host where the layer above lets it run bare',
      condition: ({ input: [wall, mayRunBare], output }) => wall !== 'missing' || !mayRunBare || output === 'host',
    },
    turnedOffIsTheHost: {
      description: 'An engine whose wall is turned off starts every session on the host',
      condition: ({ input: [wall], output }) => wall !== 'off' || output === 'host',
    },
  },
});

/** `startsOn`'s type, which src/harness/chosen-backend.ts takes: it then imports nothing of tsverify. */
export type StartsOnOf = Implementation<typeof startsOnSpec>;
