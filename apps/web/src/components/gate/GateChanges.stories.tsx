import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { fieldChanges, proposedOf } from 'objects';
import { Body } from '@/components/ui/ds';
import { definitionsNow, reviewGrown, toolsChanged } from '../../../.storybook/fixtures/proposals';
import { acceptedOf, declinedOf, GateChangeRows, unansweredOf, type Unchecked } from './GateChanges';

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

/** A definition item that widens access, beside the cards: it starts unanswered. */
const widening = (accepted: boolean, declined: boolean) => ({
  node: 'apply-changes',
  kind: 'Proposal' as const,
  action: 'create' as const,
  name: 'let-the-agent-diff',
  title: 'Let the implementer run git diff',
  declined,
  accepted,
  widenedBy: ['allow Bash(git diff *)'],
  message: null,
  objects: [{ kind: 'Agent' as const, name: 'implementer', verb: 'update' as const, access: null, fields: null }],
});

/** The rows with a widening item, over what the person answered, and what an approval would send of it. */
function Widening({ width }: { width: number }) {
  const [unchecked, setUnchecked] = useState<Unchecked>(new Set());
  const [accepted, setAccepted] = useState<Unchecked>(new Set());
  const changes = [widening(false, false)];
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateChangeRows
        step="review"
        changes={changes}
        unchecked={unchecked}
        onUnchecked={setUnchecked}
        accepted={accepted}
        onAccepted={setAccepted}
      />
      <Body size="small" component="p" data-sent className="font-mono">
        {JSON.stringify({
          accepted: acceptedOf(changes, accepted),
          declined: declinedOf(changes, unchecked),
          left: unansweredOf(changes, unchecked, accepted),
        })}
      </Body>
    </div>
  );
}

/** One object of a fixture proposal as a gate serves it: its fields diffed against the definition as it stands in the fixtures. */
const diffedOf = (kind: 'Workflow' | 'Agent', name: string, spec: unknown, access: 'same' | 'widens') => {
  const now = definitionsNow.find(([key]) => key.includes(kind) && key.includes(name))?.[1];
  return { kind, name, verb: 'update' as const, access, fields: fieldChanges(kind, name, now, proposedOf(kind, now, spec)) };
};

/** A definition item whose diff the gate was served: a workflow changed in two fields, an agent's tools, and a skill made. */
const DIFFED = [
  {
    ...widening(false, false),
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

/** The rows of a definition item with its diff, as a gate that awaits serves it. */
function Diffed({ width }: { width: number }) {
  const [unchecked, setUnchecked] = useState<Unchecked>(new Set());
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateChangeRows step="review" changes={DIFFED} unchecked={unchecked} onUnchecked={setUnchecked} />
    </div>
  );
}

/** The rows over what the person unchecked, and what an approval would send of it. */
function Chosen({ approved, width }: { approved: boolean; width: number }) {
  const [unchecked, setUnchecked] = useState<Unchecked>(new Set());
  const changes = changesOf(approved ? ['move-the-reads'] : []);
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateChangeRows step="next" changes={changes} unchecked={unchecked} onUnchecked={approved ? undefined : setUnchecked} />
      {!approved && (
        <Body size="small" component="p" data-sent className="font-mono">
          {JSON.stringify(declinedOf(changes, unchecked))}
        </Body>
      )}
    </div>
  );
}

/**
 * The changes at a gate, a story a state: proposed (each a yes, a press turns one into a no), approved (read only, the declined one
 * said), each wide and in a 360 px column. Nothing moves: a choice changes in place.
 */
const meta: Meta<typeof Chosen> = {
  title: 'Run/GateChanges',
  args: { approved: false, width: 640 },
  render: (args) => <Chosen {...args} />,
};
export default meta;

type Story = StoryObj<typeof Chosen>;

const sent = (root: HTMLElement) => root.querySelector('[data-sent]')?.textContent;

/** Proposed: every change starts as a yes, so an approval declines none; unchecked, one is sent as declined, and checked again, none. */
export const Proposed: Story = {
  play: async ({ canvasElement }) => {
    const boxes = within(canvasElement).getAllByRole('checkbox');
    await expect(boxes.length).toBe(3);
    for (const box of boxes) await expect(box).toBeChecked();
    await expect(sent(canvasElement)).toBe('[]');
    await userEvent.click(boxes[2]);
    await expect(boxes[2]).not.toBeChecked();
    await expect(sent(canvasElement)).toBe('[{"node":"file-cards","name":"move-the-reads"}]');
    await userEvent.click(boxes[2]);
    await expect(sent(canvasElement)).toBe('[]');
    atRest();
  },
};

/** Proposed, every change declined: the approval still stands, and sends all three. */
export const AllDeclined: Story = {
  play: async ({ canvasElement }) => {
    for (const box of within(canvasElement).getAllByRole('checkbox')) await userEvent.click(box);
    await expect((sent(canvasElement)?.match(/"name"/g) ?? []).length).toBe(3);
    atRest();
  },
};

/** The same in a narrow column (360 px): the words wrap or are cut with the whole on hover, and nothing scrolls sideways. */
export const ProposedNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};

/** Approved: the rows read only, the change the approval declined said so. */
export const Approved: Story = {
  args: { approved: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('checkbox')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-change]').length).toBe(3);
    await expect(canvasElement.querySelector('[data-change="file-cards/move-the-reads"]:not([data-yes])')).not.toBeNull();
  },
};

/** Approved in a 360 px column. */
export const ApprovedNarrow: Story = { ...Approved, args: { approved: true, width: 360 } };

/** A definition item that widens access starts unanswered: Yes and No both open, one left; Yes accepts it, and No declines it. */
export const WideningUnanswered: StoryObj<typeof Widening> = {
  render: (args) => <Widening {...args} />,
  args: { width: 640 },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    await expect(sent(canvasElement)).toBe('{"accepted":[],"declined":[],"left":["apply-changes/let-the-agent-diff"]}');
    await userEvent.click(root.getByRole('checkbox', { name: 'Yes' }));
    await expect(sent(canvasElement)).toBe('{"accepted":[{"node":"apply-changes","name":"let-the-agent-diff"}],"declined":[],"left":[]}');
    await userEvent.click(root.getByRole('checkbox', { name: 'No' }));
    await expect(root.getByRole('checkbox', { name: 'Yes' })).not.toBeChecked();
    await expect(sent(canvasElement)).toBe('{"accepted":[],"declined":[{"node":"apply-changes","name":"let-the-agent-diff"}],"left":[]}');
    atRest();
  },
};

/** The same in a 360 px column: the answer wraps under the title, and nothing scrolls sideways. */
export const WideningNarrow: StoryObj<typeof Widening> = {
  ...WideningUnanswered,
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};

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
