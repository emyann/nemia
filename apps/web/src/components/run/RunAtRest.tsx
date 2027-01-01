/**
 * The run's panel at rest, beside the step list where there is room and under it where there is not: only what the record fills.
 * Changed, the files and lines of its result, merged or not, by the part of the repository, and the pictures it changed; Unaccepted, the
 * files its gates show and nobody accepted; Made, each thing a
 * done step made, what consumes it and its one line, with the way to it on the step's page; Sent, the runs and cards its nodes started
 * and filed; and Spent, each capped step's cost against its cap.
 */
import { useQuery } from '@tanstack/react-query';
import type { RunChanged } from 'objects';
import { runChangedQuery, runObjectQuery } from '@/lib/api/run';
import { decidableRun, decisionStamp } from '@/lib/decide';
import { standsOf } from '@/lib/runResult';
import { unaskedPaths } from '@/lib/unaccepted';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { stepState } from '@/lib/status';
import { thingChip } from '@/lib/chipAddress';
import { stepLink } from '@/lib/factoryAddress';
import { ink } from 'ui/facts/meaning';
import { millionthsOf } from 'ui/facts/money';
import { readShown } from '@/lib/readShown';
import { cn } from '@/lib/utils';
import { Body, Label } from 'ui/ds';
import { CutTag, DiffCount, Reading, ReadingLines } from 'ui/parts';
import { Rereading, LimitBar, TextLink, ReadTrouble } from '../look';
import { BranchPictures } from './BranchPictures';
import { CardsDone } from './CardsDone';
import { NotAccepted } from './NotAccepted';

/** A block of the panel: its name over what it holds, held back whole while `reading`, since it may turn out to hold nothing. */
function Block({ name, reading = false, children }: { name: string; reading?: boolean; children: React.ReactNode }) {
  return (
    <section aria-label={name} data-at-rest={name.toLowerCase()} className={cn('min-w-0 space-y-2', reading && 'reading-late')}>
      <Label size="large" component="h2" colorRole="on-surface-variant">
        {name}
      </Label>
      {children}
    </section>
  );
}

/** What one branch of the run's result changed: its files and lines, or the sentence saying that is not known. */
type BranchChanged = RunChanged['branches'][number];

/**
 * One branch's change: its name where the run has several, its files and lines, its groups, the one with most files first, and the
 * pictures it changed but those shown as not accepted. One that could not be read says so.
 */
function BranchLines({ run, change, named }: { run: RunDetail; change: BranchChanged; named: boolean }) {
  return (
    <div data-changed-branch={change.branch} className="min-w-0 space-y-2">
      {named && (
        <Body size="small" colorRole="on-surface-variant" className="truncate font-mono" title={change.branch}>
          {change.branch}
        </Body>
      )}
      {'error' in change ? (
        <Body size="small" colorRole="on-surface-variant" data-changed-unread className="break-words">
          {change.error}
        </Body>
      ) : (
        <>
          <Body size="medium" component="div" className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-on-surface-variant">
              {change.files} {change.files === 1 ? 'file' : 'files'}
            </span>
            <DiffCount added={change.added} removed={change.removed} />
          </Body>
          <ul className="space-y-1">
            {[...change.groups]
              .sort((a, b) => b.files - a.files)
              .map((g) => (
                <Body key={g.name} size="small" component="li" data-changed-folder={g.name} className="flex min-w-0 items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate font-mono" title={g.name}>
                    {g.name}
                  </span>
                  <span className="text-on-surface-variant">{g.files}</span>
                  <DiffCount added={g.added} removed={g.removed} />
                </Body>
              ))}
          </ul>
          <BranchPictures run={run.id} change={change} without={unaskedPaths(run)} named={named} />
        </>
      )}
    </div>
  );
}

/**
 * What the run changed, before it is merged and after, a branch that changed no file left out: its shape while the read is out, and what
 * was read of the run's state before marked while it is read again. A read that failed says so here, since a merged run has no Decide to.
 */
function Changed({ run }: { run: RunDetail }) {
  const asked = decidableRun(run);
  const { data, error, isPlaceholderData } = useQuery({ ...runChangedQuery(run.id, decisionStamp(run)), enabled: asked });
  const branches = (data?.branches ?? []).filter((b) => 'error' in b || b.files > 0);
  const answer = data ? { content: branches.length > 0, current: !isPlaceholderData } : null;
  const shown = readShown({ asked, failed: error !== null, answer });
  if (shown === 'nothing') return null;
  if (shown === 'trouble')
    return (
      <Block name="Changed">
        <ReadTrouble what="what the run changed" error={error} size="small" className="break-words text-on-surface-variant" />
      </Block>
    );
  if (shown === 'reading')
    return (
      <Block name="Changed" reading>
        <Reading label="Reading files…">
          <Body size="medium" component="div">
            <ReadingLines widths={['w-16', 'w-full', 'w-5/6']} className="gap-2" />
          </Body>
        </Reading>
      </Block>
    );
  return (
    <Block name="Changed">
      <Rereading rereading={shown === 'rereading'} label="Reading files…" className="space-y-4">
        {branches.map((change) => (
          <BranchLines key={change.branch} run={run} change={change} named={(data?.branches.length ?? 0) > 1} />
        ))}
      </Rereading>
    </Block>
  );
}

