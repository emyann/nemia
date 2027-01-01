import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { cleanDraft, GATE_PREVIEW, GOOD_VIEW, shownAs } from '../../../.storybook/fixtures/views';
import { ViewWithPreview } from './ViewWithPreview';

/** The room a view has. */
type Args = { width: number };

/** A view's box and its drawing, as both forms lay them out: a story a width. */
const meta: Meta<Args> = {
  title: 'Factory/ViewWithPreview',
  args: { width: 960 },
  render: ({ width }) => (
    <div data-width={width} className="@container/form" style={{ maxWidth: width }}>
      <ViewWithPreview
        label="Gate view"
        hint="Saved as draft.gate-view.json"
        viewKey="gateView"
        value={GOOD_VIEW}
        onChange={fn()}
        check={{ answer: cleanDraft('draft'), fresh: true }}
        step="draft"
        shown={shownAs(GATE_PREVIEW)}
      />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** Whether the drawing stands beside its box, and that neither is wider than its column. */
const stands =
  (beside: boolean) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const column = canvasElement.querySelector<HTMLElement>('[data-width]')!;
    const box = column.querySelector('[data-view-box]')!.getBoundingClientRect();
    const drawing = column.querySelector('[data-view-preview]')!.getBoundingClientRect();
    if (beside) await expect(drawing.left).toBeGreaterThanOrEqual(box.right);
    else await expect(drawing.top).toBeGreaterThanOrEqual(box.bottom);
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  };

/** Side by side, where there is room for both. */
export const Wide: Story = { play: stands(true) };

/** One over the other, in the builder's aside. */
export const Narrow: Story = { args: { width: 288 }, play: stands(false) };
