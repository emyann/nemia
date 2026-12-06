import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { nemiaQuery } from '@/lib/api/nemia';
import { NemiaFactoryBinding } from './NemiaFactoryBinding';
import { nemiaStatus } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { bindingOf } from '../../../.storybook/fixtures/roles';

/** Nemia in one factory, a section of its settings: the bindings that name her there, and the controls that turn her on and off. */
const meta: Meta<typeof NemiaFactoryBinding> = {
  title: 'Factory/NemiaFactoryBinding',
  component: NemiaFactoryBinding,
  args: { name: 'mill' },
};
export default meta;

type Story = StoryObj<typeof NemiaFactoryBinding>;

/** The section over a cache holding her status, `role` being the one her binding gives her, or null for none. */
const over = (role: 'edit' | 'admin' | null) => (args: { name: string }) => (
  <QueryClientProvider client={seeded([[nemiaQuery.queryKey, nemiaStatus(role)]])}>
    <div style={{ width: 720 }}>
      <NemiaFactoryBinding {...args} />
    </div>
  </QueryClientProvider>
);

/** The RoleBinding the api answers a write with. */
const written = bindingOf('nemia', 'edit', [{ kind: 'Agent', name: 'nemia' }], 'ClusterRole', 'mill');

/** The bodies of the writes the story's api took. */
const taken: unknown[] = [];

/** A factory with a binding that names her: the binding, its role and what the role lets her do, and the control that turns her off. */
export const Bound: Story = {
  render: over('admin'),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Admin')).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'Turn her off' })).toBeEnabled();
  },
};

/** A factory no binding names her in: she leaves it alone, and the section offers a role and the turn-on. */
export const Unbound: Story = {
  render: over(null),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/leaves this factory alone/)).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'Turn her on here' })).toBeEnabled();
  },
};

/** Turn her on presses a RoleBinding `nemia` to the role chosen, Edit by default, in this factory. */
export const TurnsOn: Story = {
  tags: ['network'],
  render: over(null),
  parameters: {
    msw: [
      http.put('/api/namespaces/mill/rolebindings/nemia', async ({ request }) => {
        taken.push(await request.json());
        return HttpResponse.json(written);
      }),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Turn her on here' }));
    await waitFor(() =>
      expect(taken).toEqual([{ roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [{ kind: 'Agent', name: 'nemia' }] }]),
    );
  },
};

/** Turn her off takes the factory's binding back. */
export const TurnsOff: Story = {
  tags: ['network'],
  render: over('edit'),
  parameters: {
    msw: [
      http.delete('/api/namespaces/mill/rolebindings/nemia', () => {
        taken.push('removed');
        return HttpResponse.json(written);
      }),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Turn her off' }));
    await waitFor(() => expect(taken).toEqual(['removed']));
  },
};

/** A turn-on the api refuses: the refusal is shown under the section, in the api's words. */
export const Refused: Story = {
  tags: ['network'],
  render: over(null),
  parameters: {
    msw: [
      http.put('/api/namespaces/mill/rolebindings/nemia', () =>
        HttpResponse.json({ error: 'Only the person writes a binding: ask them to turn her on.' }, { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Turn her on here' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-nemia-refused]')).not.toBeNull());
  },
};
