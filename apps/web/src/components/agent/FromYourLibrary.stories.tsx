import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { agentsQuery, factoryAgentsQuery } from '@/lib/api/agents';
import { libraryAddsQuery } from '@/lib/api/storeLibrary';
import { FromYourLibrary } from './FromYourLibrary';
import { millAdds, runner, scribe } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** The section of a factory's Agents page that holds the agents it added from your library, one story a state. */
const meta: Meta<typeof FromYourLibrary> = {
  title: 'Factory/FromYourLibrary',
  component: FromYourLibrary,
  args: { factory: 'mill', agents: [scribe, runner], adds: [], state: { data: [], error: null } },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [agentsQuery.queryKey, [scribe, runner]],
        [factoryAgentsQuery('mill').queryKey, []],
        [libraryAddsQuery('mill').queryKey, args.adds],
      ])}
    >
      <div className="@container/page max-w-[1100px] p-4">
        <FromYourLibrary {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof FromYourLibrary>;

/** Nothing added yet: the section says so and names what picks one. */
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Add an agent' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-agent-none]')).not.toBeNull();
  },
};

/** The adds are still read. */
export const Reading: Story = {
  args: { state: { data: undefined, error: null } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Reading the agents you added…')).toBeVisible();
  },
};

/** An agent of your library added: its card sits in the section with Remove. */
export const Added: Story = {
  args: { adds: [millAdds.scribe], state: { data: [millAdds.scribe], error: null } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-agent="scribe"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-agent-remove="scribe"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-agent-kept]')).toBeNull();
  },
};

/** An added agent a step of the factory runs has no Remove, and its card says why. */
export const Runs: Story = {
  args: { adds: [millAdds.runner], state: { data: [millAdds.runner], error: null } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-agent="runner"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-agent-remove]')).toBeNull();
    await expect(canvasElement.querySelector('[data-agent-kept]')).toHaveTextContent('In use while a step of this factory runs it.');
  },
};

/** An add the library no longer holds is a row with the api's words, and Remove, its fix. */
export const Missing: Story = {
  args: { adds: [millAdds.gone], state: { data: [millAdds.gone], error: null } },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-agent-add-missing="gone"]');
    await expect(row).toHaveTextContent('The library holds no agent gone.');
    await expect(row?.querySelector('[data-agent-remove="gone"]')).not.toBeNull();
  },
};
