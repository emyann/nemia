import { useState } from 'react';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { Button } from 'ui/ds';
import type { Decidable, Touched } from '@/lib/api/decision';
import type { RunDetail } from '@/lib/runView';
import { clientFor, FAILED } from '../../../.storybook/fixtures/runPage';
import { settled } from 'ui/stories/play';
import { saysReading, Unread } from '../../../.storybook/unread';
import { Commands, Decide, DecideSection, UnloadedSkills } from './Decide';

/** A branch that touched four parts: the root, a binary file alone, and two packages, one with a name longer than a narrow column. */
const LONG = 'packages/agent-orchestrator-with-a-name-longer-than-its-column';
const TOUCHED: Touched = {
  branch: 'wf/cap-the-runs-in-flight-k2p7/implement',
  radius: {
    changes: [
      { path: 'README.md', added: 2, removed: 0 },
      { path: 'assets/logo.png', added: null, removed: null },
      { path: 'packages/x/src/add.ts', added: 40, removed: 12 },
      { path: `${LONG}/src/cap.ts`, added: 1204, removed: 318 },
    ],
    groups: [
      { name: '(root)', files: 1, added: 2, removed: 0, binary: 0 },
      { name: 'assets', files: 1, added: 0, removed: 0, binary: 1 },
      { name: LONG, files: 1, added: 1204, removed: 318, binary: 0 },
      { name: 'packages/x', files: 1, added: 40, removed: 12, binary: 0 },
    ],
  },
};

/** The decision of a finished run that leaves nothing else to read. */
const DECISION: Decidable = {
  standings: [],
  touched: [],
  sensitive: [],
  used: {},
  total: {
    usage: null,
    used: '14 responses · 31 tool calls · 112k in · 6.35k out',
    cost: '$1.25',
    costUsd: 1.25,
    apiMs: null,
    toolMs: null,
    read: null,
    peak: null,
    rebuilt: 0,
  },
  cost: null,
  overBudget: null,
  skills: [],
  unloaded: null,
  collisions: null,
  commands: [],
  awaiting: null,
};

/** What a person reads to decide on a run: what each branch touched, what it used and its commands, a story a state. */
const meta: Meta<typeof DecideSection> = {
  title: 'Run/Decide',
  component: DecideSection,
  args: { runId: 'r-1', run: FAILED, decision: DECISION },
};
export default meta;

/** The section in a column `width` wide at most. */
const inColumn = (width: number) => {
  const Column: Decorator = (Shown) => (
    <div style={{ maxWidth: width, padding: 16 }}>
      <Shown />
    </div>
  );
  return Column;
};

/** Each group's row stands inside the section, a name with no room cut in its middle and whole in its title, and no file is marked. */
const showsGroups = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  const section = canvasElement.querySelector('[aria-label="Decide"]')!;
  const edge = section.getBoundingClientRect().right;
  const rows = [...section.querySelectorAll('[data-group]')];
  await expect(rows.map((row) => row.querySelector('[data-file-name]')?.getAttribute('title'))).toEqual([
    '(root)',
    'assets',
    LONG,
    'packages/x',
  ]);
  for (const cell of rows.flatMap((row) => [...row.children]))
    await expect(cell.getBoundingClientRect().right, cell.textContent).toBeLessThanOrEqual(edge);
  await expect(section.scrollWidth, 'nothing is wider than the section').toBeLessThanOrEqual(section.clientWidth);
  await expect(section.querySelector('[data-chip], [data-lesson], [aria-label="In full"]')).toBeNull();
};

type Story = StoryObj<typeof DecideSection>;

/** What a branch touched in a narrow column: the long name gives way in its middle, and every count is whole. */
export const TouchedNarrow: Story = {
  args: { decision: { ...DECISION, touched: [TOUCHED] } },
  decorators: [inColumn(360)],
  play: showsGroups,
};

/** The same with room for every name whole. */
export const TouchedWide: Story = { ...TouchedNarrow, decorators: [inColumn(1200)] };

