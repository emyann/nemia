import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { Secret, SecretKeyStatus, SecretList } from 'objects';
import { expect, waitFor, within } from 'storybook/test';
import { SecretsCard } from './SecretsCard';

/** A factory's Secrets, a card of its settings: none, set, awaited, and one being removed. */
const meta: Meta<typeof SecretsCard> = {
  title: 'Factory/SecretsCard',
  component: SecretsCard,
  args: { factory: 'shop' },
  render: (args) => (
    <div style={{ width: 720, maxWidth: '100%' }}>
      <SecretsCard {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

const TOKEN: SecretKeyStatus = {
  key: 'token',
  setAt: '2026-12-31T10:00:00.000Z',
  setBy: 'system:program:shop:vault-copy',
  usedBy: [
    { kind: 'McpServer', name: 'notes', as: 'GITHUB_TOKEN' },
    { kind: 'Program', name: 'issue-tracker', as: 'TOKEN' },
  ],
};
const secret = (name: string, keys: readonly SecretKeyStatus[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Secret',
    metadata: { name, namespace: 'shop', creationTimestamp: '2026-12-31T10:00:00.000Z', resourceVersion: '' },
    status: { keys },
  }) satisfies Secret;

/** The api over `held`: what it lists, and the removals and the sets that change it. */
const served = (...first: readonly Secret[]) => {
  let held = first;
  return {
    msw: {
      handlers: [
        http.get('/api/namespaces/shop/secrets', () =>
          HttpResponse.json({
            apiVersion: 'nemia/v1',
            kind: 'SecretList',
            metadata: { remainingItemCount: 0 },
            items: held,
          } satisfies SecretList),
        ),
        http.delete('/api/namespaces/shop/secrets/:name', ({ params }) => {
          held = held.filter(({ metadata }) => metadata.name !== params['name']);
          return HttpResponse.json({ name: String(params['name']), namespace: 'shop', awaited: [] });
        }),
        http.put('/api/namespaces/shop/secrets/:name/keys/:key', ({ params }) => {
          const now = secret(String(params['name']), [{ ...TOKEN, key: String(params['key']) }]);
          held = [now];
          return HttpResponse.json(now);
        }),
      ],
    },
  };
};
const BOTH = [
  secret('github', [{ ...TOKEN, key: 'app', setBy: 'owner', usedBy: [] }, TOKEN]),
  secret('mail', [{ ...TOKEN, key: 'password', setAt: null, setBy: null }]),
];

/** No Secret set, none named. */
export const Empty: Story = {
  tags: ['network'],
  parameters: served(),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('No secrets')).toBeVisible());
  },
};

/** A step and a check of it, their workflow's name long. */
const STEPS: SecretKeyStatus = {
  ...TOKEN,
  key: 'deploy',
  usedBy: [
    { kind: 'Step', name: 'publish-the-storefront/deploy-to-production', as: 'DEPLOY_TOKEN' },
    { kind: 'Check', name: 'publish-the-storefront/deploy-to-production/answers-on-the-live-address', as: 'DEPLOY_TOKEN' },
  ],
};

/** Two Secrets: a key set and unused, one set and used, and one awaited. */
export const Kept: Story = {
  tags: ['network'],
  parameters: served(...BOTH),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByText('Awaited')).toBeVisible());
    await expect(page.getByRole('button', { name: 'Replace token' })).toBeVisible();
    await expect(page.queryByRole('button', { name: 'Remove password' })).toBeNull();
  },
};

/** The same at a phone's width: a key's parts stack, and nothing is cut. */
export const Narrow: Story = {
  tags: ['network'],
  ...Kept,
  render: (args) => (
    <div style={{ width: 328 }}>
      <SecretsCard {...args} />
    </div>
  ),
};

/** A key a step and its check are given, at a phone's width: their names wrap whole. */
export const StepsNarrow: Story = {
  tags: ['network'],
  parameters: served(secret('hosting', [STEPS])),
  render: Narrow.render!,
  play: async ({ canvasElement }) => {
    const users = await within(canvasElement).findByText(/answers-on-the-live-address as DEPLOY_TOKEN/);
    await expect(users.scrollWidth).toBeLessThanOrEqual(users.clientWidth);
  },
};

/** Keys two programs of one name set, this factory's and another's, at a phone's width: the other is named with its factory. */
export const SettersNarrow: Story = {
  tags: ['network'],
  parameters: served(secret('github', [TOKEN, { ...TOKEN, key: 'app', setBy: 'system:program:mill:vault-copy', usedBy: [] }])),
  render: Narrow.render!,
  play: async ({ canvasElement }) => {
    const other = await within(canvasElement).findByText(/^by mill\/vault-copy$/);
    await expect(other.scrollWidth).toBeLessThanOrEqual(other.clientWidth);
    await expect(within(canvasElement).getByText(/^by vault-copy$/)).toBeVisible();
  },
};

/** The question a removal asks: who uses what goes. Cancel stands first, and Remove takes the Secret off the card. */
export const Removing: Story = {
  tags: ['overlay'],
  render: (args) => (
    <div style={{ width: 720, maxWidth: '100%', minHeight: 640 }}>
      <SecretsCard {...args} />
    </div>
  ),
  parameters: served(...BOTH),
  play: async ({ canvasElement, userEvent }) => {
    const ask = async () => {
      await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Remove github' }));
      return within(await within(document.body).findByRole('alertdialog', { name: 'Remove github for good?' }));
    };
    const box = await ask();
    await expect(box.getByText(/notes as GITHUB_TOKEN/)).toBeVisible();
    const presses = box.getAllByRole('button').map((one) => one.textContent);
    await expect(presses.slice(-2)).toEqual(['Cancel', 'Remove']);
  },
};

/** A Secret removed leaves the card, and the others stay. */
export const Removed: Story = {
  tags: ['network'],
  parameters: served(...BOTH),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Remove github' }));
    await userEvent.click(within(await within(document.body).findByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-secret="github"]')).toBeNull());
    await waitFor(() => expect(document.body.querySelector('[data-cut-dialog]')).toBeNull());
    await expect(canvasElement.querySelector('[data-secret="mail"]')).not.toBeNull();
  },
};

/** The value is held by the open dialog alone: closed and opened again, its field is empty. */
export const ValueForgotten: Story = {
  tags: ['network'],
  parameters: served(...BOTH),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    const open = async () => {
      await userEvent.click(await page.findByRole('button', { name: 'Replace token' }));
      return within(await within(document.body).findByRole('dialog'));
    };
    const box = await open();
    await userEvent.type(box.getByLabelText('Value'), 'marker');
    await userEvent.click(box.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.body.querySelector('[data-cut-dialog]')).toBeNull());
    await expect((await open()).getByLabelText('Value')).toHaveValue('');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.body.querySelector('[data-cut-dialog]')).toBeNull());
  },
};
