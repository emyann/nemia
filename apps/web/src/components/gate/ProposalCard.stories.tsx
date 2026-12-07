import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { SnackbarRegion } from '@/components/ui/ds';
import type { Proposal } from 'objects';
import { proposalQuery } from '@/lib/api/proposals';
import { ProposalCard } from './ProposalCard';
import {
  FACTORY,
  definitionsNow,
  failedToApply,
  implementWidened,
  proposal,
  reviewGrown,
  rulesMoved,
  runEnds,
  seeded,
  widenedNow,
} from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';
import { snackbarShown } from '../../../.storybook/play';

/** The part of `p`, `width` wide in a page column, read from a query client that holds it and the definitions it changes as they stand. */
const drawn = (p: Proposal, width: number | string = '100%', extra: ReadonlyArray<readonly [readonly unknown[], unknown]> = []) => (
  <QueryClientProvider client={seeded([[proposalQuery(FACTORY, p.metadata.name).queryKey, p], ...definitionsNow, ...extra])}>
    <div className="@container/page" style={{ width }}>
      <ProposalCard factory={FACTORY} name={p.metadata.name} />
    </div>
  </QueryClientProvider>
);

/** The sections of the part, by their names, in the order they are drawn from the top. */
const sectionsDown = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('[data-proposal-section]')]
    .filter((section) => section.getClientRects().length > 0)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map((section) => section.getAttribute('data-proposal-section'));

/**
 * A factory's proposal as its page draws it, in the whole room the story's stage gives it (1152 px): its outcome,
 * who proposed and who judged it, its title and body, its objects as
 * chips, then the diffs beside the aside of its Status, its contents, its revisions and its name. One story a state: waiting and
 * widening access (the page's pictures, `3-waiting-top` and `3-waiting-body`), applied with Propose undo (`2-page-top`, `2-page-aside`),
 * approved for its run's end, declined, failed, stale and read at 900 px, where it stacks. A press of Decline and of Propose undo are
 * played here; the stack's order and the undo's flow are shown on the e2e page.
 */
const meta: Meta<typeof ProposalCard> = {
  title: 'Factory/ProposalCard',
  component: ProposalCard,
  args: { factory: FACTORY, name: 'nemia-k3p9q' },
};
export default meta;

type Story = StoryObj<typeof ProposalCard>;

/** Waiting on the person: Approve and Decline. */
export const Waiting: Story = {
  args: { name: 'nemia-k3p9q' },
  render: (args) => drawn(proposal(args.name, 'waiting')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-phase="waiting"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-approve]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-decline]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-undo]')).toBeNull();
  },
};

/** Waiting and widening access, build and quick: yellow marks, Approve filled, and the widening objects' folds open. */
export const WaitingWidens: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(implementWidened(args.name), '100%', widenedNow),
  play: async ({ canvasElement }) => {
    const mark = canvasElement.querySelector('[data-proposal-widens]');
    await expect(mark?.getAttribute('data-meaning')).toBe('yours');
    await expect(canvasElement.querySelectorAll('[data-proposal-chips] [data-object-chip]').length).toBe(2);
    await expect(canvasElement.querySelector('[data-proposal-approve]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-status="waiting"]')).not.toBeNull();
  },
};

/**
 * Applied: Propose undo and no judgement, the revisions it made, and a contents list whose every link leads to a diff; the machinery's
 * message is not drawn, its tag says it.
 */
export const Applied: Story = {
  args: { name: 'person-dplyg' },
  render: (args) => {
    const applied = rulesMoved(args.name);
    return drawn({ ...applied, status: { ...applied.status, message: 'applied as a new revision.' } });
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-message]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-undo]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-approve], [data-proposal-decline]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-facts]')?.textContent).toContain('build-8');
    const links = [...canvasElement.querySelectorAll('[data-proposal-contents] a')];
    await expect(links.length).toBeGreaterThan(3);
    for (const link of links) await expect(canvasElement.querySelector(link.getAttribute('href') ?? '#none')).not.toBeNull();
  },
};

