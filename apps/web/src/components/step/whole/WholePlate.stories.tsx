import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { settled } from '../../../../.storybook/play';
import { fits, stepAt, WholePage } from '../../../../.storybook/stepWhole';
import { WholePlate, type PlateChip } from './WholePlate';

/** What a story draws: the chips of each side, by name, the one shown, and the width of the plate. */
type Args = {
  ins: readonly string[];
  outs: readonly string[];
  shown: string | null;
  width: number;
  onShow: (chip: string) => void;
};

/** The chips called `names`, every other one with a count. */
const chips = (names: readonly string[]) =>
  names.map((name, i) => ({ key: name, name, count: i % 2 === 1 ? i * 7 : null }) satisfies PlateChip);

/** The plate of a step's page: what it takes and what it hands out, one shown at a time. */
const meta: Meta<Args> = {
  title: 'Run/StepPlate',
  args: { ins: ['brief'], outs: ['report', 'findings', 'sources'], shown: 'report', width: 784, onShow: fn() },
  render: ({ ins, outs, shown, width, onShow }) => (
    <div className="@container/page" style={{ width, maxWidth: '100%' }}>
      <WholePlate ins={chips(ins)} outs={chips(outs)} shown={shown} onShow={onShow} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A press on a chip of the other side asks for it. */
export const Pressed: Story = {
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('radio', { name: 'brief' }));
    await expect(args.onShow).toHaveBeenCalledWith('brief');
    await settled(canvasElement);
  },
};

/** More chips than a phone's column has room for: they wrap, and a long name ends in an ellipsis. */
export const ManyNarrow: Story = {
  args: {
    ins: ['brief', 'measurements'],
    outs: ['report', 'findings', 'sources', 'open-questions', 'what-the-reader-must-know-before-the-first-page', 'files'],
    width: 336,
  },
  play: async ({ canvasElement }) => {
    const plate = canvasElement.querySelector('[data-step-plate]')!;
    await expect(plate.scrollWidth).toBeLessThanOrEqual(plate.clientWidth);
  },
};

/** Nothing handed out yet: a dash in the chips' place. */
export const NothingOut: Story = { args: { outs: [], shown: null } };

/** Two things of one name, from two steps: each chip says who made it. */
export const TwoMakers: Story = {
  args: { width: 336 },
  parameters: { at: stepAt('respond') },
  render: ({ width }) => <WholePage place="twoMakers" width={width} viewer="owner" />,
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('radio', { name: /findings review/ })).toBeVisible();
    await expect(canvas.getByRole('radio', { name: /findings security/ })).toBeVisible();
    await fits(canvasElement);
  },
};
