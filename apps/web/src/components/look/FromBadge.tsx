import type { HTMLAttributes } from 'react';
import { Body } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { container, hairline } from 'ui/facts/meaning';

/** How a badge is drawn: on a quiet ground, by a hairline alone, as its word alone, or in failure where the thing is found nowhere. */
const TONES = { quiet: container.grey, hairline, bare: '', failure: container.failure } as const;

/**
 * Where a thing is from, in a word: the library, the repository, the factory or Nemia. The word is its caller's (`fromWord`). What it is
 * given besides, a data attribute, goes on the badge.
 * @param props.word The place, in words.
 * @param props.tone The quiet ground (the default), a hairline, no box at all, or failure.
 */
export function FromBadge({
  word,
  tone = 'quiet',
  className,
  ...rest
}: { word: string; tone?: keyof typeof TONES; className?: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'color'>) {
  return (
    <Body size="small" component="span" {...rest} className={cn('px-2 py-0.5 leading-none font-medium', TONES[tone], className)}>
      {word}
    </Body>
  );
}
