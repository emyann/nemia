/**
 * What a join says beside its glyph: the count of its parts done under its name, the first part that needs the person, linked to its run,
 * and a small stack of bars on the lane before it, one for each part. Drawn from the join as its step serves it, and nothing else. When a
 * part finishes its count rolls, once (`RollingCount`), and its bar changes ink where it stands.
 */
import { joinCountWords } from 'objects';
import { partSays, partsNeeding, type JoinRead, type PartNeeding } from '@/lib/joinSays';
import { paint } from 'ui/facts/meaning';
import { cn } from '@/lib/utils';
import { NOW_WORDS } from '@/lib/words';
import { Body } from 'ui/ds';
import { RollingCount } from 'ui/parts';
import { TextLink } from './TextLink';

/**
 * A part that needs the person, in yellow: its name, a link to its run where the store has it, then why. The name is cut to the room and
 * said whole on hover; the words never are.
 * @param props.need The part, why, and its run (`partsNeeding`).
 * @param props.className Added to its line.
 */
export function PartNeeds({ need, className }: { need: PartNeeding; className?: string }) {
  return (
    <span data-part-needs={need.part} className={cn('inline-flex max-w-full min-w-0 items-baseline gap-1 text-yours', className)}>
      {need.run === null ? (
        <span title={need.part} className="min-w-0 truncate">
          {need.part}
        </span>
      ) : (
        <TextLink
          to="/runs/$runId"
          params={{ runId: need.run }}
          title={need.part}
          className="min-w-0 truncate text-yours underline underline-offset-2"
        >
          {need.part}
        </TextLink>
      )}
      <span className="shrink-0">{need.words}</span>
    </span>
  );
}

/**
 * How far a join is, in words (`joinCountWords`), each figure rolling from the one before it when a part finishes.
 * @param props.join The join, as its step serves it.
 */
export function JoinCount({ join }: { join: JoinRead }) {
  return (
    <span data-join-count className="whitespace-nowrap">
      {joinCountWords(join)
        .split(/(\d+)/)
        .map((piece, i) => (i % 2 === 1 ? <RollingCount key={i} value={Number(piece)} /> : piece))}
    </span>
  );
}

/**
 * The lines under a join's name at M: its count, then the first part that needs the person and how many more do.
 * @param props.join The join, as its step serves it.
 */
export function JoinLines({ join }: { join: JoinRead }) {
  const [first, ...more] = partsNeeding(join);
  return (
    <>
      <Body size="small" component="span" colorRole="on-surface-variant">
        <JoinCount join={join} />
      </Body>
      {first && (
        <Body size="small" component="span" className="inline-flex max-w-full items-baseline gap-1 text-yours">
          <PartNeeds need={first} />
          {more.length > 0 && <span className="shrink-0">{NOW_WORDS.more(more.length)}</span>}
        </Body>
      )}
    </>
  );
}

/** The most parts drawn as bars: past it a bar would be too thin to tell from the next, and the count says it alone. */
const MOST_BARS = 14;

/**
 * The stack's room on the lane, in pixels: how wide, how high at most, how far apart two bars stand at most, and how far it falls below
 * the lane.
 */
const STACK = { width: 34, height: 42, apart: 7, below: 13 } as const;

/**
 * The ink of a part's bar: solid once done, in the hue of work or of the person's turn, quiet where released, hollow while to come, and
 * outlined in sage, its left half filled apart, while its run only waits on a condition.
 */
const BAR = {
  done: { fill: paint.sage, stroke: 'none' },
  alive: { fill: paint.alive, stroke: 'none' },
  half: { fill: 'none', stroke: paint.sage },
  yours: { fill: paint.yours, stroke: 'none' },
  rest: { fill: 'var(--md-sys-color-outline-variant)', stroke: 'none' },
  todo: { fill: 'none', stroke: 'var(--md-sys-color-outline)' },
} as const;

/**
 * The parts of a join as a stack of bars on the lane before it, in the split's order: a picture of what the count says, so a reader is
 * not read it. None for a join with no part, or with more than fourteen.
 * @param props.join The join, as its step serves it.
 * @param props.x Where the stack's middle stands along the graph, in pixels.
 * @param props.y Where the lane runs, in pixels down the graph.
 */
export function JoinBars({ join, x, y }: { join: JoinRead; x: number; y: number }) {
  const count = join.parts.length;
  if (count === 0 || count > MOST_BARS) return null;
  const apart = Math.min(STACK.apart, STACK.height / count);
  const thick = apart * 0.6;
  const height = apart * count;
  return (
    <svg
      data-join-bars={count}
      aria-hidden="true"
      width={STACK.width}
      height={height}
      className="pointer-events-none absolute bg-background"
      style={{ left: x - STACK.width / 2, top: y + Math.min(height / 2, STACK.below) - height }}
    >
      {join.parts.map((part, i) => {
        const { bar } = partSays(part);
        const line = BAR[bar].stroke === 'none' ? 0 : Math.min(1, thick / 2);
        const top = apart * i + (apart - thick) / 2;
        return (
          <g key={part.part}>
            {bar === 'half' && <rect data-half x={2} y={top} width={STACK.width / 2 - 2} height={thick} style={{ fill: paint.sage }} />}
            <rect
              data-bar={bar}
              x={2 + line / 2}
              y={top + line / 2}
              width={STACK.width - 4 - line}
              height={thick - line}
              strokeWidth={line}
              style={BAR[bar]}
            />
          </g>
        );
      })}
    </svg>
  );
}
