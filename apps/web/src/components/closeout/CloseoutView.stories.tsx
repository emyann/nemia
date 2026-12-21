import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { CloseoutViewSpec } from '@/lib/closeoutView';
import {
  CATALOG_VIEW,
  CHANGE_VIEW,
  PROPOSES_VIEW,
  SPEC_VIEW,
  STRAY_VIEW,
  changeRun,
  proposesRun,
  shapedRun,
  specRun,
} from '../../../.storybook/fixtures/closeoutViews';
import { Unread } from '../../../.storybook/unread';
import { CloseoutView } from './CloseoutView';

type Args = { run: ReturnType<typeof specRun>; view: CloseoutViewSpec | null };

/**
 * A step's closeout drawn by the view its author wrote over it: what a person reads first at a gate, and the material the next step
 * works from behind its counts. The view is data, built of the parts the catalog names; the board draws it with its own components.
 * A prototype, which only these stories draw.
 */
const meta: Meta<Args> = {
  title: 'Run/CloseoutView',
  args: { run: specRun(), view: SPEC_VIEW },
  render: ({ run, view }) => (
    <Unread>
      <div style={{ maxWidth: 720 }}>
        <CloseoutView step={run.step} gave={run.gave} view={view} />
      </div>
    </Unread>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** A design step's closeout by its view: what was done, the decision, what departs, the question, then the spec closed behind counts. */
export const Spec: Story = {
  play: async ({ canvasElement }) => {
    const view = canvasElement.querySelector('[data-closeout-view]');
    await expect(view).toHaveAttribute('data-closeout-view', 'own');
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'You decide' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-stat-tile="files"]')?.textContent).toBe('Files12');
    await expect(canvasElement.querySelector('[data-split-bar]')).toBeVisible();
    await expect(canvasElement.querySelector('[data-table]'), 'the changes are closed').toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Changes 12' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-table] tbody tr').length).toBe(12));
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
  },
};

/** An implement step's closeout by its view: what it built, what departs from the spec, and its pull request, said once. */
export const Change: Story = {
  args: { run: changeRun(), view: CHANGE_VIEW },
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole('link');
    await expect(links.length).toBe(1);
    await expect(links[0]).toHaveAttribute('href', 'https://example.test/pr/1658');
    await expect(canvasElement.querySelector('[data-diff-count]')?.textContent).toBe('+412 −96');
    await expect(canvasElement.querySelector('[data-band="view"]')).toBeVisible();
  },
};

/** A reviewing step's closeout by its view: what it found, and a chip for each definition it proposes to change, repeated over the list. */
export const Proposes: Story = {
  args: { run: proposesRun(), view: PROPOSES_VIEW },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-object-chip]').length).toBe(4);
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
  },
};

/** The catalog, drawn: every part a view may name under its name, each by the board's own component for it. */
export const Catalog: Story = {
  args: { view: CATALOG_VIEW },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-view-section^="part:"], [data-view-section]').length).toBeGreaterThan(17);
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
  },
};

/** A step with no view: each field that holds something under its title, by its own widget. */
export const Default: Story = {
  args: { view: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-closeout-view]')).toHaveAttribute('data-closeout-view', 'default');
    await expect(canvasElement.querySelectorAll('[data-view-section]').length).toBe(11);
  },
};

/**
 * A step with no view and a field of every kind: each drawn by the part its schema picks, a shaped field by what the gate made of it,
 * so the changes carry each definition's diff and the questions their options. No part is drawn but through the catalog.
 */
export const Shaped: Story = {
  args: { run: shapedRun(), view: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-closeout-view]')).toHaveAttribute('data-closeout-view', 'default');
    await expect(canvasElement.querySelectorAll('[data-view-section]').length).toBe(14);
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
    await expect(canvasElement.querySelector('[data-yesno]')).toHaveAttribute('data-yesno', 'yes');
    await expect(canvasElement.querySelectorAll('[data-part]').length).toBe(2);
    await expect(canvasElement.querySelector('[data-questions="open"]')).toBeVisible();
    await expect(canvasElement.querySelector('[data-gate-budgets="proposed"]')).toBeVisible();
    await expect(canvasElement.querySelector('[data-gate-changes="proposed"]')).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-change-object]').length).toBe(2);
    await expect(canvasElement.querySelector('[data-gate-changes] input[type="checkbox"]'), 'a view only shows').toBeNull();
    await userEvent.click(within(canvasElement).getByRole('button', { name: /build/ }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-line]').length).toBeGreaterThan(0));
  },
};

/** A view naming a part the board does not have, a part that acts and a field the step does not declare: each a line, the rest drawn. */
export const Stray: Story = {
  args: { view: STRAY_VIEW },
  play: async ({ canvasElement }) => {
    const undrawn = [...canvasElement.querySelectorAll('[data-view-undrawn]')].map((line) => line.textContent);
    await expect(undrawn).toEqual([
      '`chart` (Chart) names a part the board does not have.',
      '`press` (Row) acts, and a view only shows.',
      'The step declares no field `verdict`.',
    ]);
    await expect(within(canvasElement).getByText(/Specced a choice/)).toBeVisible();
  },
};
