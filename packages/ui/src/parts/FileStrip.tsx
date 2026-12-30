'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Carousel, CarouselItem, Label } from '../ds/index.ts';
import { CarouselRecipeContext } from '../ds/components/Carousel.tsx';
import { cn } from '../ds/utils.ts';
import { fileAfter } from '../facts/filesFrame.ts';
import { laidOutIn } from '../facts/laidOut.ts';
import { centredScroll } from '../facts/centredScroll.ts';
import { markScrolls } from './useScrollMark.ts';
import { extensionOf, viewerOf } from '../facts/viewers.ts';
import { CheckIcon, XIcon } from '../ds/icons.tsx';
import { cutShape } from './cut.ts';
import { PairMark } from './PairMark.tsx';
import { Picture } from './Picture.tsx';
import { SideArrows } from './SideScroll.tsx';
import { stripRecipe } from './strip.recipe.ts';

/**
 * A file the frame shows: what every one has, and by its kind where its pictures are read from: those the frame draws, `thumb` the small
 * one its plate draws, a pair's being its after's, and `full` where each is opened at its full size.
 */
export type FrameFile = {
  /** What it is known by among the files. */
  readonly id: string;
  readonly name: string;
  /** What the step says of it, in a sentence. */
  readonly says: string | null;
  /** The word of how it changed, before that sentence; none where nothing says. */
  readonly mark?: string;
  /** Its size in bytes, where known. */
  readonly size?: number;
  /** What the person said of it, where they are asked; none while they have not. */
  readonly answered?: 'accepted' | 'declined';
} & (
  | { readonly kind: 'picture'; readonly src: string; readonly thumb: string; readonly full: string }
  | {
      readonly kind: 'pair';
      readonly before: string;
      readonly after: string;
      readonly thumb: string;
      readonly full: { readonly before: string; readonly after: string };
    }
  | { readonly kind: 'text' }
);

/** How long the chosen plate's cut is, in pixels, and that of the layer one pixel inside it, whose diagonal runs beside the first's. */
const CUT = 10;
const INNER_CUT = CUT - (2 - Math.SQRT2);

/** The time a plate takes to be chosen or left, once, and none of it under reduced motion. */
const MOVES = 'duration-short-4 ease-standard motion-reduce:transition-none';

/**
 * How long a file stays before its picture is asked for, in milliseconds, a plate's near view and the frame's shown: one that a scroll or
 * a held arrow takes past is never asked for.
 */
export const STAYS_MS = 100;

/** The word a plate draws where it has no picture: a log's, else the name's extension, else what the file is. */
const wordOf = ({ kind, name }: FrameFile) => {
  const extension = extensionOf(name);
  if (kind !== 'text') return extension || 'picture';
  return viewerOf({ kind: 'text', extension }) === 'log' ? 'log' : extension || 'text';
};

/** The arrows that step along a list, and which way. */
type StepOf = Readonly<Record<string, 'previous' | 'next' | undefined>>;
const STEP_OF: StepOf = { ArrowLeft: 'previous', ArrowRight: 'next' };

/** Those that step along the strip besides, while it is laid out as a column. */
const DOWN_STEP_OF: StepOf = { ArrowUp: 'previous', ArrowDown: 'next' };

/**
 * A file's number as it is written, from 1, every one of a strip as long as its last and two digits at least: `07`.
 * @param at The file's index.
 * @param count How many files there are.
 */
export const placeOf = (at: number, count: number) => String(at + 1).padStart(Math.max(2, String(count).length), '0');

/**
 * Whether a key is held with one of the browser's own modifiers, whose shortcuts are left to it.
 * @param event The key's press.
 */
export const modified = (event: KeyboardEvent) => event.altKey || event.ctrlKey || event.metaKey;

/**
 * Which way a key steps along the files, or undefined for one that does not: an arrow held with nothing, Shift being a selection's.
 * @param event The key's press.
 */
export const stepOf = (event: KeyboardEvent) => (modified(event) || event.shiftKey ? undefined : STEP_OF[event.key]);

/** Whether a key is an arrow held with another, which the kit's carousel would step on all the same. */
const heldArrow = (event: KeyboardEvent) => event.key.startsWith('Arrow') && (modified(event) || event.shiftKey);

/** Whether the strip that `scroller` scrolls is laid out as a column, which its stylesheet alone decides, by the room it has. */
const runsDown = (scroller: HTMLElement | null) => {
  const layer = scroller?.querySelector('[data-slot="carousel-layer"]');
  return layer ? getComputedStyle(layer).flexDirection === 'column' : false;
};

