import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { addOnOffer } from '@/lib/addOnOffer';
import { packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { BEHIND, filed, MOVES, PLANNED_MOVES, upgradeHandler, upgradePlan } from '../../../.storybook/fixtures/applied';
import { phone } from '../../../.storybook/phone';
import { atRest } from '../../../.storybook/play';
import { AddOnSheet } from './AddOnSheet';

/**
 * The sheet that previews and files an add-on's attach or detach for one factory. Its plan, its press and its filing are held by the
 * add-on page's stories, which open it; here only the states they do not reach, a dry run the api refuses and the add-ons it says must
 * move too. The kit's sheet slides in; the add-ons to move and the plan each rise in once, and at once under reduced motion.
 */
const meta: Meta<typeof AddOnSheet> = {
  title: 'Pages/AddOnSheet',
  tags: ['network', 'overlay'],
  component: AddOnSheet,
  parameters: { layout: 'fullscreen' },
  args: { addOn: 'inspect', factory: 'forge', offer: addOnOffer('inspect', { template: null }), onClose: fn() },
  render: (args) => (
    <div className="min-h-svh p-6">
      <Body size="medium" component="p">
        The add-on's page, behind the sheet.
      </Body>
      <AddOnSheet {...args} />
    </div>
  ),
  decorators: [
    (Story) => (
      <QueryClientProvider client={packagesSeeded()}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The api refuses the dry run: its words are shown, and no press is offered. */
export const Refused: Story = {
  parameters: {
    msw: {
      handlers: [
        http.post('/api/factories/:name/upgrade', () =>
          HttpResponse.json(
            { kind: 'Status', status: 'Failure', message: 'inspect goes into the template mill.', code: 409 },
            { status: 409 },
          ),
        ),
      ],
    },
  },
  play: async () => {
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
    await waitFor(() => expect(sheet.querySelector('[data-refused]')).toHaveTextContent('inspect goes into the template mill.'));
    await expect(sheet.querySelector('[data-upgrade-press]')).toBeNull();
  },
};

/** The plan of the add with the factory's other add-ons moved, its template kept at its version. */
const PLAN = upgradePlan({ name: 'forge', from: '2.0.0', to: '2.0.0', addOns: [{ name: 'inspect', to: '1.2.0' }, ...PLANNED_MOVES] });

/** The factory's other add-ons must move too: the dry run is refused until they are asked. */
const behind = { msw: { handlers: [upgradeHandler(PLAN, undefined, BEHIND)] } };

/** The sheet once it names the add-ons to move. */
const needing = async () => {
  const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
  await waitFor(() => expect(sheet.querySelector('[data-upgrade-moves-press]')).not.toBeNull());
  return sheet;
};

/** The sheet once the add is previewed with them. */
const withThem = async () => {
  const sheet = await needing();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Preview with them' }));
  await waitFor(() => expect(sheet.querySelector('[data-upgrade-plan]')).not.toBeNull());
  await waitFor(() => expect(sheet.querySelector('[data-upgrade-moves]')).toBeNull());
  return sheet;
};

/** Nothing of the sheet runs past the window. */
const fits = async () => {
  const sheet = await within(document.body).findByRole('dialog');
  await expect(sheet.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
  await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
};

/** The factory's other add-ons must move too: each with its versions, and the one press that previews the add with them. */
export const NeedsAddOns: Story = {
  parameters: behind,
  play: async () => {
    const sheet = await needing();
    const moves = [...sheet.querySelectorAll('[data-upgrade-move]')].map((li) => li.textContent);
    await expect(moves).toEqual(['night-shift 1.0.0 → 2.2.0', 'weigh-twice 2.0.0 → 2.2.0']);
    await expect(sheet.querySelector('[data-refused]')).toBeNull();
    await expect(sheet.querySelector('[data-upgrade-press]')).toBeNull();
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
  parameters: behind,
  play: async () => {
    const sheet = await withThem();
    await expect(filed.previewed).toEqual({ addOns: [{ name: 'inspect' }, ...MOVES.map((one) => one.given)] });
    const lines = [...sheet.querySelectorAll('[data-plan-section="addons"] li')].map((li) => li.textContent);
    await expect(lines).toEqual(['Attach inspect 1.2.0', 'Move night-shift 1.0.0 → 2.2.0', 'Move weigh-twice 2.0.0 → 2.2.0']);
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-plan-versions'));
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

/** Filed: the add and the moves previewed go together, under the plan's digest, and the sheet closes. */
export const FiledWithAddOns: Story = {
  parameters: behind,
  play: async ({ args }) => {
    filed.body = null;
    const sheet = await withThem();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(filed.body).toEqual({ addOns: [{ name: 'inspect' }, ...MOVES.map((one) => one.given)], plan: 'sha256-fixture' }),
    );
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    atRest();
  },
};
