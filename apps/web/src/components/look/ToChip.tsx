/**
 * Where a press on a chip or a view of a step leads: to an address, on a page that keeps the view it shows in its own, or to what the
 * caller does, where the view is kept beside the address. And the way drawn as a text, the same in both.
 */
import type { ReactNode } from 'react';
import { TEXT_LINK } from './textLink.recipe';
import { TextLink } from './TextLink';
import { Pressable } from 'ui/ds';
import { setChip } from '@/lib/chipAddress';
import { setTry } from '@/lib/tryAddress';
import { cn } from '@/lib/utils';

/**
 * The way to the view `chip` in this page's own address, in place of the one before, the page where it was scrolled.
 * @param step The step's name.
 * @param chip The chip or view; undefined for the page's first.
 * @param current Whether the step's chosen try is taken back too, so the view is of its current one.
 */
const here = (step: string, chip: string | undefined, current: boolean) => ({
  to: '.' as const,
  search: (prev: { chip?: string; try?: string }) => setChip(current ? setTry(prev, step, null) : prev, chip ?? null),
  replace: true,
  resetScroll: false,
});

/** The way by links: a view's own address. */
export type ChipLinks = { readonly to: (chip: string | undefined, current?: boolean) => ReturnType<typeof here> };

/** The way by a press: what shows a view. */
export type ChipPress = { readonly show: (chip: string | undefined, current?: boolean) => void };

/** The way to a view of a step; with `current`, of its current try, whichever is shown. */
export type ChipWay = ChipLinks | ChipPress;

/**
 * The way by the address of the step's own page.
 * @param step The step's name.
 */
export const linksOf = (step: string) => ({ to: (chip, current = false) => here(step, chip, current) }) satisfies ChipLinks as ChipLinks;

/**
 * The way to one view, as a text: a link where it has an address, else a press.
 * @param props.way The way to the step's views.
 * @param props.chip The chip or view; undefined for the step's first.
 * @param props.current Whether it is the current try's, whichever is shown.
 * @param props.onFollow What a press does besides, once the view is asked for, handed the text pressed.
 * @param props.className The classes of the text.
 * @param props.children Its words.
 */
export function ToChip({
  way,
  chip,
  current = false,
  onFollow,
  className,
  children,
}: {
  way: ChipWay;
  chip: string | undefined;
  current?: boolean;
  onFollow?: (pressed: Element) => void;
  className?: string;
  children: ReactNode;
}) {
  if ('to' in way)
    return (
      <TextLink {...way.to(chip, current)} onPress={(event) => onFollow?.(event.target)} className={className}>
        {children}
      </TextLink>
    );
  return (
    <Pressable
      onPress={(event) => {
        way.show(chip, current);
        onFollow?.(event.target);
      }}
      className={cn(TEXT_LINK, className)}
    >
      {children}
    </Pressable>
  );
}
