import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { onlyWaits } from '../../../.storybook/waits';
import {
  CLUSTER_ROLES,
  FACTORY,
  FACTORY_BINDINGS,
  FACTORY_ROLES,
  HELD_BINDINGS,
  HELD_ROLES,
  ROWS,
  bindingOf,
  clusterBindingOf,
  clusterRoleOf,
  requestOf,
  roleOf,
  rowOf,
  rule,
} from '../../../.storybook/fixtures/roles';
import { UngrantedCalls } from './UngrantedCalls';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** The calls no role granted on the Roles page, a story for each offer a row makes. */
const meta: Meta<typeof UngrantedCalls> = {
  title: 'Store/UngrantedCalls',
  component: UngrantedCalls,
  args: { roles: HELD_ROLES, bindings: HELD_BINDINGS, atStore: false, rows: [] },
  render: (args) => (
    <div style={{ width: 1040 }}>
      <UngrantedCalls {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof UngrantedCalls>;

/** Each write the story's api took: its method and address, and its body. */
const taken: Array<{ at: string; body: unknown }> = [];

/** The handlers of the four writes: each is recorded and answered with the object it writes. */
const writes = [
  http.put('/api/namespaces/:namespace/roles/:name', async ({ request, params }) => {
    taken.push({ at: new URL(request.url).pathname, body: await request.json() });
    return HttpResponse.json(roleOf(String(params.name), []));
  }),
  http.put('/api/namespaces/:namespace/rolebindings/:name', async ({ request, params }) => {
    taken.push({ at: new URL(request.url).pathname, body: await request.json() });
    return HttpResponse.json(bindingOf(String(params.name), String(params.name), []));
  }),
  http.put('/api/clusterroles/:name', async ({ request, params }) => {
    taken.push({ at: new URL(request.url).pathname, body: await request.json() });
    return HttpResponse.json(clusterRoleOf(String(params.name), []));
  }),
  http.put('/api/clusterrolebindings/:name', async ({ request, params }) => {
    taken.push({ at: new URL(request.url).pathname, body: await request.json() });
    return HttpResponse.json(clusterBindingOf(String(params.name), String(params.name), []));
  }),
];

/** A call a role bound to its caller already grants: it says which, and offers nothing to press. */
export const Granted: Story = {
  args: { rows: [ROWS.granted] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-offer="granted"]')!;
    await expect(row).toHaveTextContent('Granted by reviewer');
    await expect(row.querySelector('[data-slot="button"]')).toBeNull();
    await expect(row.querySelector('[data-ungranted-command]')).toHaveTextContent('get');
  },
};

/** A call the critic's role could hold: its rule is offered to add to that role; the press writes the role whole, the rule appended. */
export const AddToRole: Story = {
  tags: ['network'],
  args: { rows: [ROWS.add] },
  parameters: { msw: writes },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add to reviewer' }));
    await waitFor(() => expect(taken).toHaveLength(1));
    await expect(taken[0]?.at).toBe(`/api/namespaces/${FACTORY}/roles/reviewer`);
    await expect(taken[0]?.body).toEqual({
      rules: [...(FACTORY_ROLES[0]?.spec.rules ?? []), rule(['runs'], ['delete'])],
    });
    atRest();
  },
};

/** A step's call whose agent holds no role: a new role and binding for the step, in the factory it reached, the role first. */
export const CreateRole: Story = {
  tags: ['network'],
  args: { rows: [ROWS.create] },
  parameters: { msw: writes },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    const row = canvasElement.querySelector<HTMLElement>('[data-offer="create"]')!;
    await expect(row.querySelector('[data-offer-words]')).toHaveTextContent(`in ${FACTORY}`);
    await userEvent.click(within(row).getByRole('button', { name: 'New role' }));
    await waitFor(() => expect(taken).toHaveLength(2));
    await expect(taken.map((t) => t.at)).toEqual([
      `/api/namespaces/${FACTORY}/roles/build.plan`,
      `/api/namespaces/${FACTORY}/rolebindings/build.plan`,
    ]);
    await expect(taken[0]?.body).toEqual({ rules: [rule(['workflows'], ['list'])] });
    await expect(taken[1]?.body).toEqual({
      roleRef: { kind: 'Role', name: 'build.plan' },
      subjects: [{ kind: 'Step', workflow: 'build', name: 'plan' }],
    });
    atRest();
  },
};

