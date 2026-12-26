import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { NAMED_VIEW, gateRun, viewedCloseout } from '../../../.storybook/fixtures/gate';
import { NOW } from '../../../.storybook/fixtures/steps';
import { settled, standing } from '../../../.storybook/play';
import type { StepCloseout } from '@/lib/api/tries';
import { stepPartOf } from '@/lib/stepPart';
import { GateHandsOn } from './GateHandsOn';

/** What the step hands on, at a width; `named`, the thing it makes has a name; `closeout`, what it signed off with. */
const HandsOn = ({ named, width, closeout }: { named: boolean; width: number; closeout?: StepCloseout }) => {
  const run = gateRun(closeout === undefined ? {} : { closeout });
  const { gave } = stepPartOf(run, 'design', NOW, undefined, () => true);
  if (gave === 'none') return null;
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateHandsOn run={run} step={run.steps[0]} gave={named ? gave : { ...gave, thing: null, consumers: [] }} next={['build', 'check']} />
    </div>
  );
};

/** What a gated step hands on: what its author wrote for the gate, or else the plain form, its first text and a count for each list. */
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
    await expect(canvas.getByRole('link', { name: 'Read it all' })).toBeVisible();
  },
};

/** A phone's window for the story, put back after it. */
const narrow = async () => {
  const { innerWidth, innerHeight } = window;
  await page.viewport(360, 800);
  return async () => {
    await page.viewport(innerWidth, innerHeight);
  };
};

/** The gate view as drawn: its nodes by what they show, not the plain form, nothing wider than the column, its text cut or `whole`. */
async function viewed(canvasElement: HTMLElement, counts: readonly string[], whole = false) {
  const view = canvasElement.querySelector<HTMLElement>('[data-gate-view]')!;
  await expect(canvasElement.querySelector('[data-gate-lead]'), 'not the plain form').toBeNull();
  await expect([...view.querySelectorAll('[data-count]')].map((one) => one.textContent)).toEqual(counts);
  await expect(view.scrollWidth, 'nothing scrolls sideways').toBeLessThanOrEqual(view.clientWidth);
  const text = view.querySelector('[data-view-text]')!;
  await expect(text.scrollHeight > text.clientHeight, 'its text is cut').toBe(!whole);
  return view;
}

/** Presses the way `name` and reads where it leads: the step's page, on the chip and at the field `to` names. */
async function leadsTo(canvasElement: HTMLElement, name: string, to: string) {
  await userEvent.click(within(canvasElement).getByRole('button', { name }));
  await waitFor(() => expect(standing(canvasElement.querySelector('[data-gate-view]')!)).toBe(`/runs/r-1/steps/design${to}`));
}

/**
 * What the step's author wrote for its gate: the approach cut at four lines, two counts, the first three of nine risks, each cut at three
 * lines, and the way to all nine under them. That press leads to the step's page, on the chip that holds the risks and at them, though
 * their title is bound to another field before the list is; the section's own leads to its first chip.
 */
export const GateView: Story = {
  args: { width: 640, closeout: viewedCloseout() },
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files', '7 checks']);
    await expect(view.querySelectorAll('[data-first] li').length).toBe(3);
    await leadsTo(canvasElement, 'All of it, Approach', '?chip=out%3Aroot#field:approach');
    await leadsTo(canvasElement, 'All 9, Risks', '?chip=out%3Aroot#field:risks');
    await expect(within(canvasElement).getByRole('link', { name: 'Read the spec' })).toHaveAttribute(
      'href',
      '/runs/r-1/steps/design?chip=thing%3Aspec',
    );
    await settled(canvasElement);
  },
};

/** The way to the whole of what the step made, reached by the keyboard: ringed all round, and nothing around it clips the ring. */
export const ReadFocused: Story = {
  args: { width: 640, closeout: viewedCloseout() },
  play: async ({ canvas, canvasElement }) => {
    const read = canvas.getByRole('link', { name: 'Read the spec' });
    for (let left = 20; document.activeElement !== read && left > 0; left -= 1) await userEvent.tab();
    await expect(read).toHaveFocus();
    const ring = read.querySelector('[data-cut-ring]');
    await expect(ring, 'its ring is drawn').toBeVisible();
    const at = ring!.getBoundingClientRect();
    for (let box = read.parentElement; box !== null && box !== canvasElement; box = box.parentElement) {
      const { overflowX, overflowY, clipPath } = getComputedStyle(box);
      if (overflowX === 'visible' && overflowY === 'visible' && clipPath === 'none') continue;
      const edge = box.getBoundingClientRect();
      await expect(
        at.left >= edge.left && at.right <= edge.right && at.top >= edge.top && at.bottom <= edge.bottom,
        'none of it is cut',
      ).toBe(true);
    }
    await settled(canvasElement);
  },
};

/** The same with room: the text and the three risks are whole, and the way to all nine still stands. */
export const GateViewWide: Story = {
  args: { width: 900, closeout: viewedCloseout() },
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files', '7 checks'], true);
    await expect([...view.querySelectorAll('[data-read-all]')].map((way) => way.textContent)).toEqual(['All 9']);
  },
};

/** The same in a phone's window. */
export const GateViewNarrow: Story = {
  args: { width: 360, closeout: viewedCloseout() },
  beforeEach: narrow,
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files', '7 checks']);
    await expect(view.querySelectorAll('[data-first] li').length).toBe(3);
  },
};

/** The step gave no checks and no risks: neither the count nor the group is said, and the rest is, its text headed by its field's name. */
export const EmptyField: Story = {
  args: { width: 640, closeout: viewedCloseout(['checks', 'risks'], NAMED_VIEW) },
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files']);
    await expect(view.querySelector('[data-first], [data-view-group]')).toBeNull();
    await expect(view.querySelector('h4')).toHaveTextContent(/approach/i);
  },
};

/** The same in a phone's window. */
export const EmptyFieldNarrow: Story = { ...EmptyField, args: { ...EmptyField.args, width: 360 }, beforeEach: narrow };
