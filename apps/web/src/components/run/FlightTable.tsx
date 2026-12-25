import { useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Body, Cell, Column, Label, Row, Table, TableBody, TableHeader, TooltipTrigger } from '@/components/ui/ds';
import type { ListedRun } from '@/lib/api/runs';
import { judged, type UnjudgedRun } from '@/lib/api/judged';
import { namespaceOf } from '@/lib/factories';
import { markWidthOf } from '@/lib/graphMark';
import { ink } from '@/lib/meaning';
import { useFrameSize } from '@/lib/useFrameSize';
import { cn } from '@/components/ui/ds/utils';
import { previewBar } from '../step/StepPreview';
import { RunActions } from './RunActions';
import {
  CopyId,
  CutFrame,
  FRAMED_ROW,
  FRAMED_TABLE,
  HeldTooltip,
  noteColumnWidth,
  nowColumnWidth,
  Run,
  TableAtCut,
  TextLink,
} from '../look';

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/** A run's title in a row: one line as wide as its words, cut to the column's room, the whole of it in the kit's tooltip where cut. */
const TITLE = 'block w-fit max-w-full truncate font-medium';

/**
 * A run in flight the list could not judge, a task it reads having a journal that does not read: its id for its title, a link, with a
 * copy control and its factory; nothing at work and no cost, since nothing of it is judged; and what it does now, the list's sentence
 * of why, on one line cut to the room it has, the whole of it in its `title` and on the run's page. The row opens the run's page, as its
 * title does, on a press or Enter, through the board's router.
 */
function UnjudgedRow({ run, stacked }: { run: UnjudgedRun; stacked: boolean }) {
  const navigate = useNavigate();
  const why = (
    <Body size="small" component="span" data-now-unreadable title={run.unjudged} className={`block truncate ${ink.failure}`}>
      {run.unjudged}
    </Body>
  );
  return (
    <Row
      id={run.id}
      data-run={run.id}
      data-unreadable=""
      className={FRAMED_ROW}
      onAction={() => void navigate({ to: '/runs/$runId', params: { runId: run.id } })}
    >
      <Cell className="py-3 align-top">
        <span className="flex min-w-0 flex-col gap-1">
          <TooltipTrigger delay={300}>
            <TextLink to="/runs/$runId" params={{ runId: run.id }} className={TITLE}>
              <Body size="large" component="span">
                {run.id}
              </Body>
            </TextLink>
            <HeldTooltip repeats>{run.id}</HeldTooltip>
          </TooltipTrigger>
          <Body size="small" component="span" colorRole="on-surface-variant" className="flex items-center gap-3.5 font-medium">
            <CopyId id={run.id} short />
            <span data-factory={namespaceOf(run.factory)}>{namespaceOf(run.factory)}</span>
          </Body>
        </span>
        {stacked && why}
      </Cell>
      {!stacked && <Cell className="align-top">{why}</Cell>}
    </Row>
  );
}

/**
 * The judged run whose row holds `target`, and the row, from `runs`: null under the table's head, and on a row the list could not judge.
 * @param runs the rows' runs
 * @param target what the menu was asked for on
 */
const rowRunOf = (runs: readonly (ListedRun | UnjudgedRun)[], target: Element) => {
  const row = target.closest('[role="row"][data-run]');
  const run = row && runs.find((r) => r.id === row.getAttribute('data-run'));
  return row && run && judged(run) ? { run, at: row } : null;
};

/** The table's least width besides its graph column, in pixels: the room the Run column needs to read its title (20rem). */
const RUN_ROOM = 320;

/** What a stacked row keeps at its two sides, in pixels: its cell's padding. */
const ROW_SIDES = 32;

/**
 * The runs in flight, as the kit's dense table in the look's cut frame, quiet, in two columns: each judged run the run part at md as a
 * row (`Run`, `layout="row"`) — on the left its title, its id with its factory / workflow and labels, and its time at work at `asOf` and
 * its cost, each with its breakdown over it, beside the title what it waits on, in a column as wide as the widest note
 * (`noteColumnWidth`); on the right its steps' graph, each node a button that opens its step's card, with how many of `among` wait on it.
 * The right column is as wide as the widest graph of the list (`nowColumnWidth`) and no wider, with its marks beside it, so the columns
 * line up. Where the frame is too narrow for the two columns, each row stacks in one: the text, the graph under it at the text's left
 * edge, its marks beside the graph; a graph wider than its row at S is drawn at XS, so none is cut.
 * A run the list could not judge is a row of its own (`UnjudgedRow`). A judged row's actions
 * open by right-click, a long press or the keyboard's menu key (`RunActions`).
 */
export function FlightTable({
  runs,
  among,
  asOf,
  label,
}: {
  runs: readonly (ListedRun | UnjudgedRun)[];
  among: readonly ListedRun[];
  asOf: Date;
  label: string;
}) {
  const shown = runs.filter(judged);
  const graphWidth = nowColumnWidth(shown, among);
  const noteWidth = noteColumnWidth(shown);
  const room = useRef<HTMLDivElement>(null);
  const { width } = useFrameSize(room, true);
  const stacked = width > 0 && width < RUN_ROOM + graphWidth;
  return (
    <div ref={room}>
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <RunActions runOf={(target) => rowRunOf(runs, target)} className="contents">
            <Table
              aria-label={label}
              density="dense"
              className={cn('table-fixed', FRAMED_TABLE)}
              style={stacked ? undefined : { minWidth: RUN_ROOM + graphWidth }}
            >
              <TableHeader>
                <Column id="run" isRowHeader className={HEAD}>
                  <Label size="small" component="span">
                    Run
                  </Label>
                </Column>
                {!stacked && (
                  <Column id="now" className={HEAD} style={{ width: graphWidth }}>
                    <Label size="small" component="span">
                      Now
                    </Label>
                  </Column>
                )}
              </TableHeader>
              <TableBody>
                {runs.map((run) =>
                  judged(run) ? (
                    <Run
                      key={run.id}
                      run={run}
                      size="md"
                      layout="row"
                      asOf={asOf}
                      among={among}
                      noteWidth={noteWidth}
                      stacked={stacked}
                      tight={stacked && width < markWidthOf(run, 's') + ROW_SIDES}
                      wrap={previewBar(run, asOf)}
                    />
                  ) : (
                    <UnjudgedRow key={run.id} run={run} stacked={stacked} />
                  ),
                )}
              </TableBody>
            </Table>
          </RunActions>
        </TableAtCut>
      </CutFrame>
    </div>
  );
}
