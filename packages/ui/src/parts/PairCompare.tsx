/**
 * `PairCompare`, a before and an after compared in one frame, and `WholePicture`, one picture drawn whole by the same rule, which
 * `FilesFrame` takes and the look's door does not export. Both fill what holds them (`TickedFrame`), and neither enlarges a picture.
 */
'use client';

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { Body, Label, Pressable, Skeleton, Slider } from '../ds/index.ts';
import { cn } from '../ds/utils.ts';
import {
  blinked,
  lineAfter,
  lineAt,
  pairBox,
  pairDrawn,
  type Compared,
  type LineKey,
  type PairSide,
  type PairState,
  type PictureSize,
} from '../facts/filesFrame.ts';
import { cutShape } from './cut.ts';
import { Picture } from './Picture.tsx';
import { Reading } from './Reading.tsx';

/** A place a picture is fitted in: a box of a size of its own, which the picture's box reads (`cqw`, `cqh`). */
const CELL = 'absolute grid place-items-center [container-type:size]';

/** The box of `size` fitted in its cell: whole, in its own proportions, and never larger than its own pixels. */
const fitted = ({ width, height }: PictureSize) =>
  ({
    width: `min(100cqw, ${(100 * width) / height}cqh, ${width}px)`,
    aspectRatio: `${width} / ${height}`,
  }) satisfies CSSProperties;

/**
 * A picture still read is held out of sight, but from a reader with no script (`noscript:`), for whom no read ever ends: they are shown
 * it at once, fitted in its cell by the stylesheet alone, since nothing will measure it.
 */
const UNREAD = 'invisible noscript:visible';
const UNMEASURED = 'noscript:mx-auto noscript:w-auto noscript:max-h-[100cqh]';

/** When a picture is asked for among the page's others: the one shown first, one still to come after them. */
type FetchPriority = 'high' | 'low';

/**
 * The shape held in the frame while what it shows is read, which says so in words, since a person may look at it for seconds. A reader
 * with no script is shown the picture in its place.
 * @param props.name The name of the file awaited.
 */
export function Awaited({ name }: { name: string }) {
  return (
    <Reading label={`Reading ${name}…`} className="absolute inset-0 noscript:hidden">
      <Skeleton className="my-0 h-full w-full" />
      <span aria-hidden="true" className="absolute inset-0 grid place-items-center p-2">
        <Body size="medium" component="span" className="text-center">
          Reading picture…
        </Body>
      </span>
    </Reading>
  );
}

/** Words in a picture's place, where it could not be read. */
function Unread({ children }: { children: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-2">
      <Body size="medium" colorRole="on-surface-variant" className="text-center">
        {children}
      </Body>
    </div>
  );
}

/**
 * One picture, whole.
 * @param props.name The file's name, which the picture is called by.
 * @param props.src Where it is read from.
 * @param props.fetchPriority When it is asked for among the page's other pictures.
 * @param props.onEnd Told its own size once it is read, or null where it could not be.
 */
export function WholePicture({
  name,
  src,
  fetchPriority,
  onEnd,
}: {
  name: string;
  src: string;
  fetchPriority: FetchPriority;
  onEnd: (size: PictureSize | null) => void;
}) {
  const [ended, setEnded] = useState<{ src: string; size: PictureSize | null } | null>(null);
  const read = ended?.src === src ? ended : null;
  if (read?.size === null) return <Unread>This picture could not be read.</Unread>;
  return (
    <>
      {!read && <Awaited name={name} />}
      <div className={cn(CELL, 'inset-0', !read && UNREAD)}>
        <div style={read?.size ? fitted(read.size) : undefined}>
          <Picture
            src={src}
            alt={name}
            fetchPriority={fetchPriority}
            className={cn('w-full', !read && UNMEASURED)}
            onEnd={(size) => {
              setEnded({ src, size });
              onEnd(size);
            }}
          />
        </div>
      </div>
    </>
  );
}

/** What a pair's reads say of it: what it is drawn as, and each picture's own size, null while it is out or where it failed. */
export type PairRead = { readonly state: PairState; readonly before: PictureSize | null; readonly after: PictureSize | null };

type PairCompareProps = {
  /** The pair's name, which its pictures are called by. */
  name: string;
  /** Where the before is read from. */
  before: string;
  /** Where the after is read from. */
  after: string;
  /** When the two are asked for among the page's other pictures: the pair shown first, one still to come after them. */
  fetchPriority: FetchPriority;
  /** How the two are compared: by the line that wipes, side by side, or one in the other's place. */
  compared: Compared;
  /** Told how they are compared after a press on the picture Blink shows. */
  onCompared: (next: Compared) => void;
  /** Told what the reads say of the pair, each time that changes. */
  onRead?: (read: PairRead) => void;
};

