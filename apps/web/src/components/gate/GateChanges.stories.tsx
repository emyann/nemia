import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { fieldChanges, proposedOf } from 'objects';
import { definitionsNow, reviewGrown, toolsChanged } from '../../../.storybook/fixtures/proposals';
import { GateChangeRows } from './GateChanges';

/** The changes the card node behind the gate would carry out, `declined` marking those an approval declined. */
const changesOf = (declined: readonly string[] = []) =>
  [
    ['create', 'tidy-the-inbox', 'Tidy the inbox: a card each for the three stale labels, each read from the stats of last week'],
    ['create', 'a-very-long-name-that-has-no-room-in-a-narrow-column-and-must-be-cut-before-it-scrolls', 'Cut the long names'],
    ['patch', 'move-the-reads', 'Move the reads'],
  ].map(([action, name, title]) => ({
    node: 'file-cards',
    kind: 'Card' as const,
    action: action as 'create' | 'patch',
    name: name,
    title: title,
    declined: declined.includes(name),
    accepted: false,
    widenedBy: null,
    message: null,
    objects: [],
  }));

/** A definition item. */
const item = {
  node: 'apply-changes',
  kind: 'Proposal' as const,
  action: 'create' as const,
  declined: false,
  accepted: false,
  message: null,
};

/** One object of a fixture proposal as a gate serves it: its fields diffed against the definition as it stands in the fixtures. */
const diffedOf = (kind: 'Workflow' | 'Agent', name: string, spec: unknown, access: 'same' | 'widens') => {
  const now = definitionsNow.find(([key]) => key.includes(kind) && key.includes(name))?.[1];
  return { kind, name, verb: 'update' as const, access, fields: fieldChanges(kind, name, now, proposedOf(kind, now, spec)) };
};

/** A definition item whose diff the gate was served: a workflow changed in two fields, an agent's tools, and a skill made. */
const DIFFED = [
  {
    ...item,
    name: 'review-opens-its-pictures',
    title: 'Review opens the pictures it is handed',
    widenedBy: [],
    objects: [
      diffedOf('Workflow', 'build', reviewGrown('p', 'waiting').spec.objects[0].spec, 'same'),
      diffedOf('Agent', 'implementer', toolsChanged('p').spec.objects[0].spec, 'same'),
      {
        kind: 'Skill' as const,
        name: 'reading-pictures',
        verb: 'create' as const,
        access: 'same' as const,
        fields: fieldChanges('Skill', 'reading-pictures', undefined, {
          description: 'Open each picture a step is handed before judging it.',
          body: 'Open every picture.\nSay what each shows.\nName what departs from its target.',
        }),
      },
    ],
  },
];

/** The rows of a definition item with its diff, read only. */
const Diffed = ({ width }: { width: number }) => (
  <div style={{ width, maxWidth: '100%' }}>
    <GateChangeRows step="review" changes={DIFFED} proposed />
  </div>
);

/** The rows of three cards, the last one declined. */
const Chosen = ({ width }: { width: number }) => (
  <div style={{ width, maxWidth: '100%' }}>
    <GateChangeRows step="next" changes={changesOf(['move-the-reads'])} />
  </div>
);

/**
 * The changes of a gate read only, a story a state: approved, the declined one said, and a definition item with its diff, each wide and
 * in a 360 px column. A person answers one in the gate (`Run/Gate`).
 */
const meta: Meta<typeof Chosen> = {
  title: 'Run/GateChanges',
  args: { width: 640 },
  render: (args) => <Chosen {...args} />,
};
export default meta;

type Story = StoryObj<typeof Chosen>;

/** Approved: the rows read only, the change the approval declined said so. */
export const Approved: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('checkbox')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-change]').length).toBe(3);
    await expect(canvasElement.querySelector('[data-change="file-cards/move-the-reads"]:not([data-yes])')).not.toBeNull();
  },
};

/** Approved in a 360 px column. */
export const ApprovedNarrow: Story = { ...Approved, args: { width: 360 } };

/**
 * A definition item with its diff: a chip for each definition it changes, folded at first; opened, the workflow shows each field it
 * changes with its lines, as the proposal's page draws them.
 */
export const WithDiffs: StoryObj<typeof Diffed> = {
  args: { width: 640 },
  render: (args) => <Diffed {...args} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-change-object]').length).toBe(3);
    const build = canvasElement.querySelector('[data-change-object="Workflow/build"]');
    const fold = within(build as HTMLElement).getAllByRole('button')[0];
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await expect(build?.querySelectorAll('[data-diff-field]').length).toBe(2);
    atRest();
  },
};

/** The same in a narrow column (360 px): a chip and its diff stay inside it. */
export const WithDiffsNarrow: StoryObj<typeof Diffed> = {
  ...WithDiffs,
  args: { width: 360 },
};
