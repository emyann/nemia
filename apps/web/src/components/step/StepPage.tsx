import { useMemo, useState } from 'react';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { useQuery } from '@tanstack/react-query';
import { StepPart } from '@/components/step/part/StepPart';
import { SessionQueuedBand, SessionRetryingBand, SessionStoppedBand, SessionUnreadableBand } from '@/components/step/session/SessionBand';
import { stepQueuedSaid } from '@/lib/queued';
import { SessionComposer } from '@/components/step/session/SessionComposer';
import { SessionQuiet, SessionTalk } from '@/components/step/session/SessionTalk';
import { SessionReading } from '@/components/step/session/SessionReading';
import { RunGone } from '@/components/run/RunGone';
import { agentsQuery } from '@/lib/api/agents';
import { readGone } from '@/lib/api/gone';
import { type Said } from '@/lib/api/asks';
import { runsNoSession, useRunView, useStepsRead, type RunDetail, type StepView } from '@/lib/runView';
import { giversOf } from '@/lib/canvas';
import { Reading, ReadingLines } from '@/components/look';
import { titleOf } from '@/lib/factory';
import { mergeSaid, sayable } from '@/lib/say';
import { waitsAtGate, stepState } from '@/lib/status';
import { foldTranscript, heardIn, sessionToRead, withSaid, type Turn } from '@/lib/transcript';
import { useStepTranscript, type Following } from '@/lib/useStepTranscript';

import { RunTrail } from '../run/RunPage';

type Step = StepView;

/**
 * The page of a step's session, or, when the store has no run of its id as the page loads (`loadRun`), the words that say so, by the
 * run's id: the address of a run removed, or of none.
 * loaded
 */
export function StepPage({ runId, name, gone }: { runId: string; name: string; gone: boolean }) {
  if (gone) {
    return (
      <div className="space-y-3 p-4">
        <RunTrail runId={runId} step={name} />
        <RunGone id={runId} />
      </div>
    );
  }
  return <SessionRead runId={runId} name={name} />;
}

/**
 * The session of the step `name` of the run `runId`, as a conversation: the whole of it, full height, followed while its task is live —
 * with what a person said to it laid in, and a box below to say something more while it runs. A run removed while the page is open is
 * said to be gone, and its session is neither followed nor offered words. The session is keyed by run and step, so one step's
 * conversation never stands in for another's while that one is read.
 */
function SessionRead({ runId, name }: { runId: string; name: string }) {
  const { view: plain, error } = useRunView(runId);
  const read = useStepsRead(runId, plain, [name, ...giversOf(plain, name)]);
  const run = read.view ?? plain;
  if (readGone(error)) {
    return (
      <div className="space-y-3 p-4">
        <RunTrail runId={runId} name={titleOf(run)} step={name} />
        <RunGone run={run} />
      </div>
    );
  }
  const step = run.steps.find((s) => s.name === name);
  if (!step) {
    return (
      <div className="space-y-3 p-4">
        <RunTrail runId={run.id} name={titleOf(run)} step={name} />
        <p className="text-body-medium text-failure">
          No step '{name}' in run {run.id}.
        </p>
      </div>
    );
  }
  if (!step.read)
    return (
      <div className="space-y-3 p-4">
        <RunTrail runId={run.id} name={titleOf(run)} step={name} />
        {read.error ? (
          <ReadTrouble what={`the step ${name}`} error={read.error} />
        ) : (
          <Reading label="Reading the step…" className="flex flex-col gap-4">
            <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} className="text-body-medium" />
          </Reading>
        )}
      </div>
    );
  return <Session key={`${run.id}/${step.name}`} run={run} step={step} />;
}

