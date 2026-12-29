'use client';

import { useRef, useState, type ComponentPropsWithoutRef } from 'react';
import type { PictureSize } from '../facts/filesFrame.ts';
import { Skeleton } from '../ds/index.ts';
import { cn } from '../ds/utils.ts';
import { Reading } from './Reading.tsx';

type PictureProps = Omit<ComponentPropsWithoutRef<'img'>, 'src' | 'alt' | 'onLoad' | 'onError' | 'className'> & {
  /** Where the picture is read from. */
  src: string;
  /** What it shows, empty where the words beside it say so. */
  alt: string;
  /**
   * What a screen reader hears while it is read ("Reading plan.png…"), for the one picture a view is of, whose size nobody knows yet: a
   * block holds its place. Without one, a thumbnail, whose own classes give it its size: the wait is drawn and not said.
   */
  label?: string;
  /** The picture's own classes. */
  className?: string;
  /** Told once for each `src`, as its read ends: the picture's own size, or null for one that could not be read. */
  onEnd?: (size: PictureSize | null) => void;
};

/**
 * A picture whose place is held by the kit's `Skeleton` until it has loaded. One the browser already holds draws no block, and one that
 * fails ends it, leaving what the browser draws of `alt`. A thumbnail's block is not drawn for a
 * reader with no script, for whom it would never end.
 */
export function Picture({ src, alt, label, className, onEnd, ...img }: PictureProps) {
  const [ended, setEnded] = useState<string | null>(null);
  const waits = ended !== src;
  const told = useRef<string | null>(null);
  const end = ({ naturalWidth: width, naturalHeight: height }: HTMLImageElement) => {
    if (told.current === src) return;
    told.current = src;
    setEnded(src);
    onEnd?.(width === 0 ? null : { width, height });
  };
  return (
    <span
      data-picture-reading={waits || undefined}
      className={cn('relative block max-w-full', waits && label !== undefined && 'min-h-64 w-full')}
    >
      {waits &&
        (label === undefined ? (
          <Skeleton className="reading-late absolute inset-0 my-0 h-full w-full noscript:hidden" />
        ) : (
          <Reading label={label} className="absolute inset-0">
            <Skeleton className="my-0 h-full w-full" />
          </Reading>
        ))}
      <img
        {...img}
        key={src}
        ref={(node) => {
          if (node?.complete) end(node);
        }}
        src={src}
        alt={alt}
        onLoad={(event) => end(event.currentTarget)}
        onError={(event) => end(event.currentTarget)}
        className={className}
      />
    </span>
  );
}
