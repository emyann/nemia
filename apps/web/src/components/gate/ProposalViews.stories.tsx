import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Proposal, ViewPreviewAsked } from 'objects';
import { proposalQuery } from '@/lib/api/proposals';
import { useProposalFields } from '@/lib/useProposalFields';
import { FACTORY, outputLeftOut, seeded, viewsChanged, viewsNow } from '../../../.storybook/fixtures/proposals';
import { previewAnswers } from '../../../.storybook/fixtures/views';
import { ProposalCard } from './ProposalCard';
import { ProposalViews } from './ProposalViews';

/** The proposal drawn, the definitions read as they stand now, the room it has, and whether its views are drawn alone or in its card. */
type Args = { proposal: Proposal; now: readonly (typeof viewsNow)[number][]; width: number; form: 'alone' | 'page' | 'chat' };

/** What each preview was asked with, in the order the api heard them. */
const heard: ViewPreviewAsked[] = [];

/** The views of `proposal`, over its changes as its card reads them. */
function Alone({ proposal }: { proposal: Proposal }) {
  return <ProposalViews factory={FACTORY} proposal={proposal} entries={useProposalFields(FACTORY, proposal)} />;
}

/** The views a proposal changes, drawn before it applies: a story a state, and where its two cards draw them. */
const meta: Meta<Args> = {
  title: 'Factory/ProposalViews',
  args: { proposal: viewsChanged('nemia-v13w5', 'waiting'), now: viewsNow, width: 640, form: 'alone' },
  tags: ['network'],
  parameters: { msw: { handlers: previewAnswers({ heard: (asked) => heard.push(asked) }) } },
  beforeEach: () => {
    heard.length = 0;
  },
  render: ({ proposal, now, width, form }) => (
    <QueryClientProvider client={seeded([[proposalQuery(FACTORY, proposal.metadata.name).queryKey, proposal], ...now])}>
      <div data-width={width} className="@container/page" style={{ maxWidth: width }}>
        {form === 'alone' ? <Alone proposal={proposal} /> : <ProposalCard factory={FACTORY} name={proposal.metadata.name} form={form} />}
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The press that opens the row of a view, by what it is called. */
const rowOf = (canvasElement: HTMLElement, name: string) => within(canvasElement).findByRole('button', { name });

/** The first drawing in, and nothing wider than its column. */
const drawsTheFirst: Story['play'] = async ({ canvasElement }) => {
  await expect(await rowOf(canvasElement, 'implementer · View')).toHaveAttribute('aria-expanded', 'true');
  await waitFor(() => expect(within(canvasElement).getByText('Sample notes')).toBeVisible());
  const column = canvasElement.querySelector<HTMLElement>('[data-width]')!;
  await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
};

/** Waiting: the first is open and drawn, and the second asks for its drawing once it is opened, over its agent's fields as proposed. */
export const Waiting: Story = {
  play: async (context) => {
    const { canvasElement } = context;
    await drawsTheFirst(context);
    await expect(heard.map(({ use }) => use)).toEqual(['closeout']);
    await userEvent.click(await rowOf(canvasElement, 'plan · Gate view'));
    await waitFor(() => expect(within(canvasElement).getByText('Which option should it take?')).toBeVisible());
    await expect(heard.map(({ use }) => use)).toEqual(['closeout', 'gate']);
    await expect(Object.keys(heard[1]?.schema.properties ?? {})).toEqual(['notes', 'files']);
    await expect(within(canvasElement).queryByText(/may have changed/)).toBeNull();
  },
};

/** Applied: every row closed at first, and the step's agent, read as it stands now, said to be newer, perhaps, than the view. */
export const Settled: Story = {
  args: { proposal: viewsChanged('nemia-v2s3t', 'declined', 'reviewer') },
  play: async ({ canvasElement }) => {
    await expect(await rowOf(canvasElement, 'implementer · View')).toHaveAttribute('aria-expanded', 'false');
    await expect(heard).toEqual([]);
    await userEvent.click(await rowOf(canvasElement, 'plan · Gate view'));
    await waitFor(() => expect(within(canvasElement).getByText('Which option should it take?')).toBeVisible());
    await expect(within(canvasElement).getByText('Its fields may have changed since.')).toBeVisible();
  },
};

/** A step whose agent is not there: why its view is not drawn, and the preview is not asked. */
export const NotDrawn: Story = {
  args: { proposal: viewsChanged('nemia-v4n5d', 'declined', 'nobody') },
  play: async ({ canvasElement }) => {
    await userEvent.click(await rowOf(canvasElement, 'plan · Gate view'));
    await waitFor(() => expect(within(canvasElement).getByText(/^Not drawn\. There is no agent nobody here/)).toBeVisible());
    await expect(heard).toEqual([]);
  },
};

/** Past, its agent's schema left out of it: the fields drawn are the agent's as it stands now, said on the agent's own view too. */
export const FieldsNow: Story = {
  args: { proposal: outputLeftOut(viewsChanged('nemia-v5f6w', 'declined')) },
  play: async ({ canvasElement }) => {
    for (const row of ['implementer · View', 'plan · Gate view']) await userEvent.click(await rowOf(canvasElement, row));
    await waitFor(() => expect(within(canvasElement).getAllByText('Its fields may have changed since.')).toHaveLength(2));
    await waitFor(() => expect(within(canvasElement).getByText('Which option should it take?')).toBeVisible());
  },
};

/** The agent it changes still being read: the step's gate view waits for its fields, and the preview is not asked without them. */
export const AgentReading: Story = {
  args: { proposal: outputLeftOut(viewsChanged('nemia-v7r8d', 'waiting')), now: viewsNow.slice(1) },
  parameters: {
    msw: {
      handlers: [
        http.get('/api/namespaces/*/agents/*', () => delay('infinite')),
        ...previewAnswers({ heard: (asked) => heard.push(asked) }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(await rowOf(canvasElement, 'plan · Gate view')).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(within(canvasElement).getByText('Waiting')).toBeVisible());
    await expect(heard).toEqual([]);
  },
};

/** In the chat's card, in a phone's column. */
export const InChat: Story = { args: { form: 'chat', width: 360 }, play: drawsTheFirst };

/** On the proposal's page, over its diffs. */
export const InPage: Story = { args: { form: 'page', width: 1152 }, play: drawsTheFirst };
