/**
 * What the stories of the viewer's sheet share: a run whose first step's files are of every kind, its page, and the sheet over it; and the
 * same run with that step at a gate that asks a yes for files, its gate, and the sheet over that, or over the pictures its branch changed.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import type { Run } from 'objects';
import { useState } from 'react';
import { screen } from 'storybook/test';
import { useViewer } from '@/lib/useViewer';
import { VIEW_LENDS } from '@/components/closeout/viewLends';
import { readContextOf } from 'ui/facts/viewContext';
import { Files } from 'ui/parts';
import { WaitAction } from '@/components/run/ApproveModal';
import { BranchPictures } from '@/components/run/BranchPictures';
import { ViewerSheet } from '@/components/view/ViewerSheet';
import { agentsQuery } from '@/lib/api/agents';
import { stepFileQuery } from '@/lib/api/steps';
import type { StepTry } from '@/lib/api/tries';
import { whoamiQuery } from '@/lib/api/tokens';
import { runLinesQuery, runObjectQuery, runTimelineQuery, stepToldQuery, stepTriesQuery } from '@/lib/api/run';
import { barValue } from '@/lib/bar';
import { stepsStamp, stepStamp } from '@/lib/lifecyclePath';
import { changedBranch, PICTURES } from './fixtures/changed';
import { ACCEPTED } from './fixtures/gate';
import { OWED, OWED_TEXT, owed, owedAt } from 'ui/stories/asked';
import { EVERY_KIND, IN_FOLDERS } from 'ui/stories/handed';
import { HANDED_TEXTS } from './fixtures/handed';
import { seeded } from './fixtures/proposals';
import { linesOf, NO_TIME, onTheFloor } from './fixtures/runs';
import { CODES, PLAN, tryOf } from './fixtures/steps';
import { Placed } from './gate';
import { signedIn } from './gateRole';
import { scales } from './scales';

const FLOOR_RUN = onTheFloor.items[0];

/** The files that are viewed: each kind of them, and some in folders. */
export const NAMED = [...EVERY_KIND.filter((file) => file.relativePath !== undefined), ...IN_FOLDERS];

/** The step whose files are viewed: the first of a run at work. */
export const STEP = FLOOR_RUN.status.steps[0];

/** The run, that step alone in it. */
export const RUN: Run = { ...FLOOR_RUN, status: { ...FLOOR_RUN.status, steps: [STEP] } };

/** Every read of `run`, by its key, and the data it holds, each step with the tries `tries`; its files' texts apart. */
export const readsOf = (run: Run, tries: readonly StepTry[] = []) =>
  [
    [runObjectQuery(run.metadata.name).queryKey, run],
    [runLinesQuery(run.metadata.name).queryKey, linesOf(run.metadata.name)],
    [runTimelineQuery(run.metadata.name, stepsStamp(run.status.steps)).queryKey, NO_TIME],
    ...run.status.steps.flatMap((step) => [
      [stepTriesQuery(run.metadata.name, step.name, stepStamp(step)).queryKey, tries] as const,
      [stepToldQuery(run.metadata.name, step.name, stepStamp(step)).queryKey, null] as const,
    ]),
  ] as const;

/** The reads of the run whose step's files are viewed, those its closeout named. */
export const RUN_READS = readsOf(RUN, [tryOf(1, CODES.succeeded, true, { ...PLAN, artifacts: NAMED })]);

/** The address of the run's page. */
export const ON_RUN = `/?bar=${barValue({ kind: 'run', run: RUN.metadata.name })}`;

/**
 * The address of that page with the sheet open on `path` of the step.
 * @param path The file's path, from the step's folder.
 */
export const openOn = (path: string) => `${ON_RUN}&view=${STEP.name}/${path}`;

/** The step's files, each opened wide in the sheet. */
function Handed() {
  const opens = useViewer({ run: RUN.metadata.name, of: 'step', step: STEP.name });
  const read = readContextOf({ state: 'settled', data: { run: RUN.metadata.name, step: STEP.name, output: {}, files: EVERY_KIND } });
  return <Files context={{ ...read, does: { ...read.does, opens: (_, path) => opens(path) }, lends: VIEW_LENDS }} which="handed" />;
}

