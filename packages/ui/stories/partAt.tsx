/** A part of a view in a column of a width, read only or answered: what a person answers is kept in the story, as a gate keeps it. */
import { useState, type ReactNode } from 'react';
import { expect } from 'storybook/test';
import type { Amounts } from '../src/facts/budgets.ts';
import type { ChangeAnswers } from '../src/facts/changeAnswers.ts';
import type { FileAnswers } from '../src/facts/gateOwed.ts';
import type { ViewContext, ViewLends, ViewPlain } from '../src/facts/viewContext.ts';
import { LENT } from './lent.tsx';
import { contextOf } from './viewContext.ts';

/** What a story sets: whether the viewer answers, the width of the column, and what hears each write. */
export type PartArgs = { answers: boolean; width: number; onWrite: (what: 'amounts' | 'changes' | 'files', next: unknown) => void };

/**
 * The part `children` draws from the story's context.
 * @param props.answers Whether the viewer may answer.
 * @param props.width The column's width.
 * @param props.onWrite Hears each write.
 * @param props.data What the context reads.
 * @param props.lends What it is lent.
 * @param props.children Draws the part.
 */
export function PartAt({
  answers,
  width,
  onWrite,
  data,
  lends = LENT,
  children,
}: PartArgs & { data: Partial<ViewPlain['data']>; lends?: ViewLends; children: (context: ViewContext) => ReactNode }) {
  const [amounts, setAmounts] = useState<Amounts>({});
  const [changed, setChanged] = useState<ChangeAnswers>({ declined: [], accepted: [] });
  const [judged, setJudged] = useState<FileAnswers>({ drafts: [], writing: [] });
  const does = {
    amounts: (next: Amounts) => {
      onWrite('amounts', next);
      setAmounts(next);
    },
    changes: (next: ChangeAnswers) => {
      onWrite('changes', next);
      setChanged(next);
    },
    files: (next: FileAnswers) => {
      onWrite('files', next);
      setJudged(next);
    },
  };
  const context = contextOf({
    state: answers ? 'open' : 'settled',
    data: { ...data, amounts, changed, judged },
    does: answers ? does : {},
    lends,
  });
  return (
    <div className="@container/view" style={{ width, maxWidth: '100%' }}>
      {children(context)}
    </div>
  );
}

/** That nothing the part draws scrolls sideways. */
export const fits = async (root: HTMLElement) => expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
