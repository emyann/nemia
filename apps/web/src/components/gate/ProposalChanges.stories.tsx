import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { Proposal } from 'objects';
import { useProposalFields } from '@/lib/useProposalFields';
import { ChangesContents, ChangesFolded } from './ProposalChanges';
import {
  FACTORY,
  definitionsNow,
  implementWidened,
  rulesMoved,
  seeded,
  settingWidened,
  widenedNow,
} from '../../../.storybook/fixtures/proposals';

/** The changes of `p` as `form` draws them, read as the page reads them (`useProposalFields`). */
function Changes({ p, form }: { p: Proposal; form: 'contents' | 'chat' | 'page' }) {
  const entries = useProposalFields(FACTORY, p);
  return form === 'contents' ? (
    <ChangesContents proposal={p} entries={entries} />
  ) : (
    <ChangesFolded proposal={p} entries={entries} form={form} />
  );
}

/** The changes of `p` in a box 300 px wide (the aside's) or 440 px wide (the chat's), the definitions seeded as they stand. */
const drawn = (p: Proposal, form: 'contents' | 'chat' | 'page', width: number) => (
  <QueryClientProvider client={seeded([...definitionsNow, ...widenedNow])}>
    <div style={{ width }}>
      <Changes p={p} form={form} />
    </div>
  </QueryClientProvider>
);

/**
 * A proposal's changes in short: the aside's contents, each object and field with its counts, and the folds of the narrow page and the
 * chat, one an object, the one that widens access open while the proposal waits.
 */
const meta: Meta<{ name: string }> = { title: 'Factory/ProposalChanges', args: { name: 'person-dplyg' } };
export default meta;

type Story = StoryObj<{ name: string }>;

/** The aside's contents of an applied proposal of three objects: each object's counts are the sum of its fields'. */
export const Contents: Story = {
  render: (args) => drawn(rulesMoved(args.name), 'contents', 300),
  play: async ({ canvasElement }) => {
    const objects = [...canvasElement.querySelectorAll('[data-proposal-contents] > li')];
    await expect(objects.length).toBe(3);
    for (const object of objects) {
      const [own, ...fields] = [...object.querySelectorAll('[data-diff-count]')].map(
        (c) => c.textContent?.match(/\d+/g)?.map(Number) ?? [],
      );
      const sum = fields.reduce((s, f) => [s[0] + f[0], s[1] + f[1]], [0, 0]);
      await expect(own).toEqual(sum);
    }
  },
};

/**
 * The chat's folds of a waiting proposal that widens access in two objects: both stand open, there being no whole diff; a press
 * folds one.
 */
export const Folded: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(implementWidened(args.name), 'chat', 440),
  play: async ({ canvasElement }) => {
    const triggers = within(canvasElement).getAllByRole('button');
    await expect(triggers.map((t) => t.getAttribute('aria-expanded'))).toEqual(['true', 'true']);
    await userEvent.click(triggers[0]);
    await expect(triggers[0]?.getAttribute('aria-expanded')).toBe('false');
  },
};

/** The folds of an applied proposal: each stands folded, since nothing of it waits on the person. */
export const FoldedApplied: Story = {
  render: (args) => drawn(rulesMoved(args.name), 'chat', 440),
  play: async ({ canvasElement }) => {
    const triggers = within(canvasElement).getAllByRole('button');
    await expect(triggers.every((t) => t.getAttribute('aria-expanded') === 'false')).toBe(true);
  },
};

/** What a change of a step's fence widens by. */
const FENCE = ['implement: allow Bash(curl *)', 'implement: no longer denies Bash(ssh *)'];

/** What a change of the code a workflow runs widens by: a command, a need's fix and a script, whose name hides a character. */
const CODE = ['implement: its checks command changes', 'need gh: its fix command changes', 'script pictures\u{200B}.ts changes'];

/** `p` with each of its changes saying what it widens by, `lines`, as the machinery serves it. */
const told = (p: Proposal, lines: readonly string[] = FENCE) => ({
  ...p,
  status: {
    ...p.status,
    changes: p.status.changes.map((change) => ({
      ...change,
      widenedBy: lines,
    })),
  },
});

/**
 * The same proposal with the lines each change widens by under its header, in the chat's width: each wraps whole.
 */
export const WidenedByLines: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(told(implementWidened(args.name)), 'chat', 360),
  play: async ({ canvasElement }) => {
    const lists = [...canvasElement.querySelectorAll('[data-proposal-widened-by]')];
    await expect(lists.length).toBe(2);
    await expect(lists[0]?.querySelectorAll('li').length).toBe(2);
  },
};

/** A setting that changes what a step's check runs: the factory's change is marked as widening, with the step and the command it moves. */
export const SettingWidened: Story = {
  args: { name: 'nemia-w1d3n' },
  render: (args) => drawn(settingWidened(args.name), 'chat', 360),
  play: async ({ canvasElement }) => {
    const lines = [...canvasElement.querySelectorAll('[data-proposal-widened-by] li')].map((l) => l.textContent);
    await expect(lines).toEqual(['build/implement: its check command changes']);
    await expect(canvasElement.textContent).toContain('settings · testCommand');
  },
};

/** Commands and a script a workflow's change moves, each named on a line, in the chat's width; a hidden character of a name is its code. */
export const CodeChanged: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(told(implementWidened(args.name), CODE), 'chat', 360),
  play: async ({ canvasElement }) => {
    const list = canvasElement.querySelector('[data-proposal-widened-by]');
    await expect([...(list?.querySelectorAll('li') ?? [])].map((line) => line.textContent)).toEqual([
      'implement: its checks command changes',
      'need gh: its fix command changes',
      'script pictureshidden character U+200B.ts changes',
    ]);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same commands and script in the aside's contents, at a wide width. */
export const CodeChangedWide: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(told(implementWidened(args.name), CODE), 'contents', 900),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-proposal-widened-by] li').length).toBe(6);
  },
};

/** The same lines in the aside's contents and at a wide width. */
export const WidenedByLinesWide: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(told(implementWidened(args.name)), 'contents', 900),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-proposal-widened-by]').length).toBe(2);
  },
};

/**
 * The page's folds of the same proposal: both stand folded, since the whole diffs stand just under them, and each opens on a link to
 * its diff.
 */
export const FoldedOnPage: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(implementWidened(args.name), 'page', 440),
  play: async ({ canvasElement, userEvent }) => {
    const triggers = within(canvasElement).getAllByRole('button');
    await expect(triggers.every((t) => t.getAttribute('aria-expanded') === 'false')).toBe(true);
    await userEvent.click(triggers[0]);
    await expect(triggers[0]?.getAttribute('aria-expanded')).toBe('true');
    await expect(triggers[1]?.getAttribute('aria-expanded')).toBe('false');
    const panel = canvasElement.ownerDocument.getElementById(triggers[0]?.getAttribute('aria-controls') ?? '');
    await expect(panel?.querySelector('[data-proposal-to-diff]')).not.toBeNull();
  },
};
