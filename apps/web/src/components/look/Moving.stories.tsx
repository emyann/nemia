import { useState, type JSX } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { Body, Button, Cell, Column, Row, Table, TableBody, TableHeader } from '@/components/ui/ds';
import type { PageWay } from '@/lib/motion';
import { CutFrame } from './CutFrame';
import { Choice, ChoiceGroup } from './ChoiceGroup';
import { Moving, MovingGroup, PageFade, SlideAlong } from './Moving';

/**
 * What moves on the board, by its motion rule: a card that comes or goes while the others close the gap, a row that rises in and folds, and
 * a page that comes in under a frame that stays. A story's pictures are drawn under reduced motion, so each shows the part at rest; the
 * look's browser tests (`test/e2e/motion.test.ts`) press each moving, and still.
 */
const meta: Meta = { title: 'Look/Moving' };
export default meta;

/** The number the items are drawn by: the ones that stay keep their place and name as others come and go. */
const names = (count: number) => Array.from({ length: count }, (_, at) => at + 1);

/** The two buttons that take an item away and bring one back, for a story's harness. */
function Controls({ count, onCount }: { count: number; onCount: (next: number) => void }) {
  return (
    <div className="flex gap-2">
      <Button variant="outlined" size="xsmall" onPress={() => onCount(Math.max(0, count - 1))}>
        Remove one
      </Button>
      <Button variant="outlined" size="xsmall" onPress={() => onCount(count + 1)}>
        Add one
      </Button>
    </div>
  );
}

/** The items a story holds, counted by what is drawn and not leaving. */
const standing = (root: HTMLElement) => root.querySelectorAll('[data-moving]:not([data-leaving])').length;

/** Cards in a grid: one removed, the others close the gap; one added, it rises in. */
export const Cards: StoryObj<{ count: number }> = {
  args: { count: 4 },
  render: ({ count }) => {
    const [shown, setShown] = useState(count);
    return (
      <div className="flex flex-col gap-4">
        <Controls count={shown} onCount={setShown} />
        <ul data-moving-box className="m-0 grid list-none grid-cols-2 gap-4 p-0">
          <MovingGroup>
            {names(shown).map((name) => (
              <Moving key={name} as="li" moved="card" data-moving className="min-w-0">
                <CutFrame size={24}>
                  <Body size="medium" className="m-0 p-4">
                    Card {name}
                  </Body>
                </CutFrame>
              </Moving>
            ))}
          </MovingGroup>
        </ul>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(standing(canvasElement)).toBe(4);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove one' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-moving]').length).toBe(3));
    await userEvent.click(canvas.getByRole('button', { name: 'Add one' }));
    await waitFor(() => expect(standing(canvasElement)).toBe(4));
    atRest();
  },
};

/** Rows in a frame: one removed, it fades and folds, and the frame follows. */
export const Rows: StoryObj<{ count: number }> = {
  args: { count: 3 },
  render: ({ count }) => {
    const [shown, setShown] = useState(count);
    return (
      <div className="flex flex-col gap-4">
        <Controls count={shown} onCount={setShown} />
        <CutFrame hue="yours">
          <ul data-moving-box className="m-0 list-none p-0">
            <MovingGroup>
              {names(shown).map((name) => (
                <Moving
                  key={name}
                  as="li"
                  moved="row"
                  data-moving
                  className="flex items-center border-b border-outline-variant px-4 py-3 last:border-b-0"
                >
                  <Body size="large" component="span">
                    Row {name}
                  </Body>
                </Moving>
              ))}
            </MovingGroup>
          </ul>
        </CutFrame>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(standing(canvasElement)).toBe(3);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove one' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-moving]').length).toBe(2));
    await userEvent.click(canvas.getByRole('button', { name: 'Add one' }));
    await waitFor(() => expect(standing(canvasElement)).toBe(3));
    atRest();
  },
};

