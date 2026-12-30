import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { OTHER_PACKAGES, PACKAGES } from '../../../.storybook/fixtures/catalogs';
import {
  factoryPlan,
  MILL_SOURCE,
  nameHeld,
  NOT_ALLOWED,
  notAllowedThenHeld,
  PLAN_MOVED,
  planMoved,
  planned,
  regionUnset,
  SDLC,
  sent,
  TAKEN,
  UNSET,
} from '../../../.storybook/fixtures/templates';
import { catalogTemplates } from '@/lib/catalogTemplates';
import type { FactoryMade } from '@/lib/factoryStep';
import { FactoryForm } from './FactoryForm';

/** What a story of the form draws: the template the address asks, its width, and what is told of a factory made. */
type Args = { asked?: string; width: number; onMade: (name: string, how: FactoryMade) => void };

/** Loads the ways out before the story draws, since a refusal draws them lazily (`LazyBlocked`). */
const waysOutLoaded = async () => {
  await import('../remedy/Blocked');
  return {};
};

/**
 * The form that creates a factory on a template a catalog lists, a story a state: the tiles, the plan the api previews, and where each
 * refusal is said. The plan rises once under the press that asked for it, and goes as it is dropped; under reduced motion, as the stories
 * run, each is drawn at once. Its create is answered by MSW, which keeps what it was sent.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Factory/CatalogPlan',
  args: { asked: MILL_SOURCE, width: 560, onMade: fn() },
  parameters: { msw: planned(factoryPlan()) },
  loaders: [waysOutLoaded],
  beforeEach: () => {
    sent.length = 0;
  },
  render: ({ width, ...args }) => (
    <div style={{ width }}>
      <FactoryForm templates={[SDLC]} catalogs={catalogTemplates([PACKAGES, OTHER_PACKAGES])} {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** What a play types and presses with. */
type User = { type: (e: Element, text: string) => Promise<void> };

const nameIn = (canvas: HTMLElement) => within(canvas).getByRole('textbox', { name: /^Name/ });
const pressIn = (canvas: HTMLElement, name: string) => within(canvas).queryByRole('button', { name });
const planIn = (canvas: HTMLElement) => canvas.querySelector<HTMLElement>('[data-factory-plan]');

/** The writes a make of my-app sends: its preview and its filing, with the settings `sets` where any. */
const asks = (sets?: readonly string[]) => {
  const body = { name: 'my-app', template: { name: MILL_SOURCE }, ...(sets === undefined ? {} : { sets }) };
  return {
    preview: { route: 'POST /api/factories?dryRun=All', body },
    filing: { route: 'POST /api/factories', body: { ...body, plan: 'sha256-plan' } },
  };
};

/** The plan of my-app, previewed by Enter in its name. */
const previewed = async (canvas: HTMLElement, user: User) => {
  await user.type(nameIn(canvas), 'my-app{Enter}');
  await waitFor(() => expect(planIn(canvas)).not.toBeNull());
  return planIn(canvas)!;
};

/** The refusal in the plan's place, once its words are `words`. */
const refusedFor = async (canvas: HTMLElement, words: string) => {
  await waitFor(() => expect(canvas.querySelector('[data-refused="factory"] [data-blocked-message]')?.textContent).toBe(words));
  return canvas.querySelector<HTMLElement>('[data-refused="factory"]')!;
};

/** Listed after those Nemia builds in, each with its catalog and trust label, two of one name apart; Preview waits on a name. */
export const Listed: Story = {
  play: async ({ canvasElement }) => {
    const tiles = [...canvasElement.querySelectorAll('[data-template-offer]')];
    await expect(tiles.map((tile) => tile.getAttribute('data-template-offer'))).toEqual(['sdlc', 'sdlc@nemia-packages', MILL_SOURCE]);
    await expect(tiles.map((tile) => tile.querySelector('[data-trust]')?.getAttribute('data-trust'))).toEqual([
      undefined,
      'trusted',
      'unreviewed',
    ]);
    await expect(tiles[2]).toHaveTextContent('alice-packages');
    await expect(tiles[2]).toHaveAttribute('data-selected', 'true');
    await expect(pressIn(canvasElement, 'Preview')).toBeDisabled();
    await expect(pressIn(canvasElement, 'Create factory')).toBeNull();
  },
};

/** Previewed by Enter: one dry run and no create; the plan takes the focus and holds the one press, which files its digest. */
export const Previewed: Story = {
  play: async ({ args, canvasElement, userEvent }) => {
    const plan = await previewed(canvasElement, userEvent);
    await expect(sent).toEqual([asks().preview]);
    await expect(plan.querySelector('[data-plan-template]')).toHaveTextContent(`${MILL_SOURCE}1.4.0at 1234567`);
    await expect(plan.querySelector('[data-trust="unreviewed"]')).toBeVisible();
    await expect(plan.querySelector('[data-plan-section="addons"]')).toHaveTextContent('night-shift 2.2.0');
    await expect(plan.querySelector('[data-plan-installs="runs"]')).toHaveTextContent('a command of grind/pour');
    await expect(plan.querySelector('[data-plan-installs="roles"]'), 'a kind it installs none of is not drawn').toBeNull();
    await expect(plan.querySelector('[data-person-only]')).toBeNull();
    await expect(plan.querySelector('[data-plan-template]')).toHaveFocus();
    await expect(pressIn(canvasElement, 'Preview')).toBeNull();
    await expect(plan.scrollWidth, 'nothing runs past its room').toBeLessThanOrEqual(plan.clientWidth);
    await expect(args.onMade).not.toHaveBeenCalled();
  },
};

/** The same at a phone's width: it wraps, and nothing clips. */
export const PreviewedNarrow: Story = { ...Previewed, args: { width: 312 } };