/** The keys that move the line, by the browser's own names. */
const LINE_KEYS: readonly string[] = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
] satisfies readonly LineKey[];
const isLineKey = (key: string): key is LineKey => LINE_KEYS.includes(key);

/** Where the line stands when a pair is first shown: the middle, in thousandths. */
const MIDDLE = 500;

/** The line's look on the kit's slider: a hairline as tall as the pictures, a small cut square at its middle, and no track. */
const LINE = {
  track: 'h-full touch-pan-y! [--slider-gap:0px]',
  segment: 'hidden',
  thumb: [
    'h-full w-px bg-on-surface data-dragging:w-px',
    "after:absolute after:top-1/2 after:left-1/2 after:size-[11px] after:-translate-1/2 after:bg-on-surface after:content-['']",
    'after:[clip-path:var(--line-grip)]',
  ].join(' '),
};

/** The square on the line, its top right corner cut. */
const GRIP = { '--line-grip': cutShape(4, 'top-right') } as CSSProperties;

/** A picture's tag, at the frame's corner on its side; while the pair is `unread`, for a reader with no script alone. */
function SideTag({ side, unread }: { side: PairSide; unread: boolean }) {
  return (
    <Label
      size="small"
      component="span"
      data-side-tag={side}
      colorRole={side === 'before' ? 'on-surface-variant' : 'on-surface'}
      className={cn(
        'pointer-events-none absolute bottom-1 border border-outline-variant bg-background px-1.5 py-0.5 uppercase',
        side === 'before' ? 'left-1' : 'right-1',
        unread && 'hidden noscript:block',
      )}
    >
      {side === 'before' ? 'Before' : 'After'}
    </Label>
  );
}

/**
 * A before and an after, compared: by a line that follows the pointer and moves by the keyboard (`wipe`), side by side (`side`), or one
 * in the other's place, swapped by a press (`blink`). Two pictures of different sizes are drawn at one scale from one top left corner, in
 * the box they share (`pairBox`). It waits for both, and where one could not be read it draws the other alone and says so. A reader
 * with no script is shown the two side by side, as the page came. Nothing is drawn over the pictures but the line and their two tags. It
 * fills what holds it, a `TickedFrame`.
 * @param props The pair's name and its two addresses, how it is compared, and what its caller is told.
 */
export function PairCompare(props: PairCompareProps) {
  return <Pair key={`${props.before} ${props.after}`} {...props} />;
}

/** Where the read of a picture stands, by the size it ended with: none yet, null for one that failed. */
const readOf = (size: PictureSize | null | undefined) => (size === undefined ? 'out' : size === null ? 'failed' : 'in');

/** The place of each picture where the two stand side by side. */
const APART: Readonly<Record<PairSide, string>> = {
  before: 'inset-y-0 left-0 w-[calc(50%-4px)]',
  after: 'inset-y-0 right-0 w-[calc(50%-4px)]',
};

/** The same places while the pair is unread, for a reader with no script, who is shown the two side by side. */
const APART_UNREAD: Readonly<Record<PairSide, string>> = {
  before: 'inset-0 noscript:right-auto noscript:w-[calc(50%-4px)]',
  after: 'inset-0 noscript:left-auto noscript:w-[calc(50%-4px)]',
};

