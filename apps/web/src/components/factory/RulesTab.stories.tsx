import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoryRulesQuery } from '@/lib/api/factories';
import { RulesTab } from './RulesTab';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { RULES_WORDS, rulesAnswer } from '../../../.storybook/fixtures/settings';

/** A factory's rules, the Rules tab. */
const meta: Meta<typeof RulesTab> = {
  title: 'Factory/RulesTab',
  component: RulesTab,
  args: { name: FACTORY },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The tab over the api's answer `read`. */
const over = (read: ReturnType<typeof rulesAnswer>) => (args: { name: string }) => (
  <QueryClientProvider client={seeded([[factoryRulesQuery(FACTORY).queryKey, read]])}>
    <div className="@container/page" style={{ width: 960 }}>
      <RulesTab {...args} />
    </div>
  </QueryClientProvider>
);

/** The rules read: the file's path under the head, the outline and the reader. */
export const Kept: Story = {
  render: over(rulesAnswer(RULES_WORDS)),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/RULES\.md/)).toBeVisible();
    await expect(canvasElement.querySelector('[data-outline]')).not.toBeNull();
  },
};

/** No file yet. */
export const NoRules: Story = {
  render: over(rulesAnswer(null)),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Nothing written yet.')).toBeVisible();
  },
};

/** A file that does not read: the api's words, and the whole file to mend. */
export const DoesNotRead: Story = {
  render: over(rulesAnswer('---\ntools: Bash\n---\nUse Bash.', 'RULES.md opens with a frontmatter block.')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-rules-error]')).not.toBeNull();
    await expect(within(canvasElement).getByRole('textbox', { name: 'Words' })).toBeVisible();
  },
};
