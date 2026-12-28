import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { page } from 'vitest/browser';
import { compared } from '../../../.storybook/filesFrame';
import { goneHandler, OWED } from '../../../.storybook/fixtures/gate';
import { settled } from '../../../.storybook/play';
import { chipNamed, fits, stepAt, viewDrawn, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/**
 * A step's own page in each place a step stands: its head, its plate of what it takes and hands out, one of them shown under it, and its
 * figures, its gate and what comes next beside it, or under the head where the page is narrow.
 */
const meta: Meta<PageArgs> = {
  title: 'Run/StepPage',
  parameters: { at: stepAt('design') },
  args: { place: 'closeout', width: 1152, viewer: 'owner' },
  render: (args) => <WholePage {...args} />,
  play: async ({ canvasElement }) => fits(canvasElement),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Whether every figure of the side section fits its tile. */
const tilesWithin = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll('[data-tile], [data-tile] *')].every(
    (one) => one.scrollWidth <= Math.max(one.clientWidth, 1) || one.clientWidth === 0,
  );

/** A step signed off: its first chip shown, a press writing its chip in the address and drawing its view alone. */
export const WithACloseout: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:root');
    await expect(canvasElement.querySelector('[data-left-out], [data-missing]'), 'what no chip draws is named').not.toBeNull();
    await userEvent.click(canvas.getByRole('radio', { name: /changes/ }));
    await waitFor(() => expect(chipNamed(canvasElement)).toBe('out:field:changes'));
    await expect(viewDrawn(canvasElement)).toBe('out:field:changes');
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-chip-view]')).toHaveLength(1));
    await expect(canvas.getAllByRole('radio', { checked: true })).toHaveLength(1);
    await userEvent.click(canvas.getByRole('radio', { name: 'spec' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('out:root'));
    await expect(canvas.getByRole('link', { name: 'Open the session' })).toHaveAttribute('href', `${stepAt('design')}/session`);
    await settled(canvasElement);
    await fits(canvasElement);
  },
};

/** The same in a phone's column: the side under the head, In over Out. */
export const WithACloseoutNarrow: Story = { args: { width: 360 } };

/** The same in a very wide window: the page keeps its most, in the middle. */
export const WithACloseoutVeryWide: Story = {
  args: { width: 1920 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(1968, innerHeight);
    return () => page.viewport(innerWidth, innerHeight);
  },
};

/** A step that went three rounds, its last shown: the rounds beside its title, and what it replied on a chip of its own. */
export const WithRounds: Story = {
  args: { place: 'rounds' },
  parameters: { at: stepAt('implement') },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('radio', { name: 'Round 3' })).toBeChecked();
    await expect(canvas.getByRole('link', { name: 'Its full report' })).toBeVisible();
    await expect(canvas.getByRole('radio', { name: /replies 2/ })).not.toBeChecked();
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const WithRoundsNarrow: Story = { ...WithRounds, args: { place: 'rounds', width: 360 } };

/**
 * A step at work: nothing handed out yet, its state said once, in its tag, the way to its session once, and what the session last said
 * beneath.
 */
export const Running: Story = {
  args: { place: 'running' },
  parameters: { at: stepAt('implement') },
  play: async ({ canvas, canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('state');
    await expect(canvas.getAllByRole('link', { name: 'Open the session' }).map((link) => link.getAttribute('href'))).toEqual([
      `${stepAt('implement')}/session`,
    ]);
    await expect(canvas.getAllByText(canvasElement.querySelector('[data-step-tag]')!.textContent)).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-state-word]')).toBeNull();
    await expect(tilesWithin(canvasElement)).toBe(true);
    await expect(canvas.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const RunningNarrow: Story = { ...Running, args: { place: 'running', width: 360 } };

/** A step that waits at its gate: the question it asks open in the main view, its one press beside it. */
export const AtItsGate: Story = {
  args: { place: 'gate' },
  parameters: { at: '/runs/r-1/steps/design?chip=out%3Afield%3Aopen' },
};

/** The same in a phone's column: the question under the plate, then the gate with the press that answers it. */
export const AtItsGateNarrow: Story = {
  ...AtItsGate,
  args: { place: 'gate', width: 360 },
  play: async ({ canvasElement }) => {
    const [asks, press] = ['[data-questions]', '[data-gate-press]'].map((at) => canvasElement.querySelector(at)!.getBoundingClientRect());
    await expect(press.top, 'the press comes after what it answers').toBeGreaterThan(asks.bottom);
    await fits(canvasElement);
  },
};

/** A command that failed: the message it is served with is its title, and no session is offered. */
export const CommandFailed: Story = {
  args: { place: 'command' },
  parameters: { at: stepAt('land') },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent('Exit 1: the branch does not hold its base');
    await expect(canvas.queryByRole('link', { name: 'Open the session' })).toBeNull();
    await fits(canvasElement);
  },
};

/** A command past its gate of files, which hands out nothing: it opens on what was accepted, the approval beside it. */
export const FilesAnswered: Story = {
  args: { place: 'published' },
  parameters: { at: stepAt('publish') },
  play: async ({ canvas, canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('gate');
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-answered="accept"]')).toHaveTextContent('operator');
    await expect(canvas.getByRole('link', { name: 'Changed files' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-gate-press]')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const FilesAnsweredNarrow: Story = { ...FilesAnswered, args: { place: 'published', width: 360 } };

/** A step that handed something out opens on that, and the link beside its approval leads to the files. */
export const FilesAnsweredByLink: Story = {
  args: { place: 'filesAccepted' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:root');
    await userEvent.click(canvas.getByRole('link', { name: 'Changed files' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('gate'));
    await compared(canvasElement);
    await settled(canvasElement);
    await fits(canvasElement);
  },
};

/** A try sent back from its gate, while the next waits there: its own answers, and what the gate asks now beside them. */
export const FilesAnsweredBefore: Story = {
  args: { place: 'declinedBefore' },
  parameters: { at: `${stepAt('design')}?chip=gate&try=design%3A1`, msw: [goneHandler] },
  tags: ['network'],
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(viewDrawn(canvasElement)).toBe('gate');
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-gate-section="owed"]')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: `${OWED.runs.path}, declined` }));
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-answered="decline"]')).toHaveTextContent('The action is under the fold.'),
    );
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-gate-press]')).not.toBeNull();
    await expect(canvas.getByRole('link', { name: 'Answered files' })).toBeVisible();
    await fits(canvasElement);
  },
};
