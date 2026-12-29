import type { Meta, StoryObj } from '@storybook/react-vite';
import { HttpResponse, http } from 'msw';
import { expect, waitFor } from 'storybook/test';
import { PICTURED } from '../../../.storybook/fixtures/addOns';
import { AddOnMark } from './AddOnMark';

/** An add-on's mark in the Library. Its picture and its plain mark are drawn in `Pages/AddOnsPage`, where they stand side by side. */
const meta: Meta<typeof AddOnMark> = {
  title: 'Pages/AddOnMark',
  tags: ['network'],
  component: AddOnMark,
  args: { addOn: PICTURED },
};
export default meta;

type Story = StoryObj<typeof AddOnMark>;

/** A picture that does not load: the plain mark, never a broken picture. */
export const Unread: Story = {
  parameters: { msw: { handlers: [http.get('/api/addons/:name/icon', () => new HttpResponse(null, { status: 404 }))] } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-add-on-mark="plain"] svg')).not.toBeNull());
    await expect(canvasElement.querySelector('img')).toBeNull();
  },
};
