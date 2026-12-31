/**
 * What the store keeps that no row names (agent-orchestrator, src/store-files/strays.ts; no code yet): which names of the store may be
 * one (`strayPlaceOf`), and what the sweep does with one, from what was found and when (`strayFate`). The first finding is a row
 * (`src/store-files/strays.store.ts`), so a restart starts no clock again, and each sweep reads the rows and the disk afresh: a removal
 * cut short is finished by the next, and bytes that get their row meanwhile are let be. The laws speak of the answer, never of how the
 * store is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a stray can be: the folder of a run under `runs/`, a run's folder of worktrees under `worktrees/`, a check's closeout under
 * `checks/`, a file in a step's files folder of a run, or a transcript, which the runtime alone finds.
 */
export type StrayKind = 'run-folder' | 'run-worktrees' | 'check-closeout' | 'step-file' | 'transcript';

/**
 * A name a walk of the store met: `top`, the folder of the store's root it is under; `name`, its name there; what it is, its link not
 * followed; and, for a name further down in it, `inside`: the folder of `name` it is in, the step's folder there, the first name under
 * that, and whether the name met is deeper still.
 */
export type StrayMet = {
  readonly top: string;
  readonly name: string;
  readonly is: 'folder' | 'file' | 'other';
  readonly inside: { readonly folder: string; readonly step: string; readonly first: string; readonly deeper: boolean } | null;
};

/** What a walk finds, all but a transcript. */
type Walked = Exclude<StrayKind, 'transcript'>;

/** Whether `m` has a name a run can have: a mark beside a run, a record of before and the store's own `.clearing` have a dot. */
const likeARun = (m: StrayMet) => !m.name.includes('.');

/** Whether `m` is what the run itself writes in a step's files folder: its closeout, what the step was given, its checks' logs. */
const ofTheRun = (m: StrayMet) =>
  m.inside !== null && (m.inside.deeper ? m.inside.first === 'given' || m.inside.first === 'checks' : m.inside.first === 'closeout.json');

/** Whether `m` is a file in a step's files folder of a run. */
const inFiles = (m: StrayMet) =>
  m.top === 'runs' && likeARun(m) && m.is === 'file' && m.inside !== null && m.inside.folder === 'artifacts' && !ofTheRun(m);

/** Whether `m` is a folder named as a run, directly under `top`. */
const runNamed = (m: StrayMet, top: string) => m.top === top && m.inside === null && m.is === 'folder' && likeARun(m);

const isCloseout = (m: StrayMet) => m.top === 'checks' && m.inside === null && m.is === 'file' && m.name.endsWith('.closeout.json');

const strayPlaceOfSpec = spec<(met: StrayMet) => Walked | null>({
  ensures: {
    aRunsFolder: {
      description: 'A folder named as a run under `runs/` is judged as that run’s folder',
      condition: ({ input: [m], output }) => !runNamed(m, 'runs') || output === 'run-folder',
    },
    itsWorktrees: {
      description: 'A folder named as a run under `worktrees/` is judged as that run’s worktrees',
      condition: ({ input: [m], output }) => !runNamed(m, 'worktrees') || output === 'run-worktrees',
    },
    aChecksCloseout: {
      description: 'A closeout under `checks/` is judged as its check’s',
      condition: ({ input: [m], output }) => !isCloseout(m) || output === 'check-closeout',
    },
    aFileOfAStep: {
      description: 'A file in a step’s files folder is judged, but one the run writes there itself',
      condition: ({ input: [m], output }) => !inFiles(m) || output === 'step-file',
    },
    nothingElseIsJudged: {
      description:
        'Nothing else is ever judged: no factory’s folder, no frozen content, no clone or its cache, no upload, no file of the runtime’s, no link, no mark beside a run, and no name the layer does not make',
      condition: ({ input: [m], output }) =>
        runNamed(m, 'runs') || runNamed(m, 'worktrees') || isCloseout(m) || inFiles(m) || output === null,
    },
  },
});
export type StrayPlaceOf = Implementation<typeof strayPlaceOfSpec>;

