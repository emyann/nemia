/**
 * What a step asks around its gate, a row an ask in the order the step wrote them: work it waits for as one line, and a thing only a person
 * can do as a row with a tick, read only where nothing ticks it. A tick is a write of its own, sent at once: it is no part of the answer
 * the gate takes.
 *
 * What moves: the tick as the kit draws it, and the line saying who did it and when, which comes and goes from that press. Nothing in a
 * wait moves, its step and its cost changing in place.
 */
'use client';

import type { ReactNode } from 'react';
import { Check, CircleAlert, Clock, type LucideIcon } from 'lucide-react';
import { actorWords } from 'objects';
import { askStandsOf, waitWords, type AskView } from '../facts/askStands.ts';
import { ink } from '../facts/meaning.ts';
import type { ViewContext, ViewLends } from '../facts/viewContext.ts';
import type { ViewState } from '../facts/viewStand.ts';
import { Body, Checkbox, Label, Title } from '../ds/index.ts';
import { cn } from '../ds/utils.ts';
import { Instant } from './Instant.tsx';
import { Json } from './Json.tsx';
import { Moving, MovingGroup } from './Moving.tsx';
import { Refusal } from './Refusal.tsx';

/** The glyph of a wait, by how it stands. */
const GLYPHS: Record<ReturnType<typeof askStandsOf>, LucideIcon> = {
  waits: Clock,
  yours: CircleAlert,
  never: CircleAlert,
  met: Check,
  toDo: CircleAlert,
  done: Check,
};

/**
 * One thing to do at a gate: its act, what it is, and the answer it takes, which drops under the words where the list is narrow.
 * @param props.act The word of what is done, in the ink of what waits on a person.
 * @param props.answer The control that answers it; nothing where the row is read only.
 * @param props.children What the thing is.
 */
export function ToDoRow({ act, answer, children }: { act: string; answer?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-1 @lg/asks:grid-cols-[4rem_minmax(0,1fr)_auto]">
      <Label size="medium" component="span" className="pt-0.5 text-yours uppercase">
        {act}
      </Label>
      <div className="min-w-0 space-y-1">{children}</div>
      {answer !== undefined && <div className="flex flex-wrap items-start gap-x-4 @lg/asks:-mt-3">{answer}</div>}
    </div>
  );
}

/**
 * What a wait is on, by its title: linked to its run, or to its card where no run was started, and plain words where the store has
 * neither or nothing links.
 */
function WaitedFor({ on, Linked }: { on: NonNullable<AskView['on']> } & Pick<ViewLends, 'Linked'>) {
  const title = on.title ?? on.name;
  const gone = on.never && on.status === null;
  if (gone || Linked === null) return <span className="text-on-surface">{title}</span>;
  return <Linked to={on.run === null ? { kind: 'Card', name: on.name } : { kind: 'Run', name: on.run }}>{title}</Linked>;
}

/** When a wait was met, and by whom where a person released it. */
function Met({ ask }: { ask: AskView }) {
  return (
    <>
      {' · met'}
      {ask.metBy !== null && ` by ${actorWords(ask.metBy)}`}
      {ask.metAt !== null && (
        <>
          {' '}
          <Instant at={ask.metAt} />
        </>
      )}
    </>
  );
}

/**
 * A wait, as one line that wraps: which steps wait, for what, where that is now, why, and what there is to do about it, with the command
 * that moves it where only the person does.
 * @param props.ask The wait.
 * @param props.state How the closeout that asks it stands.
 * @param props.Linked Links the title of what it waits for.
 */