/** One picture of a pair, at its share of the box the two are drawn in, and cut at the line where it is wiped. */
function PairPicture({
  side,
  name,
  src,
  fetchPriority,
  own,
  box,
  apart,
  unread,
  hidden,
  line,
  onEnd,
}: {
  side: PairSide;
  name: string;
  src: string;
  fetchPriority: FetchPriority;
  /** Its own size, once read. */
  own: PictureSize | null | undefined;
  /** The box the two share. */
  box: PictureSize | null;
  apart: boolean;
  /** Whether the pair is still read. */
  unread: boolean;
  hidden: boolean;
  /** Where the line stands, null where none wipes. */
  line: number | null;
  onEnd: (size: PictureSize | null) => void;
}) {
  const clip = line === null ? undefined : side === 'before' ? `inset(0 ${100 - line / 10}% 0 0)` : `inset(0 0 0 ${line / 10}%)`;
  return (
    <div className={cn(CELL, unread ? [APART_UNREAD[side], UNREAD] : apart ? APART[side] : 'inset-0', hidden && 'invisible')}>
      <div style={{ ...(box && fitted(box)), clipPath: clip }}>
        <div data-pair-side={side} style={{ width: own && box ? `${(100 * own.width) / box.width}%` : undefined }}>
          <Picture
            src={src}
            alt={`${name}, ${side}`}
            fetchPriority={fetchPriority}
            className={cn('w-full', unread && UNMEASURED)}
            onEnd={onEnd}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * The line over the pictures: the kit's slider, whose keys are answered before it sees them, since it would move by its own step, a
 * thousandth, which the line needs to follow the pointer and nobody would see.
 */
function WipeLine({
  box,
  line,
  onLine,
  onHeld,
  ref,
}: {
  box: PictureSize;
  line: number;
  onLine: (line: number) => void;
  /** Told whether the line has the focus. */
  onHeld: (held: boolean) => void;
  ref: RefObject<HTMLDivElement | null>;
}) {
  const keyed = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !isLineKey(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    onLine(lineAfter(line, event.key));
  };
  return (
    <div className={cn(CELL, 'inset-0')}>
      <div
        ref={ref}
        className="relative"
        style={fitted(box)}
        onKeyDownCapture={keyed}
        onFocus={() => onHeld(true)}
        onBlur={() => onHeld(false)}
      >
        <Slider
          aria-label="Wipe line"
          minValue={0}
          maxValue={1000}
          step={1}
          value={line}
          onChange={onLine}
          showOutput={false}
          formatValue={(at) => `${Math.round(at / 10)}% before`}
          className="absolute inset-0 block"
          classNames={LINE}
          style={GRIP}
        />
      </div>
    </div>
  );
}

/** The press over the picture Blink shows, which swaps it; it takes the focus where the line had it. */
function BlinkPress({
  box,
  compared,
  onCompared,
  held,
  onHeld,
}: Pick<PairCompareProps, 'compared' | 'onCompared'> & { box: PictureSize; held: boolean; onHeld: (held: boolean) => void }) {
  return (
    <div className={cn(CELL, 'inset-0')}>
      <div className="relative" style={fitted(box)}>
        <Pressable
          aria-label={compared.side === 'before' ? 'Show after' : 'Show before'}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- B on the line takes the line away: what took its place takes the focus
          autoFocus={held}
          onFocus={() => onHeld(false)}
          onPress={() => onCompared(blinked(compared))}
          className="absolute inset-0"
          classNames={{ stateLayer: 'hidden' }}
        >
          {null}
        </Pressable>
      </div>
    </div>
  );
}

/** One pair, whose reads and line start again with another. */
function Pair({ name, before, after, fetchPriority, compared, onCompared, onRead }: PairCompareProps) {
  const [sizes, setSizes] = useState<Partial<Record<PairSide, PictureSize | null>>>({});
  const [line, setLine] = useState(MIDDLE);
  const [held, setHeld] = useState(false);
  const pictures = useRef<HTMLDivElement>(null);
  const state = pairDrawn(readOf(sizes.before), readOf(sizes.after));
  const told = useEffectEvent((read: PairRead) => onRead?.(read));
  useEffect(() => told({ state, before: sizes.before ?? null, after: sizes.after ?? null }), [state, sizes]);
  if (state === 'neither') return <Unread>These pictures could not be read.</Unread>;

  const box = sizes.before && sizes.after ? pairBox(sizes.before, sizes.after) : (sizes.before ?? sizes.after ?? null);
  const mode = state === 'compared' ? compared.mode : null;
  const followed = (event: PointerEvent) => {
    const at = pictures.current?.getBoundingClientRect();
    const width = Math.round(at?.width ?? 0);
    if (!at || width === 0 || event.pointerType === 'touch') return;
    setLine(lineAt(Math.round(event.clientX - at.left), width));
  };
  const sides = (['before', 'after'] as const).filter((side) => mode !== null || state === 'waiting' || state === side);
  const seen = (side: PairSide) => mode !== 'blink' || compared.side === side;

  return (
    <div className="absolute inset-0 flex flex-col gap-2" data-pair-state={state} onPointerMove={mode === 'wipe' ? followed : undefined}>
      {state === 'waiting' && <Awaited name={name} />}
      <div className="relative min-h-0 flex-1">
        {sides.map((side) => (
          <PairPicture
            key={side}
            side={side}
            name={name}
            src={side === 'before' ? before : after}
            fetchPriority={fetchPriority}
            own={sizes[side]}
            box={box}
            apart={mode === 'side'}
            unread={state === 'waiting'}
            hidden={!seen(side)}
            line={mode === 'wipe' ? line : null}
            onEnd={(size) => setSizes((was) => ({ ...was, [side]: size }))}
          />
        ))}
        {mode === 'side' && <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-outline-variant" />}
        {mode === 'wipe' && box && <WipeLine ref={pictures} box={box} line={line} onLine={setLine} onHeld={setHeld} />}
        {mode === 'blink' && box && <BlinkPress box={box} compared={compared} onCompared={onCompared} held={held} onHeld={setHeld} />}
        {(mode !== null || state === 'waiting') &&
          sides.filter(seen).map((side) => <SideTag key={side} side={side} unread={state === 'waiting'} />)}
      </div>
      {(state === 'before' || state === 'after') && (
        <Body size="small" colorRole="on-surface-variant" className="text-center">
          {state === 'after' ? 'The before could not be read.' : 'The after could not be read.'}
        </Body>
      )}
    </div>
  );
}
