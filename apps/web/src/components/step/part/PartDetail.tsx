/**
 * The detail of a step, folded, of the try its part shows: that try — its round and how it was reached, its task, its sessions, its
 * check's verdict and how it ended — then the step's facts (its sessions, what it used and cost, where it worked), its check, its spec,
 * how it was told, its time on the clock, and its Debug (the lifecycle path), which opens the full-width sheet. Machine detail one fold
 * down, never gone.
 */
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { factoriesQuery } from '@/lib/api/factories';
import { untrustedFor, type UntrustedPlace } from '@/lib/factories';
import { ink } from 'ui/facts/meaning';
import { tryCostText } from '@/lib/cost';
import { durationWords } from '@/lib/duration';
import { isLive } from '@/lib/canvas';
import { outcomeOf } from '@/lib/outcome';
import { ranOnWords } from '@/lib/ranOn';
import { runsNoSession, type RunDetail, type StepView } from '@/lib/runView';
import { stepState } from '@/lib/status';
import { loadedSkillWord, UNCHECKED_WORDS } from '@/lib/words';
import type { StepPartModel } from '@/lib/stepPart';
import { gateWord } from '../../gate/Gate';
import { AsItCame, attemptsWord, CheckVerdictWords, tryLabel } from '../Closeout';
import { DebugPanel } from '../DebugPanel';
import { Checks, code, pathRow, readRows, specRows, spentRows, unreadRows, when } from '../StepFacts';
import { Facts, Fold } from '@/components/look';
import { OutcomeHead } from '../Outcome';
import { StepNote } from '../StepNote';
import { StepPageLink } from '../StepParts';
import { StepBody, Told } from '../Told';
import { FolderLine } from '../../run/HandedOn';
import { Body, Label } from 'ui/ds';

/** The detail, as its part's model has it. */
type Detail = Exclude<StepPartModel['detail'], 'none'>;

/** The try shown: its round and number, its task, its sessions, its check's verdict, the answer it was asked with, and how it ended. */
function ShownTry({ step }: { step: StepView }) {
  const shown = step.tries.find((t) => t.try === step.shown);
  if (!shown) return null;
  const outcome = outcomeOf(
    shown,
    step.taskId === null ? (runsNoSession(step) ? 'Runs no session.' : 'Not filed yet.') : 'No closeout yet.',
  );
  return (
    <Body size="small" component="div" className="contents">
      <section aria-label="The try shown" data-shown-try={shown.try} className="space-y-1">
        <p className="font-medium" title={shown.note ?? undefined}>
          {tryLabel(shown, step.tries)}
          {shown.current && <span className="font-normal text-on-surface-variant"> · current</span>}
        </p>
        <p className="font-mono break-all text-on-surface-variant">{shown.taskId ?? 'not filed'}</p>
        <p className="flex flex-wrap gap-x-3">
          <span data-attempts>{attemptsWord(shown.attempts)}</span>
          {shown.check && <CheckVerdictWords verdict={shown.check.verdict} />}
        </p>
        <OutcomeHead outcome={outcome} />
        {shown.closeout && <AsItCame raw={shown.closeout.raw} />}
      </section>
    </Body>
  );
}

/** When the latest session ended, if the record says, and how. */
function Ended({ at, how }: { at: string | null; how: string }) {
  return (
    <>
      {at && <span className="block">{when(at)}</span>}
      {code(how)}
    </>
  );
}

/**
 * What the harness denied a step's try, every call as a permission rule names it: `Skill(look), Bash(pytest)`; and under it, where
 * the run works on a place a harness does not trust (`cause`), that this is the likely cause, in the api's words, with the line that
 * trusts it.
 */
const deniedRow = (calls: readonly string[], cause: UntrustedPlace | undefined) => (
  <span className="flex min-w-0 flex-col gap-1">
    <Body size="small" component="span" data-denied className={`font-mono ${ink.yours}`}>
      {calls.join(', ')}
    </Body>
    {cause && (
      <Body size="small" component="span" data-denied-cause={cause.factory}>
        Likely cause: <span className="font-mono break-all">{cause.place.place}</span> is not trusted for {cause.place.harness}, which
        withholds {cause.place.withheld}.{' '}
        {cause.place.never ?? (
          <>
            Trust it: <code className="font-mono whitespace-nowrap text-on-surface">{cause.trust}</code>
          </>
        )}
      </Body>
    )}
  </span>
);

