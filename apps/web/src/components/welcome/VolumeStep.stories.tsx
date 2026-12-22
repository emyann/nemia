import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { ACME, sent, volumeStore } from '../../../.storybook/fixtures/folders';
import { VolumeStep } from './VolumeStep';
import { narrowColumn, readingColumn } from '../../../.storybook/reading';

/** What a story of the step draws: the factory the path names (none at the welcome), and where it was opened from. */
type Args = { factory?: string; from: 'welcome' | 'settings' | 'new' };

/**
 * The welcome's volume step, "Add a folder", its reads and writes answered by MSW from typed fixtures
 * (`.storybook/fixtures/folders.ts`), each story over a store of its own, one story a state.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Pages/Welcome volume',
  decorators: [readingColumn],
  args: { from: 'welcome' },
  parameters: { msw: volumeStore() },
  render: (args) => <VolumeStep {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The step in `canvas` once its reads are in, on `screen` where named. */
const loaded = async (canvas: HTMLElement, screen?: string) => {
  await waitFor(
    async () => {
      const page = canvas.querySelector<HTMLElement>('[data-volume-step]');
      await expect(page).not.toBeNull();
      if (screen !== undefined) await expect(page).toHaveAttribute('data-volume-step', screen);
    },
    { timeout: 5000 },
  );
  return canvas.querySelector<HTMLElement>('[data-volume-step]')!;
};

/** What a play presses and types with. */
type User = {
  click: (e: Element) => Promise<void>;
  type: (e: Element, text: string) => Promise<void>;
  keyboard: (text: string) => Promise<void>;
};

/** The way `way` pressed in `page`. */
const choose = async (page: HTMLElement, way: string, user: User) =>
  user.click(page.querySelector<HTMLElement>(`[data-volume-way="${way}"]`)!);

/** The folder `path` typed in the folder way's field and used. */
const useFolder = async (page: HTMLElement, path: string, user: User) => {
  await choose(page, 'folder', user);
  await user.type(within(page).getByRole('combobox', { name: /Folder/ }), path);
  await user.keyboard('{Escape}');
  await user.click(within(page).getByRole('button', { name: 'Use this folder' }));
};

/** The welcome, a factory with no volume: the three tiles, no panel, and the skip. */
export const Choose: Story = {
  parameters: { msw: volumeStore() },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement, 'choose');
    await expect(page.querySelectorAll('[data-volume-way]')).toHaveLength(3);
    await expect(page.querySelector('[data-volume-panel]')).toBeNull();
    await expect(within(page).getByRole('link', { name: 'Skip' })).toHaveAttribute('href', '/');
  },
};

/** A folder on this machine: typing the folder's path, the api's folders under it are offered; Escape closes the list. */
export const FolderNamed: Story = {
  parameters: { msw: volumeStore() },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement, 'choose');
    await choose(page, 'folder', userEvent);
    await userEvent.type(within(page).getByRole('combobox', { name: /Folder/ }), '/home/you/code/');
    await waitFor(
      async () => {
        const listbox = within(document.body).getByRole('listbox');
        await expect(
          within(listbox)
            .getAllByRole('option')
            .map((o) => o.textContent),
        ).toEqual(['acme', 'nemia', 'notes']);
      },
      { timeout: 5000 },
    );
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * A folder that is no repository: git init is offered, a no is held and adds nothing, and a yes makes it one, added writable and
 * untrusted, its trust asked.
 */
export const MadeARepository: Story = {
  parameters: { msw: volumeStore() },
  play: async ({ canvasElement, userEvent }) => {
    const before = sent.length;
    const page = await loaded(canvasElement, 'choose');
    await useFolder(page, '/home/you/code/notes', userEvent);
    await loaded(canvasElement, 'init');
    await expect(page.querySelector('[data-init-offer="offered"]')).not.toBeNull();
    await userEvent.click(within(page).getByRole('button', { name: 'No' }));
    await loaded(canvasElement, 'declined');
    await expect(page.querySelector('[data-init-declined]')).not.toBeNull();
    await expect(sent.slice(before)).toEqual([]);
    await userEvent.click(within(page).getByRole('button', { name: 'Make repository' }));
    await loaded(canvasElement, 'trust');
    await expect(sent.slice(before).map((s) => s.route)).toEqual([
      'POST /api/folders/repository',
      `PUT /api/namespaces/${ACME}/volumes/notes`,
    ]);
    await expect(sent[sent.length - 1]?.body).toEqual({ spec: { path: '/home/you/code/notes', readOnly: false }, noTrust: true });
  },
};

/** A repository by its address: this factory's missing need first, with its fix, then the address and Clone. */
export const Address: Story = {
  parameters: { msw: volumeStore() },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement, 'choose');
    await choose(page, 'address', userEvent);
    await waitFor(() => expect(page.querySelector('[data-address-need="gh-sign-in"]')).not.toBeNull(), { timeout: 5000 });
    await expect(within(page).getByRole('button', { name: 'Clone' })).toBeDisabled();
  },
};

