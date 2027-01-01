import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** What the template's own view says of a home that holds files nobody owns. Nothing moves: no press of the person's brings it. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootHome',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The home holds files nobody owns: the condition names each, a long path cut in its middle, and the command that proposes their removal.
 */
export const HomeUnowned: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(
        millFactory({
          template: {
            source: 'builtin:mill',
            version: '2.0.0',
            settings: {},
            applied: '2.0.0',
            conditions: [
              { type: 'Applied', status: 'True', reason: 'Rendered', message: 'the template is applied at 2.0.0' },
              {
                type: 'HomeOwned',
                status: 'False',
                reason: 'UnownedFiles',
                message:
                  'The home holds settings.json, rules/grinding/n…ling-the-finest-flour.md, which belong to nobody: a home holds its page and its skills alone. Propose their removal: nemia propose -n mill --title \'Remove home files\' --objects \'[{"kind":"Factory","metadata":{"name":"mill"},"spec":{"homeFiles":{"settings.json":null,"rules/grinding/notes-on-milling-the-finest-flour.md":null}}}]\'',
              },
            ],
          },
        }),
        {},
      ),
      width,
    ),
  play: async ({ canvasElement }) => {
    const row = await waitFor(() => canvasElement.querySelector('[data-condition="HomeOwned"]') ?? Promise.reject(new Error('no row')));
    await expect(row.hasAttribute('data-amiss')).toBe(true);
    await expect(row.textContent).toContain('nemia propose -n mill');
    await expect(row.scrollWidth).toBe(row.clientWidth);
  },
};

/** The same, in a narrow column: the command wraps, and nothing is cut. */
export const HomeUnownedNarrow: Story = { ...HomeUnowned, args: { width: 360 } };
