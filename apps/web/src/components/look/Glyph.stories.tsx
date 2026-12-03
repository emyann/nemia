import type { Meta, StoryObj } from '@storybook/react-vite';
import { Body } from '@/components/ui/ds';
import { Glyph, type GlyphName } from './Glyph';

/** The navigation's glyphs: a grid of 24, a stroke of 1.5, square ends and mitred joins. */
const meta: Meta<typeof Glyph> = { title: 'Look/Glyph', component: Glyph };
export default meta;

const ALL: GlyphName[] = [
  'home',
  'waiting',
  'jump-to',
  'factory',
  'runs',
  'inbox',
  'mcp',
  'proposals',
  'workflows',
  'agents',
  'skills',
  'library',
  'stats',
  'settings',
  'tokens',
];

/** The fifteen glyphs, each over its name. */
export const EveryGlyph: StoryObj<typeof Glyph> = {
  args: { name: 'home', size: 44 },
  render: ({ size }) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 120px)', gap: 12 }}>
      {ALL.map((name) => (
        <div
          key={name}
          style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16, alignItems: 'flex-start' }}
          className="bg-surface-container-low text-on-surface"
        >
          <Glyph name={name} size={size} />
          <Body size="small" component="span" className="text-on-surface-variant">
            {name}
          </Body>
        </div>
      ))}
    </div>
  ),
};

/** Runs, at the sizes the sidebar draws. */
export const Sizes: StoryObj<typeof Glyph> = {
  args: { name: 'runs' },
  render: ({ name }) => (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28 }} className="text-on-surface">
      {[16, 18, 20, 24].map((size) => (
        <Glyph key={size} name={name} size={size} />
      ))}
    </div>
  ),
};
