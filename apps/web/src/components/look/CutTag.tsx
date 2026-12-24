import type { ReactNode } from 'react';
import { cutEdge, cutRing, cutShape } from './cut';

/** How long the tag's cut is along each side, in pixels: its top-right corner alone. */
const CUT = 7;

/** The room between the tag and its focus ring, and the ring's width, in pixels: the kit's ring's own, as the cut button's. */
const [GAP, RING] = [2, 3];

/**
 * What the tag takes off what it holds, at every depth: a border, a ring or a shadow, and an outline, each of which its clip would cut
 * open at the diagonal. Each wins over the held part's own, a ring or an outline shown behind a focus state too: the
 * tag draws its edge and its ring itself, in its cut shape. The border is made transparent rather than taken off, so the tag keeps
 * its size.
 */
const BARE = '**:border-transparent! **:[box-shadow:none]! **:outline-none!';

/**
 * The solid edge's paint as an image, the quiet hairline or the outline's own hue: a ground colour under the words would be taken by the accessibility check,
 * which reads no clip, as the words' ground (the cut button's `HAIRLINE_PAINT`).
 */
const EDGE_PAINT = {
  hairline: 'linear-gradient(var(--md-sys-color-outline-variant), var(--md-sys-color-outline-variant))',
  solid: 'linear-gradient(var(--md-sys-color-outline), var(--md-sys-color-outline))',
} as const;

/** The border style of each edge drawn of dashes or dots. */
const STYLE = { dashed: 'border-dashed', dotted: 'border-dotted' } as const;

/**
 * A tag with its top-right corner cut, as the look cuts the tag that says a state, whatever tag it holds: the kit's `Tag`, or a span
 * in a meaning's hue. The holder is cut by nothing; inside it, the tag's shape is clipped to the cut (`data-cut-shape`), and what it
 * holds loses its own border, ring and outline (`BARE`), which the clip would cut open at the diagonal. With `edge` it draws its own
 * edge instead, a pixel of the outline's quiet hue along the whole cut shape, the diagonal too (`data-cut-edge`): for an outlined
 * tag, or a hairline; with `edge="solid"` the same line in the outline's own hue, the outlined rung of a rank. With `edge="dashed"`, the
 * lowest rung of a rank (`RankTag`) or what a loop hands, the edge is dashes of the outline's hue, drawn beside the clipped shape, never inside it
 * (`data-cut-edge="dashed"`): dashed borders along the left, the bottom, the top up to the cut and the right from the cut down, and the
 * diagonal as a line of the same dashes, so nothing of it is clipped; with `edge="dotted"` the same in dots
 * (`data-cut-edge="dotted"`): what is not known, or not handed on yet.
 * When something it holds has the keyboard's focus (a link around the tag), it draws the focus ring itself, a band in the cut shape
 * around it, as wide and as far as the kit's (`data-cut-ring`).
 */
export function CutTag({ edge = false, children }: { edge?: boolean | 'solid' | 'dashed' | 'dotted'; children: ReactNode }) {
  return (
    <span data-cut-tag className="group/tag relative inline-flex">
      <span
        aria-hidden="true"
        data-cut-ring
        className="pointer-events-none absolute -inset-[5px] hidden bg-ring group-has-[:focus-visible]/tag:block group-has-data-focus-visible/tag:block"
        style={{ clipPath: cutRing(CUT, GAP, RING, 'top-right') }}
      />
      <span data-cut-shape className={`relative inline-flex ${BARE}`} style={{ clipPath: cutShape(CUT, 'top-right') }}>
        {children}
        {(edge === true || edge === 'solid') && (
          <span
            aria-hidden="true"
            data-cut-edge={edge === 'solid' ? 'solid' : ''}
            className="pointer-events-none absolute inset-0"
            style={{ clipPath: cutEdge(CUT, 1, 'top-right'), backgroundImage: EDGE_PAINT[edge === 'solid' ? 'solid' : 'hairline'] }}
          />
        )}
      </span>
      {(edge === 'dashed' || edge === 'dotted') && (
        <span aria-hidden="true" data-cut-edge={edge} className="pointer-events-none absolute inset-0 text-outline">
          <span className={`absolute top-0 left-0 border-t ${STYLE[edge]} border-outline`} style={{ right: CUT }} />
          <span className={`absolute right-0 bottom-0 border-l ${STYLE[edge]} border-outline`} style={{ top: CUT }} />
          <span className={`absolute bottom-0 left-0 border-b ${STYLE[edge]} border-outline`} style={{ right: 0 }} />
          <span className={`absolute top-0 bottom-0 left-0 border-l ${STYLE[edge]} border-outline`} />
          <svg width={CUT} height={CUT} viewBox={`0 0 ${CUT} ${CUT}`} className="absolute top-0 right-0" fill="none">
            <line
              x1="0"
              y1="0.5"
              x2={CUT - 0.5}
              y2={CUT}
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray={edge === 'dotted' ? '1 2' : '3 2'}
            />
          </svg>
        </span>
      )}
    </span>
  );
}
