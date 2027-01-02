import type { LucideIcon } from 'lucide-react';
import type { HTMLAttributes } from 'react';
import { Body, Link, type LinkProps } from 'ui/ds';
import { cn, focusRing } from 'ui/ds/utils';
import { routeLink } from '../nav/routeLink';

/** What the tag shows: its glyph, its word, and whether it is `named`, in a sage edge on a filled ground; else it is a hairline. */
type Shown = { glyph: LucideIcon; word: string; named?: boolean; className?: string };

/** The tag's box, linked or not, quiet or `named`. */
const boxOf = (named: boolean) =>
  cn(
    'inline-flex items-center gap-1 border px-2 py-0.5 leading-none font-medium whitespace-nowrap text-on-surface-variant',
    named ? 'border-sage bg-surface-container-highest' : 'border-outline-variant',
  );

/** What stands in the box: the glyph, then the word. */
function Inside({ glyph: Mark, word }: Pick<Shown, 'glyph' | 'word'>) {
  return (
    <>
      <Mark aria-hidden className="size-3 shrink-0" />
      <Body size="small" component="span" className="leading-none font-medium">
        {word}
      </Body>
    </>
  );
}

/** The box as the kit's link, whose edge lights under the pointer. */
function LinkedBox({ glyph, word, named = false, className, ...props }: Shown & Omit<LinkProps, 'children' | 'className'>) {
  return (
    <Link
      color="inherit"
      {...props}
      className={cn('no-underline', boxOf(named), 'hover:border-on-surface-variant', focusRing(), className)}
    >
      <Inside glyph={glyph} word={word} />
    </Link>
  );
}

/**
 * A tag that names a definition or a factory and links to its page: a glyph and a word in a hairline box, or `named`. Where a card's
 * stretched link lies under it, raise it with `relative z-10`.
 */
export const LinkedTag = routeLink(LinkedBox);

/**
 * The same tag as plain text, for one that sits inside another link or has no page of its own.
 * @param props.glyph The glyph before the word.
 * @param props.word What the tag names.
 * @param props.named Whether it is drawn in a sage edge on a filled ground.
 */
export function PlainTag({
  glyph,
  word,
  named = false,
  className,
  ...rest
}: Shown & Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'className'>) {
  return (
    <span {...rest} className={cn(boxOf(named), className)}>
      <Inside glyph={glyph} word={word} />
    </span>
  );
}
