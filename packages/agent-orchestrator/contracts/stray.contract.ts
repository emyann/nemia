/**
 * What the store keeps that no row names (agent-orchestrator, src/store-files/strays.ts): which names of the store may be one
 * (`strayPlaceOf`), whose the bytes of an upload are (`uploadOwner`), whether the clock may take those of a sweep or a person alone
 * (`strayBound`), and what the sweep does with one, from what was found and when (`strayFate`). The first finding is a row
 * (`src/store-files/strays.store.ts`), so a restart starts no clock again, and each sweep reads the rows and the disk afresh: a removal
 * cut short is finished by the next, and bytes that get their row meanwhile are let be. The laws speak of the answer, never of how the
 * store is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a stray can be: the folder of a run under `runs/`, a run's folder of worktrees under `worktrees/`, a check's closeout under
 * `checks/`, a file in a step's files folder of a run, the bytes of an upload or the part it is written to, under `files/`, or a
 * transcript, which the runtime alone finds.
 */
export type StrayKind = 'run-folder' | 'run-worktrees' | 'check-closeout' | 'step-file' | 'upload' | 'transcript';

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

/** How long a File's id is: `file_`, then 32 digits. */
const FILE_ID_LENGTH = 37;

/** Whether `name` is one the layer gives an upload's bytes, a File's id, or the part they are written to first, `<id>.part`. */
const likeAnUpload = (name: string) =>
  name.startsWith('file_') &&
  (name.length === FILE_ID_LENGTH ? !name.includes('.') : name.length === FILE_ID_LENGTH + 5 && name.endsWith('.part'));

/** Whether `m` is an upload's bytes or part, directly in the folder of a namespace under `files/`. */
const inUploads = (m: StrayMet) =>
  m.top === 'files' && likeARun(m) && m.is === 'file' && m.inside !== null && m.inside.step === '' && likeAnUpload(m.inside.folder);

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
    anUploadsBytes: {
      description: 'The bytes of an upload, and the part they are written to first, are judged as that upload',
      condition: ({ input: [m], output }) => !inUploads(m) || output === 'upload',
    },
    nothingElseIsJudged: {
      description:
        'Nothing else is ever judged: no factory’s folder, no frozen content, no clone or its cache, no record of an upload from before the database, no file of the runtime’s, no link, no mark beside a run, and no name the layer does not make',
      condition: ({ input: [m], output }) =>
        runNamed(m, 'runs') || runNamed(m, 'worktrees') || isCloseout(m) || inFiles(m) || inUploads(m) || output === null,
    },
  },
});
export type StrayPlaceOf = Implementation<typeof strayPlaceOfSpec>;

/** Whether `n` is a whole number well inside what a double holds exactly, as a time in milliseconds or a count of bytes is. */
const aTime = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

/**
 * Whose the bytes are, as the rows say when asked: a row names them (`Row`); none does (`Nobody`); or it cannot be said yet (`Unsure`), as
 * while their run is in play or its files were not listed, or while the rows or a journal did not read.
 */
export type StrayOwner = 'Row' | 'Nobody' | 'Unsure';

/**
 * What is known of an upload's bytes: whether a row of `files` has their name, which no part's is, and when they were last written, in
 * milliseconds.
 */
export type UploadSeen = { readonly named: boolean; readonly writtenMs: number };

const uploadOwnerSpec = spec<(seen: UploadSeen, now: number, freshFor: number) => StrayOwner>({
  requires: ({ input: [seen, now, freshFor] }) => aTime(seen.writtenMs) && aTime(now) && aTime(freshFor) && freshFor > 0,
  ensures: {
    aRowNamesItsBytes: {
      description: 'The bytes a row of `files` names are that row’s, however old, whether or not a card or a proposal still names it',
      condition: ({ input: [seen], output }) => !seen.named || output === 'Row',
    },
    whatIsBeingSentIsLeft: {
      description: 'Bytes with no row that were written lately are nobody’s to judge: they come before their row, and may still be coming',
      condition: ({ input: [seen, now, freshFor], output }) => seen.named || now - seen.writtenMs >= freshFor || output === 'Unsure',
    },
    whatASendLeftIsNobodys: {
      description: 'Bytes with no row that nothing has written for that long are what an upload cut short left',
      condition: ({ input: [seen, now, freshFor], output }) => seen.named || now - seen.writtenMs < freshFor || output === 'Nobody',
    },
  },
});
export type UploadOwner = Implementation<typeof uploadOwnerSpec>;

/** What is known of the bytes now: if they are there, whose they are, and if they hold a git checkout, whose work may be unsaved. */
export type StraySeen = { readonly there: boolean; readonly owner: StrayOwner; readonly checkout: boolean };

/**
 * The row of a finding: when a sweep found the bytes with no row and said on the feed when they go, in milliseconds; whether they wait on a
 * person instead, as the feed then said; and whether their removal has begun, by the clock or on a person's word.
 */
