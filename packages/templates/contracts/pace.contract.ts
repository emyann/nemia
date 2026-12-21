/**
 * When sdlc's two programs pass, and what a pass woken by the store reads (`packages/templates/sdlc/carried/pace.ts`, which
 * `follow.ts` waits by and `land.ts` and `ci-watch.ts` read by). Each program follows the factory's unfinished runs through the api's
 * watch of them, opened in its own process: a frame of it that says a run moved wakes the next pass, and a timer, the backstop, passes it
 * where no frame wakes one. `wakes` says which frames of the watch wake a pass; `nextPass`, when the next pass begins and whether it is a
 * full one; `readsNow`, whether a pass reads GitHub or git for one condition the store says is due and not decided. Pure: the programs
 * keep the clock, the watch and the reads, hand each what they hold, and act on its word.
 *
 * Level-triggered: a waking frame says only that something of the factory's runs moved, never what; each pass reads `nemia get runs`
 * afresh and decides from that alone, so a missed or a repeated frame changes nothing a full pass does not set right within one backstop. A woken
 * pass reads the world only for what the store alone moved: a condition the step reached that nothing is written for yet on its try, or a
 * wait the store freed. A wait on GitHub, which no line says (the server is reachable over Tailscale only, so no webhook reaches it), is
 * read again by the full pass alone, so a busy factory's lines never multiply its reads of GitHub.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether a pass is the backstop's, which reads every due condition, or one a line of the watch woke, which reads only what moved. */
export type PassKind = 'full' | 'woken';

/** What a program holds of its passes, each time in milliseconds on one clock. */
export type PassClock = {
  /** When the last full pass began. */
  readonly fullAt: number;
  /** When the last pass began, full or woken: never before `fullAt`. */
  readonly passAt: number;
  /** A line of the runs' watch came since the last pass began, while it ran or after it. */
  readonly lined: boolean;
  /** The backstop: the most time from one full pass's beginning to the next's (`WF_LAND_SECONDS`, `WF_CI_WATCH_SECONDS`). */
  readonly backstop: number;
  /** The floor: the least time from a pass's beginning to a woken pass's, so a burst of lines is one pass. */
  readonly floor: number;
};

/** The next pass: its kind, and when it begins, on the clock of `PassClock`; a time already past begins it at once. */
export type NextPass = { readonly kind: PassKind; readonly at: number };

/** What a pass knows of one condition a step reached and nothing decided is written for, on the step's try. */
export type ConditionAsked = {
  /** The pass was woken by a line of the watch, not begun by the backstop. */
  readonly woken: boolean;
  /** `Unknown` is written for the condition on the step's try: the program read the world for it already and waits. */
  readonly written: boolean;
  /**
   * What the condition waited on is the store's and it moved: the landing's slot, held by no other run, for a `turn` written `Unknown`.
   * False for every wait on GitHub or git.
   */
  readonly freed: boolean;
};

/**
 * One frame of the runs' watch, as the program read it: the `type` of its event (`ADDED`, `MODIFIED`, `DELETED`, `BOOKMARK`, `ERROR`),
 * or undefined where its data is no JSON object with a string `type`.
 */
export type WatchFrame = { readonly type: string | undefined };

const wakesSpec = spec<(frame: WatchFrame) => boolean>({
  ensures: {
    aBookmarkWakesNoPass: {
      description: 'A BOOKMARK says only where the watch has read to, never that a run moved: it wakes no pass',
      condition: ({ input: [f], output }) => f.type !== 'BOOKMARK' || !output,
    },
    everyOtherFrameWakesAPass: {
      description:
        'Every other frame wakes a pass, one this program cannot read included: a pass reads the runs afresh, so a wake too many costs one read and a wake missed costs a backstop',
      condition: ({ input: [f], output }) => f.type === 'BOOKMARK' || output,
    },
  },
});
export type Wakes = Implementation<typeof wakesSpec>;

/** When the backstop passes next: one backstop after the last full pass began. */
const backstopAt = (c: PassClock) => c.fullAt + c.backstop;

/** When a line wakes the next pass at the earliest: one floor after the last pass began. */
const floorAt = (c: PassClock) => c.passAt + c.floor;

const nextPassSpec = spec<(clock: PassClock) => NextPass>({
  requires: ({ input: [c] }) =>
    [c.fullAt, c.passAt, c.backstop, c.floor].every((ms) => Number.isInteger(ms) && Math.abs(ms) <= 2 ** 50) &&
    c.backstop >= 0 &&
    c.floor >= 0 &&
    c.fullAt <= c.passAt,
  ensures: {
    withNoLineTheBackstopPasses: {
      description: 'Where no line came since the last pass began, the next pass is a full one, one backstop after the last full pass began',
      condition: ({ input: [c], output }) => c.lined || (output.kind === 'full' && output.at === backstopAt(c)),
    },
    aLineWakesAPassBeforeTheBackstop: {
      description:
        'Where a line came and one floor after the last pass is before the backstop, the next pass is a woken one, one floor after the last pass began',
      condition: ({ input: [c], output }) =>
        !(c.lined && floorAt(c) < backstopAt(c)) || (output.kind === 'woken' && output.at === floorAt(c)),
    },
    theBackstopPassesWhereItComesFirst: {
      description:
        'Where a line came but the backstop is due no later than one floor after the last pass, the next pass is the full one, at the backstop',
      condition: ({ input: [c], output }) =>
        !(c.lined && floorAt(c) >= backstopAt(c)) || (output.kind === 'full' && output.at === backstopAt(c)),
    },
    theBackstopIsNeverPutOff: {
      description: 'However many lines come, the next pass begins no later than one backstop after the last full pass began',
      condition: ({ input: [c], output }) => output.at <= backstopAt(c),
    },
    aWokenPassKeepsTheFloor: {
      description: 'A woken pass never begins sooner than one floor after the last pass began',
      condition: ({ input: [c], output }) => output.kind !== 'woken' || output.at >= floorAt(c),
    },
  },
});
export type NextPassOf = Implementation<typeof nextPassSpec>;

const readsNowSpec = spec<(asked: ConditionAsked) => boolean>({
  ensures: {
    aFullPassReadsEveryDueCondition: {
      description: 'The backstop pass reads the world for every condition that is due and not decided',
      condition: ({ input: [a], output }) => a.woken || output,
    },
    aWokenPassReadsAConditionNothingIsWrittenFor: {
      description: 'A woken pass reads the world for a condition the step reached that nothing is written for yet on its try',
      condition: ({ input: [a], output }) => !(a.woken && !a.written) || output,
    },
    aWokenPassReadsAWaitTheStoreFreed: {
      description: 'A woken pass reads the world for a condition that waited on the store, where the store freed it',
      condition: ({ input: [a], output }) => !(a.woken && a.written && a.freed) || output,
    },
    aWokenPassLeavesAWaitOnTheWorldToTheBackstop: {
      description:
        'A woken pass leaves a condition written Unknown that waits on GitHub or git to the next full pass, so lines never multiply the reads of GitHub',
      condition: ({ input: [a], output }) => !(a.woken && a.written && !a.freed) || !output,
    },
  },
});
export type ReadsNow = Implementation<typeof readsNowSpec>;
