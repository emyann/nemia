/**
 * Which harness Setup and the welcome show as being activated, and how far it got (`harnessActivation`, src/lib/setup.ts): read from the
 * readiness read alone, each harness's install piece and the last install the server started of it (`lastInstall`), never from what the
 * page pressed. Level-triggered: a reload, a second browser or an install started at the server's shell reads the same, so a reload
 * mid-install shows it installing, an install that failed offers Activate again, and one that succeeded asks for the sign-in.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FixPhase, ReadinessState } from 'objects';

/** A harness's piece, as far as the activation goes: its state, and for its install piece the last install the server started of it. */
export type ActivationPieceRead = {
  readonly state: ReadinessState;
  readonly lastInstall?: { readonly phase: FixPhase };
};

/** A harness the read declares, as the activation reads it: its name, its install piece and its sign-in piece where it has one. */
export type ActivationChoiceRead = {
  readonly name: string;
  readonly install: ActivationPieceRead;
  readonly signIn?: { readonly state: ReadinessState };
};

/**
 * How far a harness's activation got: its install still at work (`installing`); its last install ended and the harness still not
 * installed (`failed`), Activate offered again; installed by it and not yet signed in (`installed`), its sign-in asked.
 */
export type ActivationStage = 'installing' | 'failed' | 'installed';

/** The harness shown as being activated, by its name, and how far it got. */
export type HarnessActivation = { readonly name: string; readonly stage: ActivationStage };

/** Whether an install in each phase is still at work: filed and not yet started, or running; else it ended, either way. */
const AT_WORK: Readonly<Record<FixPhase, boolean>> = { pending: true, running: true, succeeded: false, failed: false };

/** Whether `c`'s last install is still at work. */
const atWork = (c: ActivationChoiceRead) => c.install.lastInstall !== undefined && AT_WORK[c.install.lastInstall.phase];

/** Whether `c`'s last install ended, either way. */
const ended = (c: ActivationChoiceRead) => c.install.lastInstall !== undefined && !AT_WORK[c.install.lastInstall.phase];

/** How far `c`'s activation got, or undefined where it is in none of the stages: no install started, or installed and signed in. */
const stageOf = (c: ActivationChoiceRead) => {
  if (atWork(c)) return 'installing';
  if (ended(c) && c.install.state !== 'met') return 'failed';
  if (ended(c) && c.install.state === 'met' && c.signIn?.state !== 'met') return 'installed';
  return undefined;
};

const harnessActivationSpec = spec<(choices: readonly ActivationChoiceRead[]) => HarnessActivation | undefined>({
  ensures: {
    anInstallAtWorkShowsInstalling: {
      description: 'While the server still runs a harness install, the page shows it installing, after a reload too, and never Activate',
      condition: ({ input: [choices], output }) => !choices.some(atWork) || output?.stage === 'installing',
    },
    aFailedInstallIsOfferedAgain: {
      description: 'With no install at work, a harness whose last install ended and is still not installed is shown failed, offered again',
      condition: ({ input: [choices], output }) =>
        choices.some(atWork) || !choices.some((c) => stageOf(c) === 'failed') || output?.stage === 'failed',
    },
    anInstallThatSucceededAsksTheSignIn: {
      description:
        'With none at work or failed, a harness its install put in place and still signed out is shown installed, its sign-in asked',
      condition: ({ input: [choices], output }) =>
        choices.some((c) => stageOf(c) === 'installing' || stageOf(c) === 'failed') ||
        !choices.some((c) => stageOf(c) === 'installed') ||
        output?.stage === 'installed',
    },
    nothingStartedShowsNoActivation: {
      description: 'Where no install was started, or each harness installed is signed in too, no harness is shown as being activated',
      condition: ({ input: [choices], output }) => choices.some((c) => stageOf(c) !== undefined) || output === undefined,
    },
    theFirstInTheReadsOrder: {
      description: 'The harness shown is the first the read names in that stage',
      condition: ({ input: [choices], output }) =>
        output === undefined || output.name === choices.find((c) => stageOf(c) === output.stage)?.name,
    },
  },
});

/** `harnessActivation`'s type, which src/lib/setup.ts takes. */
export type HarnessActivationOf = Implementation<typeof harnessActivationSpec>;