/** At the welcome, a factory given its trusted writable volume at a terminal: the step is done, with Next to the first run. */
export const HeldAtTheWelcome: Story = {
  parameters: { msw: volumeStore({ held: true }) },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement, 'done');
    await waitFor(() => expect(within(page).getByRole('link', { name: 'Next: first run' })).toBeVisible());
  },
};

/** The volume just added in `page` trusted, which puts the work in place, then another one asked for. */
const trustThenAnother = async (canvas: HTMLElement, page: HTMLElement, user: User) => {
  await loaded(canvas, 'trust');
  await user.click(within(page).getByRole('button', { name: 'Trust' }));
  await loaded(canvas, 'done');
  await expect(sent[sent.length - 1]?.route).toBe(`POST /api/factories/${ACME}/trust`);
  await user.click(within(page).getByRole('button', { name: 'Add another' }));
  await loaded(canvas, 'choose');
};

/**
 * Opened again from Settings, the factory holding its work: a way's panel offers read-only first. Then a new repository made, which is
 * writable whatever is offered, and an address cloned writable, each trusted in turn, and the folder's panel again, set back to read-only.
 */
export const AgainFromSettings: Story = {
  args: { factory: ACME, from: 'settings' },
  parameters: { msw: volumeStore({ held: true }) },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement, 'choose');
    const before = sent.length;
    await choose(page, 'folder', userEvent);
    await expect(page.querySelector('[data-volume-mode="ro"]')).toHaveAttribute('data-selected', 'true');
    await choose(page, 'new', userEvent);
    await userEvent.type(within(page).getByRole('textbox', { name: /Name/ }), 'my-app');
    await userEvent.click(within(page).getByRole('button', { name: 'Make' }));
    await loaded(canvasElement, 'trust');
    await expect(sent.slice(before).map((s) => s.route)).toEqual(['POST /api/repositories', `PUT /api/namespaces/${ACME}/volumes/my-app`]);
    await expect(sent[sent.length - 1]?.body).toMatchObject({ spec: { readOnly: false }, noTrust: true });
    await trustThenAnother(canvasElement, page, userEvent);
    await choose(page, 'address', userEvent);
    await expect(page.querySelector('[data-volume-mode="ro"]')).toHaveAttribute('data-selected', 'true');
    await userEvent.click(page.querySelector('[data-volume-mode="rw"]')!);
    await userEvent.type(within(page).getByRole('textbox', { name: /Address/ }), 'git@github.com:you/acme.git');
    await userEvent.click(within(page).getByRole('button', { name: 'Clone' }));
    await loaded(canvasElement, 'trust');
    await expect(sent[sent.length - 1]?.body).toEqual({ spec: { path: 'git@github.com:you/acme.git', readOnly: false }, noTrust: true });
    await trustThenAnother(canvasElement, page, userEvent);
    await choose(page, 'folder', userEvent);
    await userEvent.click(page.querySelector('[data-volume-mode="ro"]')!);
    await expect(within(page).getByRole('link', { name: 'Back' })).toBeEnabled();
  },
};

/** The factory just made: the second step of making it, said over the heading, and Skip leading to the factory. */
export const SecondStep: Story = {
  args: { factory: ACME, from: 'new' },
  parameters: { msw: volumeStore() },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement, 'choose');
    await expect(within(page).getByText('Step 2 of 2')).toBeVisible();
    await expect(within(page).getByRole('link', { name: 'Skip' })).toHaveAttribute('href', `/factories/${ACME}/runs`);
    await expect(within(page).queryByRole('link', { name: 'Back' })).toBeNull();
    await expect(within(page).queryByRole('link', { name: 'Done' })).toBeNull();
  },
};

/**
 * The factory just made, on a machine whose harness keeps no trust: the folder added is the work in place at once, and Done leads to
 * the factory, beside Skip.
 */
export const SecondStepDone: Story = {
  args: { factory: ACME, from: 'new' },
  parameters: { msw: volumeStore({ keepsTrust: false }) },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement, 'choose');
    await useFolder(page, '/home/you/code/acme', userEvent);
    await loaded(canvasElement, 'done');
    await expect(within(page).getByRole('link', { name: 'Done' })).toHaveAttribute('href', `/factories/${ACME}/runs`);
    await expect(within(page).getByRole('link', { name: 'Skip' })).toBeEnabled();
  },
};

/** The factory just made, its folder's trust left for later: Trust is the one filled action, and Done, outlined, leads to the factory. */
export const SecondStepWaiting: Story = {
  args: { factory: ACME, from: 'new' },
  parameters: { msw: volumeStore() },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement, 'choose');
    await useFolder(page, '/home/you/code/acme', userEvent);
    await loaded(canvasElement, 'trust');
    await userEvent.click(within(page).getByRole('button', { name: 'Not now' }));
    await loaded(canvasElement, 'waiting');
    await expect(page.querySelector('[data-volume-waiting]')).not.toBeNull();
    await expect(within(page).getByRole('button', { name: 'Trust' })).toBeEnabled();
    await expect(within(page).getByRole('link', { name: 'Done' })).toHaveAttribute('href', `/factories/${ACME}/runs`);
  },
};

/** The step at a phone's width, under its longest head: it stacks, nothing clips or scrolls sideways. */
export const SecondStepNarrow: Story = { ...SecondStep, decorators: [narrowColumn] };
