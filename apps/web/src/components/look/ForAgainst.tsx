import { ArrowDown, ArrowUp, Ban, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The edge a fence rule carries on its page, by its verdict: allowed in the green mark, denied in the rose (`DESIGN.md`, *For and against*). */
export const FENCE_EDGE = { allow: 'border-diff-added-mark', deny: 'border-diff-removed-mark' } as const;

/** The ink of a count of a fence's rules: its tint's mark, and a zero in grey. */
const inkOf = (count: number, mark: string) => (count > 0 ? mark : 'text-on-surface-variant');

/**
 * A fence's rules counted, for and against: the rules allowed after a check in the green mark, the rules denied after a ban in the rose,
 * a zero in grey, the glyph beside each count so colour is never the only sign (`DESIGN.md`, *For and against*).
 * @param props.allowed The rules the fence allows.
 * @param props.denied The rules the fence denies.
 */
export function FenceCount({ allowed, denied }: { allowed: number; denied: number }) {
  return (
    <span data-fence-count className="inline-flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
      <span data-for className={cn('inline-flex items-center gap-0.5', inkOf(allowed, 'text-diff-added-mark'))}>
        <Check aria-hidden className="size-[1em]" />
        {allowed}
        <span className="sr-only"> allowed,</span>
      </span>
      <span aria-hidden className="h-[1em] w-px bg-outline-variant" />
      <span data-against className={cn('inline-flex items-center gap-0.5', inkOf(denied, 'text-diff-removed-mark'))}>
        <Ban aria-hidden className="size-[1em]" />
        {denied}
        <span className="sr-only"> denied</span>
      </span>
    </span>
  );
}

/** Which way a figure moved against the window before. */
export type Moved = 'up' | 'down';

/** Which way of a figure's move is good for a person: up for a pass rate, down for a cost, neither for a count of runs. */
export type GoodWay = 'up' | 'down' | 'neither';

/** How a move is judged: for a person, against them, or neither. */
type Judged = 'for' | 'against' | 'neither';

/** A move's ink by its judgement: the green mark for, the rose mark against, plain ink for neither. */
const MOVE_INK: Record<Judged, string> = {
  for: 'text-diff-added-mark',
  against: 'text-diff-removed-mark',
  neither: 'text-on-surface',
};

/** What a person who cannot see the tint is told of a judged move. */
const SAID: Record<Judged, string> = { for: ' (better)', against: ' (worse)', neither: '' };

/**
 * A figure's move, its arrow and its words in the tint of what the move means for a person, never of its direction: a cost going up is
 * rose, a pass rate going up green, a count of runs ink whichever way it goes (`DESIGN.md`, *For and against*).
 * @param props.moved Which way the figure moved.
 * @param props.good Which way of the figure is good, a fact of the figure the caller reads, never decided by the page.
 * @param props.children The move in words, such as `+12%` or `up from 0.42`.
 */
export function FigureMove({ moved, good, children }: { moved: Moved; good: GoodWay; children: React.ReactNode }) {
  const judged: Judged = good === 'neither' ? 'neither' : good === moved ? 'for' : 'against';
  const Arrow = moved === 'up' ? ArrowUp : ArrowDown;
  return (
    <span
      data-move={moved}
      data-judged={judged}
      className={cn('inline-flex shrink-0 items-center gap-0.5 font-mono tabular-nums', MOVE_INK[judged])}
    >
      <Arrow aria-hidden className="size-[1em]" />
      {children}
      {SAID[judged] && <span className="sr-only">{SAID[judged]}</span>}
    </span>
  );
}
