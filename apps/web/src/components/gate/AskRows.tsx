/**
 * The rows of what a step asks around its gate, drawn alike at the gate, on the step's page after its approval, in Nemia's chat and in a
 * closeout's view: a wait on other work as one line (`WaitRow`), and a thing only a person can do as a row with a tick (`DoRow`), read
 * only where the place gives no way to tick. A tick is a write of its own, sent at once: it is no part of the answer the gate takes.
 *
 * What moves: the tick as the kit draws it, and the line saying who did it and when, which comes and goes from that press. Nothing in a
 * wait moves, its step and its cost changing in place.
 */
import type { ReactNode } from 'react';
import { Check, CircleAlert, Clock, type LucideIcon } from 'lucide-react';
import { actorWords } from 'objects';
import { Body, Checkbox, Label, Title } from '@/components/ui/ds';
import { Moving, MovingGroup, TextLink } from '@/components/look';
import { askStandsOf, waitWords, type AskPlace, type AskView } from '../../lib/askStands';
import { ink } from '../../lib/meaning';
import { useTick, type Ticked } from '../../lib/useTick';
import { cn } from '../../lib/utils';
import { when } from '../step/Facts';
import { Refusal } from './Ask';

/** Where a thing to do is ticked: its run, its step and the try the step is on. */
export type TickAt = Omit<Ticked, 'ask'>;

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
 * One thing to do at a gate: its act, what it is, and the answer it takes, which drops under the words where the gate is narrow.
 * @param props.act The word of what is done, in the ink of what waits on a person.
 * @param props.answer The control that answers it; nothing where the row is read only.
 * @param props.children What the thing is.
 */
export function ToDoRow({ act, answer, children }: { act: string; answer?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-1 @lg/gate:grid-cols-[4rem_minmax(0,1fr)_auto]">
      <Label size="medium" component="span" className="pt-0.5 text-yours uppercase">
        {act}
      </Label>
      <div className="min-w-0 space-y-1">{children}</div>
      {answer !== undefined && <div className="flex flex-wrap items-start gap-x-4 @lg/gate:-mt-3">{answer}</div>}
    </div>
  );
}

/**
 * What a wait is on, by its title: a link to its run, or to its card where no run was started, and plain words where the store has
 * neither.
 */
function WaitedFor({ on }: { on: NonNullable<AskView['on']> }) {
  const title = on.title ?? on.name;
  const gone = on.never && on.status === null;
  if (gone) return <span className="text-on-surface">{title}</span>;
  if (on.run !== null)
    return (
      <TextLink to="/runs/$runId" params={{ runId: on.run }}>
        {title}
      </TextLink>
    );
  return (
    <TextLink to="/inbox/$name" params={{ name: on.name }}>
      {title}
    </TextLink>
  );
}

/** When a wait was met, and by whom where a person released it. */
function Met({ ask }: { ask: AskView }) {
  return (
    <>
      {' · met'}
      {ask.metBy !== null && ` by ${actorWords(ask.metBy)}`}
      {ask.metAt !== null && <> {when(ask.metAt)}</>}
    </>
  );
}

/**
 * A wait, as one line that wraps: which steps wait, for what, where that is now, why, and what there is to do about it, with the command
 * that lets it go where it can never be met without the person.
 * @param props.ask The wait.
 * @param props.place Where the line is drawn.
 */
export function WaitRow({ ask, place }: { ask: AskView; place: AskPlace }) {
  const stands = askStandsOf(ask);
  const words = waitWords(ask, place);
  const Glyph = GLYPHS[stands];
  const yours = stands === 'never' || stands === 'yours';
  return (
    <Body size="medium" component="div" data-ask={ask.name} data-ask-stands={stands} className="flex min-w-0 gap-2.5">
      <Glyph aria-hidden className={cn('mt-0.5 size-4 shrink-0', yours ? ink.yours : 'text-on-surface-variant')} />
      <div className="min-w-0 wrap-anywhere text-on-surface-variant">
        <p>
          {words.lead} {ask.on !== null && <WaitedFor on={ask.on} />}
          {words.facts.map((fact) => ` · ${fact}`)}
          {stands === 'met' && <Met ask={ask} />}. {words.why}{' '}
          {words.end !== '' && <span className={yours ? ink.yours : undefined}>{words.end}</span>}
        </p>
        {stands === 'never' && ask.command !== null && (
          <Body size="small" component="p" data-ask-command className="pt-1 font-mono text-on-surface">
            {ask.command}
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
              {ask.metAt !== null && <> · {when(ask.metAt)}</>}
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

/** A thing to do with its tick, which shows what was pressed while it is on its way and falls back where the api refuses it. */
function Tickable({ ask, at }: { ask: AskView; at: TickAt }) {
  const tick = useTick({ ...at, ask: ask.name });
  const done = tick.isPending ? tick.variables : ask.state === 'met';
  return (
    <ToDoRow
      act="Do"
      answer={
        <Checkbox isSelected={done} onChange={(on) => !tick.isPending && tick.mutate(on)} aria-label={`Done: ${ask.words}`}>
          Done
        </Checkbox>
      }
    >
      <DoWords ask={ask} />
      {tick.error && <Refusal error={tick.error} not="Not changed" />}
    </ToDoRow>
  );
}

/**
 * A thing only a person can do outside Nemia: its words and why, a tick where the place gives one, and who did it and when.
 * @param props.ask The thing to do.
 * @param props.at Where its tick is sent; none where it is read only.
 */
export function DoRow({ ask, at }: { ask: AskView; at?: TickAt }) {
  return (
    <div data-ask={ask.name} data-ask-stands={askStandsOf(ask)} className="min-w-0">
      {at === undefined ? (
        <ToDoRow act="Do">
          <DoWords ask={ask} open="Not done yet" />
        </ToDoRow>
      ) : (
        <Tickable ask={ask} at={at} />
      )}
    </div>
  );
}
