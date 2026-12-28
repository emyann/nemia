import { Suspense, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { Skill } from 'objects';
import { expect, waitFor, within } from 'storybook/test';
import { librarySkillQuery, skillQuery, type LibrarySkill, type SkillDetail } from '@/lib/api/skills';
import { skillDetail } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { settled } from '../../../.storybook/play';
import { SkillPage } from './SkillPage';

const { name, dir } = skillDetail.skill;

/** A skill of yours whose instructions are longer than a screen. */
const LONG: SkillDetail = {
  ...skillDetail,
  body: Array.from({ length: 40 }, (_, line) => `${line + 1}. Read the change, then write its notes.`).join('\n'),
};

/** Why the switch was refused, in the package's words. */
const STALE = `skills/${name}/SKILL.md changed since it was read.`;

/** The same skill as the api reads it after the refusal: its file moved, so its version did. */
const NOW = {
  apiVersion: 'nemia/v1',
  kind: 'Skill',
  metadata: { name, creationTimestamp: '2026-12-01T09:00:00.000Z', resourceVersion: 'write-a-note-2' },
  spec: { title: 'Write a note', description: 'Writes the notes of a change.', body: LONG.body },
  status: {
    origin: 'user',
    heldIn: 'library',
    volume: null,
    dir,
    entry: { id: name, name, description: 'Writes the notes of a change.', tags: ['notes'] },
    error: null,
    preload: false,
    cost: skillDetail.skill.cost,
    usedBy: [...skillDetail.users],
    found: 'user',
    source: skillDetail.source,
    copyHint: null,
  },
} satisfies Skill;

/** The page's reads, seeded, of which the skill alone is read again from the api. */
const readsAgain = () => {
  const { queryKey } = skillQuery('user', name);
  const library = { origin: 'user', dir, version: LONG.version, factories: ['forge'] } satisfies LibrarySkill;
  return seeded([
    [queryKey, LONG],
    [librarySkillQuery('user', name).queryKey, library],
  ]);
};

/** The page of a skill of yours in a column `width` pixels wide, its switch refused by the api because the file changed. */
function Page({ width }: { width: number }) {
  const [client] = useState(readsAgain);
  return (
    <QueryClientProvider client={client}>
      <div className="@container/page" style={{ width, maxWidth: '100%' }}>
        <Suspense>
          <SkillPage from="user" name={name} place={{}} />
        </Suspense>
      </div>
    </QueryClientProvider>
  );
}

/** A skill's page whose switch, Load every turn, was refused. */
const meta: Meta<typeof Page> = {
  tags: ['network'],
  title: 'Pages/Skill switch',
  component: Page,
  args: { width: 960 },
  parameters: {
    msw: [
      http.put(`/api/skills/${name}`, () => HttpResponse.json(refusal(409, STALE), { status: 409 })),
      http.get(`/api/namespaces/default/skills/${name}`, () => HttpResponse.json(NOW)),
    ],
  },
};
export default meta;

type Story = StoryObj<typeof Page>;

/** Refused: the switch goes back, and why is said right under it, with the file read again, and not beside a Save nobody pressed. */
export const Refused: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click((await page.findByRole('switch', { name: 'Load every turn' })).closest('label')!);
    await waitFor(() => expect(page.getByText('Read again; showing the latest.')).toBeVisible());
    const loading = within(page.getByRole('group', { name: 'Loading' }));
    await expect(loading.getByRole('alert')).toHaveTextContent(STALE);
    await expect(loading.getByText('Read again; showing the latest.')).toBeInTheDocument();
    await expect(page.getAllByText(STALE), 'it is said once').toHaveLength(1);
    await expect(loading.getByRole('switch')).not.toBeChecked();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await settled(canvasElement);
  },
};

/** The same at 360 px: the refusal wraps. */
export const RefusedNarrow: Story = { ...Refused, args: { width: 360 } };
