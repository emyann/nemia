import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { SkillInstallPlan } from 'objects';
import { catalogsQuery } from '@/lib/api/catalogs';
import { librarySkillChoicesQuery, skillInstallPlanQuery } from '@/lib/api/skills';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { phone } from '../../../.storybook/phone';
import { AddLibrarySkill, AddLibrarySkillForm } from './AddLibrarySkill';
import type { CatalogOption, PlanState } from './SkillSource';

/** The commit each look finds. */
const COMMIT = '0123456789abcdef0123456789abcdef01234567';

/** What a look at a catalog's skill found: where it is from, the commit it would pin, its license and the catalog's trust label. */
const PLAN = {
  name: 'tidy',
  description: 'Tidies a folder.',
  installed: {
    source: 'acme/team-skills',
    sourceType: 'github',
    url: 'https://github.com/acme/team-skills',
    ref: 'main',
    commit: COMMIT,
    path: 'skills/tidy/SKILL.md',
    license: { name: 'MIT', file: 'LICENSE' },
    digest: 'abc',
    edited: false,
    catalog: { name: 'team-skills', trust: 'trusted' },
  },
} satisfies SkillInstallPlan;

/** What a look at a skills.sh link found: the repository its page names, in no catalog. */
const FROM_LINK = {
  name: 'agent-browser',
  description: 'Drives a browser from the command line.',
  installed: {
    source: 'vercel-labs/agent-browser',
    sourceType: 'github',
    url: 'https://github.com/vercel-labs/agent-browser',
    ref: 'main',
    commit: COMMIT,
    path: 'skills/agent-browser/SKILL.md',
    license: { name: 'Apache-2.0', file: 'LICENSE' },
    digest: 'def',
    edited: false,
  },
} satisfies SkillInstallPlan;

/** A look that has read. */
const read = (plan: SkillInstallPlan) => ({ kind: 'read', plan }) satisfies PlanState;

/** A catalog with two skills to offer, one your library has from there and a plugin; and one of plugins alone. */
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

/** The Library's Add, one story a state: a skills.sh link and what it names, a refusal, a catalog's skill, and nothing to add. */
const meta: Meta<typeof AddLibrarySkillForm> = {
  title: 'Store/AddLibrarySkill',
  component: AddLibrarySkillForm,
  args: {
    catalogs: CATALOGS,
    library: ['shell-tips'],
    plan: { kind: 'idle' },
    onSource: fn(),
    onAdd: fn(),
    onCancel: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddLibrarySkillForm>;

/** Types `source` and looks it up. */
const lookUp = async (canvasElement: HTMLElement, source: string) => {
  const page = within(canvasElement);
  await userEvent.type(page.getByRole('textbox', { name: /Source/ }), source);
  await userEvent.click(page.getByRole('button', { name: 'Look it up' }));
};

/** Whether Add can be pressed. */
const press = (canvasElement: HTMLElement) => within(canvasElement).getByRole('button', { name: 'Add' });

/** Nothing typed: Add and the look wait, and no factory is asked. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    await expect(press(canvasElement)).toBeDisabled();
    await expect(within(canvasElement).getByRole('button', { name: 'Look it up' })).toBeDisabled();
    await expect(within(canvasElement).queryByText(/Who gets it/)).toBeNull();
  },
};

/** The owner's skills.sh link, and what it names: Add installs that very commit, the link sent as it was typed. */
export const SkillsShLink: Story = {
  args: { plan: read(FROM_LINK) },
  play: async ({ canvasElement, args }) => {
    await expect(press(canvasElement)).toBeDisabled();
    await lookUp(canvasElement, LINK);
    await expect(args.onSource).toHaveBeenLastCalledWith({ source: LINK, skill: '' });
    await expect(canvasElement.querySelector('[data-skill-source-plan]')).toHaveTextContent('vercel-labs/agent-browser');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(press(canvasElement)).toBeEnabled();
    await userEvent.click(press(canvasElement));
    await expect(args.onAdd).toHaveBeenCalledWith({ source: LINK, skill: '', commit: COMMIT });
  },
};

/** The page the owner gave. */
const LINK = 'https://www.skills.sh/vercel-labs/agent-browser/agent-browser';

/** The same at 360 px: the facts stack under their names and nothing scrolls sideways. */
export const SkillsShLinkNarrow: Story = {
  ...SkillsShLink,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

/** The same in a wide window: the form keeps its own width. */
export const SkillsShLinkWide: Story = {
  ...SkillsShLink,
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
};

/** Opened with a link from another page: it is filled in, and nothing is looked up until the person asks. */
export const Prefilled: Story = {
  args: { link: LINK },
  play: async ({ canvasElement, args }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: /Source/ })).toHaveValue(LINK);
    await expect(args.onSource).toHaveBeenLastCalledWith(null);
    await expect(press(canvasElement)).toBeDisabled();
  },
};

/** A source with no license and in no catalog of yours says both. */
export const UrlFound: Story = {
  args: { plan: read({ ...FROM_LINK, installed: { ...FROM_LINK.installed, license: { name: null, file: null } } }) },
  play: async ({ canvasElement }) => {
    await lookUp(canvasElement, 'vercel-labs/agent-browser');
    await expect(within(canvasElement).getByText(/No license found/)).toBeVisible();
    await expect(within(canvasElement).getByText('None')).toBeVisible();
  },
};

