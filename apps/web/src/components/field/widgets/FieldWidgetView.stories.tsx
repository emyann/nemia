import type { Meta, StoryObj } from '@storybook/react-vite';
import { FieldWidgetView } from './FieldWidgetView';

/** A declared field of a step's output, drawn by its widget: here the parts a step cut its work into. */
const meta: Meta<typeof FieldWidgetView> = {
  title: 'Field/FieldWidgetView',
  component: FieldWidgetView,
  render: (args) => (
    <div style={{ width: 460 }}>
      <FieldWidgetView {...args} />
    </div>
  ),
};
export default meta;

const part = (name: string, title: string, after: string[] = []) => ({ name, title, brief: `Build the ${name}.`, after });

/** Parts in the order they start, the last waiting on the first. */
export const Parts: StoryObj<typeof meta> = {
  args: {
    name: 'parts',
    widget: 'parts',
    given: true,
    value: [
      part('objects', 'objects: Serve the new shapes'),
      part('board', 'board: Draw them', ['objects']),
      part('docs', 'docs: Say how they work', ['objects', 'board']),
    ],
  },
};

/** A list the step has not given yet. */
export const NotGiven: StoryObj<typeof meta> = {
  args: { name: 'parts', widget: 'parts', given: false, value: null },
};
