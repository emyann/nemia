import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '../../lib/api/agents';
import { sessionLink } from '../../lib/factoryAddress';
import { runsNoSession, useChosenTries, type RunDetail, type StepView } from '../../lib/runView';
import { waitsAtGate, stepState } from '../../lib/status';
import { foldTranscript, sessionToRead } from '../../lib/transcript';
import { useStepTranscript, type Following } from '../../lib/useStepTranscript';
import { Button } from '@/components/ui/ds';
import { StepSide } from './side/StepSide';
import { laidOutIn } from '@/lib/laidOut';
import { stepPartOf } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { useUnchecked } from '@/lib/useUnchecked';
import { PartGot } from './part/PartGot';
import { Told } from './Told';
import { SaidAway } from './session/saidAway';
import { SessionReading } from './session/SessionReading';

/** A step's talk, loaded once the bar draws it: the family's talk and the step's own parts are not needed to read the canvas. */
const SessionTalk = lazy(() => import('./session/SessionTalk').then((m) => ({ default: m.SessionTalk })));

type Step = StepView;

/** What the step bar shows of one step: its card, what it was told, or its conversation. */
export type BarView = 'card' | 'talk' | 'told';

/**
 * What the step bar holds of one step: its card (`StepSide`), scrolled in the bar to its Said once drawn when `said`; what it was told,
 * with what it got, under a Back; or the tail of its conversation in its place, under a Back that calls `onBack`, its closeout's Read
 * what it said calling `onSaid`. The conversation is read and followed only while it is shown, and keyed by run and step, so one never
 * stands in for another step's while that one is read.
 * @param props.run The run the step is of.
 * @param props.step The step.
 * @param props.view Which view is shown.
 * @param props.said Whether its card is scrolled to its Said once drawn.
 * @param props.onBack What Back does: shows its card again.
 * @param props.onSaid What its closeout's Read what it said does: shows its card again, scrolled to its Said.
 * @param props.onTold What "What it was told" does.
 * @param props.onTalk What "Its session" does.
 */
export function StepInspector({
  run,
  step,
  view,
  said,
  onBack,
  onSaid,
  onTold,
  onTalk,
}: {
  run: RunDetail;
  step: Step;
  view: BarView;
  said: boolean;
  onBack: () => void;
  onSaid: () => void;
  onTold: () => void;
  onTalk: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const toCard = useMemo(() => ({ onPress: onSaid }), [onSaid]);
  useEffect(() => {
    if (said && view === 'card' && card.current) toSaidIn(card.current, step.name);
  }, [said, view, step.name]);
  if (view === 'card')
    return (
      <div ref={card} className="contents">
        <StepSide run={run} step={step} onTold={onTold} onTalk={onTalk} />
      </div>
    );
  if (view === 'told') return <WhatItWasTold run={run} step={step} onBack={onBack} />;
  return (
    <section aria-label="Its conversation" className="flex flex-col gap-2">
      <Button variant="outlined" size="xsmall" icon={ArrowLeft} onPress={onBack} className="self-start">
        Back
      </Button>
      <SaidAway value={toCard}>
        <Activity key={`${run.id}/${step.name}`} run={run} step={step} />
      </SaidAway>
    </section>
  );
}

/**
 * What the step got and what it was told, in place in the bar, under a Back.
 * @param props.run The run the step is of.
 * @param props.step The step.
 * @param props.onBack What Back does.
 */
function WhatItWasTold({ run, step, onBack }: { run: RunDetail; step: Step; onBack: () => void }) {
  const agents = useQuery(agentsQuery);
  const ticking = useNow(30_000);
  const unchecked = useUnchecked();
  const part = stepPartOf(run, step.name, new Date(ticking), agents.data, unchecked);
  return (
    <section aria-label="What it was told" className="flex min-w-0 flex-col gap-4">
      <Button variant="outlined" size="xsmall" icon={ArrowLeft} onPress={onBack} className="self-start">
        Back
      </Button>
      {part.got !== 'none' && <PartGot run={run} got={part.got} />}
      <Told told={step.told} layers={step.layers} parts={step.taskParts} filed={step.taskId !== null} />
    </section>
  );
}

/** The room left above the Said slot once it is scrolled to: the slot's own `scroll-mt-4`. */
const SAID_MARGIN = 16;

/**
 * Scrolls the bar's body that holds `card` to the Said slot of the step `step` in it, that scroll alone, as `scrollIntoView` would move
 * the window too; nothing where the part has no Said.
 */
function toSaidIn(card: HTMLElement, step: string) {
  const slot = card.querySelector(`[data-part-said="${CSS.escape(step)}"]`);
  const body = card.closest<HTMLElement>('[data-bar-body]');
  if (!slot || !body) return;
  const top = laidOutIn(body, slot).top + body.scrollTop;
  body.scrollTo({ top: Math.max(0, top - SAID_MARGIN) });
}

/** What a screen reader hears while the bar's conversation is first read, or its talk is loaded. */
const READING = 'Reading its conversation…';

/** How many of the conversation's last turns the bar draws: its tail, with the whole of it a click away. */
export const ACTIVITY_TURNS = 30;

/**
 * The tail of the step's conversation — the session page's, read and followed the same way — and the way to the whole of it. It is followed
 * until the step waits on a person's word, its session over, and never stops for `held`: a hold on the run (the CLI's `hold`) answers
 * nothing, and the session runs or rests as it did.
 */
function Activity({ run, step }: { run: RunDetail; step: Step }) {
  const cancelled = run.cancelledAt !== null;
  const following = useStepTranscript(run.id, step.name, sessionToRead(step), waitsAtGate(stepState(step, cancelled, false), cancelled));
  return <ActivityTail run={run} step={step} following={following} />;
}

/**
 * What the bar draws of the conversation `following` holds: its last `ACTIVITY_TURNS` turns, compact, and the way to the
 * whole of it.
 */
export function ActivityTail({ run, step, following }: { run: RunDetail; step: Step; following: Following }) {
  const turns = useMemo(() => foldTranscript(following.events), [following.events]);
  const tail = turns.slice(-ACTIVITY_TURNS);
  const tries = useChosenTries();

  if (!step.taskId) return <p className="text-on-surface-variant">{runsNoSession(step) ? 'No session.' : 'Not filed yet.'}</p>;
  if (!sessionToRead(step)) return <p className="text-on-surface-variant">No session yet.</p>;

  return (
    <>
      <div className="flex items-baseline justify-between gap-2 text-body-small text-on-surface-variant">
        <p>
          {!following.loading && (following.live ? 'Followed as it runs.' : 'Not running, so not followed.')}
          {tail.length < turns.length && ` The last ${tail.length} of ${turns.length}.`}
        </p>
        <Link
          {...sessionLink(run.factory, run.id, step.name, tries)}
          className="shrink-0 font-medium text-on-surface underline-offset-2 hover:underline"
        >
          Open the session
        </Link>
      </div>
      {following.error && <p className="text-body-small text-failure">{following.error}</p>}
      {following.loading ? (
        <SessionReading words={READING} density="compact" />
      ) : tail.length ? (
        <Suspense fallback={<SessionReading words={READING} density="compact" />}>
          <SessionTalk who={step.name} turns={tail} live={following.live} density="compact" />
        </Suspense>
      ) : (
        !following.error && (
          <p className="text-on-surface-variant">
            {following.live ? 'Nothing said yet.' : 'Its session said nothing the engine can read.'}
          </p>
        )
      )}
    </>
  );
}
