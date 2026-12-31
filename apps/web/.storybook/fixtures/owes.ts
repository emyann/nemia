/**
 * Runs that owe something in their setup or their teardown, as the run's page holds them (`RunDetail`), and the programs of their factory
 * (`components/run/RunOwes.stories.tsx`): a setup that failed, a worktree that goes later, one kept for unsaved work, and duties of a
 * teardown, late or held by no program.
 */
import type { Program, RunTeardown, SetupDuty, TeardownDuty } from 'objects';
import { factoryProgramsQuery } from '../../src/lib/api/factories';
import type { RunDetail } from '../../src/lib/runView';
import { FACTORY, seeded } from './proposals';
import { FAILED, IN_FLIGHT, MERGED } from './runPage';

/** The program that holds the duties here. */
const HOLDER = 'preview';

/** Nemia's own duty of a run that ended: its worktree, as `state` leaves it. */
const own = (state: 'pending' | 'done') =>
  ({
    name: 'worktree',
    holder: 'nemia',
    required: true,
    state,
    reason: state === 'done' ? null : 'NotAsked',
    message: null,
  }) satisfies TeardownDuty;

/** The duty `name` asked of the program, a day before the stories' clock, `over` saying what differs. */
const asked = (name: string, over: Partial<TeardownDuty> = {}) =>
  ({
    name,
    holder: HOLDER,
    required: false,
    state: 'pending',
    reason: 'Asked',
    message: `${name} is not answered: its program is preview, or skip it with nemia condition r-1 ${name} --status True`,
    asked: { at: '2026-11-11T12:00:00.000Z', try: 1, late: true },
    ...over,
  }) satisfies TeardownDuty;

/** `run`, ended, its teardown standing as `stands` with its `duties`. */
const ended = (run: RunDetail, stands: Omit<RunTeardown, 'at' | 'duties'>, duties: readonly TeardownDuty[], onDisk: boolean) =>
  ({
    ...run,
    factory: FACTORY,
    onDisk: { worktrees: onDisk, files: true },
    teardown: { at: '2026-11-11T12:00:00.000Z', ...stands, duties },
  }) satisfies RunDetail;

/** The run whose teardown waits only for its programs' `duties`, nothing of it left on disk. */
const owing = (duties: readonly TeardownDuty[]) =>
  ended(MERGED, { state: 'owed', reason: 'DutyOwed', dueAt: null, message: null }, [own('done'), ...duties], false);

/** A run whose worktree could not be made, so it starts no step. */
export const SETUP_FAILED = {
  ...IN_FLIGHT,
  factory: FACTORY,
  onDisk: { worktrees: false, files: true },
  setup: [
    {
      name: 'worktree',
      holder: 'nemia',
      required: true,
      state: 'failed',
      reason: 'MakeFailed',
      message: 'git worktree add failed: no space left on device. Free some room; it is tried again by itself.',
    } satisfies SetupDuty,
  ],
} satisfies RunDetail;

/** The transcripts of a run's sessions, removed on a day to come. */
const TRANSCRIPTS_LATER = {
  name: 'transcripts',
  holder: 'nemia',
  required: true,
  state: 'pending',
  reason: 'NotAsked',
  message: 'they are removed after 2026-12-11 17:30',
  dueAt: '2026-12-11T17:30:00.000Z',
} satisfies TeardownDuty;

/** A folder run that failed, its work folder and its transcripts each removed on a day to come. */
export const FOLDER_LATER = {
  ...ended(
    FAILED,
    { state: 'waiting', reason: 'NotDue', dueAt: '2026-11-18T17:30:00.000Z', message: 'it failed: its work folder is removed later' },
    [{ ...own('pending'), name: 'work', dueAt: '2026-11-18T17:30:00.000Z' }, TRANSCRIPTS_LATER],
    false,
  ),
  onDisk: { worktrees: false, files: true, work: true },
} satisfies RunDetail;

/** A run that failed, its worktree given back on a day to come. */
export const DUE_LATER = ended(
  FAILED,
  { state: 'waiting', reason: 'NotDue', dueAt: '2026-11-18T17:30:00.000Z', message: 'it failed: its worktree is removed later' },
  [own('pending')],
  true,
);

/** A run that merged and whose worktree holds work no branch has. */
export const UNSAVED = ended(
  MERGED,
  {
    state: 'kept',
    reason: 'Unsaved',
    dueAt: null,
    message: 'r-1 is left: /store/worktrees/r-1/implement has 2 changed files no branch holds. Commit them there, or remove it with nemia prune r-1',
  },
  [own('pending')],
  true,
);

/** A run whose program has not answered one duty for long. */
export const LATE = owing([asked('preview-gone')]);

/** A run whose program answered long ago that its one duty failed, its words served apart from the sentence that names the command. */
export const LATE_FAILED = owing([
  asked('preview-gone', {
    state: 'failed',
    reason: 'Failed',
    message:
      'the program preview answered that preview-gone failed: the preview host refused the connection. It is late: preview, which is not running (down). To skip it: nemia condition r-1 preview-gone --status True',
    asked: { at: '2026-11-11T12:00:00.000Z', try: 1, late: true, message: 'the preview host refused the connection' },
  }),
]);

/** A run whose duty no program of the factory takes any more. */
export const UNHELD = owing([asked('preview-gone', { reason: 'HolderGone' })]);

/** A run that owes three duties, each late. */
export const THREE_LATE = owing([asked('preview-gone'), asked('database-dropped'), asked('cache-cleared')]);

/** The programs of the factory: the duties' holder, down. */
const PROGRAMS: readonly Program[] = [
  {
    apiVersion: 'nemia/v1',
    kind: 'Program',
    metadata: { name: HOLDER, namespace: FACTORY, creationTimestamp: '2026-11-01T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { run: 'node preview.js', writes: ['preview-gone'], duties: [{ condition: 'preview-gone', phase: 'teardown', optional: true }] },
    status: { phase: 'Down', restarts: 3, since: '2026-11-11T09:00:00.000Z', message: 'preview exited 1' },
  },
];

/**
 * A query client that holds the factory's programs, or none of them.
 * @param read Whether the programs were read.
 */
export const owesClient = (read = true) => seeded(read ? [[factoryProgramsQuery(FACTORY).queryKey, PROGRAMS]] : []);
