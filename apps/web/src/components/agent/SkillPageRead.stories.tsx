import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { librarySkillQuery, skillQuery, type LibrarySkill, type SkillDetail } from '@/lib/api/skills';
import { skillDetail } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { atRest } from '../../../.storybook/play';
import { SkillPage } from './SkillPage';

/** A skill built into Nemia. */
const BUILTIN: SkillDetail = {
  ...skillDetail,
  skill: { ...skillDetail.skill, name: 'grill-me', from: 'builtin', dir: '/nemia/skills/grill-me', usedBy: [] },
  users: [],
};

/** The page of `detail` in a column `width` pixels wide. */
function Read({ detail, width }: { detail: SkillDetail; width: number }) {
  const { name, dir } = detail.skill;
  const library = { origin: 'builtin', dir, version: detail.version, factories: ['forge'] } satisfies LibrarySkill;
  return (
    <QueryClientProvider
      client={seeded([
        [skillQuery('builtin', name).queryKey, detail],
        [librarySkillQuery('builtin', name).queryKey, library],
      ])}
    >
      <div className="@container/page" style={{ width, maxWidth: '100%' }}>
        <Suspense>
          <SkillPage from="builtin" name={name} place={{}} />
        </Suspense>
      </div>
    </QueryClientProvider>
  );
}

/** The page of a skill the board does not write: its SKILL.md in the reader, and nothing to save. */
const meta: Meta<typeof Read> = { title: 'Pages/Skill read', component: Read, args: { detail: BUILTIN, width: 960 } };
export default meta;

type Story = StoryObj<typeof Read>;

/** Built into Nemia: its keys and its instructions, said to be given by name. */
export const Builtin: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('heading', { name: 'grill-me' })).toBeVisible());
    await expect(canvasElement.querySelector('[data-copy-hint]')).toHaveTextContent('Built in, read-only');
    const file = within(page.getByRole('region', { name: 'SKILL.md' }));
    await expect(file.getByRole('table', { name: 'Keys' })).toHaveTextContent(/title.*Write a note.*tags.*notes/);
    await expect(file.getByRole('region', { name: 'Instructions' })).toHaveTextContent('Read the change, then write its notes.');
    await expect(page.queryByRole('textbox')).toBeNull();
    await expect(page.queryByRole('button', { name: 'Save' })).toBeNull();
    await expect(page.queryByRole('button', { name: 'Remove…' })).toBeNull();
  },
};

/** The file as written, its frontmatter with it. */
export const Source: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Source' }));
    await expect(page.getByRole('region', { name: 'Source of SKILL.md' })).toHaveTextContent(/title: Write a note/);
    atRest();
  },
};

/** At 360 px: a key stands over its value, and nothing scrolls sideways. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'SKILL.md' });
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A file that does not read: said in its place. */
export const Unreadable: Story = {
  args: { detail: { ...BUILTIN, source: null, draft: null, body: '' } },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByRole('region', { name: 'SKILL.md' })).toHaveTextContent(/could not be read/);
  },
};
