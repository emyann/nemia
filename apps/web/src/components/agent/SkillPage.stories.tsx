import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { librarySkillQuery, skillQuery, type LibrarySkill, type SkillDetail } from '@/lib/api/skills';
import { statsViewQuery } from '@/lib/api/stats';
import { statsSpanOf } from '@/lib/stats';
import { SkillPage } from './SkillPage';
import { skillDetail } from '../../../.storybook/fixtures/agents';
import { AsksHer } from '../../../.storybook/asksHer';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { statsSkillsWeek } from '../../../.storybook/fixtures/stats-skills';

/** The week the page reads its stats for, as of when the story file loads. */
const WEEK = statsSpanOf(Date.now(), 7);

/** A skill's page, its read seeded: its form, the switch that loads it every turn, and whom it changes. */
const meta: Meta<typeof SkillPage> = {
  title: 'Pages/Skill',
  component: SkillPage,
  args: { from: 'user', name: 'write-a-note', place: {} },
};
export default meta;

type Story = StoryObj<typeof SkillPage>;

/** The page over `detail`, a skill of the library `factories` use. */
const over = (detail: SkillDetail, factories: string[] = ['forge']) =>
  ({
    render: (args) => (
      <QueryClientProvider
        client={seeded([
          [skillQuery(args.from, args.name).queryKey, detail],
          [
            librarySkillQuery(args.from === 'builtin' ? 'builtin' : 'user', args.name).queryKey,
            {
              origin: args.from === 'builtin' ? 'builtin' : 'user',
              dir: `/store/skills/${args.name}`,
              version: detail.version,
              factories,
            } satisfies LibrarySkill,
          ],
        ])}
      >
        <Suspense>
          <SkillPage {...args} />
        </Suspense>
      </QueryClientProvider>
    ),
  }) satisfies Story;

/** Yours, named: the switch off and free to press. */
export const Named: Story = {
  ...over(skillDetail),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelector('[data-skill-stats]')).toBeNull();
    await expect(await page.findByRole('switch', { name: /Load every turn/ })).not.toBeChecked();
    await expect(page.getByRole('switch', { name: /Load every turn/ })).toBeEnabled();
  },
};

/** A factory's skill with a range: its stats come under the header, no wider than 40rem. Without a factory none are drawn. */
export const InAFactory: Story = {
  args: { from: 'factory', name: 'implement-a-change', place: { factory: 'nemia' }, range: 7 },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [
          skillQuery('factory', 'implement-a-change', { factory: 'nemia' }).queryKey,
          { ...skillDetail, skill: { ...skillDetail.skill, name: 'implement-a-change', from: 'factory' } },
        ],
        [statsViewQuery('skills', 'nemia', WEEK).queryKey, statsSkillsWeek],
      ])}
    >
      <AsksHer>
        <Suspense>
          <SkillPage {...args} />
        </Suspense>
      </AsksHer>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-skill-stats]')).not.toBeNull());
    const stats = canvasElement.querySelector('[data-skill-stats]') as HTMLElement;
    await expect(stats.getBoundingClientRect().width).toBeLessThanOrEqual(640);
    await expect(stats.compareDocumentPosition(canvasElement.querySelector('header') as Element)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  },
};

/** Used by two factories, each linked to its Skills page: no Remove while one uses it. */
export const Used: Story = {
  ...over(skillDetail, ['forge', 'mill']),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('link', { name: 'mill' })).toHaveAttribute('href', '/factories/mill/skills');
    await expect(page.queryByRole('button', { name: 'Remove…' })).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px: nothing scrolls sideways. */
