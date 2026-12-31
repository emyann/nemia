import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { CutButton } from '@/components/look';
import { RunTrail } from '@/components/run/RunPage';
import { tryLabel } from '@/components/step/Closeout';
import { StepRead } from '@/components/step/StepRead';
import { Body, Title } from 'ui/ds';
import { type Said } from '@/lib/api/asks';
import { whoamiQuery } from '@/lib/api/tokens';
import { FRAME_AREA, FRAME_EDGE } from '@/lib/classes';
import { titleOf } from '@/lib/factory';
import { stepLink } from '@/lib/factoryAddress';
import { stepQueuedSaid } from '@/lib/queued';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { mergeSaid, sayable } from '@/lib/say';
import { sessionStandIn, type SessionStand } from '@/lib/sessionStand';
import { stepState, waitsAtGate } from '@/lib/status';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { foldTranscript, heardIn, sessionToRead, withSaid, type Turn } from '@/lib/transcript';
import { setTry } from '@/lib/tryAddress';
import { cn } from '@/lib/utils';
import { useStepTranscript, type Following } from '@/lib/useStepTranscript';
import { SaidAway } from './saidAway';
import { SessionQueuedBand, SessionRetryingBand, SessionStoppedBand, SessionUnreadableBand } from './SessionBand';
import { SessionComposer } from './SessionComposer';
import { SessionReading } from './SessionReading';
import { SessionQuiet, SessionTalk } from './SessionTalk';

/**
 * The page of a step's session, or what stands in its place until the step is read, or where it cannot be (`StepRead`): a run removed is
 * said to be gone, and its session is neither followed nor offered words.
 * @param props.runId The run's id.
 * @param props.name The step's name.
 * @param props.gone Whether the store had no such run as the page loaded (`loadRun`).
 */
export function SessionPage({ runId, name, gone }: { runId: string; name: string; gone: boolean }) {
  return (
    <StepRead runId={runId} name={name} gone={gone} session>
      {(run, step) => <Session run={run} step={step} />}
    </StepRead>
  );
}

/**
 * The session of `step` in `run`, as a conversation that fills the page's column at the frame's whole width: its header, then the bands
 * over its talk, its talk, which alone scrolls, and the composer under it, in view — drawn only while there is a session to say anything
 * to or one still to begin, the step filed or not, the stopped band standing in its place where there is not (`sayable`), and the talk then
 * running to the page's foot. A step that runs no session (`sessionStandIn`) says so, reads nothing, and has neither band nor composer.
 *
 * The transcript is told whether the step waits on a person's word — its session over, nothing of it running — and never whether the run is
 * held: a hold (the CLI's `hold`) answers nothing, and the session runs or rests as it did. What this page said that the run, as last read,
 * does not have yet is kept with the task it was said to, so a later try starts afresh. Words the transcript shows reaching the session are
 * drawn once, as what was said, where they reached it (`heardIn`). Who is looking is read only where a person's words name who said them,
 * so the viewer's are told from another's (`saidByYou`).
 *
 * The conversation is the current try's, whatever try the address shows, so its closeout leads to what that try said: the step's page with
 * the step's own choice taken back.
 * @param props.run The run.
 * @param props.step The step, read.
 */
