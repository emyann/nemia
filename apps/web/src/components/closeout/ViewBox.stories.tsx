import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { GOOD_VIEW, refusedView, WRONG_VIEW } from '../../../.storybook/fixtures/views';
import type { DraftCheck } from '@/lib/viewCheck';
import { ViewBox } from './ViewBox';

/** What a box is drawn from: its text, the last check, what else names its file, and the room it has. */
type Args = { value: string; check: DraftCheck | null; shared?: readonly string[]; width: number };

/** The box over a text of its own, in a column `width` wide. */
function Boxed({ value, check, shared, width }: Args) {
  const [text, setText] = useState(value);
  return (
    <div data-width={width} style={{ maxWidth: width }}>
      <ViewBox
        label="View"
        hint="Saved as draft.view.json"
        viewKey="view"
        value={text}
        onChange={setText}
        check={check}
        step="draft"
        shared={shared}
      />
    </div>
  );
}

/** The box a view is written in, a story a state of its check. */
const meta: Meta<Args> = {
  title: 'Factory/ViewBox',
  args: { value: WRONG_VIEW, check: { answer: refusedView('view', 'draft'), fresh: true }, width: 640 },
  render: (args) => <Boxed {...args} />,
};
export default meta;

type Story = StoryObj<Args>;

/** What the box says: its status word and how many refusals it draws, all of it inside its column. */
const says =
  (word: string, refusals: number) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
    await expect(within(box).getByRole('status')).toHaveTextContent(new RegExp(`^${word}$`));
    await expect(within(box).queryAllByRole('listitem')).toHaveLength(refusals);
    await expect(within(box).getByText('Saved as draft.view.json')).toBeVisible();
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  };

/** Empty: the file it would be saved as, and nothing said, whatever the check answered. */
export const Empty: Story = {
  args: { value: '', check: { answer: { kind: 'clean', outputs: {} }, fresh: true } },
  play: async (context) => {
    await says('', 0)(context);
    await userEvent.click(within(context.canvasElement).getByRole('textbox', { name: 'View' }));
    await userEvent.keyboard('x');
    await expect(within(context.canvasElement).getByRole('status')).toHaveTextContent('Valid');
    await userEvent.keyboard('{Backspace}');
    await userEvent.tab();
  },
};

/** Refused: how many problems, and each in the api's words under the box. */
export const Refused: Story = { play: says('2 problems', 2) };

/** Refused in a narrow column: the file, the box and the words wrap inside it. */
export const RefusedNarrow: Story = { args: { width: 360 }, play: says('2 problems', 2) };

/** Checking: a newer text is out, and the last answer's refusals stay drawn. */
export const Checking: Story = { args: { check: { answer: refusedView('view', 'draft'), fresh: false } }, play: says('Checking', 2) };

/** Valid: the api would write the draft; and another step names the same file, which an edit changes too. */
export const ValidShared: Story = {
  args: { value: GOOD_VIEW, check: { answer: { kind: 'clean', outputs: {} }, fresh: true }, shared: ['review', 'ship'] },
  play: says('Valid', 0),
};

/** Not checked: the draft is refused for something else first, which is said. */
export const NotChecked: Story = {
  args: {
    value: GOOD_VIEW,
    check: {
      answer: { kind: 'refused', message: 'The step `ship` waits on `shop`, which is no step here. Correct the name.', causes: [] },
      fresh: true,
    },
  },
  play: says('Not checked', 1),
};