/** Approved for its run's end: the run linked in its box, and Decline alone. */
export const ApprovedRunEnd: Story = {
  args: { name: 'nemia-r4n3d' },
  render: (args) => drawn(runEnds(args.name)),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-run-end] a')?.getAttribute('href')).toContain('board-a-story-r2d2');
    await expect(canvasElement.querySelector('[data-proposal-approve]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-decline]')).not.toBeNull();
  },
};

/** Approved by the person and not yet applied: Decline is still offered, Approve no more, and no run is named. */
export const Approved: Story = {
  args: { name: 'nemia-a9p1d' },
  render: (args) => drawn(proposal(args.name, 'approved')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-phase="approved"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-approve]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-decline]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-run-end]')).toBeNull();
  },
};

/** Declined: the one who declined it is named, and no judgement is left to offer. */
export const Declined: Story = {
  args: { name: 'nemia-d3c1n' },
  render: (args) => drawn(proposal(args.name, 'declined')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-decliner]')?.textContent).toBe('owner');
    await expect(canvasElement.querySelector('[data-proposal-approver]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-approve], [data-proposal-decline], [data-proposal-undo]')).toBeNull();
  },
};

/** Failed: the machinery's message in the failure colour, and nothing to press. */
export const Failed: Story = {
  args: { name: 'nemia-f41l3' },
  render: (args) => drawn(failedToApply(args.name)),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-status="failed"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-message]')?.textContent).toContain('revision 9');
    await expect(canvasElement.querySelector('[data-proposal-approve], [data-proposal-decline]')).toBeNull();
  },
};

/** Stale: it says so at its diffs. */
export const Stale: Story = {
  args: { name: 'nemia-st4l3' },
  render: (args) => drawn(proposal(args.name, 'stale')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-diff] [data-diff-stale]')).not.toBeNull();
  },
};

/** Whether every block of the aside ends inside the part: none is cut off by its edge, and the aside stands right of the diffs. */
const asideInside = async (canvasElement: HTMLElement) => {
  const part = canvasElement.querySelector('[data-proposal-form="page"]')?.getBoundingClientRect();
  const diffs = canvasElement.querySelector('[data-proposal-section="diffs"]')?.getBoundingClientRect();
  if (!part || !diffs) throw new Error('the page draws no part');
  const aside = canvasElement.querySelectorAll(
    '[data-proposal-section="decision"], [data-proposal-section="facts"], [data-proposal-contents]',
  );
  await expect(aside.length).toBe(3);
  for (const block of aside) {
    const box = block.getBoundingClientRect();
    await expect(box.right).toBeLessThanOrEqual(part.right + 0.5);
    await expect(box.left).toBeGreaterThanOrEqual(diffs.right);
  }
};

/** At exactly 960 px of its own width, the narrowest two columns: the whole aside ends inside the part. */
export const AtNarrowestWide: Story = {
  args: { name: 'person-dplyg' },
  render: (args) => drawn(rulesMoved(args.name), 960),
  play: async ({ canvasElement }) => asideInside(canvasElement),
};

/**
 * At the whole room the story's stage gives it (1152 px): the whole aside ends inside the part, its Status box is the first block of
 * it, above the contents and the facts, and its top lines up with the top of the first diff's frame.
 */
export const AtWide: Story = {
  args: { name: 'person-dplyg' },
  render: (args) => drawn(rulesMoved(args.name), '100%'),
  play: async ({ canvasElement }) => {
    await asideInside(canvasElement);
    const top = (selector: string) => canvasElement.querySelector(selector)?.getBoundingClientRect().top ?? Number.NaN;
    const decision = top('[data-proposal-section="decision"]');
    await expect(Math.abs(decision - top('[data-proposal-section="diffs"] [data-proposal-diff]'))).toBeLessThanOrEqual(1);
    await expect(decision).toBeLessThan(top('[data-proposal-contents]'));
    await expect(top('[data-proposal-contents]')).toBeLessThan(top('[data-proposal-section="facts"]'));
  },
};

