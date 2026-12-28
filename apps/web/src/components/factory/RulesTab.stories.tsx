import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoryRulesQuery } from '@/lib/api/factories';
import { RulesTab } from './RulesTab';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { RULES_WORDS, rulesAnswer, SECTIONED_RULES } from '../../../.storybook/fixtures/settings';

/** A factory's rules, the Rules tab. */
const meta: Meta<typeof RulesTab> = {
  title: 'Factory/RulesTab',
  component: RulesTab,
  args: { name: FACTORY },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The tab over the api's answer `read`, `width` pixels wide. */
const over =
  (read: ReturnType<typeof rulesAnswer>, width = 960) =>
  (args: { name: string }) => (
    <QueryClientProvider client={seeded([[factoryRulesQuery(FACTORY).queryKey, read]])}>
      <div className="@container/page" style={{ width }}>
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

/**
 * A file of sections: each section's heading over its entries, every entry counted, each label left-aligned and whole, Next walking
 * them all.
 */
const everyRule: Story['play'] = async ({ canvasElement, userEvent }) => {
  const page = within(canvasElement);
  const groups = [...canvasElement.querySelectorAll('[data-outline-group]')].map((g) => g.textContent);
  await expect(groups).toEqual(['Routing', 'The code', 'Effect', 'Git']);
  const items = [...canvasElement.querySelectorAll<HTMLElement>('[data-outline-item]')];
  await expect(items.length).toBe(12);
  for (const item of items) {
    const label = item.querySelector('[data-slot="button-label"]')!.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    await expect(getComputedStyle(item).textAlign).toMatch(/^(left|start)$/);
    await expect(label.top).toBeGreaterThanOrEqual(box.top);
    await expect(label.bottom).toBeLessThanOrEqual(box.bottom);
    await expect(label.right).toBeLessThanOrEqual(box.right);
  }
  const place = () => canvasElement.querySelector('[data-reader-place]')?.textContent;
  await expect(place()).toBe('1 of 12');
  for (let step = 2; step <= 12; step += 1) {
    await userEvent.click(page.getByRole('button', { name: 'Next' }));
    await expect(place()).toBe(`${step} of 12`);
  }
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
  await userEvent.click(page.getByText(/^10\. Before you read, write or judge/));
  await expect(canvasElement.querySelector('[data-reader-text]')?.textContent).toContain('the version the workspace pins');
};

/** A file of sections, wide: the outline beside the reader, a long rule's label wrapped on the left. */
export const Sections: Story = {
  render: over(rulesAnswer(SECTIONED_RULES)),
  play: everyRule,
};

/** The same file at 360 pixels: the outline above the reader, every label wrapped whole. */
export const SectionsNarrow: Story = {
  render: over(rulesAnswer(SECTIONED_RULES), 360),
  play: everyRule,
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
    const error = canvasElement.querySelector('[data-rules-error]');
    await expect(error, 'announced aloud').toHaveAttribute('role', 'alert');
    await expect(error).toHaveTextContent('RULES.md opens with a frontmatter block.');
    await expect(within(canvasElement).getByRole('textbox', { name: 'Words' })).toBeVisible();
  },
};