export type StrayHeld = { readonly foundMs: number; readonly waits: boolean; readonly removing: boolean };

/** Who lets the strays of a sweep go: the clock, or a person alone where they are more than a clock may take (`strayBound`). */
export type StrayBy = 'Clock' | 'Person';

/** What the strays of one sweep come to: how many are whole run folders, and the bytes of all of them that could go. */
export type StraysMet = { readonly runFolders: number; readonly bytes: number };

const strayBoundSpec = spec<(met: StraysMet, most: number) => StrayBy>({
  requires: ({ input: [met, most] }) => aTime(met.runFolders) && aTime(met.bytes) && aTime(most),
  ensures: {
    aWholeRunFolderWaitsOnAPerson: {
      description: 'Where a whole run folder is among the strays, none goes by the clock: the database may be older than the files',
      condition: ({ input: [met], output }) => met.runFolders === 0 || output === 'Person',
    },
    moreThanTheMostWaitsOnAPerson: {
      description: 'Strays that hold more than the most a clock may take wait on a person',
      condition: ({ input: [met, most], output }) => met.bytes <= most || output === 'Person',
    },
    anyOthersGoByTheClock: {
      description: 'Strays with no whole run folder, that hold no more than that, go by the clock',
      condition: ({ input: [met, most], output }) => !(met.runFolders === 0 && met.bytes <= most) || output === 'Clock',
    },
  },
});
export type StrayBound = Implementation<typeof strayBoundSpec>;

/**
 * What the sweep does: nothing (`leave`); keeps the finding as a row and says when it goes (`find`); keeps it as one that waits on a
 * person, and says so (`wait`); takes that row away, the bytes having a row of their own or having gone by another hand (`forget`);
 * removes the bytes (`remove`); or says removed what a removal of its own took (`say`).
 */
export type StrayFate = 'leave' | 'find' | 'wait' | 'forget' | 'remove' | 'say';

/** Whether bytes that are there and no row names are a person's to let go: a git checkout, or strays past the clock's bound. */
const isAPersons = (seen: StraySeen, by: StrayBy) => seen.checkout || by === 'Person';

/** Whether bytes are there that no row names. */
const isStray = (seen: StraySeen) => seen.there && seen.owner === 'Nobody';

const strayFateSpec = spec<(seen: StraySeen, held: StrayHeld | null, by: StrayBy, now: number, keptFor: number) => StrayFate>({
  requires: ({ input: [, held, , now, keptFor] }) =>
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
    noClockTakesWhatIsAPersons: {
      description: 'Where the strays wait on a person, no time that passes removes one: only a removal already begun is finished',
      condition: ({ input: [, held, by], output }) => by !== 'Person' || output !== 'remove' || (held !== null && held.removing),
    },
    nothingIsRemovedUnsaid: {
      description: 'What the clock removes was said on the feed, with when it goes, at least the whole time before',
      condition: ({ input: [, held, , now, keptFor], output }) =>
        output !== 'remove' || (held !== null && (held.removing || (!held.waits && now - held.foundMs >= keptFor))),
    },
    aFirstFindingIsKept: {
      description: 'Bytes no row names, found for the first time, are kept as a finding and stay, for the clock or for a person',
      condition: ({ input: [seen, held, by], output }) =>
        !(isStray(seen) && held === null) || output === (isAPersons(seen, by) ? 'wait' : 'find'),
    },
    whatIsAPersonsWaits: {
      description: 'A finding that becomes a person’s to let go is said so once, and then left',
      condition: ({ input: [seen, held, by], output }) =>
        !(isStray(seen) && held !== null && !held.removing && isAPersons(seen, by)) || output === (held.waits ? 'leave' : 'wait'),
    },
    aWaitThatEndsStartsTheTimeAgain: {
      description: 'A finding that waited on a person and no longer has to is found again, its whole time before it',
      condition: ({ input: [seen, held, by], output }) =>
        !(isStray(seen) && held !== null && !held.removing && held.waits && !isAPersons(seen, by)) || output === 'find',
    },
    aFindingWaitsItsTimeThenGoes: {
      description: 'Bytes the clock may take stay until their time is up, counted from the finding, and are then removed',
      condition: ({ input: [seen, held, by, now, keptFor], output }) =>
        !(isStray(seen) && held !== null && !held.removing && !held.waits && !isAPersons(seen, by)) ||
        output === (now - held.foundMs >= keptFor ? 'remove' : 'leave'),
    },
    aRemovalBegunIsFinished: {
      description: 'A removal begun, by the clock or on a person’s word, is finished, but of a checkout, which is left',
      condition: ({ input: [seen, held], output }) =>
        !(isStray(seen) && held !== null && held.removing) || output === (seen.checkout ? 'leave' : 'remove'),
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