/**
 * Whose the bytes are, as the rows say when asked: a row names them (`Row`); none does (`Nobody`); or it cannot be said yet (`Unsure`), as
 * while their run is in play or its files were not listed, or while the rows or a journal did not read.
 */
export type StrayOwner = 'Row' | 'Nobody' | 'Unsure';

/** What is known of the bytes now: if they are there, whose they are, and if they hold a git checkout, whose work may be unsaved. */
export type StraySeen = { readonly there: boolean; readonly owner: StrayOwner; readonly checkout: boolean };

/** The row of a finding: when a sweep first found the bytes with no row, in milliseconds, and whether their removal has begun. */
export type StrayHeld = { readonly foundMs: number; readonly removing: boolean };

/**
 * What the sweep does: nothing (`leave`); keeps the first finding as a row (`find`); takes that row away, the bytes having a row of their
 * own or having gone by another hand (`forget`); removes the bytes (`remove`); or says removed what a removal of its own took (`say`).
 */
export type StrayFate = 'leave' | 'find' | 'forget' | 'remove' | 'say';

/** Whether `n` is a whole number of milliseconds well inside what a double holds exactly. */
const aTime = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

/** Whether the time of a finding is up: `keptFor` has passed since it, or its removal began and was cut short. */
const isDue = (held: StrayHeld, now: number, keptFor: number) => held.removing || now - held.foundMs >= keptFor;

const strayFateSpec = spec<(seen: StraySeen, held: StrayHeld | null, now: number, keptFor: number) => StrayFate>({
  requires: ({ input: [, held, now, keptFor] }) =>
    (held === null || aTime(held.foundMs)) && aTime(now) && Number.isInteger(keptFor) && keptFor > 0 && keptFor <= 2 ** 40,
  ensures: {
    nothingWithARowIsRemoved: {
      description: 'Nothing with a row is ever removed, whatever was found of it before',
      condition: ({ input: [seen], output }) => seen.owner !== 'Row' || output !== 'remove',
    },
    nothingInDoubtIsTouched: {
      description: 'While it cannot be said whose bytes that are there are, they are left, and what was found of them stands',
      condition: ({ input: [seen], output }) => !(seen.there && seen.owner === 'Unsure') || output === 'leave',
    },
    aCheckoutIsNeverRemoved: {
      description: 'What holds a git checkout is never removed: nothing says whose unsaved work is in it',
      condition: ({ input: [seen], output }) => !seen.checkout || output !== 'remove',
    },
    aFirstFindingIsKept: {
      description: 'Bytes no row names, found for the first time, are kept as a finding and stay',
      condition: ({ input: [seen, held], output }) => !(seen.there && seen.owner === 'Nobody' && held === null) || output === 'find',
    },
    aFindingWaitsItsTime: {
      description: 'Bytes no row names stay until their time is up, counted from the first finding',
      condition: ({ input: [seen, held, now, keptFor], output }) =>
        !(seen.there && seen.owner === 'Nobody' && held !== null && !isDue(held, now, keptFor)) || output === 'leave',
    },
    pastItsTimeItGoes: {
      description: 'Bytes no row names whose time is up are removed, but a checkout, which is left',
      condition: ({ input: [seen, held, now, keptFor], output }) =>
        !(seen.there && seen.owner === 'Nobody' && held !== null && isDue(held, now, keptFor)) ||
        output === (seen.checkout ? 'leave' : 'remove'),
    },
    aRowEndsTheFinding: {
      description: 'Bytes that have a row now lose their finding, and bytes that always had one are left',
      condition: ({ input: [seen, held], output }) =>
        !(seen.there && seen.owner === 'Row') || output === (held === null ? 'leave' : 'forget'),
    },
    whatIsGoneIsSaidOnce: {
      description:
        'Bytes found before and gone now are said removed where the sweep had begun to remove them, and forgotten where it had not',
      condition: ({ input: [seen, held], output }) => seen.there || output === (held === null ? 'leave' : held.removing ? 'say' : 'forget'),
    },
  },
});
export type StrayFated = Implementation<typeof strayFateSpec>;
