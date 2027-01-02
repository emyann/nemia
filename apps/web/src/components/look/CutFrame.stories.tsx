import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Cell, Column, Row, Table, TableBody, TableHeader } from 'ui/ds';
import { durationWords } from '@/lib/duration';
import { waitSentence } from '@/lib/runWords';
import { ENDED } from '@/lib/words';
import { CopyText } from 'ui/parts';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, TableAtCut } from './CutFrame';
import { GraphMark } from './GraphMark';
import { AT_WORK, GATE, graphRun, ON_OTHER, REFUSED } from './stories.fixture';
import { CARD, ON_PLAIN } from 'ui/stories/grounds';
import { TextLink } from './TextLink';

/** The look's cut-corner frame: in each hue and at each cut, on two grounds, with a link in its cut corner, and around a table. */
const meta: Meta = { title: 'Look/CutFrame' };
export default meta;

const WAITING = { steps: GATE, cancelledAt: null, holding: null, waiting: null, waitingOnYou: ['land'] };

/** A frame as wide as a card of the runs page, around `children`. */
const CARD_WIDE = { width: 400 };

/** Nothing, with a size: what a frame is drawn around where only its shape is read. */
const EMPTY = { width: 220, height: 96 };

/** A frame that waits on a person, cut 28: a card with its title link, what it waits for, its rail and its age. */
export const Yours: StoryObj = {
  render: () => (
    <div style={CARD_WIDE}>
      <CutFrame hue="yours">
        <div style={CARD}>
          <TextLink to="." search={{ read: 'review' } as never} data-card-link>
            The Tool errors panels show Bash apart
          </TextLink>
          <span>{waitSentence(WAITING)}</span>
          <GraphMark size="xs" run={graphRun(GATE)} />
          <span>{durationWords(27 * 60_000 + 40_000, 'minute')} since it was created</span>
        </div>
      </CutFrame>
    </div>
  ),
};

/** A frame in the hue of a session at work. */
export const Alive: StoryObj = {
  render: () => (
    <div style={CARD_WIDE}>
      <CutFrame hue="alive">
        <div style={CARD}>
          <span>A run at work</span>
          <GraphMark size="xs" run={graphRun(AT_WORK)} />
        </div>
      </CutFrame>
    </div>
  ),
};

/** A quiet frame, in no hue, cut 24 as a table's is. */
export const Quiet: StoryObj = {
  render: () => (
    <div style={CARD_WIDE}>
      <CutFrame size={24}>
        <div style={CARD}>
          <span>
            {ENDED.undecided.word}: {ENDED.undecided.title}
          </span>
          <GraphMark size="xs" run={graphRun(REFUSED)} />
        </div>
      </CutFrame>
    </div>
  ),
};

/** A quiet frame cut 12, the cut of a button. */
export const SmallCut: StoryObj = {
  render: () => (
    <div style={ON_PLAIN}>
      <CutFrame size={12}>
        <div style={EMPTY} />
      </CutFrame>
    </div>
  ),
};

/** A frame that waits on a person on the page's own ground: its glow follows its cut. */
export const OnThePage: StoryObj = {
  render: () => (
    <div data-ground="plain" style={ON_PLAIN}>
      <CutFrame hue="yours">
        <div style={EMPTY} />
      </CutFrame>
    </div>
  ),
};

/** A quiet frame on a ground unlike its own: that ground shows in both cut corners. */
export const OnAnotherGround: StoryObj = {
  render: () => (
    <div data-ground="other" style={ON_OTHER}>
      <CutFrame size={24}>
        <div style={EMPTY} />
      </CutFrame>
    </div>
  ),
};

/** A link in a frame's cut corner: with the keyboard on it, its ring is drawn whole over the cut. */
export const LinkInTheCutCorner: StoryObj = {
  render: () => (
    <div style={{ width: 360 }}>
      <CutFrame hue="yours">
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-start', minHeight: 64 }}>
          <TextLink to="." search={{ read: 'corner' } as never} data-ring-probe>
            In the cut corner
          </TextLink>
        </div>
      </CutFrame>
    </div>
  ),
};

/** A table in the look's cut frame, as the runs page draws one: `rows` of an id and its copy control under a header, `name`d. */
function Framed({ name, rows, width }: { name: string; rows: readonly string[]; width: number }) {
  return (
    <div data-ground="other" data-framed={name} style={ON_OTHER}>
      <div style={{ width }}>
        <CutFrame size={24}>
          <TableAtCut data-table-box>
            <Table aria-label={`A framed table: ${name}`} density="dense" className={FRAMED_TABLE} style={{ minWidth: 520 }}>
              <TableHeader>
                <Column id="run" isRowHeader>
                  Run
                </Column>
                <Column id="id" align="end">
                  Id
                </Column>
              </TableHeader>
              <TableBody>
                {rows.map((id) => (
                  <Row key={id} id={id} className={FRAMED_ROW}>
                    <Cell>{id}</Cell>
                    <Cell>
                      <CopyText text={id} short />
                    </Cell>
                  </Row>
                ))}
              </TableBody>
            </Table>
          </TableAtCut>
        </CutFrame>
      </div>
    </div>
  );
}

