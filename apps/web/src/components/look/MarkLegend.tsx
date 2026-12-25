import type { ReactNode } from 'react';
import { Info, Repeat } from 'lucide-react';
import { Body, IconButton, Popover, PopoverTrigger } from '@/components/ui/ds';
import { Glyph } from './Glyph';
import { MarkOutline } from './GraphMark';

/** One row of the legend: the mark as the graph draws it, its name, and one plain line saying what it is. */
type Row = { name: string; says: string; mark: ReactNode };

const GLYPH = 'grid size-7 shrink-0 place-items-center text-on-surface-variant';

/** The legend's rows, in the order a person meets them: the nodes, then what changes how a step runs, then what starts a workflow. */
const ROWS: readonly Row[] = [
  { name: 'Step', says: 'An agent does the work.', mark: <MarkOutline kind="step" /> },
  { name: 'Router', says: 'Picks which way the workflow goes.', mark: <MarkOutline kind="condition" /> },
  { name: 'Hand-off', says: 'Starts a run of another workflow.', mark: <MarkOutline kind="workflow" /> },
  { name: 'Card', says: 'Files a card.', mark: <MarkOutline kind="card" /> },
  { name: 'Command', says: 'Runs a command.', mark: <MarkOutline kind="command" /> },
  { name: 'Wait', says: 'Waits until something is true.', mark: <MarkOutline kind="wait" /> },
  { name: 'Join', says: 'Waits for the runs a workflow node started.', mark: <MarkOutline kind="join" /> },
  { name: 'Gate', says: 'A tick after a step: it waits for your approval.', mark: <MarkOutline kind="step" gate /> },
  { name: 'Once for each', says: 'Stacked: it runs once for each item of a list.', mark: <MarkOutline kind="step" each /> },
  {
    name: 'Loop',
    says: 'Goes back to an earlier step, up to its rounds.',
    mark: (
      <span className={GLYPH}>
        <Repeat size={18} strokeWidth={1.6} aria-hidden="true" />
      </span>
    ),
  },
  {
    name: 'Trigger',
    says: 'Starts it when a card has the labels it selects.',
    mark: (
      <span className={GLYPH}>
        <Glyph name="trigger" size={18} />
      </span>
    ),
  },
  {
    name: 'Schedule',
    says: 'Starts it at set times.',
    mark: (
      <span className={GLYPH}>
        <Glyph name="schedule" size={18} />
      </span>
    ),
  },
];

/**
 * The legend of the marks a workflow's shape is drawn with, behind an (i): the kit's icon button opening the kit's popover, a row for each
 * mark (`MarkOutline`, the outlines GraphMark draws) and one line saying what it is. Its rows lay out by the room the popover has, in
 * as many columns as fit, and the popover scrolls inside itself past the window's height. It names none of our workflows.
 */
export function MarkLegend() {
  return (
    <PopoverTrigger>
      <IconButton variant="standard" size="xsmall" icon={Info} aria-label="How to read the marks" />
      <Popover aria-label="How to read the marks" placement="bottom start" className="w-[min(40rem,calc(100vw-2rem))] p-4">
        <ul
          data-mark-legend
          className="grid max-h-[calc(100dvh-8rem)] list-none grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-x-6 gap-y-3 overflow-y-auto p-0"
        >
          {ROWS.map((row) => (
            <li key={row.name} data-legend-row={row.name} className="flex min-w-0 items-start gap-3">
              {row.mark}
              <span className="flex min-w-0 flex-col">
                <Body size="medium" component="span" className="font-medium">
                  {row.name}
                </Body>
                <Body size="small" component="span" colorRole="on-surface-variant">
                  {row.says}
                </Body>
              </span>
            </li>
          ))}
        </ul>
      </Popover>
    </PopoverTrigger>
  );
}