/** The look is out: the press says so, and Add waits. */
export const LookingUp: Story = {
  args: { plan: { kind: 'reading' } },
  play: async ({ canvasElement }) => {
    await lookUp(canvasElement, 'acme/team-skills');
    await expect(within(canvasElement).getByRole('button', { name: 'Looking up…' })).toHaveAttribute('aria-disabled', 'true');
    await expect(press(canvasElement)).toBeDisabled();
  },
};

/** A source the api refuses: its words, the hint to name one skill where none was, and Add held. */
export const UrlRefused: Story = {
  args: { plan: { kind: 'refused', error: new Error('Nothing could be fetched from /nowhere: check the path and try again.') } },
  play: async ({ canvasElement }) => {
    await lookUp(canvasElement, '/nowhere');
    await expect(within(canvasElement).getByText(/Nothing could be fetched/)).toBeVisible();
    await expect(canvasElement.querySelector('[data-skill-source-several]')).not.toBeNull();
    await expect(press(canvasElement)).toBeDisabled();
  },
};

/** A skill your library holds already: the api says so where it is looked up, and Add stays held. */
export const AlreadyHeld: Story = {
  args: { plan: { kind: 'refused', error: new Error('Your library holds a skill named shell-tips already.') } },
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: /Skill/ }), 'shell-tips');
    await lookUp(canvasElement, 'acme/team-skills');
    await expect(within(canvasElement).getByText(/holds a skill named shell-tips/)).toBeVisible();
    await expect(press(canvasElement)).toBeDisabled();
  },
};

/** Opens the catalogs and picks the one named. */
const pickCatalog = async (canvasElement: HTMLElement, name: string) => {
  const page = within(canvasElement);
  await userEvent.click(page.getByRole('radio', { name: /^Catalog/ }));
  await userEvent.click(page.getByRole('button', { name: /Catalog/ }));
  await userEvent.click(await within(document.body).findByRole('option', { name }));
};

/** A catalog's skill picked: what it would pin shows with the catalog's trust label, and what your library has of it is linked. */
export const FromCatalog: Story = {
  args: { plan: read(PLAN) },
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await pickCatalog(canvasElement, 'team-skills');
    await userEvent.click(await page.findByRole('radio', { name: /tidy/ }));
    await expect(canvasElement.querySelector('[data-trust="trusted"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-skill-source-item="shell-tips"]')).toBeNull();
    await expect(page.getByRole('link', { name: 'shell-tips' })).toHaveAttribute('href', '/agents/skills/user/shell-tips');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await userEvent.click(press(canvasElement));
    await expect(args.onAdd).toHaveBeenCalledWith({ source: 'https://github.com/acme/team-skills', skill: 'tidy', commit: COMMIT });
  },
};

/** The same at 360 px: nothing scrolls sideways. */
export const FromCatalogNarrow: Story = {
  ...FromCatalog,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

/** A catalog of plugins alone has no skill to add, and says where a plugin is installed. */
export const CatalogNothing: Story = {
  play: async ({ canvasElement }) => {
    await pickCatalog(canvasElement, 'plugins-only');
    await expect(canvasElement.querySelector('[data-skill-source-catalog-none]')).not.toBeNull();
    await expect(press(canvasElement)).toBeDisabled();
  },
};

/** No catalog held: the box says where one is added. */
export const NoCatalogs: Story = {
  args: { catalogs: [] },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('radio', { name: /^Catalog/ }));
    await expect(within(canvasElement).getByRole('link', { name: 'Catalogs' })).toHaveAttribute('href', '/catalogs');
  },
};

/** The install refused after the look: the api's words are under the buttons. */
export const Refused: Story = {
  args: { plan: read(FROM_LINK), error: new Error('main moved since it was looked up: look it up again.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/main moved/)).toBeVisible();
  },
};

/** The box itself over the Library, the owner's link looked up: its plan shows before Add. */
export const Box: Story = {
  tags: ['overlay'],
  render: () => (
    <QueryClientProvider
      client={seeded([
        [librarySkillChoicesQuery().queryKey, []],
        [catalogsQuery.queryKey, []],
        [skillInstallPlanQuery({ source: LINK, skill: '' }).queryKey, FROM_LINK],
      ])}
    >
      <div className="h-[800px]" />
      <AddLibrarySkill isOpen link={LINK} onClose={() => {}} />
    </QueryClientProvider>
  ),
  play: async () => {
    const box = within(await within(document.body).findByRole('dialog', { name: 'Add a skill to your library' }));
    await userEvent.click(await box.findByRole('button', { name: 'Look it up' }));
    await waitFor(() => expect(box.getByText('Drives a browser', { exact: false })).toBeVisible());
    await expect(box.getByRole('button', { name: 'Add' })).toBeEnabled();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** The box in a phone's window: it scrolls inside itself. */
export const BoxNarrow: Story = { ...Box, beforeEach: phone };