/**
 * The session of `step` in `run`: its header — where it is (`RunTrail`), its name and whether it is followed live — then its part whole
 * (`StepPart` at L, its Debug in its detail), and under it the bands over its talk, its talk, and the composer under it — which is drawn
 * only while there is a session to say anything to, the stopped band standing in its place where there is not (`sayable`). The part and the
 * talk scroll together under the header, the talk held to 60% of the window so it keeps its own latest and its way back to it, the composer
 * staying in view.
 *
 * The transcript is told whether the step waits on a person's word — its session over, nothing of it running — and never whether the run is
 * held: a hold (the CLI's `hold`) answers nothing, and the session runs or rests as it did. What this page said that the run, as last read,
 * does not have yet is kept with the task it was said to, so a later try starts afresh. Words the transcript shows reaching the session are
 * drawn once, as what was said, where they reached it (`heardIn`).
 */
function Session({ run, step }: { run: RunDetail; step: Step }) {
  const cancelled = run.cancelledAt !== null;
  const following = useStepTranscript(run.id, step.name, sessionToRead(step), waitsAtGate(stepState(step, cancelled, false), cancelled));
  const [sent, setSent] = useState<{ taskId: string | null; said: Said[] }>({ taskId: step.taskId, said: [] });
  const said = useMemo(
    () =>
      mergeSaid(
        step.said.map((s) => ({ ...s, after: s.after ?? null })),
        sent.taskId === step.taskId ? sent.said : [],
      ),
    [step.said, step.taskId, sent],
  );
  const turns = useMemo(() => {
    const heard = heardIn(following.events, said);
    return withSaid(foldTranscript(heard.events), heard.said);
  }, [following.events, said]);
  const say = sayable(run, step);
  const agents = useQuery(agentsQuery);
  return (
    <div className="flex h-[calc(100svh-var(--frame-top)-var(--frame-lines)-var(--frame-foot))] min-h-96 flex-col">
      <header aria-label="The step" className="shrink-0 space-y-1 border-b px-4 py-3">
        <RunTrail runId={run.id} name={titleOf(run)} step={step.name} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-semibold">{step.name}</h1>
          {following.live && (
            <span
              data-following
              data-streamed={following.streamed || undefined}
              className="inline-flex items-center gap-1.5 text-body-small text-on-surface-variant"
            >
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-alive" />
              following live
            </span>
          )}
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col gap-3 px-4 pt-3 pb-4">
        <div data-step-scope={step.name} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <div className="shrink-0">
            <StepPart view={run} step={step.name} size="L" agents={agents.data} here />
          </div>
          {step.queuedFor !== null && <SessionQueuedBand why={stepQueuedSaid(step.queuedFor)} />}
          {following.retrying !== null && <SessionRetryingBand why={following.retrying} />}
          {following.error !== null && <SessionUnreadableBand why={following.error} />}
          {!say.open && <SessionStoppedBand why={say.why} />}
          <div className="flex h-[60svh] min-h-80 shrink-0 flex-col">
            <SessionBody step={step} following={following} turns={turns} />
          </div>
        </div>
        {say.open && (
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
  );
}

/**
 * The session's talk, `turns` folded off what `following` read, and the message being written after them: or why there is none — the
 * step not filed, no session of its task started (`sessionToRead`), or nothing in it the engine can read, each of which the family's
 * empty shell carries (`SessionQuiet`); while it is still being read, the shape of its turns (`SessionReading`).
 */
export function SessionBody({ step, following, turns }: { step: Step; following: Following; turns: Turn[] }) {
  if (!step.taskId) return <SessionQuiet words={runsNoSession(step) ? 'No session.' : 'Not filed yet.'} />;
  if (!sessionToRead(step)) return <SessionQuiet words="No session yet." />;
  if (following.loading) return <SessionReading words="Reading the conversation…" />;
  if (turns.length || following.partial)
    return <SessionTalk who={step.name} turns={turns} live={following.live} writing={following.partial?.text ?? null} />;
  if (following.error !== null) return null;
  return <SessionQuiet words={following.live ? 'Nothing said yet.' : 'Its session said nothing the engine can read.'} />;
}