/** The step's files in its panel, and the sheet over them, the page as tall as the window so a story's picture holds the whole sheet. */
export function ViewerPage() {
  const [client] = useState(() => seeded([...RUN_READS, ...HANDED_TEXTS]));
  return (
    <QueryClientProvider client={client}>
      <div style={{ width: 480, maxWidth: '100%', minHeight: 'calc(100dvh - 3rem)', padding: 16 }}>
        <Handed />
      </div>
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/** The files the gate asks a yes for: two modified pictures, one removed, one added, and a text. */
export const GATE_FILES = owed(OWED.home, OWED.runs, OWED.removed, OWED.added, OWED.text);

/** The run and the step the gate's stories draw (`gateRun`), as the api serves them. */
const GATED = { run: 'r-1', step: 'design' } as const;
const GATED_RUN: Run = {
  ...RUN,
  metadata: { ...RUN.metadata, name: GATED.run },
  status: {
    ...RUN.status,
    waitingOnYou: [GATED.step],
    steps: [
      {
        ...STEP,
        name: GATED.step,
        products: { count: 1, size: 4_096, gone: 0, deeper: false, error: null },
        phase: 'waiting',
        reason: 'AwaitingApproval',
        message: 'awaiting approval',
        approve: 'approve design',
        gate: { awaiting: true, approval: null, changes: [], files: GATE_FILES },
      },
    ],
  },
};

/** The same run once that gate is answered: its two pictures accepted, and its branch merged, so the gate lists none. */
const ANSWERED_RUN: Run = {
  ...GATED_RUN,
  status: {
    ...GATED_RUN.status,
    waitingOnYou: [],
    steps: GATED_RUN.status.steps.map((step) => ({
      ...step,
      approve: null,
      phase: 'succeeded',
      reason: 'Succeeded',
      message: 'succeeded',
      gate: {
        awaiting: false,
        approval: { try: 1, at: ACCEPTED[0].at, message: null, actor: ACCEPTED[0].actor },
        changes: [],
        files: owed(),
      },
    })),
  },
};

/** The sheet over the page of the run whose gate is answered. */
export function AnsweredPage() {
  const tries = [{ ...tryOf(1, CODES.succeeded, true, null), filesAnswered: ACCEPTED }];
  const [client] = useState(() => seeded([...readsOf(ANSWERED_RUN, tries), [agentsQuery.queryKey, []], ...scales]));
  return (
    <QueryClientProvider client={client}>
      <div style={{ minHeight: 'calc(100dvh - 3rem)' }} />
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/** The address of the gated run's page. */
export const ON_GATE = `/?bar=${barValue({ kind: 'run', run: GATED.run })}`;

/**
 * The address of that page with the sheet open on a file of the gate.
 * @param path The file's path, from the root of the repository.
 */
export const gateOn = (path: string) => `${ON_GATE}&view=.gate/${GATED.step}/${path}`;

/** The same run sent back to work, so it waits on nobody and its page draws nothing of what it changed. */
const WORKING_RUN: Run = {
  ...GATED_RUN,
  status: {
    ...GATED_RUN.status,
    phase: 'running',
    reason: 'Running',
    waitingOnYou: [],
    steps: [{ ...STEP, name: GATED.step, phase: 'running', reason: 'Running', message: 'running', approve: null, gate: null }],
  },
};

/** A client that holds every read of the gated run, or of `run` in its place. */
const gatedClient = (run: Run = GATED_RUN) =>
  seeded([
    ...readsOf(run),
    [stepFileQuery(owedAt(OWED.text.path)).queryKey, OWED_TEXT],
    [whoamiQuery.queryKey, signedIn('owner')],
    [agentsQuery.queryKey, []],
    ...scales,
  ]);

/** The gate of files on its run's page, and the sheet over it, which reads the run for itself. */
export function GatePage() {
  const [client] = useState(() => gatedClient());
  return (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <Placed files={GATE_FILES} place="page" width={720} />
      <QueryClientProvider client={client}>
        <ViewerSheet />
      </QueryClientProvider>
    </div>
  );
}

/** What the gated run's branch changed: a picture of each way. */
export const CHANGED = changedBranch(PICTURES.modified, PICTURES.added, PICTURES.removed);

/**
 * The address of that run's page with the sheet open on a picture its branch changed.
 * @param path The picture's path, from the root of the repository.
 */
export const changedOn = (path: string) => `${ON_GATE}&view=.changed/${CHANGED.branch}:${path}`;

/** The pictures that branch changed, in the column of the run's page, and the sheet over them, which reads them for itself. */
export function ChangedPage() {
  const [client] = useState(() => gatedClient());
  return (
    <QueryClientProvider client={client}>
      <div style={{ width: 360, maxWidth: '100%', minHeight: 'calc(100dvh - 3rem)' }}>
        <BranchPictures run={GATED.run} change={CHANGED} named={false} />
      </div>
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/** The sheet alone over that run's page while the run works, when the page draws no Changed. */
export function WorkingPage() {
  const [client] = useState(() => gatedClient(WORKING_RUN));
  return (
    <QueryClientProvider client={client}>
      <div style={{ minHeight: 'calc(100dvh - 3rem)' }} />
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/** That run, its gate asking a yes for `files`. */
const asking = (files: typeof GATE_FILES) => ({
  ...GATED_RUN,
  status: {
    ...GATED_RUN.status,
    steps: GATED_RUN.status.steps.map((step) => ({ ...step, gate: { awaiting: true, approval: null, changes: [], files } })),
  },
});

/**
 * A waiting card's Approve, whose window holds that gate, on a page whose side sheet has the same run open.
 * @param props.files The files the gate asks a yes for.
 */
export function GateWindow({ files = GATE_FILES }: { files?: typeof GATE_FILES }) {
  const [client] = useState(() => gatedClient(asking(files)));
  return (
    <QueryClientProvider client={client}>
      <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
        <WaitAction run={{ id: GATED.run }} action={{ verb: 'approve', step: GATED.step }} />
      </div>
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/** The sheet, once it is open: a step's by its name, a gate's or a branch's as its files. */
export const sheetOpen = () => screen.findByRole('dialog', { name: STEP.name });
export const gateSheetOpen = () => screen.findByRole('dialog', { name: 'Changed files' });
