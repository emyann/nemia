import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fn, waitFor, within } from 'storybook/test';
import { packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { upgradeHandler, upgradePlan } from '../../../.storybook/fixtures/applied';
import { Body } from '@/components/ui/ds';
import { addOnOffer } from '@/lib/addOnOffer';
import { AddOnSheet } from './AddOnSheet';

/**
 * The sheet that previews and files an add-on's attach or detach for one factory, over the api's dry run. The kit's sheet slides in;
 * nothing else moves.
 */
const meta: Meta<typeof AddOnSheet> = {
  title: 'Pages/AddOnSheet',
  tags: ['network', 'overlay'],
  component: AddOnSheet,
  parameters: { layout: 'fullscreen', msw: { handlers: [upgradeHandler(upgradePlan({ addOns: [{ name: 'inspect', to: '1.2.0' }] }))] } },
  args: { addOn: 'inspect', factory: 'forge', offer: addOnOffer('inspect', { template: null }), onClose: fn() },
  render: (args) => (
    <div className="p-6">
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

/** Add: the dry run's plan, and the press that files it. */
export const Adding: Story = {
  play: async () => {
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
    await waitFor(() => expect(sheet.querySelector('[data-upgrade-press]')).toHaveTextContent('Add'));
  },
};

/** Remove: the plan of a detach, and the press that files it. */
export const Removing: Story = {
  args: { offer: addOnOffer('inspect', { template: { addOns: [{ name: 'inspect', version: '1.2.0' }] } }) },
  parameters: { msw: { handlers: [upgradeHandler(upgradePlan({ addOns: [{ name: 'inspect', from: '1.2.0' }] }))] } },
  play: async () => {
    const sheet = await within(document.body).findByRole('dialog', { name: 'Remove inspect from forge' });
    await waitFor(() => expect(sheet.querySelector('[data-upgrade-press]')).toHaveTextContent('Remove'));
  },
};

/** The api refuses the dry run: its words are shown, and no press is offered. */
export const Refused: Story = {
  parameters: {
    msw: {
      handlers: [
        http.post('*/api/factories/:name/upgrade', () =>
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
