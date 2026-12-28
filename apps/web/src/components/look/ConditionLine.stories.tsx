import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { ConditionLine } from './ConditionLine';
import { lineAt, type WaitState } from '../../../.storybook/fixtures/waits';
import { settled } from '../../../.storybook/play';

/**
 * A condition a step waits on: its name, its state and what it is about, its whole message on demand, and the command that writes it by
 * hand where nothing else will. Each at a narrow width and at a wide one.
 */
const meta: Meta<typeof ConditionLine> = { title: 'Look/ConditionLine', component: ConditionLine, args: lineAt('running') };
export default meta;
type Story = StoryObj<typeof ConditionLine>;

/** The lines at `states`, one under another, in a column `width` across. */
const column =
  (width: number, states: readonly WaitState[], still = false) =>
  () => (
    <div style={{ width, maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: 20 }}>
      {states.map((state) => (
        <ConditionLine key={state} {...lineAt(state)} still={still} />
      ))}
    </div>
  );

/** Every line holds its name, its state and its subject on one row, and nothing in it is wider than it is. */
const oneRow = async (canvasElement: HTMLElement) => {
  for (const line of canvasElement.querySelectorAll<HTMLElement>('[data-waits-on]')) {
    await expect(line.scrollWidth, line.dataset.waitsOn).toBeLessThanOrEqual(line.clientWidth);
    const middles = [...line.querySelectorAll('[data-condition-name], [data-condition-tag], [data-condition-subject]')].map((part) => {
      const { top, height } = part.getBoundingClientRect();
      return top + height / 2;
    });
    await expect(Math.max(...middles) - Math.min(...middles), 'one row').toBeLessThan(6);
  }
};

const WRITTEN = ['running', 'met', 'refused', 'plain', 'unwritten'] as const;
const BY_HAND = ['down', 'pending', 'absent', 'overdue'] as const;

/** At work, met, refused, with no state of the writer's own, and not written yet: the tag takes the status's tone and the writer's word. */
export const EveryState: Story = {
  render: column(720, WRITTEN),
  play: async ({ canvasElement }) => {
    const tags = [...canvasElement.querySelectorAll<HTMLElement>('[data-condition-tag]')];
    await expect(tags.map((tag) => [tag.dataset.conditionTag, tag.dataset.tone])).toEqual([
      ['Running', 'undecided'],
      ['Passed', 'good'],
      ['Failed', 'bad'],
      ['Unknown', 'undecided'],
      ['Pending', 'unwritten'],
    ]);
    await expect(canvasElement.querySelectorAll('[data-condition-brief]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-condition-by-hand]')).toBeNull();
    const link = within(canvasElement).getAllByRole('link', { name: /build 142/ })[0];
    await expect(link).toHaveAttribute('href', 'https://builds.example.com/acme/shop/builds/142');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noreferrer noopener');
    await oneRow(canvasElement);
  },
};

/** The same in a narrow column: the first sentence of the one with no state stands under its row. */
export const EveryStateNarrow: Story = {
  render: column(328, WRITTEN),
  play: ({ canvasElement }) => oneRow(canvasElement),
};

/** Its writer down, not started, absent, or silent past the hour; why, and the command, which a press copies. */
export const ByHand: Story = {
  render: column(720, BY_HAND),
  play: async ({ canvasElement, userEvent }) => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => void copied.push(text) },
      configurable: true,
    });
    const offers = [...canvasElement.querySelectorAll<HTMLElement>('[data-condition-by-hand]')];
    await expect(offers.map((offer) => offer.dataset.conditionByHand)).toEqual(['Down', 'Pending', 'Absent', 'Overdue']);
    await userEvent.click(within(offers[0]).getByRole('button'));
    await waitFor(() => expect(copied).toEqual([lineAt('down').byHand!.command]));
    await userEvent.unhover(offers[0]);
    await settled(canvasElement);
  },
};

/** The same in a narrow column: the command wraps, whole. */
export const ByHandNarrow: Story = {
  render: column(328, BY_HAND),
  play: ({ canvasElement }) => oneRow(canvasElement),
};

/** Opened by a press of its chevron, closed and opened again from the keyboard: the whole message, less the link its row draws. */
export const Opened: Story = {
  render: column(720, ['running']),
  play: async ({ canvasElement, userEvent }) => {
    const chevron = within(canvasElement).getByRole('button', { name: 'What tests says' });
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(chevron);
    await expect(chevron).toHaveAttribute('aria-expanded', 'true');
    await expect(canvasElement.querySelector('[data-condition-message]')).toHaveTextContent(
      'The unit and page tests of build 142 at 0a1b2c3d4e5f are still at work',
    );
    await expect(canvasElement.querySelector('[data-condition-message]')).not.toHaveTextContent('https://');
    await userEvent.keyboard('{Enter}');
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{Enter}');
    await expect(chevron).toHaveAttribute('aria-expanded', 'true');
    await settled(canvasElement);
  },
};

/** A long name, state, subject and address in a narrow column, opened: the row cuts, the message wraps, and nothing scrolls sideways. */
export const LongNarrow: Story = {
  render: column(328, ['long']),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-condition-message]')!.getBoundingClientRect().height).toBeGreaterThan(40),
    );
    await oneRow(canvasElement);
    await settled(canvasElement);
  },
};

/** The same in a wide column. */
export const LongWide: Story = { render: column(720, ['long']), play: ({ canvasElement }) => oneRow(canvasElement) };

/** With nothing to press, as a tooltip holds it: no link, no chevron and no command. */
export const Still: Story = {
  render: column(280, [...WRITTEN, 'down'], true),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('a, button')).toBeNull();
    await expect(canvasElement.querySelector('[data-condition-by-hand]')).toBeNull();
    await oneRow(canvasElement);
  },
};
