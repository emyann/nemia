import type { Meta, StoryObj } from '@storybook/react-vite';
import { Label } from '@/components/ui/ds';
import { partTitle } from '@/lib/closeoutDigest';
import { contextOf } from '../../../../.storybook/fixtures/viewContext';
import { FieldWidgetView } from './FieldWidgetView';

type Drawn = Parameters<typeof FieldWidgetView>[0];

/** One field given with `value`, or not given yet, and the output its part reads. */
const fieldOf = (name: string, widget: 'parts' | 'changes', value: unknown) =>
  ({ field: { name, widget, given: value !== null, value }, context: contextOf({ data: { output: { [name]: value } } }) }) satisfies Drawn;

/** A field at a width, under its title as the closeout's reader heads it. */
const headed = (width: number, args: Drawn) => (
  <div className="space-y-3" style={{ width }}>
    <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
      {partTitle(args.field.name)}
    </Label>
    <FieldWidgetView {...args} />
  </div>
);

/** A declared field of a step's output, drawn by its widget: here the parts a step cut its work into. */
const meta: Meta<typeof FieldWidgetView> = {
  title: 'Run/FieldWidgetView',
  component: FieldWidgetView,
  render: (args) => headed(460, args),
};
export default meta;

const part = (name: string, title: string, after: string[] = []) => ({ name, title, brief: `Build the ${name}.`, after });

/** Parts in the order they start, the last waiting on the first. */
export const Parts: StoryObj<typeof meta> = {
  args: fieldOf('parts', 'parts', [
    part('objects', 'objects: Serve the new shapes'),
    part('board', 'board: Draw them', ['objects']),
    part('docs', 'docs: Say how they work', ['objects', 'board']),
  ]),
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

/** Changes for an applying node to carry out, wide: each one's action, name, the first line of its body and its label edits. */
export const Cards: StoryObj<typeof meta> = {
  args: fieldOf('changes', 'changes', CARDS),
};

/** The same changes in a narrow column (360 px): names and titles cut short with the whole text on hover, the labels wrapping. */
export const CardsNarrow: StoryObj<typeof meta> = {
  args: fieldOf('changes', 'changes', CARDS),
  render: (args) => headed(360, args),
};

/** A list the step has not given yet. */
export const NotGiven: StoryObj<typeof meta> = {
  args: fieldOf('parts', 'parts', null),
};
