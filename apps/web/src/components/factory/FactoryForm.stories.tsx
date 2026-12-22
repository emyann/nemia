import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import type { Template } from 'objects';
import {
  BAD_NAME,
  BAD_SETTING,
  BROKEN,
  createRefused,
  MISNAMED,
  NOT_ALLOWED,
  SDLC,
  sent,
  TAKEN,
  templateRefused,
  templatesServed,
  writesRefused,
} from '../../../.storybook/fixtures/templates';
import type { FactoryMade } from '@/lib/factoryStep';
import { FactoryForm } from './FactoryForm';

/** What a story of the form draws: the templates offered, the one the address asks, its width, and what is told of a factory made. */
type Args = { templates: readonly Template[]; asked?: string; width: number; onMade: (name: string, how: FactoryMade) => void };

/** A second template that asks one parameter of its own, the first one sdlc's too. */
const MILL: Template = {
  ...SDLC,
  metadata: { ...SDLC.metadata, name: 'mill' },
  spec: {
    ...SDLC.spec,
    version: '2.0.0',
    description: 'Grinds a backlog into small changes.',
    parameters: { frontDoorLabel: { type: 'string', description: 'The label key that sends a card in.', default: 'mill', ask: true } },
  },
  status: { ...SDLC.status, workflows: ['grind'], agents: ['miller'] },
};

/** sdlc with a description of a real one's length: more than its tile shows. */
const WORDY: Template = {
  ...SDLC,
  spec: { ...SDLC.spec, description: Array.from({ length: 6 }, () => SDLC.spec.description).join(' ') },
};

/**
 * The form that creates a factory, a story a state: what it starts on, what it sends, and where each refusal is said. Its create is
 * answered by MSW (`.storybook/fixtures/templates.ts`), which keeps what it was sent.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Factory/FactoryForm',
  args: { templates: [SDLC], width: 560, onMade: fn() },
  parameters: { msw: templatesServed },
  render: ({ width, ...args }) => (
    <div style={{ width }}>
      <FactoryForm {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** What a play types and presses with. */
type User = { type: (e: Element, text: string) => Promise<void> };

/** The form's name field in `canvas`. */
const nameIn = (canvas: HTMLElement) => within(canvas).getByRole('textbox', { name: /^Name/ });

/** The form's Create in `canvas`. */
const createIn = (canvas: HTMLElement) => within(canvas).getByRole('button', { name: 'Create factory' });

/** The tile of the template `name` in `canvas`. */
const tile = (canvas: HTMLElement, name: string) => canvas.querySelector<HTMLElement>(`[data-template-offer="${name}"]`)!;

/** The form sent with the name `my-app`, by Enter in its field. */
const sendIt = async (canvas: HTMLElement, user: User) => {
  sent.length = 0;
  await user.type(nameIn(canvas), 'my-app{Enter}');
};

/** At rest: sdlc chosen and what it gives, the parameter it asks open, the rest folded, and Create waiting on a name. */
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await expect(tile(canvasElement, 'sdlc')).toHaveAttribute('data-selected', 'true');
    await expect(form.getByText(SDLC.status.workflows.join(', '))).toBeVisible();
    await expect(form.getByText(SDLC.status.agents.join(', '))).toBeVisible();
    await expect(form.getByRole('textbox', { name: 'frontDoorLabel' })).toHaveValue('');
    await expect(form.getByRole('button', { name: 'More parameters' })).toHaveAttribute('aria-expanded', 'false');
    await expect(createIn(canvasElement)).toBeDisabled();
  },
};

/** No template picked: the template's fields go, and the name alone is sent. */
export const NoTemplate: Story = {
  play: async ({ args, canvasElement, userEvent }) => {
    await userEvent.click(canvasElement.querySelector('[data-template-none]')!);
    await expect(canvasElement.querySelector('[data-template-gives]')).toBeNull();
    await expect(canvasElement.querySelector('[data-template-params]')).toBeNull();
    await sendIt(canvasElement, userEvent);
    await waitFor(() => expect(args.onMade).toHaveBeenCalledWith('my-app', 'scratch'), { timeout: 5000 });
    await expect(sent).toEqual([{ route: 'POST /api/factories', body: { name: 'my-app' } }]);
  },
};

/** The address asks a template not listed first: it is chosen, and another picked after a field was filled starts at its defaults. */
export const Asked: Story = {
  args: { templates: [SDLC, MILL], asked: 'mill' },
  play: async ({ canvasElement, userEvent }) => {
    const field = () => within(canvasElement).getByRole('textbox', { name: 'frontDoorLabel' });
    await expect(tile(canvasElement, 'mill')).toHaveAttribute('data-selected', 'true');
    await userEvent.click(tile(canvasElement, 'sdlc'));
    await expect(field()).toHaveValue('');
    await userEvent.type(field(), 'route');
    await userEvent.click(tile(canvasElement, 'mill'));
    await expect(field()).toHaveValue('mill');
    await userEvent.click(tile(canvasElement, 'sdlc'));
    await expect(field()).toHaveValue('');
    await userEvent.click(tile(canvasElement, 'mill'));
    await expect(tile(canvasElement, 'mill')).toHaveAttribute('data-selected', 'true');
    await expect(within(canvasElement).getByText('miller')).toBeVisible();
  },
};

