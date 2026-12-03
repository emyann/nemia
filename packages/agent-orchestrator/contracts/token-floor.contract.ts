/**
 * The floor every agent's call of the api is held to after its roles (agent-orchestrator, src/admission/floor.ts, `floorOf`): a session's,
 * a command node's, a program's and an agent's standing token's alike. The roles decide what a call may reach (`grantOf`, `callVerdictOf`);
 * the floor keeps the two rules no role lifts. A write in a factory below the level the call needs is left alone (`below-level`), and an
 * answer to what waits on the person is refused unless a rule the person confirmed lets it through at `auto` (`waits-on-person`, admission's
 * `askedOf` and `policyAllows`). The gate rule is not the api's to hold for a caller whose own harness asks the person before each call
 * (`asks`): its admission holds the same rule, with the prompt. A token the person narrowed when minting it reaches no class above its
 * narrowing (`narrowed`) until tokens carry roles in its place. What the floor no longer judges: a command out of an agent's reach and one
 * asked of the person first, which the roles grant or the verdict refuses at every access mode, and a factory other than a token's own,
 * which its bindings decide. Pure: the verb reads the levels, the wait and the list (`floor.verb.ts`) afresh on each request.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import type { CommandClass } from 'objects';
import { atLeast, type Level } from '../src/level/level.ts';

/**
 * How the levels order (`atLeast`), some pure function to the verifier, which does not read its `indexOf`: the laws and the code read
 * the same one.
 */
export const levelsOrder = assume(atLeast, { pure: true });

/** The highest class a narrowed token reaches: `read` (reads alone), or `act` (reads and writes that run unasked). */
export type FloorNarrowing = 'read' | 'act';

/**
 * The caller as the floor reads it: its standing token's narrowing (null for every other caller, and for a token not narrowed), and
 * whether its harness asks the person before each of its calls (a session filed with a call admission, which holds the gate rule itself).
 */
export type FloorHolder = { readonly narrowed: FloorNarrowing | null; readonly asks: boolean };

/**
 * A request as the floor reads it: the class of the command its endpoint serves for an agent (`requestClassOf`, a setter and a dry run
 * resolved), the level of the factory it acts in (null where it acts in none), the level the caller's call needs there (`least`: `manual`
 * for a session's call into its own factory, which its own team makes at every level, else the level Nemia's session needs,
 * `NEMIA_FLOOR`), whether it answers what waits on the person (`waits`, admission's `askedOf`) and whether a rule of the person's list
 * lets it through at `auto` (`ruled`, admission's `policyAllows`).
 */
export type FloorCall = {
  readonly class: Exclude<CommandClass, object>;
  readonly level: Level | null;
  readonly least: Level;
  readonly waits: boolean;
  readonly ruled: boolean;
};

/** Why the floor refuses a request (a 403, `Forbidden`'s `reason`): each names what the person types or clicks instead. */
export type FloorRefusal = 'narrowed' | 'below-level' | 'waits-on-person';

/** The floor's answer: the request reaches what it asks, or is refused for a reason. */
export type FloorAnswer = { readonly decision: 'allow' } | { readonly decision: 'deny'; readonly reason: FloorRefusal };

/** Whether `c`, a class, is above the narrowing `n`: anything but a read above `read`, an answer, an ask or none above `act`. */
const aboveNarrowing = (c: FloorCall['class'], n: FloorNarrowing | null) => n !== null && c !== 'read' && (n === 'read' || c !== 'act');

/** Whether `call` writes in a factory below the level it needs. */
const belowLevel = (call: FloorCall) => call.class !== 'read' && call.level !== null && !atLeast(call.level, call.least);

/** Whether `call` answers what waits on the person, no confirmed rule lets it through, and no prompt of the caller's asks the person. */
const waitsOnThePerson = (call: FloorCall, holder: FloorHolder) =>
  call.class === 'answer' && call.waits && !call.ruled && !holder.asks;

const floorOfSpec = spec<(call: FloorCall, holder: FloorHolder) => FloorAnswer>({
  ensures: {
    aNarrowedTokenReachesNoHigher: {
      description: 'A token the person narrowed reaches no class above its narrowing, and says so',
      condition: ({ input: [call, holder], output }) =>
        !aboveNarrowing(call.class, holder.narrowed) || (output.decision === 'deny' && output.reason === 'narrowed'),
    },
    belowTheLevelIsLeftAlone: {
      description: 'A write in a factory below the level the call needs is refused, whoever calls',
      condition: ({ input: [call], output }) => !belowLevel(call) || output.decision === 'deny',
    },
    whatWaitsOnThePersonStaysTheirs: {
      description:
        'An answer to what waits on the person is refused unless a rule the person confirmed lets it through, or the caller’s own harness asks the person first',
      condition: ({ input: [call, holder], output }) => !waitsOnThePerson(call, holder) || output.decision === 'deny',
    },
    aRefusalSaysWhatHolds: {
      description: 'A refusal names a rule that holds of the call: the narrowing, the level, or the wait on the person',
      condition: ({ input: [call, holder], output }) =>
        output.decision === 'allow' ||
        (output.reason === 'narrowed' && aboveNarrowing(call.class, holder.narrowed)) ||
        (output.reason === 'below-level' && belowLevel(call)) ||
        (output.reason === 'waits-on-person' && waitsOnThePerson(call, holder)),
    },
    theRolesDecideTheRest: {
      description:
        'Every other call is allowed by the floor, a command out of reach or asked of the person first among them: the roles and the access modes decide it',
      condition: ({ input: [call, holder], output }) =>
        aboveNarrowing(call.class, holder.narrowed) ||
        belowLevel(call) ||
        waitsOnThePerson(call, holder) ||
        output.decision === 'allow',
    },
  },
});

/** `floorOf`'s type, which `src/admission/floor.ts` takes. */
export type FloorOf = Implementation<typeof floorOfSpec>;
