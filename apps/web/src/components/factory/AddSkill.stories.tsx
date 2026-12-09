import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { AddSkillForm } from './AddSkill';
import type { SkillInstallPlan } from 'objects';
import type { LibrarySkillChoice } from '../../lib/api/skills';
import type { CatalogOption, PlanState } from './AddFromSource';

/** The skills of the library the box offers: one of yours, with its words, and one of Nemia's own. */
const SKILLS = [
  { name: 'shell-tips', description: 'Shell habits that keep a session out of trouble', origin: 'user', error: null, found: null },
  { name: 'grilling', description: 'Interview a person until an idea is settled', origin: 'builtin', error: null, found: null },
  { name: 'write-a-decision', description: null, origin: 'user', error: null, found: null },
] satisfies LibrarySkillChoice[];

/**
 * The Add box's form, one story a state: nothing chosen yet, a choice made and pressed, a narrow column, a wide one, nothing to offer,
 * and a refusal of the api.
 */
const meta: Meta<typeof AddSkillForm> = {
  title: 'Factory/AddSkill',
  component: AddSkillForm,
  args: { skills: SKILLS, onAdd: fn(), onCancel: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddSkillForm>;

/** Nothing is chosen: no tile of either group is checked, and Add waits. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const tiles = [...canvasElement.querySelectorAll('[data-add-skill-choice], [data-add-skill-gets]')];
    await expect(tiles.length).toBe(SKILLS.length + 2);
    for (const radio of page.getAllByRole('radio', { name: /shell-tips|grilling|write-a-decision|Every run|Only where named/ }))
      await expect(radio).not.toBeChecked();
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
  },
};

/** A skill and Every run chosen, Add pressed: the caller is told the skill's name and who gets it. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: /shell-tips/ }));
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
    await userEvent.click(page.getByRole('radio', { name: /Every run/ }));
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith({ from: 'library', name: 'shell-tips', gets: 'every-run' });
  },
};

/** A narrow column (360 px): the tiles stack and nothing scrolls sideways. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(within(canvasElement).getByRole('button', { name: 'Cancel' })).toBeVisible();
  },
};

/** A wide window: the form keeps its own width. */
export const Wide: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-skill]')).not.toBeNull();
  },
};

/** Every skill of the library is in the list already: the box says so and how to install another. */
export const Nothing: Story = {
  args: { skills: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-skill-none]')).not.toBeNull();
    await expect(canvasElement.querySelectorAll('[data-add-skill-choice]').length).toBe(0);
  },
};