/** Rows of the kit's table: one removed fades in place and is gone, the table closing at once; one added fades in. */
export const TableRows: StoryObj<{ count: number }> = {
  args: { count: 3 },
  render: ({ count }) => {
    const [shown, setShown] = useState(count);
    return (
      <div className="flex flex-col gap-4">
        <Controls count={shown} onCount={setShown} />
        <Table aria-label="Rows that come and go" density="dense" data-moving-box>
          <TableHeader>
            <Column isRowHeader>Name</Column>
          </TableHeader>
          <TableBody>
            <MovingGroup>
              {names(shown).map((name) => (
                <Moving
                  key={name}
                  as={Row}
                  render={(row) => <tr {...(row as JSX.IntrinsicElements['tr'])} />}
                  moved="row"
                  folds={false}
                  id={name}
                  data-moving
                >
                  <Cell>Row {name}</Cell>
                </Moving>
              ))}
            </MovingGroup>
          </TableBody>
        </Table>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(standing(canvasElement)).toBe(3);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove one' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-moving]').length).toBe(2));
    await userEvent.click(canvas.getByRole('button', { name: 'Add one' }));
    await waitFor(() => expect(standing(canvasElement)).toBe(3));
    atRest();
  },
};

/** Rows of the kit's table in another order, as a sort gives them: each is drawn in its new place at once, and none travels. */
export const TableOrder: StoryObj<{ count: number }> = {
  args: { count: 4 },
  render: ({ count }) => {
    const [order, setOrder] = useState(names(count));
    return (
      <div className="flex flex-col gap-4">
        <div className="flex">
          <Button variant="outlined" size="xsmall" onPress={() => setOrder([...order].reverse())}>
            Reverse
          </Button>
        </div>
        <Table aria-label="Rows in an order" density="dense">
          <TableHeader>
            <Column isRowHeader>Name</Column>
          </TableHeader>
          <TableBody>
            {order.map((name) => (
              <Row key={name} id={name} data-ordered={name}>
                <Cell>Row {name}</Cell>
              </Row>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const drawn = () => [...canvasElement.querySelectorAll<HTMLElement>('[data-ordered]')].map((row) => row.dataset.ordered);
    await expect(drawn()).toEqual(['1', '2', '3', '4']);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Reverse' }));
    await waitFor(() => expect(drawn()).toEqual(['4', '3', '2', '1']));
    atRest();
  },
};

/** A page's content, which comes in as the page changes, rising or along its tabs, under a head that stays. */
export const Page: StoryObj<{ page: number }> = {
  args: { page: 1 },
  render: ({ page }) => {
    const [{ at, way }, setAt] = useState<{ at: number; way: PageWay }>({ at: page, way: 'rise' });
    const go = (to: number, by: PageWay) => () => setAt({ at: to, way: by });
    return (
      <div className="flex flex-col gap-4">
        <div data-page-head className="flex items-center gap-4">
          <Body size="large" component="span">
            The head
          </Body>
          <Button variant="outlined" size="xsmall" onPress={go(at + 1, 'rise')}>
            Next page
          </Button>
          <Button variant="outlined" size="xsmall" onPress={go(at + 1, 'forward')}>
            Tab after
          </Button>
          <Button variant="outlined" size="xsmall" onPress={go(at - 1, 'back')}>
            Tab before
          </Button>
        </div>
        <PageFade key={at} way={way} className="flex flex-col gap-2">
          <Body size="medium" className="m-0" data-page-name>
            Page {at}
          </Body>
        </PageFade>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvasElement.querySelector('[data-page-name]')).toHaveTextContent('Page 1');
    await userEvent.click(canvas.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-page-name]')).toHaveTextContent('Page 2'));
    atRest();
  },
};

/** The views the strip of `Along` opens, in its order. */
const VIEWS = ['spec', 'changes', 'checks'];

/** The view a choice of a strip opens, which comes in along the strip as another is made. */
export const Along: StoryObj<{ view: string }> = {
  args: { view: 'spec' },
  render: ({ view }) => {
    const [at, setAt] = useState(view);
    return (
      <div className="flex flex-col gap-4">
        <ChoiceGroup aria-label="What is shown" value={at} onChange={setAt} className="gap-2">
          {VIEWS.map((name) => (
            <Choice key={name} id={name}>
              {name}
            </Choice>
          ))}
        </ChoiceGroup>
        <SlideAlong at={at} strip={VIEWS}>
          <Body size="medium" className="m-0" data-view-name>
            The view of {at}
          </Body>
        </SlideAlong>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('radio', { name: 'changes' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-view-name]')).toHaveTextContent('The view of changes'));
    await expect(canvasElement.querySelectorAll('[data-view-name]'), 'the one before goes at once').toHaveLength(1);
    atRest();
  },
};
