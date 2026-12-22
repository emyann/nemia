/**
 * Whether this machine's sessions may start, and who may let them run bare (agent-orchestrator, src/wall/wall.ts). A session runs inside
 * the operating system's wall; where the machine cannot make one, a session starts only on a person's word, kept for the whole store.
 *
 * - `wallNeedState`: what the need `wall` reads, from what the engine says of this machine (`WallKind`) and whether a person allowed
 *   bare. It is never `unknown`: the engine always answers, and an unread wall must hold a run, not let it pass.
 * - `bareChange`: whether a caller may allow bare or take it back. Only a user may, whatever roles an agent's session is bound to: the
 *   roles judge the route first (`admin`'s alone), and this refuses a session that `admin` holds.
 * - `carryVerdict`: whether the new release's carry, which `nemia upgrade` runs before it switches, lets the upgrade go on. A store whose
 *   sessions the new release would hold is refused once, so the person reads what to install before anything changes, and the same
 *   upgrade typed again goes on, its runs held until the machine can wall or a person allows bare. Nothing becomes bare by it.
 *
 * Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CallerKind, NeedState } from 'objects';

/**
 * What the engine says of the machine's wall: it walls its sessions; it cannot (`missing`), with what to install; or the wall is turned
 * off in the engine's own environment (`off`, `AE_WALL=off`, the test suite's switch), which whoever starts the daemon sets.
 */
export type WallKind = 'walls' | 'missing' | 'off';

const wallNeedStateSpec = spec<(wall: WallKind, bareAllowed: boolean) => NeedState>({
  ensures: {
    noWallAndNoWordIsMissing: {
      description: 'A machine that cannot wall its sessions, with no word of a person, reads its need missing: every run is held',
      condition: ({ input: [wall, bareAllowed], output }) => wall !== 'missing' || bareAllowed || output === 'missing',
    },
    aWallIsMet: {
      description: 'A machine that walls its sessions reads its need met, bare allowed or not',
      condition: ({ input: [wall], output }) => wall !== 'walls' || output === 'met',
    },
    aPersonsWordIsMet: {
      description: 'A machine that cannot wall holds no run once a person has allowed bare',
      condition: ({ input: [wall, bareAllowed], output }) => wall !== 'missing' || !bareAllowed || output === 'met',
    },
    turnedOffIsMet: {
      description: 'An engine started with its wall off holds no run: whoever started it said so',
      condition: ({ input: [wall], output }) => wall !== 'off' || output === 'met',
    },
  },
});

/** `wallNeedState`'s type, which src/wall/wall.ts takes. */
export type WallNeedState = Implementation<typeof wallNeedStateSpec>;

/** What a call that allows bare, or takes it back, is answered: the change made, or refused as a person's alone. */
export type BareChange = 'changes' | 'PersonOnly';

const bareChangeSpec = spec<(caller: CallerKind) => BareChange>({
  ensures: {
    anAgentNeverChangesIt: {
      description: "An agent's or a step's session never allows bare nor takes it back, whatever its roles grant",
      condition: ({ input: [caller], output }) => caller !== 'agent' || output === 'PersonOnly',
    },
    aUserChangesIt: {
      description: 'A user the roles let through allows bare and takes it back',
      condition: ({ input: [caller], output }) => caller !== 'user' || output === 'changes',
    },
  },
});

/** `bareChange`'s type, which src/wall/wall.ts takes. */
export type BareChangeOf = Implementation<typeof bareChangeSpec>;

/** Whether an upgrade's carry lets it go on (`goes`), or refuses it with what to install (`warns`). */
export type CarryVerdict = 'goes' | 'warns';

const carryVerdictSpec = spec<(need: NeedState, warned: boolean) => CarryVerdict>({
  ensures: {
    theFirstUpgradeIsWarned: {
      description: 'An upgrade onto a release that would hold every run is refused before it applies, until its person was told once',
      condition: ({ input: [need, warned], output }) => need !== 'missing' || warned || output === 'warns',
    },
    toldOnceItGoes: {
      description: 'A person already told upgrades: the runs are held by the new release, and nothing runs bare',
      condition: ({ input: [, warned], output }) => !warned || output === 'goes',
    },
    aStoreThatNeedsNothingGoes: {
      description: 'A machine that can wall, or whose person allowed bare, upgrades with no word said',
      condition: ({ input: [need], output }) => need === 'missing' || output === 'goes',
    },
  },
});

/** `carryVerdict`'s type, which src/wall/wall.ts takes. */
export type CarryVerdictOf = Implementation<typeof carryVerdictSpec>;