/** The address asks a template Nemia does not have: nothing is chosen, the form says so, and Create waits, a name typed or not. */
export const AskedUnknown: Story = {
  args: { asked: 'loom' },
  play: async ({ canvasElement, userEvent }) => {
    await expect(canvasElement.querySelector('[data-template-unknown]')).toHaveTextContent('loom');
    for (const radio of within(canvasElement).getAllByRole('radio')) await expect(radio).not.toBeChecked();
    await userEvent.type(nameIn(canvasElement), 'my-app');
    await expect(createIn(canvasElement)).toBeDisabled();
  },
};

/** A template Nemia cannot read: offered disabled, its problem its line, sdlc still chosen. */
export const OneBroken: Story = {
  args: { templates: [BROKEN, SDLC] },
  play: async ({ canvasElement }) => {
    await expect(within(tile(canvasElement, 'broken')).getByRole('radio')).toBeDisabled();
    await expect(within(tile(canvasElement, 'broken')).getByText(BROKEN.status.problems![0])).toBeVisible();
    await expect(tile(canvasElement, 'sdlc')).toHaveAttribute('data-selected', 'true');
  },
};

/** A long description: cut at two lines, the whole of it on hover. */
export const LongDescription: Story = {
  args: { templates: [WORDY] },
  play: async ({ canvasElement }) => {
    const line = within(canvasElement).getByTitle(WORDY.spec.description!);
    await expect(line.scrollHeight).toBeGreaterThan(line.clientHeight);
  },
};

/**
 * The name refused, first as no name the api takes, then as one already taken: each said under the name, which is marked and takes the
 * focus; editing it takes the refusal away and offers Create again.
 */
export const NameTaken: Story = {
  parameters: { msw: writesRefused },
  play: async ({ args, canvasElement, userEvent }) => {
    await userEvent.type(nameIn(canvasElement), `${MISNAMED}{Enter}`);
    await waitFor(() => expect(within(canvasElement).getByText(BAD_NAME)).toBeVisible(), { timeout: 5000 });
    await expect(nameIn(canvasElement)).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(nameIn(canvasElement));
    await userEvent.type(nameIn(canvasElement), 'my-app');
    await expect(within(canvasElement).queryByText(BAD_NAME)).toBeNull();
    await expect(nameIn(canvasElement)).not.toHaveAttribute('aria-invalid');
    await expect(createIn(canvasElement)).toBeEnabled();
    await userEvent.click(createIn(canvasElement));
    await waitFor(() => expect(within(canvasElement).getByText(TAKEN)).toBeVisible(), { timeout: 5000 });
    await expect(nameIn(canvasElement)).toHaveAttribute('aria-invalid', 'true');
    await expect(nameIn(canvasElement)).toHaveAccessibleDescription(TAKEN);
    await expect(nameIn(canvasElement)).toHaveFocus();
    await expect(canvasElement.querySelector('[data-factory-refused]')).toBeNull();
    await expect(args.onMade).not.toHaveBeenCalled();
  },
};

/** The template's setting refused: said under the template and its parameters; the name is not marked. */
export const TemplateRefused: Story = {
  parameters: { msw: templateRefused },
  play: async ({ canvasElement, userEvent }) => {
    await sendIt(canvasElement, userEvent);
    await waitFor(() => expect(canvasElement.querySelector('[data-factory-refused="template"]')).toHaveTextContent(BAD_SETTING), {
      timeout: 5000,
    });
    await expect(canvasElement.querySelector('[data-factory-refused="template"]')).toHaveAttribute('role', 'alert');
    await expect(nameIn(canvasElement)).not.toHaveAttribute('aria-invalid');
  },
};

/** The person's role may not create a factory: said beside Create, which is offered again. */
export const NotAllowed: Story = {
  parameters: { msw: createRefused },
  play: async ({ canvasElement, userEvent }) => {
    await sendIt(canvasElement, userEvent);
    await waitFor(() => expect(canvasElement.querySelector('[data-factory-refused="form"]')).toHaveTextContent(NOT_ALLOWED), {
      timeout: 5000,
    });
    await expect(createIn(canvasElement)).toBeEnabled();
  },
};

/** The name refused at a phone's width: the refusal wraps under it, and nothing is clipped. */
export const NameTakenNarrow: Story = { ...NameTaken, args: { width: 312 } };
