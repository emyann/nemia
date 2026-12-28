import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { gateRun } from '../../../.storybook/fixtures/gate';
import { NOW } from '../../../.storybook/fixtures/steps';
import { stepPartOf } from '@/lib/stepPart';
import { GateReads } from './GateReads';

/** The way to all a step hands on, at a width; `named`, the thing it makes has a name and a step that takes it. */
const Reads = ({ named, width }: { named: boolean; width: number }) => {
  const run = gateRun({});
  const { gave } = stepPartOf(run, 'design', NOW, undefined, () => true);
  if (gave === 'none') return null;
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateReads run={run} step={run.steps[0]} gave={named ? gave : { ...gave, thing: null, consumers: [] }} next={['build', 'check']} />
    </div>
  );
};

/** The line of a gate that leads to all its step hands on. */
const meta: Meta<typeof Reads> = { title: 'Run/GateReads', component: Reads, args: { named: true, width: 640 } };
export default meta;

type Story = StoryObj<typeof Reads>;

/** What it makes, and the step that takes it. */
export const Named: Story = {
  play: async ({ canvas }) =>
    expect(canvas.getByRole('link', { name: 'Read the spec' })).toHaveAttribute('href', '/runs/r-1/steps/design?chip=thing%3Aspec'),
};

/** A step that names nothing it makes: the steps that wait on it are said alone. */
export const NothingNamed: Story = {
  args: { named: false, width: 360 },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('[data-gate-next]')).toHaveTextContent('build · check');
    await expect(canvas.getByRole('link', { name: 'Read it all' })).toBeVisible();
  },
};