/** The calls a step's try was refused with nobody judging them, a line each, with why: `Bash(make) · the check gave no answer`. */
const notCheckedRow = (unchecked: NonNullable<StepView['denied']>['unchecked']) => (
  <Body size="small" component="div">
    <ul data-not-checked className="flex min-w-0 flex-col gap-1">
      {unchecked.map(({ call, reason }) => (
        <li key={call} data-unchecked={reason}>
          <span className="font-mono">{call}</span>
          <span className="text-on-surface-variant"> · {UNCHECKED_WORDS[reason]}</span>
        </li>
      ))}
    </ul>
  </Body>
);

/**
 * What the step's harness refused its try, a row a kind: the calls judged, with the untrusted place that likely caused it (`cause`), then
 * those nobody judged. No row for a kind with no call.
 */
const refusedRows = ({ denied }: StepView, cause: UntrustedPlace | undefined) =>
  [
    ...(denied?.calls.length ? [['denied', deniedRow(denied.calls, cause)] as const] : []),
    ...(denied?.unchecked.length ? [['not checked', notCheckedRow(denied.unchecked)] as const] : []),
  ].map(([label, row]) => [label, row] satisfies [string, ReactNode]);

/**
 * The place the run `run` works on that a harness does not trust, read off the factories' answer only where a step of it was denied a
 * call (`asked`): nothing while that is read, and nothing where every place is trusted.
 */
function useDeniedCause(run: RunDetail, asked: boolean) {
  const { data } = useQuery({ ...factoriesQuery, enabled: asked });
  return asked && data ? untrustedFor(data, { repo: run.repo }) : undefined;
}

/**
 * A folder step's files in one line (`FolderLine`): what it left in its folder, which is the whole of what it made, so *its folder is
 * empty* is said of an empty folder and of nothing else. A folder the api could not read says so instead, where an empty one would say the
 * step made nothing when nobody could look.
 */
function FolderFiles({ run, step }: { run: string; step: StepView }) {
  return (
    <Body size="small" component="div" colorRole="on-surface-variant" aria-label="Files" data-files>
      {step.filesError === null ? (
        <FolderLine files={step.files} run={run} step={step.name} />
      ) : (
        <span data-files-error>{step.filesError}</span>
      )}
    </Body>
  );
}

/** What a step with no task says of itself: it runs no session, or it is not filed yet, and waits at its gate where it has one. */
const unfiledWords = (step: StepView, live: boolean) => {
  if (runsNoSession(step)) return 'runs no session: its conditions are its checks';
  return step.approve && live ? 'not filed yet: it waits at its gate' : 'not filed yet';
};

/**
 * The step's facts: its sessions, when the latest began and ended and how long it took, what it ran on, what its current try used and
 * cost, what its sessions read, what every try cost together, where it worked, its task and its gate.
 */
function StepFacts({ run, step }: { run: RunDetail; step: StepView }) {
  const cause = useDeniedCause(run, Boolean(step.denied?.calls.length));
  if (step.taskId === null)
    return (
      <>
        <Body size="small" colorRole="on-surface-variant" data-unfiled>
          {unfiledWords(step, run.cancelledAt === null)}
        </Body>
        {step.gate && <Facts rows={[['gate', gateWord(step.gate)]]} />}
      </>
    );
  const latest = step.attempts.latest;
  const state = stepState(step, run.cancelledAt !== null, run.holding != null);
  const rows: Array<[string, ReactNode]> = [
    ['sessions', step.attempts.count],
    ['latest began', latest && when(latest.startedAt)],
    [
      'latest ended',
      latest &&
        (latest.ended ? (
          <Ended key="latest ended" at={latest.endedAt} how={`${latest.ended} · ${latest.reason ?? 'no reason given'}`} />
        ) : isLive(state) ? (
          'still running'
        ) : null),
    ],
    ['latest took', latest?.endedAt ? durationWords(Date.parse(latest.endedAt) - Date.parse(latest.startedAt), 'second') : null],
    ['ran on', ranOnWords(latest)],
    ['used', step.used?.used],
    ['cost', step.used?.cost],
    ...readRows(step.used),
    ...spentRows(step),
    run.place === 'folder' ? ['folder', pathRow(step.workspace)] : ['branch', code(step.branch)],
    ['task', code(step.taskId)],
    ...(step.gate ? ([['gate', gateWord(step.gate)]] satisfies Array<[string, string]>) : []),
    ...refusedRows(step, cause),
    ...unreadRows(step.sessionUnread),
  ];
  return <Facts rows={rows} />;
}

