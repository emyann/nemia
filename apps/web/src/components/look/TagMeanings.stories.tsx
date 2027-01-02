import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tag } from 'ui/ds';
import type { Hue } from 'ui/facts/meaning';
import { CutTag } from 'ui/parts';

/** Each hue with a word it says. */
const HUES: readonly { hue: Hue; word: string }[] = [
  { hue: 'yours', word: 'Your move' },
  { hue: 'alive', word: 'At work' },
  { hue: 'failure', word: 'Failed' },
  { hue: 'grey', word: 'To come' },
  { hue: 'sage', word: 'Done' },
];

/** The sizes a tag is drawn at: on a run's small mark, in a line, and at a section's head. */
const SIZES = ['h-5 px-1.5', undefined, 'h-8 px-3'] as const;

/**
 * The kit's tag in the meanings' colours, which the look adds to its recipe (`tag.recipe.ts`) with `ink`, the variant that has no ground
 * and no border. The kit's own colours are in the kit's stories.
 */
const meta: Meta<typeof Tag> = {
  title: 'Look/TagMeanings',
  component: Tag,
  args: { variant: 'tonal' },
  render: ({ variant }) => (
    <div className="flex flex-wrap items-center gap-3 bg-surface-container-low p-4">
      {HUES.map(({ hue, word }) => (
        <Tag key={hue} variant={variant} color={hue}>
          {word}
        </Tag>
      ))}
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Tag>;

/** Each meaning's container under its ink: the quiet form. */
export const Tonal: Story = {};

/** Each meaning itself, under its own ink. */
export const Filled: Story = { args: { variant: 'filled' } };

/** Each meaning's ink alone. */
export const Ink: Story = { args: { variant: 'ink' } };

/** In the look's cut: with a ground, and as ink in the cut's own edge. */
export const Cut: Story = {
  render: () => (
    <div className="flex flex-col gap-3 bg-surface-container-low p-4">
      {(['tonal', 'filled', 'ink'] as const).map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-3">
          {HUES.map(({ hue, word }) => (
            <CutTag key={hue} edge={variant === 'ink'}>
              <Tag variant={variant} color={hue}>
                {word}
              </Tag>
            </CutTag>
          ))}
        </div>
      ))}
    </div>
  ),
};

/** The three sizes, plain, then cut beside the kit's own colour, the same height and type. */
export const Sizes: Story = {
  render: () => (
    <div className="flex flex-col gap-3 bg-surface-container-low p-4">
      {SIZES.map((size) => (
        <div key={size ?? 'kit'} className="flex flex-wrap items-center gap-3">
          <Tag color="alive" className={size}>
            At work
          </Tag>
          <CutTag>
            <Tag color="alive" className={size}>
              At work
            </Tag>
          </CutTag>
          <CutTag>
            <Tag variant="filled" color="primary" className={size}>
              Your move
            </Tag>
          </CutTag>
        </div>
      ))}
    </div>
  ),
};
