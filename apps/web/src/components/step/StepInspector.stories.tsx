import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { forgetSent, gateHandlers, gateSent } from '../../../.storybook/fixtures/gate';
import { KEEP } from 'ui/stories/questions';
import { settled, standing } from 'ui/stories/play';
import { optionIn } from 'ui/stories/questions';
import { Panel, panelAt, panelFits, stepAt, viewDrawn, type PanelArgs } from '../../../.storybook/stepWhole';

/**
 * The panel beside a run on one step, in each place a step stands: its title, its plate, the view of the chip pressed right under it, then
 * its figures, its gate and what comes next. At 400 px it is docked beside the page; at 304 px it is the sheet over a phone's window.
 */
const meta: Meta<PanelArgs> = {
  title: 'Run/StepInspector',
  parameters: { at: panelAt('design') },
  args: { place: 'closeout', width: 400, height: 1500, viewer: 'owner' },
  render: (args) => <Panel {...args} />,
  play: async ({ canvasElement }) => panelFits(canvasElement),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A step signed off: a chip pressed draws its view here, the address left as it was, and its session is a page of its own. */
export const WithACloseout: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const panel = canvasElement.querySelector('[data-step-panel="design"]')!;
    const at = standing(panel);
    await expect(viewDrawn(canvasElement)).toBe('out:root');
    await userEvent.click(canvas.getByRole('radio', { name: /changes/ }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('out:field:changes'));
    await userEvent.click(canvas.getByRole('button', { name: 'Instructions' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('told'));
    await userEvent.click(canvas.getByRole('radio', { name: 'spec' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('out:root'));
    await expect(standing(panel), 'no press wrote the address').toBe(at);
    await expect(canvas.getByRole('link', { name: 'Open the session' })).toHaveAttribute('href', `${stepAt('design')}/session`);
    await settled(canvasElement);
    await panelFits(canvasElement);
  },
};

/** The same over a phone's window. */
export const WithACloseoutNarrow: Story = { args: { width: 304, height: 1600 } };

/** What is cut for want of room has one control, which opens the step's page on the chip that holds it, at the try shown. */
export const CutText: Story = {
  parameters: { at: panelAt('design', '&try=design:1') },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const panel = canvasElement.querySelector('[data-step-panel="design"]')!;
    await userEvent.click(canvas.getByRole('button', { name: 'All of it, Spec' }));
    await waitFor(() =>
      expect(decodeURIComponent(standing(panel) ?? '')).toBe(`${stepAt('design')}?try=design:1&chip=out:root#field:spec`),
    );
    await settled(canvasElement);
  },
};

/** A step at work: nothing handed out yet, its state said once, in the bar's tag, and the way to its session once. */
export const Running: Story = {
  args: { place: 'running', height: 1000 },
  parameters: { at: panelAt('implement') },
  play: async ({ canvas, canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('state');
    await expect(canvas.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    await expect(canvas.getAllByRole('link', { name: 'Open the session' })).toHaveLength(1);
    await expect(canvas.getAllByText(canvasElement.querySelector('[data-step-tag]')!.textContent)).toHaveLength(1);
    await panelFits(canvasElement);
  },
};

/** A step at its gate: what it asks and the panel's one press under the figures. */
export const AtItsGate: Story = {
  args: { place: 'gate', height: 2000 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-gate-press]'), 'one press in the panel').toHaveLength(1);
    await panelFits(canvasElement);
  },
};

/** The same over a phone's window. */
export const AtItsGateNarrow: Story = { ...AtItsGate, args: { place: 'gate', width: 304, height: 2300 } };

/** Its question answered in the view, which the gate's own row brings up, then sent by the panel's press: the bar's word says so. */
export const AnsweredAtItsGate: Story = {
  args: { place: 'gate', height: 800 },
  tags: ['network'],
  parameters: { msw: { handlers: gateHandlers() } },
  beforeEach: forgetSent,
  play: async ({ canvasElement, userEvent }) => {
    const body = canvasElement.querySelector('[data-bar-body]')!;
    const press = canvasElement.querySelector<HTMLButtonElement>('[data-gate-press]')!;
    await userEvent.click(within(canvasElement.querySelector('[data-step-aside]')!).getByRole('button', { name: /Questions/ }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('out:field:open'));
    const line = canvasElement.querySelector('[data-view-line]')!;
    await expect(line.getBoundingClientRect().top, "the view's line is in the panel's upper half").toBeLessThan(
      body.getBoundingClientRect().top + body.clientHeight / 2,
    );
    await userEvent.click(optionIn(canvasElement, 'Everything'));
    await userEvent.click(press);
    await waitFor(() => expect(gateSent.approve).toMatchObject({ answers: [{ question: KEEP.title, chose: ['Everything'] }] }));
    await waitFor(() => expect(canvasElement.querySelector('[data-step-tag]'), 'nobody waits on you any more').toHaveTextContent('sent'));
    await expect(canvasElement.querySelectorAll('[data-option]').length, 'what was asked is still read').toBeGreaterThan(0);
    await expect(
      [...canvasElement.querySelectorAll('[data-step-main] :is(input, textarea, [data-add-words])')],
      'and nothing of it is left to answer',
    ).toEqual([]);
    await settled(canvasElement);
    await panelFits(canvasElement);
  },
};

/** A node with no agent, a command that failed: the message it is served with is its title, and no session is offered. */
export const NoAgent: Story = {
  args: { place: 'command', height: 900 },
  parameters: { at: panelAt('land') },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { name: 'Exit 1: the branch does not hold its base' })).toBeVisible();
    await expect(canvas.queryByRole('link', { name: 'Open the session' })).toBeNull();
    await panelFits(canvasElement);
  },
};

/** A condition over a phone's window: the route it took and what that started, on its one chip, and no session. */
export const RouteNarrow: Story = {
  args: { place: 'routed', width: 304, height: 1100 },
  parameters: { at: panelAt('choose') },
  play: async ({ canvas, canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:+route');
    await expect(canvas.queryByRole('link', { name: 'Open the session' })).toBeNull();
    await panelFits(canvasElement);
  },
};

/** A wait over a phone's window: each condition it stands on, on its one chip. */
export const WaitNarrow: Story = {
  args: { place: 'waited', width: 304, height: 1300 },
  parameters: { at: panelAt('land') },
  play: async ({ canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:+conditions');
    await expect(canvasElement.querySelectorAll('[data-condition-row]')).toHaveLength(4);
    await panelFits(canvasElement);
  },
};
