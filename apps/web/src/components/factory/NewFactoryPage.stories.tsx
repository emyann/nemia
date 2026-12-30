import { Suspense } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { catalogsServed } from '../../../.storybook/fixtures/catalogs';
import { factoriesHeld, templatesServed } from '../../../.storybook/fixtures/templates';
import { narrowColumn, readingColumn } from '../../../.storybook/reading';
import { NewFactoryPage } from './NewFactoryPage';

/** The New factory page's body, its reads and its create answered by MSW, in the frame's reading column. */
const meta: Meta<typeof NewFactoryPage> = {
  tags: ['network'],
  title: 'Pages/New factory',
  component: NewFactoryPage,
  decorators: [readingColumn],
  args: { asked: 'sdlc' },
  parameters: { msw: [...templatesServed, ...catalogsServed([]), ...factoriesHeld(['shop'])], at: '/new-factory?template=sdlc' },
  render: (args) => (
    <Suspense fallback={<p>Reading…</p>}>
      <NewFactoryPage {...args} />
    </Suspense>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Opened from sdlc's page, wide: the form capped at the reading measure, sdlc chosen, the name focused. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-new-factory]')).not.toBeNull(), { timeout: 5000 });
    await expect(canvasElement.querySelector('[data-template-offer="sdlc"]')).toHaveAttribute('data-selected', 'true');
    await expect(within(canvasElement).getByRole('textbox', { name: /^Name/ })).toHaveFocus();
  },
};

/** The same page at a phone's width, 360 px: it stacks, and nothing clips or scrolls sideways. */
export const Narrow: Story = { ...Wide, decorators: [narrowColumn] };

/** Created: the page goes on to the new factory's first folder. */
export const Created: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-new-factory]')).not.toBeNull(), { timeout: 5000 });
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: /^Name/ }), 'my-app{Enter}');
    const ground = canvasElement.querySelector('[data-story-ground]');
    await waitFor(() => expect(ground).toHaveAttribute('data-at', '/factories/my-app/first-folder'), { timeout: 5000 });
  },
};
