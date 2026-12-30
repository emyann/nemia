import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { NOW } from '../../../../.storybook/fixtures/steps';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { fits, Region, stepAt } from '../../../../.storybook/stepWhole';
import { linksOf } from '@/components/look';
import { WholeAside } from './WholeAside';

/** What a story draws: the place the step stands in, and the width of the region. */
type Args = { place: keyof typeof PAGES; width: number };

/** The side section of a step's page: its session's figures or its node's, its gate and what comes next. */
const meta: Meta<Args> = {
  title: 'Run/StepAside',
  args: { place: 'approved', width: 280 },
  parameters: { at: stepAt('design') },
  render: (args) => (
    <Region {...args} draw={(at) => <WholeAside {...at} asked={false} chipOf={() => undefined} way={linksOf(at.step.name)} now={NOW} />} />
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A gate passed: the approval it was given, in place of the press. */
export const ApprovedBefore: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-aside="gate"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-gate-press]')).toBeNull();
  },
};

/** A session near the memory it may hold: its figure in the failure's ink, and what happens past it. */
export const NearItsLimit: Story = { args: { place: 'heavy' }, parameters: { at: stepAt('implement') } };

/** An earlier round shown: the model it ran on, and nothing known of the current one alone. */
export const EarlierRound: Story = {
  args: { place: 'older' },
  parameters: { at: stepAt('implement') },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fact="Model"]')).toHaveTextContent('sonnet');
    await expect(canvasElement.querySelector('[data-fact="Effort"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-tile="memory"]')).toBeNull();
  },
};

/** A try that answered an earlier try's session: when it ran and what it cost itself, under which try it is. */
export const TryCost: Story = {
  args: { place: 'tryAnswered' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fact="Cost"]')).toHaveTextContent('$0.40');
    await expect(canvasElement.querySelector('[data-tile="time"]')).toHaveTextContent('2m');
  },
};

/** A try already answered, shown while the try that answered it still works in its session: its own time and cost are known, and said. */
export const TryCostWhileAnswered: Story = {
  args: { place: 'tryAnsweredAtWork' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fact="Cost"]')).toHaveTextContent('$1.10');
    await expect(canvasElement.querySelector('[data-tile="time"]')).toHaveTextContent('4m');
    await expect(canvasElement.querySelector('[data-fact="Ran"]')).toHaveTextContent(/ to /);
  },
};

/** A try a recheck reached, which ran nothing of its own: whose session it is in, and no time, since that would be the earlier try's. */
export const TryInASession: Story = {
  args: { place: 'tryRechecked' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fact="Cost"]')).toHaveTextContent("in try 1's session");
    await expect(canvasElement.querySelector('[data-fact="Ran"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-tile="time"]')).toBeNull();
  },
};

/** The same in a phone's column, nothing wider than it. */
export const TryInASessionNarrow: Story = {
  args: { place: 'tryRechecked', width: 360 },
  play: async ({ canvasElement }) => fits(canvasElement),
};

/** A wait still standing: headed for a node, its kind, since when it waits, and that nothing comes after it. */
export const Wait: Story = {
  args: { place: 'waiting' },
  parameters: { at: stepAt('land') },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-aside="node"] [data-tile="kind"]')).toHaveTextContent('Wait');
    await expect(canvasElement.querySelector('[data-fact="Waited"]')).toHaveTextContent(/^since /);
    await expect(canvasElement.querySelector('[data-next-end]')).toHaveTextContent('Last step');
  },
};

/** A wait on a later try: when it began is served by nothing, so only its end is said. */
export const WaitAgain: Story = {
  args: { place: 'waitedAgain' },
  parameters: { at: stepAt('land') },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-tile="time"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-fact="Waited"]')).toHaveTextContent(/^until /);
  },
};

/** A route that ended the run: what it passed by, under that. */
export const RouteEnds: Story = {
  args: { place: 'routedToEnd' },
  parameters: { at: stepAt('choose') },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-tile="kind"]')).toHaveTextContent('Route');
    await expect(canvasElement.querySelector('[data-next-end]')).toHaveTextContent('Ends the run');
  },
};
