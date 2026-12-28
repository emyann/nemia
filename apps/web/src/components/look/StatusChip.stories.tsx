import type { Meta, StoryObj } from '@storybook/react-vite';
import { waitingStep } from '../../../.storybook/fixtures/waits';
import { StatusChip } from './StatusChip';
import { CODES } from './stories.fixture';

/** A step's state in a word, in the colour of what it means. */
const meta: Meta<typeof StatusChip> = {
  title: 'Look/StatusChip',
  component: StatusChip,
  args: { codes: CODES.todo, runCancelled: false, runHeld: false },
};
export default meta;

type Story = StoryObj<typeof StatusChip>;

/** Still to come: a hairline. */
export const ToCome: Story = {};

/** A session is at work on it. */
export const AtWork: Story = { args: { codes: CODES.alive } };

/** Its check's command runs here: violet, as a session at work. */
export const CheckRuns: Story = { args: { codes: { ...CODES.half, checking: 'command' } } };

/** Its check waits on a condition written elsewhere: outlined, naming it, never violet. */
export const WaitsOnACondition: Story = { args: { codes: waitingStep('running') } };

/** It waits on a person. */
export const Yours: Story = { args: { codes: CODES.yours } };

/** Done, and its check passed. */
export const Done: Story = { args: { codes: CODES.done } };

/** Done on its own word alone: a dashed circle before the word. */
export const Unverified: Story = { args: { codes: { ...CODES.done, reason: 'Succeeded' } } };

/** Failed. */
export const Failed: Story = { args: { codes: CODES.failure } };

/** At its gate on a run a person holds: at rest. */
export const Held: Story = { args: { codes: CODES.yours, runHeld: true } };