/** A branch whose changes are not known: the sentence of the api, and no row. */
export const TouchedNotKnown: Story = {
  args: {
    decision: {
      ...DECISION,
      touched: [
        { branch: 'wf/gone', radius: { error: 'what this run changed is not known: the place has no branch wf/gone in /code/app' } },
      ],
    },
  },
  decorators: [inColumn(560)],
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/the place has no branch wf\/gone/)).toBeVisible();
    await expect(canvasElement.querySelector('[data-group]')).toBeNull();
  },
};

/** The brief names a skill that no session of the run loaded: one line, in plain words. */
export const BriefNamesAnUnloadedSkill: StoryObj = {
  render: () => (
    <div style={{ width: 560, padding: 16 }}>
      <UnloadedSkills said="The brief names tsverify, which no session of this run loaded." />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const line = canvasElement.querySelector('[data-unloaded-skills]');
    await expect(line?.textContent).toContain('tsverify');
  },
};

/** The Commands section with no command, at `width`, by whether the run is still in flight. */
const noCommands = (moving: boolean, width: number) => (
  <div style={{ width, padding: 16 }}>
    <Commands commands={[]} moving={moving} />
  </div>
);

/** What a finished run's Commands say: that nothing is left to decide, never that it is still moving. */
const saysFinished = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await expect(within(canvasElement).getByText('Nothing left to decide.')).toBeVisible();
  await expect(within(canvasElement).queryByText(/still moving/)).toBeNull();
};

/** What a run in flight's Commands say: none yet, as it is still moving. */
const saysMoving = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await expect(within(canvasElement).getByText('None yet: the run is still moving.')).toBeVisible();
  await expect(canvasElement.querySelectorAll('[data-no-commands="finished"]').length).toBe(0);
};

/** A run still in flight with no command yet, in a narrow column: it says some may come. */
export const NoCommandsInFlightNarrow: StoryObj = { render: () => noCommands(true, 360), play: saysMoving };

/** A finished run with no command, in a narrow column: nothing is left to decide. */
export const NoCommandsFinishedNarrow: StoryObj = { render: () => noCommands(false, 360), play: saysFinished };

/** What the section says once the api has answered that nothing is left to decide. */
const NOTHING = 'Nothing to decide on it now.';

/** The api's answer that nothing is left to decide on a run. */
const answersNothing = () => HttpResponse.json({ nothing: 'its branch is already on its base' });

/** The run's decision while it is read: the shape of what is coming, and no word that there is nothing to decide. */
export const ReadingIt: StoryObj = {
  render: () => (
    <Unread>
      <div style={{ width: 560, padding: 16 }}>
        <Decide run={FAILED} />
      </div>
    </Unread>
  ),
  play: async (context) => {
    await saysReading('Reading decision…')(context);
    await expect(within(context.canvasElement).queryByText(NOTHING)).toBeNull();
  },
};

/** The same run a moment after: its step waits on you, so its decision is another. */
const MOVED = { ...FAILED, waitingOnYou: ['implement'] } satisfies RunDetail;

/** The section of a run that moves to its next state at a press. */
function Moves() {
  const [run, setRun] = useState<RunDetail>(FAILED);
  const [client] = useState(() => clientFor(FAILED));
  return (
    <QueryClientProvider client={client}>
      <div style={{ width: 560, padding: 16 }} className="space-y-4">
        <Button variant="outlined" size="xsmall" isDisabled={run === MOVED} onPress={() => setRun(MOVED)}>
          Move on
        </Button>
        <Decide run={run} />
      </div>
    </QueryClientProvider>
  );
}

/**
 * Nothing to decide, said once the api has answered so; then the run moves, and while its new decision is read the old answer is not said
 * of it.
 */
export const AnsweredNothing: StoryObj = {
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/api/runs/:runId/decision', answersNothing, { once: true }),
      http.get('/api/runs/:runId/decision', async () => {
        await delay('infinite');
        return answersNothing();
      }),
    ],
  },
  render: () => <Moves />,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await waitFor(() => expect(canvas.getByText(NOTHING)).toBeVisible());
    await context.userEvent.click(canvas.getByRole('button', { name: 'Move on' }));
    await saysReading('Reading decision…')(context);
    await waitFor(() => expect(canvas.queryByText(NOTHING)).toBeNull());
    await settled(context.canvasElement);
  },
};
