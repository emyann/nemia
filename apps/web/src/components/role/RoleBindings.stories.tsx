import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import {
  ACCESS_BINDINGS,
  ACCESS_CLUSTER_BINDINGS,
  accessStands,
  acts,
  bindingOf,
  ESCALATES,
  written,
} from '../../../.storybook/fixtures/roles';
import { inHours, user } from '../../../.storybook/gateRole';
import { settled } from 'ui/stories/play';
import { heldBindingOf } from '@/lib/roles';
import { RoleBindings } from './RoleBindings';

/** The bindings a viewer may take users off: Take back pressed, refused, and holds that end. */
const meta: Meta<typeof RoleBindings> = {
  title: 'Factory/RoleBindings',
  component: RoleBindings,
  tags: ['network'],
  parameters: { msw: acts() },
  beforeEach: accessStands,
  args: { bindings: ACCESS_BINDINGS.map(heldBindingOf), mayHandOn: () => true },
};
export default meta;

type Story = StoryObj<typeof RoleBindings>;

/** A binding whose name is not its role's: Take back writes that binding, whoever else it names kept, and the cell keeps the focus. */
export const TakeBack: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Take back signer from kim' }));
    await waitFor(() =>
      expect(written).toEqual([
        {
          at: 'rolebindings/signers',
          body: {
            roleRef: { kind: 'Role', name: 'signer' },
            subjects: [
              { kind: 'User', name: 'owner' },
              { kind: 'Agent', name: 'critic' },
            ],
          },
        },
      ]),
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(canvasElement.querySelector('[data-binding="signers"] [data-binding-subjects]')),
    );
    await settled(canvasElement);
  },
};

/** The store's bindings: Take back writes the one of every factory, and `owner` stays on it. */
export const TakeBackStoreWide: Story = {
  args: { bindings: ACCESS_CLUSTER_BINDINGS.map(heldBindingOf) },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Take back operator from kim' }));
    await waitFor(() =>
      expect(written).toEqual([
        {
          at: 'clusterrolebindings/operators',
          body: { roleRef: { kind: 'ClusterRole', name: 'operator' }, subjects: [{ kind: 'User', name: 'owner' }] },
        },
      ]),
    );
    await waitFor(() =>
      expect(document.activeElement, 'the cell takes the focus once the write is answered').toBe(
        canvasElement.querySelector('[data-binding="operators"] [data-binding-subjects]'),
      ),
    );
    await settled(canvasElement);
  },
};

/** Refused: the api's words under the table, and the user still listed. */
export const Refused: Story = {
  parameters: { msw: acts({ refused: ESCALATES }) },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Take back signer from kim' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent(ESCALATES));
    await expect(canvasElement.querySelector('[data-binding="signers"]')).toHaveTextContent('user kim');
    await settled(canvasElement);
  },
};

/** A binding that gives a role until an end, one passed, and with none. */
const ENDING = [bindingOf('signer', 'signer', [user('kim', inHours(6)), user('lee', inHours(-1)), user('sam')])].map(heldBindingOf);

/** A hold that ends, one that has ended and one with no end: each is said, and all three can be taken back. */
export const Ending: Story = {
  args: { bindings: ENDING },
  play: async ({ canvas, canvasElement }) => {
    const said = [...canvasElement.querySelectorAll('[data-binding-subject]')].map((one) => one.textContent);
    await expect(said[0]).toMatch(/^user kim until /);
    await expect(said[1]).toMatch(/^user lee ended /);
    await expect(said[2]).toBe('user sam');
    await expect(canvas.getAllByRole('button', { name: /^Take back/ })).toHaveLength(3);
  },
};

/** The same in a 360 px column, the table scrolled in its own box to whom it names: each end is whole in its cell, and the page stands. */
export const EndingNarrow: Story = {
  ...Ending,
  decorators: [
    (Drawn) => (
      <div data-column style={{ width: 360 }}>
        <Drawn />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const column = canvasElement.querySelector('[data-column]')!;
    const table = canvasElement.querySelector('[data-framed-end]')!;
    table.scrollLeft = table.scrollWidth;
    const box = table.getBoundingClientRect();
    const ends = [...canvasElement.querySelectorAll('[data-hold-end]')].map((one) => one.getBoundingClientRect());
    await expect(ends).toHaveLength(2);
    for (const end of ends) {
      await expect(end.left).toBeGreaterThanOrEqual(box.left);
      await expect(end.right).toBeLessThanOrEqual(box.right);
    }
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};