/** A framed table with one row: no line under it, the frame's edge closes it. */
export const TableOfOneRow: StoryObj = { render: () => <Framed name="one" rows={['the-tool-errors-panels-2e13']} width={640} /> };

/** A framed table with several rows: a line under each but the last. */
export const TableOfSeveralRows: StoryObj = {
  render: () => (
    <Framed name="several" rows={['the-tool-errors-panels-2e13', 'lay-the-diamond-top-e2e4', 'a-table-in-a-cut-frame-liog']} width={640} />
  ),
};

/** A framed table narrower than its columns: it scrolls sideways under its arrows, its bar past the bottom-left cut. */
export const TableNarrowerThanItsColumns: StoryObj = {
  render: () => <Framed name="narrow" rows={['the-tool-errors-panels-2e13', 'lay-the-diamond-top-e2e4']} width={390} />,
  play: async ({ canvasElement }) => {
    const right = within(canvasElement).getByRole('button', { name: 'Scroll right' }).getBoundingClientRect();
    const frame = canvasElement.querySelector('[data-cut-frame]')!.getBoundingClientRect();
    await expect(right.right, 'the arrow stands clear of the cut corner').toBeLessThanOrEqual(frame.right - 24);
  },
};

/**
 * A framed table of rows that open something (the kit's interactive row), narrower than its columns so it scrolls sideways, the last
 * row's last cell empty: the row at the frame's foot lit by the pointer, over a scroll bar's lane, which the look's browser test reads in
 * pixels (`test/e2e/cuts.test.ts`).
 */
export const TableOfRowsThatOpen: StoryObj<{ width: number }> = {
  args: { width: 700 },
  render: ({ width }) => (
    <div data-ground="other" style={ON_OTHER}>
      <div style={{ width }}>
        <CutFrame size={24}>
          <TableAtCut data-table-box>
            <Table aria-label="A framed table of rows that open" density="dense" className={FRAMED_TABLE} style={{ minWidth: 900 }}>
              <TableHeader>
                <Column id="run" isRowHeader>
                  Run
                </Column>
                <Column id="now">Now</Column>
              </TableHeader>
              <TableBody>
                {['the-tool-errors-panels-2e13', 'lay-the-diamond-top-e2e4', 'a-table-in-a-cut-frame-liog'].map((id, at) => (
                  <Row key={id} id={id} className={FRAMED_ROW} onAction={() => undefined}>
                    <Cell>{id}</Cell>
                    <Cell>{at === 2 ? '' : 'opens'}</Cell>
                  </Row>
                ))}
              </TableBody>
            </Table>
          </TableAtCut>
        </CutFrame>
      </div>
    </div>
  ),
};

/** A frame in the hue of what failed: its edge in failure, and no glow. */
export const Failure: StoryObj = {
  render: () => (
    <div data-ground="plain" style={ON_PLAIN}>
      <CutFrame hue="failure">
        <div style={EMPTY} />
      </CutFrame>
    </div>
  ),
};

/** A frame given a ground of its own (`ground`), a canvas's, in place of the card's, as a run's tone mixes one. */
export const Grounded: StoryObj<typeof CutFrame> = {
  args: { hue: 'alive', ground: 'bg-background' },
  render: (args) => (
    <div data-ground="other" style={ON_OTHER}>
      <CutFrame {...args}>
        <div style={EMPTY} />
      </CutFrame>
    </div>
  ),
};

/** A frame that waits on a person told to cast no glow (`glow={false}`): its edge stays yours, its shape casts nothing. */
export const YoursUnlit: StoryObj<typeof CutFrame> = {
  args: { hue: 'yours', glow: false },
  render: (args) => (
    <div data-ground="plain" style={ON_PLAIN}>
      <CutFrame {...args}>
        <div style={EMPTY} />
      </CutFrame>
    </div>
  ),
};

/** A frame given a height, filled: what it holds is laid out down the whole of it, and a long child scrolls inside it. */
export const Filled: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => (
    <div data-ground="plain" style={ON_PLAIN}>
      <CutFrame hue="alive" fill className="h-50">
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1, padding: 12 }}>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].map((word) => (
              <p key={word} style={{ margin: 0, padding: '10px 0' }}>
                {word}
              </p>
            ))}
          </div>
          <p style={{ margin: 0 }}>the foot stands still</p>
        </div>
      </CutFrame>
    </div>
  ),
};

/** A frame inside a frame (`hue` the inner one's): the outer frame wears the quiet grain, the inner one none, so grain never doubles. */
export const FrameInAFrame: StoryObj<typeof CutFrame> = {
  args: { hue: 'alive', size: 12 },
  render: (args) => (
    <div data-ground="plain" style={ON_PLAIN}>
      <CutFrame size={24}>
        <div style={{ padding: 16 }}>
          <CutFrame {...args}>
            <div style={EMPTY} />
          </CutFrame>
        </div>
      </CutFrame>
    </div>
  ),
};
