import { http, HttpResponse } from 'msw';
import type { Catalog } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { MARKETPLACE } from '../../../.storybook/fixtures/catalogs';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { holding } from 'ui/stories/held';
import { phone } from 'ui/stories/phone';
import * as dialog from '../../../.storybook/dialog';
import { CatalogCard } from './CatalogCard';

/** One catalog's card, and what a person does to it: read it again, or remove it, the question asked in a dialog. */
const meta: Meta<typeof CatalogCard> = {
  title: 'Store/CatalogCard',
  component: CatalogCard,
  args: { catalog: MARKETPLACE },
  render: (args) => (
    <div style={{ width: 500 }}>
      <CatalogCard {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof CatalogCard>;

/** The card on a ground as tall as the window, so what opens over it is pictured whole. */
const onTallGround: Story['render'] = (args) => (
  <div style={{ maxWidth: 500, minHeight: 'calc(100dvh - 3rem)' }}>
    <CatalogCard {...args} />
  </div>
);

/** Presses Remove on the card and answers its question, which is drawn over the page and not in the card, once it has settled. */
const ask = async (canvasElement: HTMLElement) => {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove acme-market' }));
  await within(document.body).findByRole('alertdialog', { name: 'Remove acme-market?' });
  return (await dialog.settled()).dialog;
};

/** At rest: what the catalog holds, when it was read, and Update and Remove at its foot. */
export const AtRest: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Update acme-market' })).toBeEnabled();
    await expect(within(canvasElement).getByRole('button', { name: 'Remove acme-market' })).toBeEnabled();
  },
};

/** The same in a phone's column: the presses stand under the time where the row has no room for both. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 280 }}>
      <CatalogCard {...args} />
    </div>
  ),
};

/** Remove pressed: it grows into the question, in red, which holds the focus; Escape and Cancel each close it, the focus on the button. */
export const Asking: Story = {
  render: onTallGround,
  tags: ['overlay'],
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Remove acme-market' });
    for (const close of [
      () => userEvent.keyboard('{Escape}'),
      (asked: HTMLElement) => userEvent.click(within(asked).getByRole('button', { name: 'Cancel' })),
    ]) {
      const asked = await ask(canvasElement);
      await expect(asked.contains(document.activeElement)).toBe(true);
      await close(asked);
      await waitFor(() => expect(asked).not.toBeInTheDocument());
      await waitFor(() => expect(press).toHaveFocus());
    }
    const asked = await ask(canvasElement);
    await expect(asked.querySelector('[data-catalog-stays]')).toHaveTextContent('1 plugin stays installed');
    await dialog.wears('meaning-failure', ['Cancel', 'Remove']);
    await dialog.fits();
  },
};

/** The same in a phone's window. */
export const AskingNarrow: Story = { ...Asking, beforeEach: phone };

/** The removal a story holds. */
const removal = holding();

/** Remove pressed in the question and still out: it waits there, takes no second press, and Escape does not close it. */
export const Removing: Story = {
  render: onTallGround,
  tags: ['network', 'overlay'],
  beforeEach: removal.beforeEach,
  parameters: {
    msw: [
      http.delete('/api/catalogs/acme-market', async () => {
        await removal.wait();
        return HttpResponse.json(MARKETPLACE);
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const asked = within(await ask(canvasElement));
    await userEvent.click(asked.getByRole('button', { name: 'Remove' }));
    await removal.reached();
    await expect(asked.getByRole('button', { name: 'Remove' })).toHaveAttribute('aria-disabled', 'true');
    await expect(asked.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect(within(document.body).getByRole('alertdialog').closest('[data-exiting]')).toBeNull();
  },
};

/** A removal the api refuses: its words are in the question, which can be asked again or cancelled. */
export const RemoveRefused: Story = {
  render: onTallGround,
  tags: ['network', 'overlay'],
  parameters: {
    msw: [
      http.delete('/api/catalogs/acme-market', () =>
        HttpResponse.json(refusal(403, 'No role of yours grants removing a catalog.'), { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const asked = await ask(canvasElement);
    await userEvent.click(within(asked).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(asked.querySelector('[data-refused]')).toHaveTextContent('No role of yours grants removing a catalog.'));
    await expect(within(asked).getByRole('button', { name: 'Cancel' })).toBeEnabled();
  },
};

/** The read a story holds. */
const reading = holding();

/** Update pressed and the repository still being read: Update waits in its place, and Remove is off. */
export const Updating: Story = {
  tags: ['network'],
  beforeEach: reading.beforeEach,
  parameters: {
    msw: [
      http.post('/api/catalogs/acme-market/update', async () => {
        await reading.wait();
        return HttpResponse.json(MARKETPLACE satisfies Catalog);
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement);
    await userEvent.click(card.getByRole('button', { name: 'Update acme-market' }));
    await reading.reached();
    await expect(card.getByRole('button', { name: 'Update acme-market' })).toHaveAttribute('aria-disabled', 'true');
    await expect(card.getByRole('button', { name: 'Remove acme-market' })).toBeDisabled();
  },
};

/** An update the api refuses: its words are under the presses, and the card keeps what it last read. */
export const UpdateRefused: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/catalogs/acme-market/update', () =>
        HttpResponse.json(refusal(422, 'The repository could not be fetched.'), { status: 422 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Update acme-market' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent('could not be fetched'));
    await expect(within(canvasElement).getByRole('button', { name: 'Remove acme-market' })).toBeEnabled();
  },
};
