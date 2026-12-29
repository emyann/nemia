import { useLayoutEffect, useRef, useState } from 'react';
import { Button, ChevronDownIcon, ChevronUpIcon } from 'ui/ds';
import { Moving, MovingGroup, SideScroll } from 'ui/parts';
import type { UnjudgedRun } from '@/lib/api/judged';
import type { ListedRun, WaitingRun } from '@/lib/api/runs';
import { readStored, store } from '@/lib/stored';
import { SectionHead } from '../look';
import { WaitingCard, WaitingLine } from './WaitingCard';

/** The key this browser keeps the fold under, one choice for every factory's Runs. */
export const FOLD_KEY = 'nemia.runs.waiting';

/** How the row is drawn: its cards, or a short row for each run. */
type Drawn = 'cards' | 'lines';

/** What this browser kept: the cards until a person folds them once. */
const keptDrawn = () => readStored<Drawn>(FOLD_KEY, (raw) => (raw === 'lines' ? 'lines' : raw === 'cards' ? 'cards' : undefined), 'cards');

/**
 * How wide an item is, by the box's own width: a card fills it, or half of it from 56rem; a short row fills it, half of it from 42rem, or a
 * third from 56rem; 16 pixels between two.
 */
const WIDE: Record<Drawn, string> = {
  cards: 'w-[100cqw] @4xl/waiting:w-[calc((100cqw-1rem)/2)]',
  lines: 'w-[100cqw] @2xl/waiting:w-[calc((100cqw-1rem)/2)] @4xl/waiting:w-[calc((100cqw-2rem)/3)]',
};

/** The box that scrolls in `section`, and its list drawn as `drawn`. */
const partsOf = (section: HTMLElement, drawn: Drawn) => ({
  box: section.querySelector<HTMLElement>('[data-side-scroll]')!,
  list: section.querySelector<HTMLElement>(`[data-waiting-list="${drawn}"]`)!,
});

/**
 * The run of `section`'s list, drawn as `drawn`, that shows most, the first of those that show as much: its id, or null where none
 * shows.
 */
const mostInView = (section: HTMLElement, drawn: Drawn) => {
  const { box, list } = partsOf(section, drawn);
  const room = box.getBoundingClientRect();
  let most: { id: string | null; shows: number } = { id: null, shows: 0 };
  for (const item of list.querySelectorAll<HTMLElement>('[data-item]')) {
    const at = item.getBoundingClientRect();
    const shows = Math.min(at.right, room.right) - Math.max(at.left, room.left);
    if (shows > most.shows + 1) most = { id: item.dataset.item ?? null, shows };
  }
  return most.id;
};

/**
 * Scrolls `section`'s list, newly drawn as `drawn`, so that the run `id` is the first in view, no further than the list goes; the list it
 * takes the place of stays where it stood while it fades.
 */
const bringFirst = (section: HTMLElement, drawn: Drawn, id: string) => {
  const { box, list } = partsOf(section, drawn);
  const item = list.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`);
  if (!item) return;
  const was = box.scrollLeft;
  const from = item.getBoundingClientRect().left - list.getBoundingClientRect().left;
  box.scrollLeft = Math.max(0, Math.min(from, list.offsetWidth - box.clientWidth));
  list.style.translate = '';
  const { list: gone } = partsOf(section, drawn === 'cards' ? 'lines' : 'cards');
  gone?.style.setProperty('translate', `${box.scrollLeft - was}px`);
};

/**
 * What waits on the person, as one row whose height does not grow with how many wait: under the section's count, and Collapse or Expand
 * right after it, the runs side by side, each a card (`WaitingCard`) or, folded, two short lines (`WaitingLine`), with an arrow to each
 * side and which are in view while there are more than it shows (`SideScroll`). The fold is kept by this browser, for every factory. A
 * press on it swaps the two lists, which stand in one place, one closing as the other opens, so what is under them moves one way;
 * and the first run in view, or the one that shows most where none is whole, stays in view. A list opens from one pixel, not none: with
 * no height it would hold the box no wider than it shows, and the box would lose its place where the other list has gone first.
 * @param props.runs The runs that wait, in the api's order.
 * @param props.count How many wait, as the api counts them.
 * @param props.among The page's runs, which say how many wait on each.
 * @param props.asOf The instant the clocks are said at.
 * @param props.arrives Whether the run of an id newly waits.
 */
export function WaitingRow({
  runs,
  count,
  among,
  asOf,
  arrives,
}: {
  runs: readonly (WaitingRun | UnjudgedRun)[];
  count: number;
  among: readonly ListedRun[];
  asOf: Date;
  arrives: (id: string) => boolean;
}) {
  const [drawn, setDrawn] = useState(keptDrawn);
  const section = useRef<HTMLElement>(null);
  const first = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (section.current && first.current !== null) bringFirst(section.current, drawn, first.current);
    first.current = null;
  }, [drawn]);
  const folded = drawn === 'lines';
  const fold = () => {
    const next = folded ? 'cards' : 'lines';
    first.current = section.current && mostInView(section.current, drawn);
    store(FOLD_KEY, next);
    setDrawn(next);
  };
  const Chevron = folded ? ChevronDownIcon : ChevronUpIcon;
  return (
    <section ref={section} data-section="waiting" className="pb-10">
      <SideScroll
        label="Waiting on you"
        counted
        head={
          <>
            <SectionHead count={count} word="Waiting on you" tone="yours" />
            <Button variant="text" size="xsmall" data-fold className="uppercase" aria-expanded={!folded} onPress={fold}>
              <span className="inline-flex items-center gap-1.5">
                {folded ? 'Expand' : 'Collapse'}
                <Chevron size={16} aria-hidden="true" />
              </span>
            </Button>
          </>
        }
        outerClassName="flex flex-col gap-3.5"
        className="@container/waiting -my-4 grid items-start justify-items-start [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <MovingGroup>
          <Moving
            key={drawn}
            as="ul"
            moved="row"
            folds={!folded}
            data-waiting-list={drawn}
            className="m-0 flex min-h-px w-max list-none gap-4 p-0 [grid-area:1/1]"
          >
            <MovingGroup>
              {runs.map((run) => (
                <Moving
                  key={run.id}
                  as="li"
                  moved="card"
                  data-item={run.id}
                  data-side-item
                  data-arrives={arrives(run.id) ? '' : undefined}
                  className={`grid grid-cols-1 py-4 ${WIDE[drawn]}`}
                >
                  {folded ? <WaitingLine run={run} asOf={asOf} /> : <WaitingCard run={run} among={among} asOf={asOf} />}
                </Moving>
              ))}
            </MovingGroup>
          </Moving>
        </MovingGroup>
      </SideScroll>
    </section>
  );
}