/** The api refused the add: its words are shown under the buttons. */
export const Refused: Story = {
  args: { error: new Error('shell-tips is held by the factory already.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('shell-tips is held by the factory already.')).toBeVisible();
  },
};

/** A catalog with two skills the box can offer, one your library has from there, and a plugin. */
const CATALOGS = [
  {
    name: 'team-skills',
    trust: 'trusted',
    url: 'https://github.com/acme/team-skills',
    items: [
      { name: 'tidy', kind: 'skill', installed: false, description: 'Tidies a folder.' },
      { name: 'lint-notes', kind: 'skill', installed: false, description: 'Notes on reading lint output.' },
      { name: 'shell-tips', kind: 'skill', installed: true, description: 'Shell habits' },
      { name: 'ops-pack', kind: 'plugin', installed: false, description: 'Several parts' },
    ],
  },
  {
    name: 'plugins-only',
    trust: 'unreviewed',
    url: 'https://github.com/acme/plugins',
    items: [{ name: 'ops-pack', kind: 'plugin', installed: false, description: null }],
  },
] satisfies CatalogOption[];

/** What the look at a catalog's skill found: where it is from, the commit it would pin, its license and the catalog's label. */
const PLAN = {
  name: 'tidy',
  description: 'Tidies a folder.',
  installed: {
    source: 'acme/team-skills',
    sourceType: 'github',
    url: 'https://github.com/acme/team-skills',
    ref: 'main',
    commit: '0123456789abcdef0123456789abcdef01234567',
    path: 'skills/tidy/SKILL.md',
    license: { name: 'MIT', file: 'LICENSE' },
    digest: 'abc',
    edited: false,
    catalog: { name: 'team-skills', trust: 'trusted' },
  },
} satisfies SkillInstallPlan;

/** Opens the catalog source and chooses the catalog and its first skill. */
const chooseCatalogSkill = async (canvasElement: HTMLElement) => {
  const page = within(canvasElement);
  await userEvent.click(page.getByRole('radio', { name: 'A catalog' }));
  await userEvent.click(page.getByRole('button', { name: /Catalog/ }));
  await userEvent.click(await within(document.body).findByRole('option', { name: 'team-skills' }));
  await userEvent.click(await page.findByRole('radio', { name: /tidy/ }));
};

const looked = { kind: 'read', plan: PLAN } satisfies PlanState;

/** A catalog's skill chosen and looked up: its source, commit, license and trust label show, and Add waits for who gets it. */
export const FromCatalog: Story = {
  args: { catalogs: CATALOGS, plan: looked, library: ['shell-tips'] },
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await chooseCatalogSkill(canvasElement);
    await expect(canvasElement.querySelector('[data-add-skill-plan]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-add-skill-commit]')).toHaveTextContent('0123456');
    await expect(canvasElement.querySelector('[data-trust="trusted"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-add-skill-item="shell-tips"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
    await userEvent.click(page.getByRole('radio', { name: /Only where named/ }));
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith({
      from: 'source',
      source: { source: 'https://github.com/acme/team-skills', skill: 'tidy', commit: PLAN.installed.commit },
      gets: 'named',
    });
  },
};

/** The same at 360 px: the facts stack under their names and nothing scrolls sideways. */
export const FromCatalogNarrow: Story = {
  ...FromCatalog,
  args: { catalogs: CATALOGS, plan: looked, library: ['shell-tips'], onAdd: fn() },
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await chooseCatalogSkill(canvasElement);
    await expect(canvasElement.querySelector('[data-add-skill-plan]')).not.toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same in a wide window: the form keeps its own width. */
export const FromCatalogWide: Story = {
  ...FromCatalogNarrow,
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
};

/** A source with no license says so, and an item in no catalog of yours says that. */
export const FromUrlFound: Story = {
  args: {
    plan: {
      kind: 'read',
      plan: { ...PLAN, installed: { ...PLAN.installed, license: { name: null, file: null }, catalog: undefined } },
    },
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: 'A URL' }));
    await userEvent.type(page.getByRole('textbox', { name: /Source/ }), 'acme/team-skills');
    await userEvent.click(page.getByRole('button', { name: 'Look it up' }));
    await expect(page.getByText(/No license found/)).toBeVisible();
    await expect(page.getByText('In no catalog of yours')).toBeVisible();
  },
};

/** A URL whose look was refused: the api's words show under the fields and Add stays held. */
export const FromUrlRefused: Story = {
  args: { plan: { kind: 'refused', error: new Error('Nothing could be fetched from /nowhere: check the path and try again.') } },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: 'A URL' }));
    await userEvent.type(page.getByRole('textbox', { name: /Source/ }), '/nowhere');
    await userEvent.click(page.getByRole('button', { name: 'Look it up' }));
    await expect(page.getByText(/Nothing could be fetched/)).toBeVisible();
    await expect(canvasElement.querySelector('[data-add-skill-several]')).not.toBeNull();
    await userEvent.click(page.getByRole('radio', { name: /Only where named/ }));
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
  },
};

/** A catalog that holds plugins alone: the box says its plugins are installed on its page. */
export const CatalogNothing: Story = {
  args: { catalogs: CATALOGS },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: 'A catalog' }));
    await userEvent.click(page.getByRole('button', { name: /Catalog/ }));
    await userEvent.click(await within(document.body).findByRole('option', { name: 'plugins-only' }));
    await expect(canvasElement.querySelector('[data-add-skill-catalog-none]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
  },
};
