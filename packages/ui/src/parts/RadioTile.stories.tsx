import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { RadioTile, RadioTileGroup } from './RadioTile.tsx';

/** The tiles a story draws: three workflows, the last of which cannot be picked. */
type Tiles = { chosen: string | null; layout: 'row' | 'column'; width: number };

/** One choice among a few that has consequences, each a tile with its title and its line. What moves: the choice, once, as it is made. */
const meta: Meta<Tiles> = {
  title: 'Look/RadioTile',
  args: { chosen: null, layout: 'column', width: 420 },
  render: ({ chosen, layout, width }) => (
    <div style={{ width, padding: 8 }}>
      <RadioTileGroup label="Workflow" defaultValue={chosen} layout={layout}>
        <RadioTile value="build" title="build" description="An intent to main, through a design and a review." />
        <RadioTile value="quick" title="quick" description="A card that needs no design, implemented then reviewed." />
        <RadioTile value="janitor" title="janitor" isDisabled description="The step clean has no agent: hire one into it first." />
      </RadioTileGroup>
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The tile around a radio: the label that is pressed. */
const tileOf = (radio: HTMLElement) => radio.closest('label')!;

/** Three settings that are ranked, one of them chosen, as a place `width` wide lays them out. */
const Setting = ({ width }: { width: number }) => (
  <div style={{ width, padding: 8 }}>
    <RadioTileGroup label="Trust" defaultValue="trusted">
      <RadioTile value="official" rank={{ level: 3, of: 3 }} title="Official" description="The vendor's own catalog." />
      <RadioTile value="trusted" rank={{ level: 2, of: 3 }} title="Trusted" description="You read it and rely on it." />
      <RadioTile
        value="unreviewed"
        rank={{ level: 1, of: 3 }}
        title="Unreviewed"
        description="Nobody has looked at it. What it runs is filed by you alone."
      />
    </RadioTileGroup>
  </div>
);

/** The style of a tile's edge, solid or dashed. */
const edgeOf = (radio: HTMLElement) => getComputedStyle(tileOf(radio).querySelector('[data-tile-edge]')!).borderTopStyle;

/** How many different places `side` of the boxes takes: one where they stand in a line along it. */
const places = (boxes: readonly DOMRect[], side: 'left' | 'top') => new Set(boxes.map((box) => Math.round(box[side]))).size;

/**
 * None chosen yet: the group is one tab stop, and the arrow keys move the choice from tile to tile, past the one disabled. A tile's
 * number is no part of its name.
 */
export const NoneChosen: Story = {
  play: async ({ canvas, userEvent }) => {
    const radios = canvas.getAllByRole('radio');
    for (const radio of radios) await expect(radio).not.toBeChecked();
    await expect(radios[2]).toBeDisabled();
    await expect(radios[0]).toHaveAccessibleName(/^build/);
    await expect(tileOf(radios[0]).querySelector('[data-tile-index]')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.tab();
    await expect(radios[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(radios[1]).toBeChecked();
    await userEvent.keyboard('{ArrowDown}');
    await expect(radios[0]).toBeChecked();
    await expect(radios[1]).not.toBeChecked();
    atRest();
  },
};

/** One chosen: it alone wears the cut, the ticks and the rail, and pressing another tile anywhere chooses it instead. */
export const Chosen: Story = {
  args: { chosen: 'build' },
  play: async ({ canvas, userEvent }) => {
    const [build, quick] = canvas.getAllByRole('radio');
    await expect(build).toBeChecked();
    await userEvent.click(tileOf(quick));
    await expect(quick).toBeChecked();
    await expect(build).not.toBeChecked();
    atRest();
  },
};

/** The keyboard's focus on the chosen tile: the ring follows its cut, and the ticks give way to it. */
export const Focused: Story = {
  args: { chosen: 'build' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getAllByRole('radio')[0]).toHaveFocus();
  },
};

/**
 * Where each has about 14rem, all side by side, as tall as the tallest, no rail; each tick stands outside the tile, cut by nothing. Its
 * choices being ranked, each leads with pips in place of its number, which its name leaves out, and at rest its edge is as firm as its
 * rank.
 */
export const InARow: StoryObj<typeof Setting> = {
  args: { width: 796 },
  render: (args) => <Setting {...args} />,
  play: async ({ canvas, canvasElement }) => {
    const tiles = canvas.getAllByRole('radio').map(tileOf);
    await expect(
      places(
        tiles.map((tile) => tile.getBoundingClientRect()),
        'top',
      ),
    ).toBe(1);
    const chosen = tiles[1];
    await expect(tiles.map((tile) => tile.querySelectorAll('[data-tile-rank] [data-pip="filled"]').length)).toEqual([3, 2, 1]);
    await expect(canvasElement.querySelector('[data-tile-index]'), 'no number beside a rank').toBeNull();
    await expect(canvas.getAllByRole('radio').map(edgeOf)).toEqual(['solid', 'solid', 'dashed']);
    for (const [i, name] of [/^Official\s?, 3 of 3/, /^Trusted\s?, 2 of 3/, /^Unreviewed\s?, 1 of 3/].entries())
      await expect(canvas.getAllByRole('radio')[i], 'its name says its title, then its level').toHaveAccessibleName(name);
    await expect(chosen.querySelector('[data-tile-rail]')).not.toBeVisible();
    const box = chosen.getBoundingClientRect();
    const ticks = [...chosen.querySelectorAll('[data-tile-tick]')].map((tick) => tick.getBoundingClientRect());
    await expect(ticks).toHaveLength(3);
    for (const tick of ticks) await expect(tick.left < box.left || tick.right > box.right || tick.bottom > box.bottom).toBe(true);
    for (let at = chosen as HTMLElement | null; at && at !== canvasElement; at = at.parentElement)
      await expect(getComputedStyle(at).overflow, 'nothing around a tile clips it').toBe('visible');
  },
};

/** The same with less room: all stacked, never two and one, the chosen one with its rail. */
export const TooNarrowForARow: StoryObj<typeof Setting> = {
  ...InARow,
  args: { width: 476 },
  play: async ({ canvas }) => {
    const tiles = canvas.getAllByRole('radio').map(tileOf);
    await expect(
      places(
        tiles.map((tile) => tile.getBoundingClientRect()),
        'left',
      ),
    ).toBe(1);
    await expect(tiles[1].querySelector('[data-tile-rail]')).toBeVisible();
  },
};

/** In a narrow column. */
export const Narrow: StoryObj<typeof Setting> = { ...TooNarrowForARow, args: { width: 352 } };

/** Two ranked choices: neither leads with anything, the lesser one's edge is dashed, and chosen it is as full as any chosen tile's. */
export const RankedOfTwo: Story = {
  render: ({ width }) => (
    <div style={{ width, padding: 8 }}>
      <RadioTileGroup label="Access" defaultValue="rw" layout="column">
        <RadioTile value="ro" rank={{ level: 1, of: 2 }} title="Read-only" />
        <RadioTile value="rw" rank={{ level: 2, of: 2 }} title="Writable" />
      </RadioTileGroup>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const [least, most] = canvas.getAllByRole('radio');
    await expect(canvasElement.querySelector('[data-tile-index], [data-tile-rank]')).toBeNull();
    await expect([edgeOf(least), edgeOf(most)]).toEqual(['dashed', 'solid']);
    await userEvent.click(tileOf(least));
    await expect(edgeOf(least), 'the chosen edge is full whatever its rank').toBe('solid');
    await userEvent.click(tileOf(most));
    atRest();
  },
};

/** A gate's question: each option under the letter it is answered by, which is read, and the asker's pick saying so. */
export const Question: Story = {
  args: { width: 640 },
  render: ({ width }) => (
    <div style={{ width, padding: 8 }}>
      <RadioTileGroup label="Should this change also dim a disabled tab?" defaultValue="keep" layout="column">
        <RadioTile
          value="keep"
          letter="a"
          note="Its pick"
          title="Keep it as it is"
          description="Nothing repaints in this change. The fault stays until a card of its own fixes it."
        />
        <RadioTile value="fix" letter="b" title="Fix it here" description="Disabled tabs turn to 38% at the next release." />
      </RadioTileGroup>
    </div>
  ),
  play: async ({ canvas }) => {
    const [keep, fix] = canvas.getAllByRole('radio');
    await expect(keep).toHaveAccessibleName(/^a Keep it as it is Its pick/);
    await expect(fix).toHaveAccessibleName(/^b Fix it here/);
  },
};

/** A choice still out: the tile asked for draws the look's wait, the one before stays chosen, and no press and no arrow chooses another. */
export const ChoiceOut: Story = {
  render: () => (
    <div style={{ width: 316, padding: 8 }}>
      <RadioTileGroup label="Workflow" value="build" pending>
        <RadioTile value="build" title="build" description="Through a design and a review." />
        <RadioTile value="quick" title="quick" description="Implemented, then reviewed." pending />
      </RadioTileGroup>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const [build, quick] = canvas.getAllByRole('radio');
    await userEvent.click(tileOf(quick));
    await userEvent.keyboard('{ArrowDown}');
    await expect(build).toBeChecked();
    await expect(quick).not.toBeChecked();
    await expect(tileOf(quick).querySelector('[data-pending]')).not.toBeNull();
    await expect(tileOf(build).querySelector('[data-pending]')).toBeNull();
    atRest();
  },
};
