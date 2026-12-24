import { useState } from 'react';
import { expect, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { atRest } from '../../../../.storybook/play';
import { column } from '../../../../.storybook/appliedTab';
import { TemplateTree } from './TemplateTree';
import type { TreeNode } from './model';

const STEPS: TreeNode[] = [
  { id: 'step:cast/pour', name: 'pour', glyph: 'step', word: 'smith', empty: false, children: [] },
  { id: 'step:cast/pack', name: 'pack', glyph: 'step', word: 'courier', empty: false, children: [] },
];

const ROOT: TreeNode = {
  id: 'template',
  name: 'mill',
  glyph: 'template',
  word: '1.0.0',
  empty: false,
  children: [
    {
      id: 'workflows',
      name: 'Workflows',
      glyph: 'workflows',
      word: '1',
      empty: false,
      children: [{ id: 'workflow:cast', name: 'cast', glyph: 'workflows', word: '2 steps', empty: false, children: STEPS }],
    },
    { id: 'skills', name: 'Skills', glyph: 'skills', word: 'None', empty: true, children: [] },
  ],
};

/** The tree holding its own pick, as the tab holds it in the address. */
function Picking({ width }: { width: number }) {
  const [selected, setSelected] = useState('template');
  return column(width, <TemplateTree root={ROOT} selected={selected} onPick={setSelected} />);
}

/**
 * The tree of what a template brings: each branch with its count, an empty one dimmed; as a branch opens its chevron turns and the rows
 * travel.
 */
const meta: Meta<typeof Picking> = {
  title: 'Factory/TemplateTree',
  component: Picking,
  args: { width: 360 },
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The tree at 360 pixels: workflows open, the branch with nothing in it dimmed, a press picks a node. */
export const Narrow: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await within(canvasElement).findByRole('treegrid', { name: 'What the template brings' });
    await expect(
      canvasElement.querySelector('[data-template-node="skills"]')?.hasAttribute('data-empty'),
      'an empty branch is dimmed',
    ).toBe(true);
    await userEvent.click(canvasElement.querySelector('[data-template-node="skills"]') as HTMLElement);
    await expect(canvasElement.querySelector('[data-template-node="skills"]')?.getAttribute('aria-selected')).toBe('true');
    atRest();
  },
};

/** The same in a wide column. */
export const Wide: Story = { args: { width: 480 } };