export const UsedNarrow: Story = {
  ...Used,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

/** Used by no factory: Remove… asks first, naming the folder, and Keep it takes the question back. */
export const Unused: Story = {
  ...over(skillDetail, []),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Remove…' }));
    await userEvent.click(page.getByRole('button', { name: 'Keep it' }));
    await expect(page.getByRole('button', { name: 'Remove…' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-library-skill-asks]')).toBeNull();
  },
};

/** The first press asks: it names the folder that goes, and nothing is removed yet. */
export const Asking: Story = {
  ...over(skillDetail, []),
  args: { onRemoved: fn() },
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Remove…' }));
    await expect(canvasElement.querySelector('[data-library-skill-asks]')).toHaveTextContent('/store/skills/write-a-note');
    await expect(args.onRemoved).not.toHaveBeenCalled();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px: the folder wraps. */
export const AskingNarrow: Story = {
  ...Asking,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

/** A factory took it up meanwhile: the api refuses, its words stay beside the question, and the page is not left. */
export const RemoveRefused: Story = {
  ...over(skillDetail, []),
  tags: ['network'],
  args: { onRemoved: fn() },
  parameters: {
    msw: [
      http.delete('/api/skills/write-a-note', () =>
        HttpResponse.json(refusal(409, 'write-a-note is used by forge: nemia skills drop write-a-note --factory forge.'), { status: 409 }),
      ),
    ],
  },
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Remove…' }));
    await userEvent.click(page.getByRole('button', { name: 'Remove' }));
    await expect(await page.findByRole('alert')).toHaveTextContent(/used by forge/);
    await expect(args.onRemoved).not.toHaveBeenCalled();
  },
};

/** Yours, loaded every turn: the switch on. */
export const Preloaded: Story = over({ ...skillDetail, skill: { ...skillDetail.skill, preload: true } });

/** Built into Nemia: read here, said to be given by name, nothing to save. */
export const Builtin: Story = {
  args: { from: 'builtin', name: 'grill-me' },
  ...over({ ...skillDetail, skill: { ...skillDetail.skill, name: 'grill-me', from: 'builtin', usedBy: [] }, users: [] }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('heading', { name: 'grill-me' })).toBeVisible());
    await expect(canvasElement.querySelector('[data-copy-hint]')).toHaveTextContent('Built in, read-only');
    await expect(page.queryByRole('button', { name: 'Save' })).toBeNull();
    await expect(page.queryByRole('button', { name: 'Remove…' })).toBeNull();
  },
};

/** Installed from a source: its page says where it came from, the commit it is pinned to, its license, and how to update it. */
export const Installed: Story = {
  ...over({
    ...skillDetail,
    installed: {
      source: 'mattpocock/skills',
      sourceType: 'github',
      url: 'https://github.com/mattpocock/skills',
      ref: 'main',
      commit: '3f42807e90eff3946e623afa0688ee54c3b6843f',
      path: 'skills/write-a-note/SKILL.md',
      license: { name: 'MIT', file: 'LICENSE' },
      digest: 'd1',
      edited: false,
    },
  }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/^From /);
    const origin = canvasElement.querySelector('[data-skill-origin]')!;
    await expect(origin.textContent).toContain('3f42807');
    await expect(origin.textContent).toContain('MIT');
    await expect(canvasElement.querySelector('[data-skill-edited]')).toBeNull();
  },
};

/** Installed from a catalog: the page also names the catalog and its trust label, which changes nothing an update does. */
export const InstalledFromCatalog: Story = {
  ...over({
    ...skillDetail,
    installed: {
      source: 'acme/skills',
      sourceType: 'github',
      url: 'https://github.com/acme/skills',
      ref: 'main',
      commit: '0123456789abcdef0123456789abcdef01234567',
      path: 'skills/write-a-note/SKILL.md',
      license: { name: 'MIT', file: 'LICENSE' },
      digest: 'd1',
      edited: false,
      catalog: { name: 'acme-skills', trust: 'trusted' },
    },
  }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/^From /);
    const catalog = canvasElement.querySelector('[data-skill-catalog="acme-skills"]');
    await expect(catalog?.textContent).toContain('trusted');
  },
};

/** Installed and then edited in the library: the page says an update keeps the edit. */
export const InstalledEdited: Story = {
  ...over({
    ...skillDetail,
    installed: {
      source: 'acme/skills',
      sourceType: 'github',
      url: 'https://github.com/acme/skills',
      ref: 'main',
      commit: '0123456789abcdef0123456789abcdef01234567',
      path: 'skills/write-a-note/SKILL.md',
      license: { name: null, file: null },
      digest: 'd1',
      edited: true,
    },
  }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/^From /);
    await expect(canvasElement.querySelector('[data-skill-edited]')).not.toBeNull();
  },
};