/** What the done step `step` made: the thing's tag, what it hands to, its line, and the way to it, its page on the chip that holds it. */
function MadeRow({ run, step, thing }: { run: RunDetail; step: StepView; thing: string }) {
  const tries = useChosenTries();
  const to = [...new Set((run.graph.handoffs ?? []).filter((h) => h.from === step.name).map((h) => h.to))];
  return (
    <li data-made={step.name} className="min-w-0 space-y-1">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <CutTag edge>
          <Body size="small" component="span" className="px-2 font-mono">
            {thing}
          </Body>
        </CutTag>
        <Body size="small" colorRole="on-surface-variant" component="span">
          from <span className="font-mono">{step.name}</span>
          {to.length > 0 && (
            <>
              , to <span className="font-mono">{to.join(', ')}</span>
            </>
          )}
        </Body>
      </div>
      {step.current?.summary && (
        <Body size="medium" className="break-words">
          {step.current.summary}
        </Body>
      )}
      <Body size="small">
        <TextLink
          {...stepLink(run.factory, run.id, step.name, tries, thingChip(thing))}
          data-read-made={step.name}
          data-closeout-read
          className="underline"
        >
          Read the {thing}
        </TextLink>
      </Body>
    </li>
  );
}

/** One run a node started for a part of its list: the part and the run, linked, and the phase the run stands at once read. */
function PartRun({ part, run }: { part: string; run: string }) {
  const read = useQuery(runObjectQuery(run));
  return (
    <Body size="medium" component="li" data-result-part={part} className="flex min-w-0 flex-wrap gap-x-2">
      <span className="font-mono">{part}</span>
      <TextLink to="/runs/$runId" params={{ runId: run }} title={`The run ${run}, started for the part ${part}`}>
        {run}
      </TextLink>
      {read.data && (
        <span data-result-part-phase={read.data.status.phase} className="text-on-surface-variant">
          {read.data.status.phase}
        </span>
      )}
    </Body>
  );
}

/** What the node `step` sent: its runs or run, its cards or card. */
function SentBy({ step }: { step: StepView }) {
  const sent = step.sent;
  if (!sent) return null;
  return (
    <li data-sent={step.name} className="min-w-0 space-y-1">
      <Body size="small" colorRole="on-surface-variant" className="font-mono">
        {step.name}
      </Body>
      {'runs' in sent ? (
        <ul className="space-y-1">
          {sent.runs.map((r) => (
            <PartRun key={r.part} part={r.part} run={r.run} />
          ))}
        </ul>
      ) : 'run' in sent ? (
        <Body size="medium" data-result-sent={sent.run}>
          started{' '}
          <TextLink to="/runs/$runId" params={{ runId: sent.run }} title={`The run ${sent.run}, which this node started`}>
            {sent.run}
          </TextLink>
        </Body>
      ) : 'cards' in sent ? (
        <CardsDone cards={sent.cards} proposals={sent.proposals} />
      ) : (
        <Body size="medium" data-result-sent={sent.card}>
          sent{' '}
          <TextLink to="/inbox/$name" params={{ name: sent.card }} title={`The card ${sent.card}`}>
            {sent.card}
          </TextLink>
        </Body>
      )}
    </li>
  );
}

/** The run `run`'s panel at rest. */
export function RunAtRest({ run }: { run: RunDetail }) {
  const made = run.steps.flatMap((s) =>
    s.spec?.produces && standsOf(stepState(s, run.cancelledAt !== null, run.holding != null)) === 'done'
      ? [{ step: s, thing: s.spec.produces }]
      : [],
  );
  const sent = run.steps.filter((s) => s.sent !== undefined);
  const capped = run.steps.filter((s) => s.budget !== null && s.budget.usd > 0);
  return (
    <aside aria-label="The run at rest" data-run-at-rest className="min-w-0 space-y-6">
      <Changed run={run} />
      <NotAccepted run={run} />
      {made.length > 0 && (
        <Block name="Made">
          <ul className="space-y-3">
            {made.map((m) => (
              <MadeRow key={m.step.name} run={run} step={m.step} thing={m.thing} />
            ))}
          </ul>
        </Block>
      )}
      {sent.length > 0 && (
        <Block name="Sent">
          <ul className="space-y-3">
            {sent.map((s) => (
              <SentBy key={s.name} step={s} />
            ))}
          </ul>
        </Block>
      )}
      {capped.length > 0 && (
        <Block name="Spent">
          <ul className="space-y-2">
            {capped.map((s) => (
              <li key={s.name} data-spent={s.name} className="min-w-0 space-y-1">
                <Body size="small" component="div" className="flex min-w-0 flex-wrap justify-between gap-x-3">
                  <span className="font-mono">{s.name}</span>
                  <span className={s.budget?.over ? ink.failure : 'text-on-surface-variant'}>{s.budget?.of ?? s.budget?.said}</span>
                </Body>
                <LimitBar
                  value={millionthsOf(s.spent?.usd ?? 0)}
                  limit={millionthsOf(s.budget?.usd ?? 1)}
                  label={`Spent by ${s.name}`}
                  said={s.budget?.of ?? s.budget?.said ?? ''}
                />
              </li>
            ))}
          </ul>
        </Block>
      )}
    </aside>
  );
}
