import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Label } from '@/components/ui/ds';
import type { ViewNode as Node } from '@/lib/viewParts';
import { CATALOG } from '../../../.storybook/fixtures/viewParts';
import { Unread } from '../../../.storybook/unread';
import { ViewNode } from './ViewNode';

/** A part drawn by the board's registry: the board's own component for each name the catalog holds. */
const meta: Meta<{ nodes: readonly Node[] }> = {
  title: 'Run/ViewNode',
  args: { nodes: CATALOG },
  render: ({ nodes }) => (
    <Unread>
      <div style={{ maxWidth: 720 }} className="space-y-6">
        {nodes.map((node) => (
          <section key={node.type} data-view-part={node.type} className="min-w-0 space-y-2">
            <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
              {node.type}
            </Label>
            <ViewNode node={node} />
          </section>
        ))}
      </div>
    </Unread>
  ),
};
export default meta;

/** The catalog, drawn: every part under its name, the changes as a gate judged them with each definition's diff. */
export const Catalog: StoryObj<{ nodes: readonly Node[] }> = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-view-part]').length).toBe(15);
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-change-object]').length).toBe(2);
  },
};

/** A part a newer Nemia names and this board does not have: a line saying so. */
export const Unknown: StoryObj<{ nodes: readonly Node[] }> = {
  args: { nodes: [{ type: 'Chart', props: {} } as unknown as Node] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-view-undrawn]')?.textContent).toBe('The board draws no `Chart` yet.');
  },
};
