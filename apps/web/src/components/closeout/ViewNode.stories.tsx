import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { resolvedViewOf, type CloseoutViewSpec } from '@/lib/closeoutView';
import { CATALOG_VIEW, catalogState } from '../../../.storybook/fixtures/closeoutViews';
import { Unread } from '../../../.storybook/unread';
import { ViewNode } from './ViewNode';

/** A resolved view drawn by the board's registry: each part the catalog names by the board's own component for it. */
const meta: Meta<{ view: CloseoutViewSpec }> = { title: 'Run/ViewNode' };
export default meta;

/** The catalog, drawn: every part a view may name under its name, over a design step's closeout and a gate's changes. */
export const Catalog: StoryObj<{ view: CloseoutViewSpec }> = {
  args: { view: CATALOG_VIEW },
  render: ({ view }) => {
    const { root } = resolvedViewOf(view, catalogState());
    return (
      <Unread>
        <div style={{ maxWidth: 720 }}>{root && <ViewNode node={root} />}</div>
      </Unread>
    );
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-view-section]').length).toBe(27);
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
  },
};
