import { useContext } from 'react';
import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps } from '@xyflow/react';
import type { LinkSays, SceneLink } from '@/lib/runsGraph';
import { lineOf, type Places } from '@/lib/runsGraphPlaces';
import { Label } from 'ui/ds';
import { dimOf, DrawnAs, Presses } from './runsGraphDrawn';

/** A link of the graph: what it says, and the places it is drawn over. */
export type RunsGraphEdge = Edge<{ link: SceneLink; laid: Places }, 'link'>;

/** How a link is drawn by what it says: the words of the legend, its line's colour, and its dashes, none where it is solid. */
const LINE = {
  atWork: { word: 'At work', stroke: 'var(--edge-running)', dash: undefined },
  yours: { word: 'Waits on you', stroke: 'var(--edge-yours)', dash: [1.5, 3] },
  waits: { word: 'Waits its turn', stroke: 'var(--edge-waits)', dash: [1.5, 3] },
  failed: { word: 'Failed', stroke: 'var(--edge-failed)', dash: [7, 4] },
  done: { word: 'Done', stroke: 'var(--edge-done)', dash: undefined },
  toCome: { word: 'To come', stroke: 'var(--edge-to-come)', dash: [4, 4] },
} satisfies Record<LinkSays, { word: string; stroke: string; dash: readonly number[] | undefined }>;

/** How a link is drawn from a run that could not be read: a plain line in no meaning of the legend, since nothing says what it does. */
const UNKNOWN = { stroke: 'var(--edge-to-come)', dash: undefined };

/** The word a link wears where its line alone does not say why the two runs are linked. */
const WORN: Partial<Record<SceneLink['kind'], string>> = { held: 'held', started: 'started' };

/** How a line's colour goes as what is lit changes: it fades, or is there at once under reduced motion. */
const FADES = 'transition-[stroke] duration-200 motion-reduce:transition-none';

/** How wide a link is drawn, in pixels, at every zoom. */
const LINE_WIDTH = 1.5;

/** Half the bracket a link ends in, and how far it stands off the run, in pixels. */
const BRACKET = 4;

/**
 * A link from a run to the one behind it, still, in the meaning of the run it leaves, its ends on the shapes the zoom draws and a small
 * bracket where it arrives; a hold and a start wear their word near the run they leave. It is dim unless both its ends are lit.
 */
export function RunsGraphLink({ data }: EdgeProps<RunsGraphEdge>) {
  const drawn = useContext(DrawnAs);
  const { lit } = useContext(Presses);
  if (!data) return null;
  const { link, laid } = data;
  const place = (id: string) => laid.places.find((one) => one.id === id);
  const [from, to] = [place(link.from), place(link.to)];
  if (!from || !to) return null;
  const { path, start, end, word } = lineOf(laid.places, from, to, laid.bends[link.id] ?? [], drawn);
  const { stroke, dash } = link.says === 'unknown' ? UNKNOWN : LINE[link.says];
  const dim = dimOf(lit, link.from, link.to);
  const line = { stroke: dim ? UNKNOWN.stroke : stroke, strokeWidth: LINE_WIDTH * drawn.scale, fill: 'none' } as const;
  const half = BRACKET * drawn.scale;
  const off = end.y >= start.y ? -half : half;
  return (
    <>
      <g data-link={link.id} data-says={link.says} data-dim={dim}>
        <BaseEdge
          className={FADES}
          path={path}
          interactionWidth={0}
          style={{ ...line, strokeDasharray: dash?.map((one) => one * drawn.scale).join(' ') }}
        />
        <path d={`M ${end.x - half} ${end.y} v ${off} h ${2 * half} v ${-off}`} className={FADES} style={line} />
      </g>
      {WORN[link.kind] && (
        <EdgeLabelRenderer>
          <span
            data-link-word={link.kind}
            data-graph-dim={dim}
            className="absolute flex h-5 items-center border border-outline-variant bg-background px-1.5 text-on-surface uppercase"
            style={{ transform: `translate(${word.x}px, ${word.y}px) translate(-50%, -50%) scale(${drawn.scale})` }}
          >
            <Label size="small" component="span">
              {WORN[link.kind]}
            </Label>
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/** What each line of the graph says, one key a meaning, wrapping where its room runs out; `className` places it. */
export function RunsGraphLegend({ className }: { className?: string }) {
  return (
    <ul data-edge-legend aria-label="Links" className={className}>
      {Object.values(LINE).map(({ word, stroke, dash }) => (
        <li key={word} className="flex items-center gap-2">
          <svg aria-hidden="true" width="22" height="2" className="shrink-0">
            <line x1="0" y1="1" x2="22" y2="1" style={{ stroke, strokeWidth: LINE_WIDTH, strokeDasharray: dash?.join(' ') }} />
          </svg>
          <Label size="medium" component="span" className="whitespace-nowrap uppercase">
            {word}
          </Label>
        </li>
      ))}
    </ul>
  );
}
