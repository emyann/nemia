/**
 * What the stories of an upgrade's preview on the Template tab share: the factory a newer release is offered to, over the api's upgrade
 * endpoint, and the presses their plays make.
 */
import { expect, waitFor } from 'storybook/test';
import { shaped, type Width } from './appliedTab';
import { BUILTIN, appliedSeeded, type DryRefusal, millFactory, upgradeHandler, upgradePlan } from './fixtures/applied';

/** What a play presses with. */
type Presser = { click: (el: Element) => Promise<void> };

/**
 * The press marked `mark`, pressed once it is drawn, and what is marked `then` drawn after it, with nothing still leaving.
 * @param canvasElement The story's canvas.
 * @param userEvent What the play presses with.
 * @param mark The press's attribute.
 * @param then The attribute of what it draws.
 */
export const pressed = async (canvasElement: HTMLElement, userEvent: Presser, mark: string, then: string) => {
  await waitFor(() => expect(canvasElement.querySelector(`[${mark}]`)).not.toBeNull());
  await userEvent.click(canvasElement.querySelector(`[${mark}]`) as Element);
  await waitFor(() => expect(canvasElement.querySelector(`[${then}]`)).not.toBeNull());
  await waitFor(() => expect(canvasElement.querySelector('[data-leaving]')).toBeNull());
};

/**
 * The Preview press asked, and its plan drawn: the story's play presses it.
 * @param canvasElement The story's canvas.
 * @param userEvent What the play presses with.
 */
export const preview = (canvasElement: HTMLElement, userEvent: Presser) =>
  pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-plan');

/**
 * The names of the plan's sections, in the order drawn.
 * @param root The story's canvas.
 */
export const sections = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-plan-section]')].map((s) => s.getAttribute('data-plan-section'));

/**
 * What a story of a newer release is given: the tab of a factory behind it, over an upgrade endpoint that answers `plan`.
 * @param width The column's width in pixels.
 * @param plan What the dry run answers.
 * @param refusal The api's words refusing the filing; none files it.
 * @param dry What refuses a dry run that does not ask its add-ons moved; none for nothing.
 */
export const newer = (width: number, plan: ReturnType<typeof upgradePlan>, refusal?: string, dry?: DryRefusal) => ({
  tags: ['network'],
  parameters: { msw: { handlers: [upgradeHandler(plan, refusal, dry)] } },
  render: ({ width }: Width) => shaped(appliedSeeded(millFactory(), { builtin: BUILTIN('2.1.0') }), width),
});
