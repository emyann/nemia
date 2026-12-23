import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http } from 'msw';
import { expect, within } from 'storybook/test';
import { policyQuery, type PolicyList } from '@/lib/api/policy';
import { PolicyRules } from './PolicyRules';
import { policyList, RETRY_RULE } from '../../../.storybook/fixtures/agents';
import { atRest } from '../../../.storybook/play';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';

/**
 * Her rules for Auto, seeded: what is in force, the default marked, and what she proposed.
 *
 * Each warns on axe, its test to come: the part draws the custom instruction's `h2` inside its own `h3`, then its `h4`s
 * (`heading-order`), on her page as here; that is the page's outline to mend.
 */
const meta: Meta<typeof PolicyRules> = {
  title: 'Store/PolicyRules',
  component: PolicyRules,
  args: { agent: 'nemia' },
};
export default meta;

type Story = StoryObj<typeof PolicyRules>;

/** `PolicyRules` over `list`. */
const over = (list: PolicyList) =>
  ({
    render: (args) => (
      <QueryClientProvider client={seeded([[policyQuery(args.agent).queryKey, list]])}>
        <PolicyRules {...args} />
      </QueryClientProvider>
    ),
  }) satisfies Story;

/**
 * The default in force, a Drop beside it, and a proposed rule waiting on Confirm. The Drop pressed and still out waits alone: every other
 * press of the rules is off.
 */
export const Proposed: Story = {
  ...over(policyList),
  tags: ['network'],
  parameters: { a11y: { test: 'todo' }, msw: [http.all('/api/*', () => delay('infinite'))] },
  play: async ({ canvasElement, userEvent }) => {
    const rules = within(canvasElement);
    await expect(rules.getByText('Default')).toBeVisible();
    const confirm = rules.getByRole('button', { name: 'Confirm' });
    await expect(confirm).toBeVisible();
    const drop = canvasElement.querySelector<HTMLElement>('[data-auto-drop]')!;
    await userEvent.click(drop);
    await expect(drop.querySelector('[data-pending]')).not.toBeNull();
    await expect(confirm).toBeDisabled();
    await expect(confirm.querySelector('[data-pending]')).toBeNull();
    atRest();
  },
};

/** Her proposal confirmed and the default dropped: In force, and the default offered back. */
export const Confirmed: Story = {
  parameters: { a11y: { test: 'todo' } },
  ...over({
    ...policyList,
    isDefault: false,
    rules: [{ ...RETRY_RULE, from: 'proposed' }],
    proposed: policyList.proposed && { ...policyList.proposed, rules: [{ ...RETRY_RULE, confirmed: true }] },
  }),
};

/** Her rules still read: the shape of the rules in force. */
export const ReadingHerRules: Story = {
  render: (args) => (
    <Unread>
      <div style={{ width: 640 }}>
        <PolicyRules {...args} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading rules…'),
};

/** A narrow column (360 px): the rules stack and nothing scrolls sideways. */
export const Narrow: Story = {
  ...Proposed,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A wide window: the rules keep their own width. */
export const Wide: Story = {
  ...Proposed,
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-auto-rules]')).not.toBeNull();
  },
};
