/**
 * How long what a finished run leaves is kept (agent-orchestrator, src/teardown/retention.ts; no code yet): which count of days holds for a
 * factory (`daysKept`), and when a folder goes once its clock is known (`folderGoes`). The clock itself is the teardown's
 * (`teardownDueAt`, `run-teardown.contract.ts`), for a transcript as for a worktree and a work folder, so there is one rule for all.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether `n` is a whole number well inside what a double holds exactly. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

/** Who set the days that hold: the factory, by a value of its own, or the server, by its environment. */
export type KeptBy = 'factory' | 'server';

/** The days something is kept after its run's last activity, and who set them. */
export type DaysKept = { readonly days: number; readonly by: KeptBy };

const daysKeptSpec = spec<(server: number, own: number | null) => DaysKept>({
  requires: ({ input: [server, own] }) => whole(server) && (own === null || whole(own)),
  ensures: {
    theFactorysOwnHolds: {
      description: "A factory's own value holds over the server's, shorter or longer, and none at all (0 days) among them",
      condition: ({ input: [, own], output }) => own === null || (output.days === own && output.by === 'factory'),
    },
    elseTheServers: {
      description: "A factory that set none keeps what it leaves for the server's days, and says they are the server's",
      condition: ({ input: [server, own], output }) => own !== null || (output.days === server && output.by === 'server'),
    },
  },
});
export type DaysKeptOf = Implementation<typeof daysKeptSpec>;

/** What `folderGoes` reads, each moment in ms since the epoch. */
export type FolderGoesFacts = {
  /** When its clock says it goes. */
  readonly clockAt: number;
  /** The moment before which nothing of its run goes, whatever the clock says; null for a run that has none. */
  readonly notBefore: number | null;
  readonly now: number;
};

/**
 * When a folder goes, and whether that is to be announced: its clock has passed already, and the run's date alone still keeps it, so
 * nobody was told before.
 */
export type FolderGoes = { readonly at: number; readonly announce: boolean };

const folderGoesSpec = spec<(facts: FolderGoesFacts) => FolderGoes>({
  requires: ({ input: [f] }) => whole(f.clockAt) && (f.notBefore === null || whole(f.notBefore)) && whole(f.now),
  ensures: {
    neverBeforeItsClock: {
      description: 'A folder never goes before its clock says',
      condition: ({ input: [f], output }) => output.at >= f.clockAt,
    },
    neverBeforeTheRunsDate: {
      description: 'A folder of a run that has a date never goes before it',
      condition: ({ input: [f], output }) => f.notBefore === null || output.at >= f.notBefore,
    },
    noLaterThanBoth: {
      description: 'A folder goes at its clock or at the date, and is kept no longer than the later of them',
      condition: ({ input: [f], output }) => output.at === f.clockAt || output.at === f.notBefore,
    },
    announcedWhileTheDateAloneKeepsIt: {
      description: 'What goes is announced exactly while its clock has passed and the date has not',
      condition: ({ input: [f], output }) => output.announce === (f.clockAt <= f.now && f.notBefore !== null && f.now < f.notBefore),
    },
  },
});
export type FolderGoesOf = Implementation<typeof folderGoesSpec>;

/** What `noticeUntil` reads, each moment in ms since the epoch. */
export type NoticeFacts = {
  /** The date the run was given when it had ended before anything of it had a clock; null for a run that has none. */
  readonly notBefore: number | null;
  /** When its folder was announced; null while it was not. */
  readonly saidAt: number | null;
  /** When its clock says the folder goes. */
  readonly clockAt: number;
  readonly now: number;
  /** How long after it is announced a folder still stands, in ms. */
  readonly noticeMs: number;
};

/** The moment the notice counts from: when it was given, else the first moment it can be, once the clock has passed. */
const givenAt = (f: NoticeFacts) => (f.saidAt !== null ? f.saidAt : f.now > f.clockAt ? f.now : f.clockAt);

const noticeUntilSpec = spec<(facts: NoticeFacts) => number | null>({
  requires: ({ input: [f] }) =>
    (f.notBefore === null || whole(f.notBefore)) &&
    (f.saidAt === null || whole(f.saidAt)) &&
    whole(f.clockAt) &&
    whole(f.now) &&
    whole(f.noticeMs),
  ensures: {
    onlyARunWithADateIsGivenNotice: {
      description: 'A run that ended once its folders had a clock is given no notice, and every other run is',
      condition: ({ input: [f], output }) => (output === null) === (f.notBefore === null),
    },
    neverBeforeTheDate: {
      description: 'A notice never ends before the date the run was given',
      condition: ({ input: [f], output }) => output === null || f.notBefore === null || output >= f.notBefore,
    },
    theWholeNoticeIsGiven: {
      description: 'What goes was announced the whole notice before, however late it was announced',
      condition: ({ input: [f], output }) => output === null || output >= givenAt(f) + f.noticeMs,
    },
    noLongerThanEither: {
      description: "A notice ends at the run's date or once it was given whole, and at no other moment",
      condition: ({ input: [f], output }) => output === null || output === f.notBefore || output === givenAt(f) + f.noticeMs,
    },
  },
});
/** Until when a folder stands after it is announced: the date `folderGoes` is handed as `notBefore`. */
export type NoticeUntil = Implementation<typeof noticeUntilSpec>;
