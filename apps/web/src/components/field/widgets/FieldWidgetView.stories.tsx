import type { Meta, StoryObj } from '@storybook/react-vite';
import { FieldWidgetView } from './FieldWidgetView';

/** A declared field of a step's output, drawn by its widget: here the parts a step cut its work into. */
const meta: Meta<typeof FieldWidgetView> = {
  title: 'Run/FieldWidgetView',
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

const card = (name: string, body: string | null, labels: string[] = [], resourceVersion: string | null = null) => ({
  kind: 'Card',
  action: resourceVersion === null ? 'create' : 'patch',
  name,
  resourceVersion,
  body,
  labels,
});

const CARDS = [
  card('cache-the-views', 'board: Cache the views a person opens most.\n\nWhy: the page is slow.', ['area=board', 'work=feature']),
  card('a-card-whose-name-is-long-enough-to-need-cutting-short', null, ['sdlc/stage=backlog', 'ready-'], '41'),
];

/** Changes for an applying node to carry out, each a card to file, wide: each one's action, name, the first line of its body and its label edits. */
export const Cards: StoryObj<typeof meta> = {
  args: { name: 'changes', widget: 'changes', given: true, value: CARDS },
};

/** The same changes in a narrow column (360 px): names and titles cut short with the whole text on hover, the labels wrapping. */
export const CardsNarrow: StoryObj<typeof meta> = {
  args: { name: 'changes', widget: 'changes', given: true, value: CARDS },
  render: (args) => (
    <div style={{ width: 360 }}>
      <FieldWidgetView {...args} />
    </div>
  ),
};

/** A list the step has not given yet. */
export const NotGiven: StoryObj<typeof meta> = {
  args: { name: 'parts', widget: 'parts', given: false, value: null },
};
