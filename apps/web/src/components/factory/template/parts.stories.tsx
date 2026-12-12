import { expect, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { column } from '../../../../.storybook/appliedTab';
import { NodeLink, Section, ViewHead } from './parts';

/** What the inspector's views open with. */
function Parts({ width }: { width: number }) {
  return column(
    width,
    <div className="flex flex-col gap-4">
      <ViewHead factory="nemia" label="Workflow" trail={[{ node: 'template', name: 'mill' }]} title="cast">
        Pours an order into its mould and packs it.
      </ViewHead>
      <Section title="Steps" data-section="steps">
        <NodeLink factory="nemia" node="agents">
          the agents
        </NodeLink>
      </Section>
    </div>,
  );
}

/** The head of a view (its label, the nodes above it as links, its title) and a section, which every view of the inspector is made of. */
const meta: Meta<typeof Parts> = {
  title: 'Factory/TemplateParts',
  component: Parts,
  args: { width: 360 },
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** At 360 pixels: the trail wraps, the title wraps anywhere. */
export const Narrow: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'cast' })).not.toBeNull();
    await expect(canvasElement.querySelector('[data-node-link="template"]')).not.toBeNull();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};

/** The same in a wide column. */
export const Wide: Story = { args: { width: 900 } };