/**
 * What a plate draws inside its button: its number, and its picture or its word. The two are drawn by the stylesheet, as a tile's number
 * is, so the button's name stays the file's alone.
 */
function Plate({ file, number, chosen, near }: { file: FrameFile; number: string; chosen: boolean; near: boolean }) {
  const src = file.kind === 'text' ? null : file.thumb;
  const [failed, setFailed] = useState<string | null>(null);
  const words = src === null || failed === src;
  return (
    <span aria-hidden="true" data-plate={chosen ? 'chosen' : 'rest'} className="absolute inset-0">
      <span
        data-plate-edge
        className={cn('absolute inset-0 transition-[background-color,clip-path]', MOVES, chosen ? 'bg-on-surface' : 'bg-outline-variant')}
        style={{ clipPath: cutShape(chosen ? CUT : 0, 'top-right') }}
      />
      <span
        className={cn('absolute inset-px overflow-hidden bg-surface-container transition-[clip-path]', MOVES)}
        style={{ clipPath: cutShape(chosen ? INNER_CUT : 0, 'top-right') }}
      >
        {words ? (
          <Label
            size="medium"
            component="span"
            data-plate-word={wordOf(file)}
            className={cn(
              'absolute inset-0 grid place-items-center font-mono uppercase before:content-[attr(data-plate-word)]',
              !chosen && 'text-on-surface-variant',
            )}
          />
        ) : (
          near && (
            <span
              className={cn(
                'absolute inset-0 transition-opacity *:h-full',
                MOVES,
                !chosen && 'opacity-55 group-data-hovered/carousel-item:opacity-80',
              )}
            >
              <Picture
                src={src}
                alt=""
                decoding="async"
                fetchPriority="low"
                className="h-full w-full object-cover object-top"
                onEnd={(size) => size === null && setFailed(src)}
              />
            </span>
          )
        )}
      </span>
      <Label
        size="small"
        component="span"
        data-plate-number={number}
        className={cn(
          'absolute top-1 left-1 inline-flex items-center gap-0.5 px-1 font-mono transition-colors before:content-[attr(data-plate-number)]',
          MOVES,
          chosen ? 'bg-on-surface text-background' : 'bg-background text-on-surface-variant',
        )}
      >
        {file.answered !== undefined && (
          <span data-plate-answered={file.answered} className="inline-flex">
            {file.answered === 'accepted' ? <CheckIcon size={12} /> : <XIcon size={12} />}
          </span>
        )}
      </Label>
      {file.kind === 'pair' && (
        <span className="absolute right-1 bottom-1 flex bg-background p-0.5">
          <PairMark />
        </span>
      )}
    </span>
  );
}

/** What a plate is called: its file, what was said of it, and whether it is the one shown. */
const plateName = ({ name, answered }: FrameFile, shown: boolean) =>
  [name, ...(answered === undefined ? [] : [answered]), ...(shown ? ['shown'] : [])].join(', ');

/** What scrolls in the strip: the carousel's own scroller. */
const scrollerOf = (strip: HTMLElement | null) => strip?.querySelector<HTMLElement>('[data-slot="carousel-scroller"]') ?? null;

/** The ids of the files whose plates have stayed within a strip's width of view for `STAYS_MS`, each kept once it has. */
function useNear(strip: RefObject<HTMLElement | null>, files: readonly FrameFile[]) {
  const [near, setNear] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const scroller = scrollerOf(strip.current);
    if (!scroller) return undefined;
    const staying = new Map<Element, ReturnType<typeof setTimeout>>();
    const watch = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          clearTimeout(staying.get(target));
          const id = files[Number(target.getAttribute('data-index'))]?.id;
          if (!isIntersecting || id === undefined) continue;
          staying.set(
            target,
            setTimeout(() => setNear((was) => (was.has(id) ? was : new Set([...was, id]))), STAYS_MS),
          );
        }
      },
      { root: scroller, rootMargin: '100%' },
    );
    for (const item of scroller.querySelectorAll('[data-slot="carousel-item"]')) watch.observe(item);
    return () => {
      watch.disconnect();
      for (const timer of staying.values()) clearTimeout(timer);
    };
  }, [strip, files]);
  return near;
}

/**
 * Keeps the plate at `at` whole in view, along whichever way the strip is laid out, and marks the strip while it scrolls: it travels there,
 * but at once as it is first drawn.
 */
