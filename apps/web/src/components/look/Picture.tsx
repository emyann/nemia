import { useState, type ComponentPropsWithoutRef } from 'react';
import { Skeleton } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { Reading } from './Reading';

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
};

/**
 * A picture whose place is held by the kit's `Skeleton` until it has loaded. One the browser already holds draws no block, and one that
 * fails ends it, leaving what the browser draws of `alt`.
 */
export function Picture({ src, alt, label, className, ...img }: PictureProps) {
  const [ended, setEnded] = useState<string | null>(null);
  const waits = ended !== src;
  const end = () => setEnded(src);
  return (
    <span
      data-picture-reading={waits || undefined}
      className={cn('relative block max-w-full', waits && label !== undefined && 'min-h-64 w-full')}
    >
      {waits &&
        (label === undefined ? (
          <Skeleton className="reading-late absolute inset-0 my-0 h-full w-full" />
        ) : (
          <Reading label={label} className="absolute inset-0">
            <Skeleton className="my-0 h-full w-full" />
          </Reading>
        ))}
      <img
        {...img}
        ref={(node) => {
          if (node?.complete) end();
        }}
        src={src}
        alt={alt}
        onLoad={end}
        onError={end}
        className={className}
      />
    </span>
  );
}
