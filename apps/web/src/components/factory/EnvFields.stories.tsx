import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import type { EnvDraft } from '@/lib/serverDraft';
import { EnvFields } from './EnvFields';

/** The fields over a draft of their own, in a box `width` wide. */
function Held({ width, draft: first }: { width: number; draft: EnvDraft }) {
  const [draft, setDraft] = useState(first);
  return (
    <div data-width={width} className="flex flex-col gap-3" style={{ maxWidth: width }}>
      <EnvFields draft={draft} onDraft={setDraft} />
    </div>
  );
}

/**
 * The variables a process is given: plain ones a line each, and those from a Secret a row each. A row opens under the press that adds it
 * and folds from the one that removes it; under reduced motion, as the stories run, each is drawn at once.
 */
const meta: Meta<typeof Held> = { title: 'Factory/EnvFields', component: Held, args: { width: 900, draft: { env: '', secrets: [] } } };
export default meta;

type Story = StoryObj<typeof meta>;

const TWO: EnvDraft = {
  env: 'LOG_LEVEL=info',
  secrets: [
    { as: 'GITHUB_TOKEN', name: 'github', key: 'token' },
    { as: 'NPM_TOKEN', name: 'npm', key: 'publish' },
  ],
};

/** No variable yet: the plain ones' field, and the press that adds a Secret's row. */
export const Empty: Story = {};

/** Two rows, the first taken off: the second keeps what it holds. */
export const Rows: Story = {
  args: { draft: TWO },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Remove GITHUB_TOKEN' }));
    await waitFor(() => expect(page.getAllByRole('textbox', { name: 'Variable' })).toHaveLength(1));
    await expect(page.getByRole('textbox', { name: 'Variable' })).toHaveValue('NPM_TOKEN');
    atRest();
  },
};

/** Two rows at a phone's width: each one's fields stack, and nothing scrolls sideways. */
export const RowsNarrow: Story = {
  args: { width: 328, draft: TWO },
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};

/** A line that is no variable: the hint says what one is, in the failure's ink. */
export const Unread: Story = { args: { draft: { env: 'not a variable', secrets: [] } } };