/** The step's tries on the clock: each try's session and check, when each was spawned and how long it queued, and how long each try
 * ran and what it cost itself. */
function StepTimeline({ step }: { step: StepView }) {
  if (step.timeline.length === 0) return <Body size="small">Nothing of it on the clock yet.</Body>;
  return (
    <Body size="small" component="div" className="contents">
      <ol aria-label="Its time" className="space-y-1 font-mono">
        {step.timeline.map((t) => (
          <li key={t.try} data-timeline-try={t.try} className="flex flex-wrap gap-x-3">
            <span>
              round {t.round} · try {t.try}
            </span>
            {t.session && (
              <span>
                session: queued {t.session.queued}, ran {t.ran?.said ?? t.session.ran}
                {t.session.spawnedAt && <> · {when(t.session.spawnedAt)}</>}
              </span>
            )}
            {!t.session && t.ran && (
              <span data-try-ran>
                ran {t.ran.said} · {when(t.ran.spawnedAt)}
              </span>
            )}
            {t.check && (
              <span>
                check: queued {t.check.queued}, ran {t.check.ran}
              </span>
            )}
            {t.used && <span>{t.used.used}</span>}
            {tryCostText(t) !== null && <span data-try-cost>cost: {tryCostText(t)}</span>}
            {t.skills && <span data-try-skills>skills: {t.skills.length ? t.skills.map(loadedSkillWord).join(', ') : 'none loaded'}</span>}
          </li>
        ))}
      </ol>
    </Body>
  );
}

/**
 * Where another try than the current one is shown, the line that says the facts under it are of the step now — its current try's sessions,
 * task and spend — not of the try shown above them.
 */
function NowFacts({ step }: { step: StepView }) {
  const current = step.tries.find((t) => t.current)?.try;
  if (current === undefined || step.shown === null || step.shown === current) return null;
  return (
    <Label size="medium" component="p" colorRole="on-surface-variant" data-now-facts={current}>
      The step now, on its current try ({current})
    </Label>
  );
}

/** The try whose check the part's Check reads: the try it shows, else the step's current one; none for a step with no try. */
function checkRead(run: RunDetail, step: StepView) {
  const shown = step.shown ?? step.tries.find((t) => t.current)?.try;
  return shown === undefined ? null : { runId: run.id, step: step.name, try: shown };
}

/** The step's detail, folded unless `open`, its folds within it too: what `PartDetail` says, of the try its part shows (`detail.shown`). */
export function PartDetail({ run, step, detail, open = false }: { run: RunDetail; step: StepView; detail: Detail; open?: boolean }) {
  return (
    <section data-part-detail aria-label="Its detail" className="min-w-0 border-t border-outline-variant pt-2">
      <Fold name="detail" title="Detail" open={open}>
        <StepNote note={step.note} />
        <ShownTry step={step} />
        <NowFacts step={step} />
        <StepFacts run={run} step={step} />
        {run.place === 'folder' && step.taskId !== null && <FolderFiles run={run.id} step={step} />}
        {step.check && <Checks check={step.check} checks={step.checks} read={checkRead(run, step)} />}
        <Fold name="spec" title="Its spec" open={open}>
          {detail.spec && <Facts rows={specRows(detail.spec, step.filed)} />}
          <StepBody
            body={detail.body}
            layers={detail.layers}
            none={detail.spec ? null : <Body size="small">No spec: the run's workflow has no such step.</Body>}
          />
        </Fold>
        <Told told={detail.told} layers={detail.layers} parts={detail.task} filed={step.taskId !== null} />
        <Fold name="timeline" title="Its time" open={open}>
          <StepTimeline step={step} />
        </Fold>
        <StepPageLink page={run.workflowPage} step={step.name} />
        <DebugPanel run={run} step={step} shown={detail.debug.try} />
      </Fold>
    </section>
  );
}
