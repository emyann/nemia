import { http, HttpResponse } from 'msw';
import type { Catalog } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { FloatingColumn } from '@/components/look';
import { MARKETPLACE, PACKAGES } from '../../../.storybook/fixtures/catalogs';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { holding } from '../../../.storybook/held';
import { phone } from '../../../.storybook/phone';
import { grown } from '../../../.storybook/play';
import { AddCatalog } from './AddCatalog';
import { CatalogCard } from './CatalogCard';

/** The Catalogs page's floating action and the form it grows into, over a page that holds one catalog; one story a state of the form. */
const meta: Meta<typeof AddCatalog> = {
  title: 'Store/AddCatalog',
  component: AddCatalog,
  args: {},
  render: () => (
    <div className="flex h-[calc(100svh-3rem)] flex-col">
      <FloatingColumn>
        <div className="max-w-md flex-1">
          <CatalogCard catalog={MARKETPLACE} />
        </div>
        <AddCatalog />
      </FloatingColumn>
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AddCatalog>;

/** The floating action, which hides under the plate while it is grown. */
const fab = (canvasElement: HTMLElement) => within(canvasElement).getByRole('button', { name: 'Add a catalog' });

/** Presses the floating action and answers the plate it grew into. */
const open = async (canvasElement: HTMLElement) => {
  await userEvent.click(fab(canvasElement));
  return grown('Add a catalog');
};

/** Types `source` in the grown plate and presses Add. */
const send = async (plate: HTMLElement, source: string) => {
  await userEvent.type(within(plate).getByRole('textbox', { name: 'Source' }), source);
  await userEvent.click(within(plate).getByRole('button', { name: 'Add' }));
};

/** The catalogs as the api lists them. */
const listOf = (items: Catalog[]) =>
  HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'CatalogList', metadata: { resourceVersion: '43' }, items });

/**
 * Pressed: the plate stands where the action did, the focus in Source and Add held until one is typed, and the page behind still takes the
 * pointer. Escape, the cross and Cancel each fold it back, the focus on the action again.
 */
export const Grown: Story = {
  tags: ['overlay'],
  play: async ({ canvasElement }) => {
    const press = fab(canvasElement);
    for (const fold of [
      () => userEvent.keyboard('{Escape}'),
      (plate: HTMLElement) => userEvent.click(within(plate).getByRole('button', { name: 'Close' })),
      (plate: HTMLElement) => userEvent.click(within(plate).getByRole('button', { name: 'Cancel' })),
    ]) {
      const plate = await open(canvasElement);
      await fold(plate);
      await waitFor(() => expect(plate).not.toBeInTheDocument());
      await expect(press).toHaveFocus();
    }
    const plate = await open(canvasElement);
    await expect(within(plate).getByRole('textbox', { name: 'Source' })).toHaveFocus();
    await expect(within(plate).getByRole('button', { name: 'Add' })).toBeDisabled();
    const card = within(canvasElement).getByRole('link', { name: 'acme-market' }).getBoundingClientRect();
    await expect(canvasElement.contains(document.elementFromPoint(card.left + 4, card.top + 4))).toBe(true);
  },
};

/** In a phone's window: as wide as the window but for 16 pixels a side, nothing in it cut or running past its edge. */
export const GrownNarrow: Story = {
  tags: ['overlay'],
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    const plate = await open(canvasElement);
    const box = plate.getBoundingClientRect();
    await expect([box.left, window.innerWidth - box.right]).toEqual([16, 16]);
    const body = plate.querySelector<HTMLElement>('[data-slot="grow-surface-body"]')!;
    await expect(body.scrollWidth).toBe(body.clientWidth);
  },
};

/** The add a story holds. */
const adding = holding();

/** Add pressed and still out: it waits in its place and takes no second press, Cancel is off, and Escape does not fold the plate. */
export const Adding: Story = {
  tags: ['network', 'overlay'],
  beforeEach: adding.beforeEach,
  parameters: {
    msw: [
      http.post('/api/catalogs', async () => {
        await adding.wait();
        return HttpResponse.json(PACKAGES, { status: 201 });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const plate = await open(canvasElement);
    await send(plate, 'nemia/packages');
    await adding.reached();
    await expect(within(plate).getByRole('button', { name: 'Add' })).toHaveAttribute('aria-disabled', 'true');
    await expect(within(plate).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect(plate.closest('[data-exiting]')).toBeNull();
    await expect(await grown('Add a catalog')).toBe(plate);
  },
};

/** The bodies the api was sent, for the story below. */
const sent: unknown[] = [];

/**
 * Added: the api is sent the source and the trust, the plate folds and the focus is on the action. Opened again, the form is empty.
 */
export const AddedFolds: Story = {
  tags: ['network', 'overlay'],
  beforeEach: () => {
    sent.length = 0;
  },
  parameters: {
    msw: [
      http.get('/api/catalogs', () => listOf([MARKETPLACE, PACKAGES])),
      http.post('/api/catalogs', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(PACKAGES, { status: 201 });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const plate = await open(canvasElement);
    await userEvent.click(within(plate).getByRole('radio', { name: /^Trusted/ }));
    await send(plate, 'nemia/packages');
    await waitFor(() => expect(plate).not.toBeInTheDocument());
    await expect(sent).toEqual([{ source: 'nemia/packages', trust: 'trusted' }]);
    await expect(fab(canvasElement)).toHaveFocus();
    const again = await open(canvasElement);
    await expect(within(again).getByRole('textbox', { name: 'Source' })).toHaveValue('');
    await expect(within(again).getByRole('radio', { name: /^Unreviewed/ })).toBeChecked();
  },
};

/** A repository the api refuses: its words are in the plate, which stays with what was typed. */
export const AddRefused: Story = {
  tags: ['network', 'overlay'],
  parameters: {
    msw: [
      http.post('/api/catalogs', () =>
        HttpResponse.json(refusal(422, '/home/me/notes is no catalog: it holds no marketplace file and no SKILL.md.'), { status: 422 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const plate = await open(canvasElement);
    await send(plate, '/home/me/notes');
    await within(plate).findByText(/is no catalog/);
    await expect(within(plate).getByRole('textbox', { name: 'Source' })).toHaveValue('/home/me/notes');
    await waitFor(() => expect(within(plate).getByRole('button', { name: 'Cancel' })).toBeEnabled());
  },
};

/** A skills.sh link to one skill: a catalog refuses it, and one press takes the link to the Library's Add. */
export const OneSkillRefused: Story = {
  tags: ['network', 'overlay'],
  parameters: {
    msw: [
      http.post('/api/catalogs', () =>
        HttpResponse.json(
          refusal(422, 'That page is one skill, and a catalog is a whole repository.', {
            causes: [{ reason: 'FieldValueNotSupported', field: 'source' }],
          }),
          { status: 422 },
        ),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const plate = await open(canvasElement);
    const link = 'https://www.skills.sh/acme/team-skills/tidy';
    await send(plate, link);
    const way = await within(plate).findByRole('link', { name: 'Add to Library' });
    const to = new URL(way.getAttribute('href') ?? '', document.baseURI);
    await expect(to.pathname).toBe('/library');
    await expect(Object.fromEntries(to.searchParams)).toEqual({ add: 'skill', from: link });
  },
};