/** One offer still out among several: its button alone waits, and the others are off. */
export const Granting: Story = {
  tags: ['network'],
  args: { rows: [ROWS.add, ROWS.create] },
  parameters: { msw: [http.put('/api/*', () => delay('infinite'))] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add to reviewer' }));
    await onlyWaits(canvasElement, 'Add to reviewer', ['New role']);
    atRest();
  },
};

/** A caller of no factory: the new role and binding are store-wide, which the row says before the press. */
export const CreateStoreWide: Story = {
  tags: ['network'],
  args: { rows: [ROWS.storeWide] },
  parameters: { msw: writes },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    const row = canvasElement.querySelector<HTMLElement>('[data-offer="create"]')!;
    await expect(row.querySelector('[data-offer-words]')).toHaveTextContent('in every factory');
    await userEvent.click(within(row).getByRole('button', { name: 'New role' }));
    await waitFor(() => expect(taken).toHaveLength(2));
    await expect(taken.map((t) => t.at)).toEqual(['/api/clusterroles/ops', '/api/clusterrolebindings/ops']);
    atRest();
  },
};

/** A call whose new role would take a name that is written already: nothing to press, the name said. */
export const Taken: Story = {
  args: { rows: [ROWS.taken] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-offer="taken"]')!;
    await expect(row).toHaveTextContent('reviewer');
    await expect(row.querySelector('[data-slot="button"]')).toBeNull();
  },
};

/** Two calls that differ only in the factory they reached are two rows, each drawn at the store's level. */
export const TwoFactories: Story = {
  args: {
    atStore: true,
    rows: [
      rowOf(
        { kind: 'Agent', name: 'planner' },
        { factory: 'acme', workflow: null, step: null },
        requestOf('list', 'runs', 'acme', 'get'),
        2,
      ),
      rowOf(
        { kind: 'Agent', name: 'planner' },
        { factory: 'acme', workflow: null, step: null },
        requestOf('list', 'runs', 'beta', 'get'),
        1,
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('tr[data-ungranted]')).toHaveLength(2);
  },
};

/** A write the api refuses: its words, with the rows kept. */
export const Refused: Story = {
  tags: ['network'],
  args: { rows: [ROWS.add] },
  parameters: {
    msw: [
      http.put('/api/namespaces/:namespace/roles/:name', () =>
        HttpResponse.json(refusal(403, 'only the person writes roles'), { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add to reviewer' }));
    await waitFor(() => expect(within(canvasElement).getByText('only the person writes roles')).toBeVisible());
    await expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(1);
    atRest();
  },
};

/** On the store's page, a call that reached a factory leads to that factory's roles and offers nothing to press. */
export const OtherFactory: Story = {
  args: {
    rows: [ROWS.other],
    roles: CLUSTER_ROLES.map((role) => HELD_ROLES.find((h) => h.name === role.metadata.name)!),
    bindings: [],
    atStore: true,
  },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-offer="elsewhere"]')!;
    await expect(within(row as HTMLElement).getByRole('link', { name: /acme/ })).toHaveAttribute('href', '/factories/acme/roles');
    await expect(row.querySelector('[data-slot="button"]')).toBeNull();
  },
};

/** No noted calls. */
export const None: Story = {
  args: { rows: [], bindings: FACTORY_BINDINGS.length === 0 ? [] : HELD_BINDINGS },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-ungranted-none]')).toHaveTextContent('No noted calls');
  },
};
