/**
 * Whether a proposal widens the access of what it changes (agent-orchestrator, src/propose/access.ts, `accessChange`), one object at a
 * time: its access before the change and after it, each reduced to the rules that let a call through (`allows`: an allow rule, a tool, a
 * server attached, an agent hired into a step, a command that runs, a script beside a workflow's steps), the rules that refuse one
 * (`denies`) and its permission mode as a rank (`mode`, higher reaching further; a mode the reader does not know ranks highest). A fact
 * the machinery computes, never an agent's claim: what a rule at
 * auto reads (`widens`), and what the board and her chat say under a proposal. Rules are compared as written: a rule rewritten in other
 * words is one dropped and one added, so a change of an allow's words reads as widening.
 *
 * An object the change removes has no access after it (`null`): its denies fenced only what it let through itself, so losing them with
 * it lets nothing through, and a removal never widens. It narrows where the object let anything through or reached any mode, and leaves
 * access as it was where it did neither. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { AccessChange as ObjectsAccessChange } from 'objects';

/** What an object lets through and refuses, as rules written, and how far its permission mode reaches. */
export type Access = { readonly allows: readonly string[]; readonly denies: readonly string[]; readonly mode: number };

/** What a change does to access: reaches further, reaches less, or leaves it as it was. */
export type AccessChange = ObjectsAccessChange;

/** Whether `after` holds a rule `before` does not. */
const gained = (before: readonly string[], after: readonly string[]) => after.some((rule) => !before.includes(rule));

/** Whether the change reaches further: an allow gained, a deny lost, or a mode that reaches further. */
const widening = (before: Access, after: Access) =>
  gained(before.allows, after.allows) || gained(after.denies, before.denies) || after.mode > before.mode;

/** Whether the change reaches less somewhere: an allow lost, a deny gained, or a mode that reaches less. */
const narrowing = (before: Access, after: Access) =>
  gained(after.allows, before.allows) || gained(before.denies, after.denies) || after.mode < before.mode;

/** Whether an object let anything through or reached any mode: what its removal takes away. */
const reached = (before: Access) => before.allows.length > 0 || before.mode > 0;

const accessChangeSpec = spec<(before: Access, after: Access | null) => AccessChange>({
  ensures: {
    allowGainedWidens: {
      description: 'An object still there that lets through a rule it did not before widens access',
      condition: ({ input: [before, after], output }) => after === null || !gained(before.allows, after.allows) || output === 'widens',
    },
    denyLostWidens: {
      description: 'An object still there that no longer refuses a rule it refused before widens access',
      condition: ({ input: [before, after], output }) => after === null || !gained(after.denies, before.denies) || output === 'widens',
    },
    modeUpWidens: {
      description: 'An object still there whose permission mode reaches further widens access',
      condition: ({ input: [before, after], output }) => after === null || !(after.mode > before.mode) || output === 'widens',
    },
    widensOnlyByAGain: {
      description: 'A change widens access only where an object still there gains an allow, loses a deny or reaches further',
      condition: ({ input: [before, after], output }) => output !== 'widens' || (after !== null && widening(before, after)),
    },
    narrowsExactly: {
      description: 'A change to an object still there narrows access exactly where it reaches less somewhere and further nowhere',
      condition: ({ input: [before, after], output }) =>
        after === null || (output === 'narrows') === (!widening(before, after) && narrowing(before, after)),
    },
    removalNeverWidens: {
      description: 'Removing an object never widens access: the denies it loses fenced only what it let through itself',
      condition: ({ input: [, after], output }) => after !== null || output !== 'widens',
    },
    removalNarrowsWhatItReached: {
      description: 'Removing an object narrows access where it let anything through or reached any mode, and leaves it the same otherwise',
      condition: ({ input: [before, after], output }) => after !== null || output === (reached(before) ? 'narrows' : 'same'),
    },
  },
});

/** `accessChange`'s type, which `src/propose/access.ts` takes. */
export type AccessChangeOf = Implementation<typeof accessChangeSpec>;

/**
 * What a change widens, one line a person reads for each gain: each allow it gains, each deny it loses, and a mode that reaches further,
 * in the order `accessChange` weighs them; none for a removal (`after` null). What a resolution's proposal says it widens.
 *
 * The exact count, one line for each allow gained, each deny lost and one for a mode that reaches further, is held by
 * `src/propose/access.test.ts`, not by a law here: written as the sum of the two filters' counts and the mode's line, the code's own
 * filters, tsverify 0.10.3 leaves it `bounded` (out of work at the default `--work`, 12 s), as it does
 * `keptCounted` in objects' tool-sets contract.
 */
const widenedBySpec = spec<(before: Access, after: Access | null) => readonly string[]>({
  ensures: {
    removalWidensNothing: {
      description: 'Removing an object widens nothing, so nothing is said',
      condition: ({ input: [, after], output }) => after !== null || output.length === 0,
    },
    saidExactlyWhenItWidens: {
      description: 'A change says what it widens exactly where it widens access',
      condition: ({ input: [before, after], output }) => output.length > 0 === (after !== null && widening(before, after)),
    },
  },
});

/** `widenedBy`'s type, which `src/propose/access.ts` takes. */
export type WidenedByOf = Implementation<typeof widenedBySpec>;

/** Whether one of `changes` is `change`. */
const holds = (changes: readonly AccessChange[], change: AccessChange) => changes.some((one) => one === change);

const accessTogetherSpec = spec<(changes: readonly AccessChange[]) => AccessChange>({
  ensures: {
    oneWidensAll: {
      description: 'Changes made together widen access exactly where one of them widens it, whatever the others take away',
      condition: ({ input: [changes], output }) => (output === 'widens') === holds(changes, 'widens'),
    },
    narrowsWithNoneWidening: {
      description: 'Changes made together narrow access exactly where one of them narrows it and none widens it',
      condition: ({ input: [changes], output }) => (output === 'narrows') === (!holds(changes, 'widens') && holds(changes, 'narrows')),
    },
  },
});

/**
 * `accessTogether`'s type, which `src/propose/access.ts` takes: what several changes made by one object of a proposal do to access, a
 * Factory's settings among them, each step or program they reach judged by itself (`accessChange`), so a mode raised in one step is
 * never hidden by a further one in another.
 */
export type AccessTogetherOf = Implementation<typeof accessTogetherSpec>;
