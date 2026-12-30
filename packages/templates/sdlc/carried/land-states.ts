/**
 * The states `land.ts` writes each condition with, as its reason: one word for where it stands, by the way the factory lands. They are
 * the ones the `programs/land/program.yaml` of `github-landing` and of `local-landing` declares (`states:`), which the api holds every
 * write of the program to; a test holds each equal to its list here. `land.ts` takes the types alone, so a write with no word, or with
 * another condition's, does not compile. A landing in the repository's own checkout writes `landed` alone, having no slot to give.
 *
 * `Parallel` is the one a `turn` carries where the run takes no slot; `Queued`, `Testing`, `Merging` and `Unmergeable` are those of a
 * pull request in the base's merge queue, which the program reads back to know it queued the pull request on this try. `SentBack` is a
 * conflict with the base asked back to the implementer to merge (`send-back.ts`): the condition stays Unknown, and the program leaves it
 * alone until the try is moved behind. `Behind` on `landed` is a run that gave the slot up for its files and waits for it again.
 * `AwaitingFiles` is a gate before the land step that has yet to accept a file at the head that
 * would land: the condition stays Unknown and the run holds no slot. `AwaitingRoom` is a command of the factory's (its install, its
 * refresh, its local check) that waits for the machine's memory or a place before it starts: written while the program waits on it, the
 * condition Unknown and the slot kept. `NotRun` is one that Nemia did not run to its end, or refused to run (it asks more memory than the
 * machine lets one hold): Unknown too, asked again on each pass, since it goes on by itself once what stopped it is mended.
 */
import type { Barred } from './remedies.ts';

export const LAND_STATES = {
  github: {
    turn: [
      'Merged',
      'Slot',
      'Parallel',
      'Refreshed',
      'Behind',
      'AwaitingPush',
      'NoPullRequest',
      'NotOwn',
      'SeveralPullRequests',
      'Missing',
      'Squashed',
      'RefreshRefused',
      'PushRejected',
      'SentBack',
      'AwaitingRoom',
      'NotRun',
    ],
    landed: [
      'Merged',
      'Queued',
      'Testing',
      'Merging',
      'Unmergeable',
      'AwaitingPush',
      'AwaitingCi',
      'AwaitingMergeable',
      'Refreshed',
      'CiRed',
      'SentBack',
      'AwaitingFiles',
      'Behind',
      'NoPullRequest',
      'NotOwn',
      'SeveralPullRequests',
      'Missing',
      'Squashed',
      'LeftOut',
      'Ejected',
      'QueueMergeMethod',
      'Conflicting',
      'CiCancelled',
      'RefreshRefused',
      'EnqueueDeclined',
      'MergeDeclined',
      'AwaitingRoom',
      'NotRun',
    ],
  },
  local: {
    landed: ['Merged', 'Busy', 'SentBack', 'AwaitingFiles', 'Conflicting', 'Unstarted', 'Failed', 'Uncommitted', 'AwaitingRoom', 'NotRun'],
  },
} as const;

/** The states of a landing, each condition's list by its name. */
type States = typeof LAND_STATES;

/** A state of the condition `C` where the factory lands by `W`. */
export type StateOf<W extends keyof States, C extends keyof States[W]> = States[W][C] extends readonly (infer S extends string)[]
  ? S
  : never;

/**
 * What the program writes of the condition `C` where the factory lands by `W`: its status, its state, its words, what it is about where
 * it is about one thing, and with a False who unblocks it (`nemia condition --unblock`): `recheck`, CI is due again, so the check is run
 * again; `person`, no step can mend it. A land step is a wait node with no session, so even a False that is the change's own is a
 * person's: no try mends it, and each carries its fixes (`remedies.ts`).
 */
export type Written<W extends keyof States, C extends keyof States[W]> = {
  message: string;
  reason: StateOf<W, C>;
  subject?: string;
  link?: string;
} & ({ status: 'True' | 'Unknown' } | Barred);