/** Picked with a name typed: previewed at once, the focus left on the tile. A plan only a person approves says so, and is filed. */
export const PersonOnly: Story = {
  args: { asked: 'sdlc' },
  parameters: { msw: planned(factoryPlan({ personOnly: true })) },
  play: async ({ args, canvasElement, userEvent }) => {
    await userEvent.type(nameIn(canvasElement), 'my-app');
    const tile = canvasElement.querySelector(`[data-template-offer="${MILL_SOURCE}"]`)!;
    await userEvent.click(tile);
    await waitFor(() => expect(planIn(canvasElement)?.querySelector('[data-person-only]')).toBeVisible());
    await expect(within(tile as HTMLElement).getByRole('radio')).toHaveFocus();
    await userEvent.click(pressIn(canvasElement, 'Create factory')!);
    await waitFor(() => expect(args.onMade).toHaveBeenCalledWith('my-app', 'template'));
    await expect(sent).toEqual([asks().preview, asks().filing]);
  },
};

/** The preview refused: said in the plan's place with its way out, which previews again with the value given and files nothing. */
export const Refused: Story = {
  parameters: { msw: planned(factoryPlan(), { dry: regionUnset }) },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(nameIn(canvasElement), 'my-app{Enter}');
    const box = await refusedFor(canvasElement, UNSET);
    await expect(box).toHaveTextContent('Not previewed');
    await waitFor(() => expect(box.parentElement).toHaveFocus());
    await expect(nameIn(canvasElement)).not.toHaveAttribute('aria-invalid');
    await expect(planIn(canvasElement)).toBeNull();
    await userEvent.type(within(box).getByRole('textbox', { name: 'region' }), 'eu');
    await expect(box).toHaveTextContent(`--template ${MILL_SOURCE} --set region=eu --dry-run`);
  },
};

/** The way out pressed: the plan stands in the refusal's place with the focus, and Create files the setting previewed. */
export const RefusedThenSet: Story = {
  parameters: Refused.parameters,
  play: async (context) => {
    const { args, canvasElement, userEvent } = context;
    await Refused.play?.(context);
    await userEvent.click(pressIn(canvasElement, 'Set region')!);
    await waitFor(() => expect(planIn(canvasElement)).not.toBeNull());
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')).toBeNull());
    await expect(canvasElement.querySelector('[data-plan-template]')).toHaveFocus();
    await expect(args.onMade).not.toHaveBeenCalled();
    await userEvent.click(pressIn(canvasElement, 'Create factory')!);
    await waitFor(() => expect(args.onMade).toHaveBeenCalledWith('my-app', 'template'));
    await expect(sent).toEqual([asks().preview, asks(['region=eu']).preview, asks(['region=eu']).filing]);
  },
};

/** The plan moved before Create: said in the plan's place, the name unmarked, and Preview offered again. */
export const PlanMoved: Story = {
  parameters: { msw: planned(factoryPlan(), { filing: planMoved }) },
  play: async ({ canvasElement, userEvent }) => {
    await previewed(canvasElement, userEvent);
    await userEvent.click(pressIn(canvasElement, 'Create factory')!);
    await expect(await refusedFor(canvasElement, PLAN_MOVED)).toHaveTextContent('Not created');
    await waitFor(() => expect(planIn(canvasElement)).toBeNull());
    await expect(nameIn(canvasElement)).not.toHaveAttribute('aria-invalid');
    await expect(pressIn(canvasElement, 'Preview')).toBeEnabled();
  },
};

/** The name taken: said under the name, which takes the focus, and not in the plan's place. */
export const NameHeld: Story = {
  parameters: { msw: planned(factoryPlan(), { filing: nameHeld }) },
  play: async ({ canvasElement, userEvent }) => {
    await previewed(canvasElement, userEvent);
    await userEvent.click(pressIn(canvasElement, 'Create factory')!);
    await waitFor(() => expect(nameIn(canvasElement)).toHaveAccessibleDescription(TAKEN));
    await expect(nameIn(canvasElement)).toHaveFocus();
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
  },
};

/** A create refused at the foot, then a catalog's template picked: the old refusal goes, and its filing's own is said under the name. */
export const RefusedThenPicked: Story = {
  args: { asked: 'sdlc' },
  parameters: { msw: planned(factoryPlan(), { filing: notAllowedThenHeld }) },
  play: async ({ canvasElement, userEvent }) => {
    const foot = () => canvasElement.querySelector('[data-factory-refused]');
    await userEvent.type(nameIn(canvasElement), 'my-app{Enter}');
    await waitFor(() => expect(foot()).toHaveTextContent(NOT_ALLOWED));
    await userEvent.click(canvasElement.querySelector(`[data-template-offer="${MILL_SOURCE}"]`)!);
    await waitFor(() => expect(planIn(canvasElement)).not.toBeNull());
    await expect(foot()).toBeNull();
    await userEvent.click(pressIn(canvasElement, 'Create factory')!);
    await waitFor(() => expect(nameIn(canvasElement)).toHaveAccessibleDescription(TAKEN));
    await expect(nameIn(canvasElement)).toHaveAttribute('aria-invalid', 'true');
    await expect(nameIn(canvasElement)).toHaveFocus();
    await expect(foot()).toBeNull();
  },
};

/** The name changed after a plan: the plan goes, at once under reduced motion, and Preview is offered again. */
export const Edited: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await previewed(canvasElement, userEvent);
    await userEvent.type(nameIn(canvasElement), '-two');
    await expect(planIn(canvasElement)).toBeNull();
    await expect(pressIn(canvasElement, 'Create factory')).toBeNull();
    await expect(pressIn(canvasElement, 'Preview')).toBeEnabled();
    await expect(sent).toEqual([asks().preview]);
  },
};
