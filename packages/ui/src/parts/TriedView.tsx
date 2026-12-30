/**
 * A whole view its visitor may answer, drawn from plain state alone: a choice, a cap, a change unticked, a file accepted and a thing
 * ticked are kept here and go nowhere, so a page shows what a part does with no run behind it. What moves is what each part moves on a
 * press.
 */
'use client';

import { createContext, useContext, useState } from 'react';
import type { Amounts } from '../facts/budgets.ts';
import type { ChangeAnswers } from '../facts/changeAnswers.ts';
import type { FileAnswers } from '../facts/gateOwed.ts';
import type { Draft } from '../facts/question-draft/questionDraft.ts';
import { readContextOf, type ViewLends, type ViewPlain } from '../facts/viewContext.ts';
import type { View } from '../facts/viewParts.ts';
import { MovingRoot } from './Moving.tsx';
import { ViewNode } from './ViewNode.tsx';

/** Hears a tick of a thing to do, by the ask's name. */
const Ticks = createContext<(ask: string, done: boolean) => void>(() => undefined);

/** A tick kept by the view it stands in: at once, and never refused. */
const Ticking: NonNullable<ViewLends['Ticking']> = ({ ask, met, children }) => {
  const onTick = useContext(Ticks);
  return children({ done: met, onTick: (done) => onTick(ask, done), error: null });
};

/**
 * The view, in a container of its own, which its parts lay themselves out by.
 * @param props.view The view's nodes.
 * @param props.plain How it stands, and what it reads: the answers it starts from among it.
 */
export function TriedView({ view, plain }: { view: View; plain: ViewPlain }) {
  const read = readContextOf(plain);
  const [draft, setDraft] = useState<Draft>(read.data.draft);
  const [amounts, setAmounts] = useState<Amounts>(read.data.amounts);
  const [changed, setChanged] = useState<ChangeAnswers>(read.data.changed);
  const [judged, setJudged] = useState<FileAnswers>(read.data.judged);
  const [ticked, setTicked] = useState<Readonly<Record<string, boolean>>>({});
  const asks =
    read.data.asks?.map((ask) => {
      const done = ticked[ask.name];
      return done === undefined ? ask : { ...ask, state: done ? ('met' as const) : ('open' as const), metAt: null, metBy: null };
    }) ?? null;
  return (
    <Ticks value={(ask, done) => setTicked((before) => ({ ...before, [ask]: done }))}>
      <MovingRoot>
        <div className="@container/view min-w-0">
          <ViewNode
            view={view}
            at={view.root}
            context={{
              ...read,
              may: { answer: true, tick: true },
              data: { ...read.data, draft, amounts, changed, judged, asks },
              does: { ...read.does, answer: setDraft, amounts: setAmounts, changes: setChanged, files: setJudged },
              lends: { ...read.lends, Ticking },
            }}
          />
        </div>
      </MovingRoot>
    </Ticks>
  );
}
