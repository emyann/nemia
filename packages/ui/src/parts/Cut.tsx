/**
 * What a part cuts and the one control that reaches all of it. A part cuts its text only in a narrow container and only where there is a
 * whole to open, so nothing is ever hidden with no way to it; the control is there exactly while something is cut or left out. Nothing
 * moves: a cut and its control are drawn at once.
 */
'use client';

import type { ReactNode } from 'react';
import { Body, Pressable } from '../ds/index.ts';
import { useCut } from './useCut.ts';

/** The cut of a text, four lines, and of one item of a list, three; whole once the container has 48rem. */
export const CUT_AT = {
  text: 'line-clamp-4 break-words @3xl/view:line-clamp-none',
  item: 'line-clamp-3 wrap-anywhere @3xl/view:line-clamp-none',
} as const;

/** The control that opens the whole: what it says, its name to a screen reader, and what it does. */
export type OpensAll = { readonly face: string; readonly name: string; readonly open: () => void };

/**
 * What `children` draws, each box it cuts marked `data-cut-box`, and under it the control that opens the whole.
 * @param props.all The control; none where there is no other whole to open.
 * @param props.of What the children draw, so the cut is read again once that changes.
 * @param props.leftOut Whether they leave out something no cut shows, so the control stands whatever the width.
 */
export function Cut({ all, of, leftOut = false, children }: { all?: OpensAll; of: unknown; leftOut?: boolean; children: ReactNode }) {
  const { ref, cut } = useCut(of);
  return (
    <div className="min-w-0 space-y-1.5">
      <div ref={ref}>{children}</div>
      {all !== undefined && (leftOut || cut) && (
        <Pressable className="min-h-6 underline underline-offset-4" data-read-all aria-label={all.name} onPress={all.open}>
          <Body size="medium" component="span">
            {all.face}
          </Body>
        </Pressable>
      )}
    </div>
  );
}