export function Session({ run, step }: { run: RunDetail; step: StepView }) {
  const router = useRouter();
  const tries = useChosenTries();
  const stand = sessionStandIn(run, step);
  const cancelled = run.cancelledAt !== null;
  const task = stand === 'started' ? sessionToRead(step) : null;
  const following = useStepTranscript(run.id, step.name, task, waitsAtGate(stepState(step, cancelled, false), cancelled));
  const [sent, setSent] = useState<{ taskId: string | null; said: Said[] }>({ taskId: step.taskId, said: [] });
  const say = sayable(run, step);
  const kept = say.open && say.kept;
  const byName = step.said.some((s) => s.actor?.kind === 'user');
  const me = useQuery({ ...whoamiQuery, enabled: byName }).data?.status.userInfo.username ?? null;
  const said = mergeSaid(
    step.said.map((s) => ({ ...s, after: s.after ?? null })),
    sent.taskId === step.taskId ? sent.said : [],
    { me, kept },
  );
  const heard = heardIn(following.events, said);
  const turns = withSaid(foldTranscript(heard.events), heard.said);
  const talks = stand !== 'none' && say.open;
  const itsCurrent = setTry({ ...(tries !== undefined && { try: tries }) }, step.name, null).try;
  const toSaid = router.buildLocation(stepLink(run.factory, run.id, step.name, itsCurrent, PAGE_VIEWS.report)).href;
  const away = useMemo(() => ({ href: toSaid }), [toSaid]);
  return (
    <div className="flex min-h-96 flex-1 flex-col">
      <SessionHead run={run} step={step} following={following} tries={tries} />
      <div className={`flex min-h-0 flex-1 flex-col ${FRAME_EDGE}`}>
        <div className={cn(FRAME_AREA, 'flex min-h-0 flex-1 flex-col gap-3 pt-3', talks && 'pb-4')}>
          {stand !== 'none' && (
            <div className="flex shrink-0 flex-col gap-3 empty:hidden">
              {step.queuedFor !== null && <SessionQueuedBand why={stepQueuedSaid(step.queuedFor)} />}
              {following.retrying !== null && <SessionRetryingBand why={following.retrying} />}
              {following.error !== null && <SessionUnreadableBand why={following.error} />}
              {!say.open && <SessionStoppedBand why={say.why} />}
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col">
            <SaidAway value={away}>
              <SessionBody who={step.name} stand={stand} following={following} turns={turns} />
            </SaidAway>
          </div>
          {talks && (
            <SessionComposer
              runId={run.id}
              step={step.name}
              line={step.commands.say}
              onSaid={(entry) =>
                setSent((before) => ({ taskId: step.taskId, said: [...(before.taskId === step.taskId ? before.said : []), entry] }))
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The session's header: where it is (`RunTrail`), whose session it is, which try's where the step has more than one, whether it is
 * followed live, and the way back to the step, `tries` kept in its address.
 */
function SessionHead({ run, step, following, tries }: { run: RunDetail; step: StepView; following: Following; tries: string | undefined }) {
  const current = step.tries.length > 1 ? step.tries.find((t) => t.current) : undefined;
  return (
    <header aria-label="The session" className={`shrink-0 border-b py-3 ${FRAME_EDGE}`}>
      <div className={`${FRAME_AREA} space-y-1`}>
        <RunTrail runId={run.id} name={titleOf(run)} step={step.name} session />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Title size="medium" component="h1" className="min-w-0 break-words">
            {step.name}’s session
          </Title>
          {current && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-session-try={current.try}>
              {tryLabel(current, step.tries)}
            </Body>
          )}
          {following.live && (
            <Body
              size="small"
              component="span"
              colorRole="on-surface-variant"
              data-following
              data-streamed={following.streamed || undefined}
              className="inline-flex items-center gap-1.5"
            >
              <span aria-hidden className="size-1.5 rounded-full bg-alive" />
              following live
            </Body>
          )}
          <CutButton quiet className="ml-auto" {...stepLink(run.factory, run.id, step.name, tries)}>
            Open the step
          </CutButton>
        </div>
      </div>
    </header>
  );
}

/** The quiet line of a session with no conversation to read, by how far it is. */
const QUIET: Record<Exclude<SessionStand, 'started'>, string> = {
  none: 'This step runs no session.',
  unfiled: 'Not filed yet.',
  unstarted: 'No session yet.',
};

/**
 * The session's talk, `turns` folded off what `following` read, and the message being written after them: or why there is none — how far
 * the session is (`stand`), or nothing in it the engine can read, each of which the family's empty shell carries (`SessionQuiet`); of a
 * session not started, or a step not filed, the words kept for it, where there are some; while it is still being read, the shape of its
 * turns (`SessionReading`).
 * @param props.who Who the session's own words are drawn as: the step, by its name.
 * @param props.stand How far the session is.
 * @param props.following What was read of the conversation.
 * @param props.turns Its turns, with what was said to it laid in.
 */
export function SessionBody({ who, stand, following, turns }: { who: string; stand: SessionStand; following: Following; turns: Turn[] }) {
  if ((stand === 'unstarted' || stand === 'unfiled') && turns.length)
    return <SessionTalk who={who} turns={turns} live={false} writing={null} />;
  if (stand !== 'started') return <SessionQuiet words={QUIET[stand]} />;
  if (following.loading) return <SessionReading words="Reading the conversation…" />;
  if (turns.length || following.partial)
    return <SessionTalk who={who} turns={turns} live={following.live} writing={following.partial?.text ?? null} />;
  if (following.error !== null) return null;
  return <SessionQuiet words={following.live ? 'Nothing said yet.' : 'Its session said nothing the engine can read.'} />;
}