/** Read at 900 px of its own column, it stacks: who proposed it, the text, the changes, the decision, the diffs, the facts. */
export const Narrow: Story = {
  args: { name: 'person-w14y1' },
  render: (args) => drawn(implementWidened(args.name), 900, widenedNow),
  play: async ({ canvasElement }) => {
    await expect(sectionsDown(canvasElement)).toEqual(['head', 'text', 'changes', 'decision', 'diffs', 'facts']);
    await expect(canvasElement.querySelector('[data-proposal-contents]')?.getClientRects().length).toBe(0);
    await expect(canvasElement.querySelector('[data-proposal-folds]')?.getClientRects().length).toBeGreaterThan(0);
  },
};

/** The part while its proposal is read: the shape of its title, tags, changes and buttons, beside the states drawn above. */
export const Reading: Story = {
  render: () => (
    <Unread>
      <div style={{ width: 560 }}>
        <ProposalCard factory={FACTORY} name="nemia-ab12c" />
      </div>
    </Unread>
  ),
  play: saysReading('Reading the proposal…'),
};

/** Waiting, then Decline pressed: the part reads declined, and the snackbar the frame hosts names the proposal declined. */
export const DeclinePressed: Story = {
  tags: ['network'],
  args: { name: 'nemia-p2d4x' },
  parameters: {
    msw: [
      http.post('/api/namespaces/:namespace/proposals/:name/decline', ({ params }) =>
        HttpResponse.json(proposal(String(params.name), 'declined')),
      ),
    ],
  },
  render: (args) => (
    <>
      {drawn(proposal(args.name, 'waiting'))}
      <SnackbarRegion />
    </>
  ),
  play: async ({ canvasElement, args }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Decline' }));
    await expect(await snackbarShown(canvasElement.ownerDocument.body)).toHaveTextContent(args.name);
    await expect(canvasElement.querySelector('[data-proposal-phase="declined"]')).not.toBeNull();
  },
};

/** Applied, then Propose undo pressed: the api is asked for the undo, and the page opens the proposal it made. */
export const UndoPressed: Story = {
  tags: ['network'],
  args: { name: 'person-dplyg' },
  parameters: {
    msw: [
      http.post('/api/namespaces/:namespace/proposals/:name/undo', ({ params }) =>
        HttpResponse.json(proposal(`undo-${String(params.name)}`, 'waiting'), { status: 201 }),
      ),
    ],
  },
  render: (args) => drawn(rulesMoved(args.name)),
  play: async ({ canvasElement, args }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Propose undo' }));
    await waitFor(() =>
      expect(canvasElement.ownerDocument.querySelector('[data-story-ground]')?.getAttribute('data-at')).toContain(
        `/proposals/undo-${args.name}`,
      ),
    );
  },
};

/** The paths of the fields the part's diffs show, in order. */
const diffedPaths = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('[data-diff-field]')].map((field) => field.getAttribute('data-diff-field'));

/**
 * A proposal like grace-m2ml8, waiting: a paragraph added to the review step's body and the implement step's model changed, shown under
 * their paths against build as it stands, and nothing else.
 */
export const ChangesDiffed: Story = {
  args: { name: 'grace-m2ml8' },
  render: (args) => drawn(reviewGrown(args.name, 'waiting')),
  play: async ({ canvasElement }) => {
    await expect(diffedPaths(canvasElement)).toEqual(['step implement · model', 'step review · body']);
    const body = canvasElement.querySelector('[data-diff-field="step review · body"]');
    await expect(body?.querySelectorAll('[data-line="added"]').length).toBe(15);
    await expect(body?.querySelectorAll('[data-line="removed"]').length).toBe(0);
  },
};