function WaitRow({ ask, state, Linked }: { ask: AskView; state: ViewState } & Pick<ViewLends, 'Linked'>) {
  const stands = askStandsOf(ask);
  const words = waitWords(ask, state);
  const Glyph = GLYPHS[stands];
  const yours = stands === 'never' || stands === 'yours';
  return (
    <Body size="medium" component="div" data-ask={ask.name} data-ask-stands={stands} className="flex min-w-0 gap-2.5">
      <Glyph aria-hidden className={cn('mt-0.5 size-4 shrink-0', yours ? ink.yours : 'text-on-surface-variant')} />
      <div className="min-w-0 wrap-anywhere text-on-surface-variant">
        <p>
          {words.lead} {ask.on !== null && <WaitedFor on={ask.on} Linked={Linked} />}
          {words.facts.map((fact) => ` · ${fact}`)}
          {stands === 'met' && <Met ask={ask} />}. {words.why}{' '}
          {words.end !== '' && <span className={yours ? ink.yours : undefined}>{words.end}</span>}
        </p>
        {words.command !== null && (
          <Body size="small" component="p" data-ask-command className="pt-1 font-mono text-on-surface">
            {words.command}
          </Body>
        )}
      </div>
    </Body>
  );
}

/**
 * A thing to do's words, why it is needed, and once it is done who did it and when; `open` is what is said of one not done, if
 * anything.
 */
function DoWords({ ask, open }: { ask: AskView; open?: string }) {
  const done = ask.state === 'met';
  return (
    <div className="wrap-anywhere">
      <Title size="small" component="p" className="text-on-surface">
        {ask.words}
      </Title>
      <Body size="small" component="p" colorRole="on-surface-variant" className="pt-1">
        {ask.why}
      </Body>
      <MovingGroup>
        {done && (
          <Moving key="done" moved="row">
            <Body size="small" component="p" data-ask-done colorRole="on-surface-variant" className="pt-1">
              Done{ask.metBy !== null && ` by ${actorWords(ask.metBy)}`}
              {ask.metAt !== null && (
                <>
                  {' '}
                  · <Instant at={ask.metAt} />
                </>
              )}
            </Body>
          </Moving>
        )}
      </MovingGroup>
      {!done && open !== undefined && (
        <Body size="small" component="p" colorRole="on-surface-variant" className="pt-1">
          {open}
        </Body>
      )}
    </div>
  );
}

/** A thing only a person can do: its words and why, a tick where they may give one and the surface lends it, and who did it and when. */
function DoRow({ ask, context: { may, data, lends } }: { ask: AskView; context: ViewContext }) {
  const { Ticking } = lends;
  if (!may.tick || Ticking === null)
    return (
      <ToDoRow act="Do">
        <DoWords ask={ask} open="Not done yet" />
      </ToDoRow>
    );
  return (
    <Ticking run={data.run} step={data.step} try={data.try} ask={ask.name} met={ask.state === 'met'}>
      {({ done, onTick, error }) => (
        <ToDoRow
          act="Do"
          answer={
            <Checkbox isSelected={done} onChange={onTick} aria-label={`Done: ${ask.words}`}>
              Done
            </Checkbox>
          }
        >
          <DoWords ask={ask} />
          {error && <Refusal error={error} not="Not changed" />}
        </ToDoRow>
      )}
    </Ticking>
  );
}

/**
 * The list of a step's asks.
 * @param props.context What it is drawn from: the asks as the api serves them, how the closeout that asks them stands, and what ticks one.
 * @param props.kind The one kind drawn; both where none is said.
 * @param props.field The one field whose asks are drawn; every field's where none is said.
 * @param props.value The field's value, drawn as it came where the asks are not served.
 */
export function Asks({ context, kind, field, value }: { context: ViewContext; kind?: AskView['kind']; field?: string; value?: unknown }) {
  const { asks } = context.data;
  if (asks === null) return <Json value={value} />;
  const drawn = asks.filter((ask) => (kind === undefined || ask.kind === kind) && (field === undefined || ask.field === field));
  return (
    <ul data-asks className="@container/asks min-w-0">
      {drawn.map((ask) =>
        ask.kind === 'wait' ? (
          <li key={ask.name} className="not-first:mt-3">
            <WaitRow ask={ask} state={context.state} Linked={context.lends.Linked} />
          </li>
        ) : (
          <li key={ask.name} data-ask={ask.name} data-ask-stands={askStandsOf(ask)} className="min-w-0 not-first:mt-4">
            <DoRow ask={ask} context={context} />
          </li>
        ),
      )}
    </ul>
  );
}
