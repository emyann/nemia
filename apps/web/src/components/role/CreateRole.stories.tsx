import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { accessStands, acts, CLUSTER_ROLES, ESCALATES, FACTORY, written } from '../../../.storybook/fixtures/roles';
import { phone } from 'ui/stories/phone';
import { settled } from 'ui/stories/play';
import { CreateRole } from './CreateRole';

/** The dialog that creates a role, open: at rest, two rules sent, a name taken, refused, for the whole store, and in a narrow window. */
const meta: Meta<typeof CreateRole> = {
  title: 'Factory/CreateRole',
  component: CreateRole,
  tags: ['network', 'overlay'],
  parameters: { msw: acts() },
  beforeEach: accessStands,
  render: (args) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CreateRole {...args} />
    </div>
  ),
  args: { factory: FACTORY, taken: ['reviewer', 'signer'], isOpen: true, onClose: fn() },
};
export default meta;

type Story = StoryObj<typeof CreateRole>;

/** The dialog, once it is drawn. */
const opened = async () => within(await within(document.body).findByRole('dialog', { name: 'Create a role' }));

/** The fields of the rule numbered `at`, from 1. */
const ruleAt = async (at: number) => within(await (await opened()).findByRole('group', { name: `Rule ${at}` }));

/** Picks `resource` for the rule numbered `at`, by typing it and pressing its suggestion. */
const picks = async (at: number, resource: string) => {
  const field = (await ruleAt(at)).getByRole('combobox', { name: 'Resource' });
  await userEvent.clear(field);
  await userEvent.type(field, resource);
  await userEvent.click(await within(document.body).findByRole('option', { name: resource }));
};

/** The resources offered for the rule numbered `at` as its field stands, its list opened and folded again. */
const offeredAt = async (at: number) => {
  const field = (await ruleAt(at)).getByRole('combobox', { name: 'Resource' });
  await userEvent.click(field);
  await userEvent.keyboard('{ArrowDown}');
  const offered = (await within(document.body).findAllByRole('option')).map((one) => one.textContent);
  await userEvent.keyboard('{Escape}');
  return offered;
};

/** The verbs the rule numbered `at` offers, each with whether it is ticked. */
const verbsAt = async (at: number) =>
  (await ruleAt(at))
    .queryAllByRole<HTMLInputElement>('checkbox')
    .map((one) => `${one.closest('label')?.textContent}${one.checked ? ' ✓' : ''}`);

/** Ticks `verb` in the rule numbered `at`. */
const ticks = async (at: number, verb: string) => userEvent.click((await ruleAt(at)).getByRole('checkbox', { name: verb }));

/** Nothing written: one rule to fill, no verb before its resource, and Create off. */
export const AtRest: Story = {
  play: async () => {
    const dialog = await opened();
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();
    await expect(await verbsAt(1)).toEqual([]);
    await settled(document.body);
  },
};

/**
 * Two rules written and sent: a resource offers the verbs it takes and no other, another resource clears the ticks, and what is sent is
 * the rules as picked.
 */
export const TwoRules: Story = {
  play: async ({ args }) => {
    const dialog = await opened();
    await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'file-approver');
    await picks(1, 'runs/approve');
    await expect(await verbsAt(1)).toEqual(['create']);
    await ticks(1, 'create');
    await picks(1, 'gates/answer');
    await expect(await verbsAt(1)).toEqual(['create']);
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();
    await ticks(1, 'create');
    await userEvent.type((await ruleAt(1)).getByRole('textbox', { name: 'Names' }), 'file-approver, signer');
    await userEvent.click(dialog.getByRole('button', { name: 'Add a rule' }));
    await picks(2, 'runs');
    await expect(await offeredAt(2)).not.toContain('gates/answer');
    await ticks(2, 'list');
    await ticks(2, 'get');
    await userEvent.click(dialog.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    await expect(written).toEqual([
      {
        at: 'roles/file-approver',
        body: {
          rules: [
            { resources: ['gates/answer'], resourceNames: ['file-approver', 'signer'], verbs: ['create'] },
            { resources: ['runs'], resourceNames: [], verbs: ['get', 'list'] },
          ],
        },
      },
    ]);
    await settled(document.body);
  },
};

/** A name a role of the factory has: said, and Create stays off whatever the rules. */
export const NameTaken: Story = {
  play: async () => {
    const dialog = await opened();
    await picks(1, 'runs');
    await ticks(1, 'get');
    await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'signer');
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('Name taken');
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();
    await settled(document.body);
  },
};

/** Refused: the api's words in the dialog, which stays with what was written. */
export const Refused: Story = {
  parameters: { msw: acts({ refused: ESCALATES }) },
  play: async ({ args }) => {
    const dialog = await opened();
    await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'signer-too');
    await picks(1, 'runs');
    await ticks(1, 'get');
    await userEvent.click(dialog.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(document.body.querySelector('[data-refused]')).toHaveTextContent(ESCALATES));
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('signer-too');
    await expect(await verbsAt(1)).toContain('get ✓');
    await expect(args.onClose).not.toHaveBeenCalled();
    await settled(document.body);
  },
};

/** The name taken since the page was read: read again before the write, it is refused in words, and nothing is written. */
export const TakenSince: Story = {
  args: { taken: [] },
  play: async ({ args }) => {
    const dialog = await opened();
    await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'signer');
    await picks(1, 'runs');
    await ticks(1, 'get');
    await userEvent.click(dialog.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(
        dialog
          .getAllByRole('alert')
          .map((one) => one.textContent)
          .join(''),
      ).toMatch(/signer/),
    );
    await expect(written).toEqual([]);
    await expect(args.onClose).not.toHaveBeenCalled();
    await settled(document.body);
  },
};

/** For the whole store: a name one of its roles has, a built-in one's too, is said taken, and a free one writes a role of the store. */
export const ForTheStore: Story = {
  args: { factory: null, taken: CLUSTER_ROLES.map((role) => role.metadata.name) },
  play: async ({ args }) => {
    const dialog = await opened();
    const name = dialog.getByRole('textbox', { name: 'Name' });
    await picks(1, 'runs');
    await ticks(1, 'get');
    await userEvent.type(name, 'view');
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('Name taken');
    await userEvent.type(name, 'er');
    await userEvent.click(dialog.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    await expect(written).toEqual([
      { at: 'clusterroles/viewer', body: { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }] } },
    ]);
    await settled(document.body);
  },
};

/** Two rules in a phone's window: the fields stack, the dialog scrolls inside itself, and a rule removed leaves the focus on Add. */
export const Narrow: Story = {
  beforeEach: phone,
  play: async () => {
    const dialog = await opened();
    await picks(1, 'runs');
    const add = dialog.getByRole('button', { name: 'Add a rule' });
    await userEvent.click(add);
    await userEvent.click(add);
    await userEvent.click(dialog.getByRole('button', { name: 'Remove rule 3' }));
    await expect(add).toHaveFocus();
    await waitFor(() => expect(document.body.querySelectorAll('[data-rule-draft]')).toHaveLength(2));
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    await settled(document.body);
  },
};
