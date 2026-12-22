import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { gateRun } from '../../../.storybook/fixtures/gate';
import { NOW } from '../../../.storybook/fixtures/steps';
import { stepPartOf } from '@/lib/stepPart';
import { GateHandsOn } from './GateHandsOn';

/** What the step hands on, at a width; `named`, the thing it makes has a name. */
const HandsOn = ({ named, width }: { named: boolean; width: number }) => {
  const run = gateRun({});
  const { gave } = stepPartOf(run, 'design', NOW, undefined, () => true);
  if (gave === 'none') return null;
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateHandsOn step={run.steps[0]} gave={named ? gave : { ...gave, thing: null, consumers: [] }} next={['build', 'check']} />
    </div>
  );
};

/** What a gated step hands on, in the plain form: to whom, its first text on four lines, and a count for each list. */
const meta: Meta<typeof HandsOn> = { title: 'Run/GateHandsOn', component: HandsOn, args: { named: true, width: 360 } };
export default meta;

type Story = StoryObj<typeof HandsOn>;

/** In a 360 px column, its text is cut at four lines. */
export const Clamped: Story = {
  play: async ({ canvasElement }) => {
    const lead = canvasElement.querySelector('[data-gate-lead]')!;
    await expect(lead.scrollHeight).toBeGreaterThan(lead.clientHeight);
  },
};

/** A step that names nothing it makes: the steps that wait on it are said alone. */
export const NothingNamed: Story = {
  args: { named: false, width: 640 },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvasElement.querySelector('[data-gate-next]')).toHaveTextContent('build · check');
    await expect(canvas.getByRole('button', { name: 'Read it all' })).toBeEnabled();
  },
};
