import { http, HttpResponse } from 'msw';
import type { Catalog } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { MARKETPLACE } from '../../../.storybook/fixtures/catalogs';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { holding } from '../../../.storybook/held';
import { grown } from '../../../.storybook/play';
import { CatalogCard } from './CatalogCard';

/** One catalog's card, and what a person does to it: read it again, or remove it, the question asked where Remove stands. */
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

/** Presses Remove on the card and answers its question, which is drawn over the page and not in the card, once it takes a pointer. */
const ask = async (canvasElement: HTMLElement) => {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove acme-market' }));
  return grown('Remove acme-market?');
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

/**
 * Remove pressed: it grows into the question, which keeps its foot and its end edge and holds the focus; Escape and Cancel each fold it
 * back to the button.
 */
export const Asking: Story = {
  tags: ['overlay'],
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Remove acme-market' });
    const foot = press.getBoundingClientRect();
    await expect((await ask(canvasElement)).contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(press).toHaveFocus());
    await userEvent.click(within(await ask(canvasElement)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(press).toHaveFocus());
    const asked = await ask(canvasElement);
    await expect(asked.querySelector('[data-catalog-stays]')).toHaveTextContent('1 plugin stays installed');
    const box = asked.getBoundingClientRect();
    await expect(box.left < foot.left && box.top < foot.top).toBe(true);
    await expect(Math.max(Math.abs(box.bottom - foot.bottom), Math.abs(box.right - foot.right))).toBeLessThan(1);
  },
};

/** The removal a story holds. */
const removal = holding();

/** Remove pressed in the question and still out: it waits there, takes no second press, and Escape does not fold it. */
export const Removing: Story = {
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
    await expect(await grown('Remove acme-market?')).toBeInTheDocument();
  },
};

/** A removal the api refuses: its words are in the question, which can be asked again or cancelled. */
export const RemoveRefused: Story = {
  tags: ['network', 'overlay'],
  render: (args) => (
    <div style={{ width: 500, paddingTop: 80 }}>
      <CatalogCard {...args} />
    </div>
  ),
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