function useFollowed(strip: RefObject<HTMLElement | null>, at: number) {
  const placed = useRef(false);
  useEffect(() => {
    const scroller = scrollerOf(strip.current);
    return scroller ? markScrolls(scroller) : undefined;
  }, [strip]);
  useEffect(() => {
    const scroller = scrollerOf(strip.current);
    const item = scroller?.querySelector(`[data-index="${at}"]`);
    if (!scroller || !item) return;
    const box = laidOutIn(scroller, item);
    const down = runsDown(scroller);
    const to = centredScroll(
      { start: 0, size: down ? scroller.clientHeight : scroller.clientWidth },
      { start: Math.round(down ? box.top : box.left), size: Math.round(down ? box.height : box.width) },
      Math.round(down ? scroller.scrollTop : scroller.scrollLeft),
    );
    const still = !placed.current || matchMedia('(prefers-reduced-motion: reduce)').matches;
    placed.current = true;
    const behavior = still ? 'instant' : 'smooth';
    if (typeof to === 'number') scroller.scrollTo(down ? { top: to, behavior } : { left: to, behavior });
  }, [strip, at]);
}

/**
 * A list of files as a strip of plates that scrolls, one of them shown: the kit's `Carousel`, whose arrows move the focus along it, and
 * here the file shown with it. In 48rem or more it is a column that scrolls down, as tall as its place, where Up and Down step as Left and
 * Right do; in less a row, with an arrow to each side under it while it holds more than it shows. A plate at rest is dim, and the one
 * shown is full and cut, in ink. A pair's plate shows its after and wears `PairMark`; a text's says its extension. One the person answered
 * has a check or a cross beside its number. A plate loads its small picture only once it has stayed within a strip's width of view, after
 * what the page asks first, and the strip scrolls to the plate of the file shown. It stands in a
 * `@container/files`, whose room its plates are sized by.
 */
export function FileStrip({
  label = 'All files',
  files,
  shown,
  onShow,
}: {
  /** What the strip is, for whoever hears the page. */
  label?: string;
  /** The files, in their order. */
  files: readonly FrameFile[];
  /** The id of the file shown. */
  shown: string;
  /** Told the id of the file to show. */
  onShow: (id: string) => void;
}) {
  const strip = useRef<HTMLElement>(null);
  const box = useRef<HTMLElement>(null);
  const near = useNear(strip, files);
  const at = files.findIndex((file) => file.id === shown);

  useFollowed(strip, at);

  const stepped = (event: KeyboardEvent<HTMLElement>) => {
    const scroller = scrollerOf(strip.current);
    const down = runsDown(scroller);
    const step = stepOf(event) ?? (down ? DOWN_STEP_OF[event.key] : undefined);
    const from = Number((event.target as Element).closest('[data-index]')?.getAttribute('data-index') ?? at);
    if (!step || !files[from]) return;
    const to = fileAfter(from, files.length, step);
    if (down) {
      event.preventDefault();
      scroller?.querySelector<HTMLElement>(`[data-index="${to}"] [data-slot="carousel-item-container"]`)?.focus({ preventScroll: true });
    }
    const next = files[to];
    if (next && next.id !== shown) onShow(next.id);
  };

  return (
    <CarouselRecipeContext value={stripRecipe}>
      <div
        className="-mx-1.5 @3xl/files:-my-1.5 @3xl/files:h-[calc(100%+0.75rem)]"
        onKeyDownCapture={(event) => {
          if (heldArrow(event)) event.stopPropagation();
        }}
      >
        <Carousel
          ref={(section) => {
            strip.current = section;
            box.current = scrollerOf(section);
          }}
          layout="uncontained"
          aria-label={label}
          className="h-auto"
          classNames={{ scroller: 'h-auto', frame: 'h-auto', layer: 'h-auto p-1.5' }}
          onKeyDown={stepped}
        >
          {files.map((file, index) => (
            <CarouselItem
              key={file.id}
              aria-label={plateName(file, index === at)}
              onPress={() => onShow(file.id)}
              className="h-[65px] w-[104px] @3xl/files:h-[100px] @3xl/files:w-40"
            >
              <Plate file={file} number={placeOf(index, files.length)} chosen={index === at} near={near.has(file.id)} />
            </CarouselItem>
          ))}
        </Carousel>
        <div className="px-1.5">
          <SideArrows box={box} />
        </div>
      </div>
    </CarouselRecipeContext>
  );
}
