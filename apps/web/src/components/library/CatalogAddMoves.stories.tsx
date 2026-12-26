import { QueryClientProvider } from '@tanstack/react-query';
import { http } from 'msw';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { factoryNamesQuery } from '@/lib/api/factories';
import { BEHIND, filed, MOVES, PLANNED_MOVES, STALE, STUCK, upgradeHandler } from '../../../.storybook/fixtures/applied';
import { addPlan } from '../../../.storybook/fixtures/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { phone } from '../../../.storybook/phone';
import { atRest } from '../../../.storybook/play';
import { CatalogAddSheet } from './CatalogAddSheet';

/** What adding the workflow asks, before any move. */
const WRITER = { name: 'workflow/writer@nemia-packages' };

/** The plan of the add with the factory's other add-ons moved. */
const PLAN = addPlan({ addOns: [{ ...WRITER, to: '1.0.0' }, ...PLANNED_MOVES] });

/** What took the focus since the story began, oldest first. */
const focused: EventTarget[] = [];

/** Keeps what takes the focus in `focused`, until the story is over. */
const watchFocus = () => {
  focused.length = 0;
  const keep = ({ target }: FocusEvent) => {
    if (target) focused.push(target);
  };
  document.addEventListener('focusin', keep);
  return () => document.removeEventListener('focusin', keep);
};

/**
 * Loads the ways out before the story draws: a refusal draws them lazily (`LazyBlocked`), and their module, fetched and transformed cold,
 * can take longer than a read's wait.
 */
const waysOutLoaded = async () => {
  await import('../remedy/Blocked');
  return {};
};

/**
 * The sheet that adds a catalog's item where the factory's other add-ons must move too: the dry run is refused until they are asked. The
 * refusal opens and the plan rises once; under reduced motion each is drawn at once.
 */
