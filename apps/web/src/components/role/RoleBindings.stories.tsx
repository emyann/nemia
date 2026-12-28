import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { ACCESS_BINDINGS, accessStands, acts, ESCALATES, written } from '../../../.storybook/fixtures/roles';
import { settled } from '../../../.storybook/play';
import { heldBindingOf } from '@/lib/roles';
import { RoleBindings } from './RoleBindings';

/** The bindings a viewer may take users off: Take back pressed, and refused. */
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
