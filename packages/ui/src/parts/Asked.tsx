/**
 * A part that waits for a person's answer, under the heading its facts give it (`facts/askedHead.ts`), parted by a hairline from what
 * stands before and after it, so what is asked stands out in a view whatever its author put around it. Over the files a gate asks a yes
 * for, how many are left and one press that accepts every one free to answer.
 *
 * What moves: the count of the files left, which rolls from the press that answers one.
 */
'use client';

import { useContext, useRef, type ReactNode } from 'react';
import type { AskedHead } from '../facts/askedHead.ts';
import { allAccepted, answersStanding, filesLeft, freeOf, type OwedFiles } from '../facts/gateOwed.ts';
import type { ViewContext } from '../facts/viewContext.ts';
import type { ViewPart } from '../facts/viewParts.ts';
import { Body, Button, Label } from '../ds/index.ts';
import { cn } from '../ds/utils.ts';
import { HeadingUnder } from './headingUnder.ts';
import { RollingCount } from './RollingCount.tsx';

/** One hairline between it and each neighbour: the one before draws it where it is asked too, and one that heads itself its own. */
const PARTED = cn(
  'border-outline-variant not-first:mt-2 not-first:border-t not-first:pt-5 not-last:mb-2 not-last:border-b not-last:pb-5',
  '[&:has(+*_[data-gate-changes],+*_[data-gate-budgets])]:border-b-0 [&:has(+*_[data-gate-changes],+*_[data-gate-budgets])]:pb-0',
  '[[data-asked]+&]:mt-0 [[data-asked]+&]:border-t-0 [[data-asked]+&]:pt-0 @3xl/view:not-first:mt-0 @3xl/view:not-last:mb-0',
);

/** How many of the files are left to answer. */
const leftOf = (owed: OwedFiles, { data }: ViewContext) => filesLeft(owed.items, answersStanding(data.judged)).length;

/**
 * The part `children` draws, headed.
 * @param props.of The part.
 * @param props.head Its heading.
 * @param props.context What it is drawn from: the files asked about, what was said of them, and what writes it.
 * @param props.children The part, drawn.
 */
export function Asked({ of, head, context, children }: { of: ViewPart; head: AskedHead; context: ViewContext; children: ReactNode }) {
  const level = useContext(HeadingUnder);
  const section = useRef<HTMLElement>(null);
  const { data, does } = context;
  const owed = of === 'ChangedFiles' ? data.owed : null;
  const left = owed === null ? 0 : leftOf(owed, context);
  const acceptAll = () => {
    if (owed) does.files?.(allAccepted(owed.items, data.judged));
    section.current?.querySelector<HTMLElement>('[data-answer="accept"]')?.focus();
  };
  const note =
    owed !== null && owed.message === null && owed.items.length > 0 ? (
      <span data-files-left={left}>
        <RollingCount value={left} /> left
      </span>
    ) : (
      head.note
    );
  return (
    <section ref={section} data-asked={of} aria-label={head.title} className={cn('w-full min-w-0 space-y-3', PARTED)}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Label size="medium" component={level} className={cn('uppercase', head.yours ? 'text-yours' : 'text-on-surface-variant')}>
          {head.title}
        </Label>
        {note !== null && (
          <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0 break-words">
            {note}
          </Body>
        )}
        {owed !== null && does.files !== null && left > 1 && freeOf(owed.items, data.judged).length > 0 && (
          <div className="ml-auto">
            <Button variant="outlined" size="xsmall" data-accept-all onPress={acceptAll}>
              Accept all
            </Button>
          </div>
        )}
      </div>
      <HeadingUnder value="h4">{children}</HeadingUnder>
    </section>
  );
}