const meta: Meta<typeof CatalogAddSheet> = {
  title: 'Pages/CatalogAddMoves',
  tags: ['network', 'overlay'],
  component: CatalogAddSheet,
  parameters: { layout: 'fullscreen', msw: { handlers: [upgradeHandler(PLAN, undefined, BEHIND)] } },
  args: { shape: 'packages', catalog: 'nemia-packages', item: { kind: 'workflow', name: 'writer' }, onClose: fn() },
  loaders: [waysOutLoaded],
  beforeEach: () => {
    filed.body = null;
    filed.previewed = null;
    return watchFocus();
  },
  render: (args) => (
    <div className="min-h-svh p-6">
      <Body size="medium" component="p">
        The catalog's page, behind the sheet.
      </Body>
      <CatalogAddSheet {...args} />
    </div>
  ),
  decorators: [
    (Story) => (
      <QueryClientProvider client={seeded([[factoryNamesQuery.queryKey, ['forge', 'mill']]])}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Picks the factory `name` in the sheet `open`, and waits until the list that closes has given the focus back. */
const pick = async (open: HTMLElement, name: string) => {
  const factory = within(open).getByRole('button', { name: /Factory/ });
  await userEvent.click(factory);
  await userEvent.click(await within(document.body).findByRole('option', { name }));
  await waitFor(() => expect(document.activeElement).toBe(factory));
};

/**
 * The sheet, once it has taken the focus for good. React Aria's dialog takes it as it opens, and again half a second later where the page's
 * body has it; a list that closes at that moment has let it go and not yet given it back, so the sheet would keep it from the field.
 */
const settledOpen = async () => {
  const open = await within(document.body).findByRole('dialog', { name: 'Add writer' });
  await waitFor(() => expect(focused.filter((one) => one === open).length).toBeGreaterThanOrEqual(2));
  return open;
};

/** The open sheet, once forge is picked and what is marked `mark` is drawn. */
const picked = async (mark: string) => {
  const open = await settledOpen();
  await pick(open, 'forge');
  await waitFor(() => expect(open.querySelector(`[${mark}]`)).not.toBeNull());
  return open;
};

/** The open sheet, once the add is previewed with the add-ons to move. */
const withThem = async () => {
  const open = await picked('data-fix-press');
  await userEvent.click(within(open).getByRole('button', { name: 'Move the add-ons too' }));
  await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
  await waitFor(() => expect(open.querySelector('[data-refused]')).toBeNull());
  return open;
};

/** Nothing of the sheet runs past the window. */
const fits = async () => {
  const open = await within(document.body).findByRole('dialog', { name: 'Add writer' });
  await expect(open.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
  await expect(open.scrollWidth).toBeLessThanOrEqual(open.clientWidth);
};

/** The factory's other add-ons must move too: the api's words, and the one press that previews the add with them. */
export const NeedsAddOns: Story = {
  play: async () => {
    const open = await picked('data-fix-press');
    await expect(open.querySelector('[data-blocked-message]')).toHaveTextContent('weigh-twice 2.0.0 → 2.2.0');
    await expect(open.querySelector('[data-upgrade-press]')).toBeNull();
    await expect(open.querySelector('[data-refused]')).toHaveTextContent(`--block ${WRITER.name}`);
    atRest();
  },
};

/** The same, as a phone's window shows it. */
export const NeedsAddOnsNarrow: Story = {
  ...NeedsAddOns,
  beforeEach: phone,
  play: async (context) => {
    await NeedsAddOns.play?.(context);
    await fits();
  },
};

/** Previewed with them: the plan names the add and each move, and takes the focus. */
export const WithAddOns: Story = {
  play: async () => {
    const open = await withThem();
    await expect(filed.previewed).toEqual({ addOns: [WRITER, ...MOVES] });
    const lines = [...open.querySelectorAll('[data-add-section="brings"] li')].map((li) => li.textContent);
    await expect(lines.slice(0, 3)).toEqual([`Attach ${WRITER.name}`, 'Move night-shift 1.0.0 → 2.2.0', 'Move weigh-twice 2.0.0 → 2.2.0']);
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-upgrade-plan'));
    atRest();
  },
};

/** The same, as a phone's window shows it. */
export const WithAddOnsNarrow: Story = {
  ...WithAddOns,
  beforeEach: phone,
  play: async (context) => {
    await WithAddOns.play?.(context);
    await fits();
  },
};

/** Renamed after, the add still moves them, and Add files exactly what was previewed, under the plan's digest. */
export const FiledWithAddOns: Story = {
  play: async () => {
    const open = await withThem();
    const name = within(open).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'weekly');
    await userEvent.tab();
    const ask = { addOns: [WRITER, ...MOVES], renames: [{ block: WRITER.name, name: 'weekly' }] };
    await waitFor(() => expect(filed.previewed).toEqual(ask));
    await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
    await userEvent.click(open.querySelector<HTMLElement>('[data-upgrade-press]')!);
    await waitFor(() => expect(filed.body).toEqual({ ...ask, plan: 'sha256-fixture' }));
    await waitFor(() => expect(open.querySelector('[data-adding]')).not.toBeNull());
    atRest();
  },
};

/** Another factory picked after: its own add-ons are asked about again, and none is moved unasked. */
export const OtherFactory: Story = {
  play: async () => {
    const open = await withThem();
    await pick(open, 'mill');
    await waitFor(() => expect(open.querySelector('[data-fix-press]')).not.toBeNull());
    await expect(filed.previewed).toEqual({ addOns: [WRITER] });
    await waitFor(() => expect(open.querySelector('[data-upgrade-plan]')).toBeNull());
    atRest();
  },
};

/** The window left and come back to: the way out stays as it is, the focus on its press, and nothing is asked again. */
export const WindowBack: Story = {
  play: async () => {
    const open = await picked('data-fix-press');
    const press = open.querySelector<HTMLElement>('[data-fix-press]')!;
    press.focus();
    filed.previewed = null;
    window.dispatchEvent(new Event('visibilitychange'));
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
    await expect(open.querySelector('[data-fix-press]')).toBe(press);
    await expect(open.querySelector('[data-add-on-reading]')).toBeNull();
    await expect(document.activeElement).toBe(press);
    await expect(filed.previewed).toBeNull();
    atRest();
  },
};

/** What holds the dry runs of a story until it lets them go. */
const held: { until: Promise<void> | null; go: () => void } = { until: null, go: () => undefined };

/** Holds each dry run asked from now. */
const hold = () => {
  held.until = new Promise((go) => {
    held.go = go;
  });
};

/** The api with a filing refused since its plan has moved, a dry run answered once it is let go. */
const REFUSED_FILING = [
  http.post('/api/factories/:name/upgrade', async ({ request }) => {
    if (new URL(request.url).searchParams.has('dryRun')) await held.until;
  }),
  upgradeHandler(addPlan({ addOns: [{ ...WRITER, to: '1.0.0' }] }), STALE),
];

/** Files the plan in the sheet `open`, which is refused. */
const file = async (open: HTMLElement) => {
  await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
  await userEvent.click(open.querySelector<HTMLElement>('[data-upgrade-press]')!);
  await waitFor(() => expect(open.querySelector('[data-refused]')).toHaveTextContent('Not filed'));
};

/** The open sheet, once the filing of the add to forge is refused. */
const filingRefused = async () => {
  held.until = null;
  const open = await picked('data-upgrade-press');
  await file(open);
  return open;
};

/** Presses the way out of a refused filing in the sheet `open`, whose dry run is held: the refusal stays, its press pending. */
const previewAgain = async (open: HTMLElement) => {
  await userEvent.click(await within(open).findByRole('button', { name: 'Preview it' }));
  await waitFor(() => expect(open.querySelector('[data-fix-press] [data-pending]')).not.toBeNull());
  await expect(open.querySelector('[data-refused]')).toHaveTextContent('Not filed');
};

/** A refused filing previewed again: the plan comes and takes the focus; refused once more, the refusal stays with its press pending. */
export const FilingPressed: Story = {
  parameters: { msw: { handlers: REFUSED_FILING } },
  play: async () => {
    const open = await filingRefused();
    hold();
    await previewAgain(open);
    held.go();
    await waitFor(() => expect(open.querySelector('[data-refused]')).toBeNull());
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-upgrade-plan'));
    await file(open);
    hold();
    await previewAgain(open);
    atRest();
  },
};

/** Another factory picked after a refused filing: the refusal was of the first, and goes with it. */
export const OtherAfterFiling: Story = {
  parameters: { msw: { handlers: REFUSED_FILING } },
  play: async () => {
    const open = await filingRefused();
    await pick(open, 'mill');
    await waitFor(() => expect(open.querySelector('[data-refused]')).toBeNull());
    await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
    atRest();
  },
};

/** The plan of the add with night-shift gone. */
const PLAN_WITHOUT = addPlan({
  addOns: [
    { ...WRITER, to: '1.0.0' },
    { name: 'night-shift', from: '1.0.0' },
  ],
});

/** An add-on no move settles: gone without in one press, with everything else the add asked; another factory is asked again. */
export const AddOnStuck: Story = {
  parameters: { msw: { handlers: [upgradeHandler(PLAN_WITHOUT, undefined, STUCK)] } },
  play: async () => {
    const open = await picked('data-fix-press');
    await userEvent.click(within(open).getByRole('button', { name: 'Go without night-shift' }));
    await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
    await expect(filed.previewed).toEqual({ addOns: [WRITER], detach: ['night-shift'] });
    await pick(open, 'mill');
    await waitFor(() => expect(open.querySelector('[data-fix-of="Go without night-shift"] [data-fix-press]')).not.toBeNull());
    await waitFor(() => expect(open.querySelector('[data-upgrade-plan]')).toBeNull());
    atRest();
  },
};
