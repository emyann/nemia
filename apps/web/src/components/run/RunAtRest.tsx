/**
 * The run's panel at rest, beside the step list where there is room and under it where there is not: only what the record fills.
 * Changed, the branch's files by folder, where the decision read has them; Made, each thing a done step made, what consumes it and its
 * one line, with Read the thing, which reads the step and opens its closeout in the reader; Sent, the runs and cards its nodes started
 * and filed; and Spent, each capped step's cost against its cap.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { decisionQuery } from '@/lib/api/decision';
import { runObjectQuery } from '@/lib/api/run';
import { decidableRun, decisionStamp, isDecidable } from '@/lib/decide';
import { changedByFolder } from '@/lib/runOverview';
import { standsOf } from '@/lib/runResult';
import { useStepView, type RunDetail, type StepView } from '@/lib/runView';
import { stepState } from '@/lib/status';
import { stepPartOf } from '@/lib/stepPart';
import { ink } from '@/lib/meaning';
import { millionthsOf } from '@/lib/money';
import { readShown } from '@/lib/readShown';
import { cn } from '@/lib/utils';
import { Body, Label } from '@/components/ui/ds';
import { CloseoutReader } from '../closeout/CloseoutReader';
import { ReadTrouble } from '../frame/ReadTrouble';
import { CutTag, DiffCount, PendingButton, Reading, ReadingLines, Rereading, LimitBar, TextLink } from '../look';
import { CardsDone } from './CardsDone';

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

/**
 * The branch's files by folder, where the decision read has them: their shape while it is out, and those of the run's state before marked
 * while it is read again. A decision that cannot be read is said by Decide, on the same page.
 */
function Changed({ run }: { run: RunDetail }) {
  const asked = decidableRun(run);
  const { data, error, isPlaceholderData } = useQuery({ ...decisionQuery(run.id, decisionStamp(run)), enabled: asked });
  const seen = new Map<string, { path: string; added: number; removed: number }>();
  for (const t of isDecidable(data) ? data.touched : []) {
    if ('error' in t.radius) continue;
    for (const c of t.radius.changes) seen.set(c.path, { path: c.path, added: c.added ?? 0, removed: c.removed ?? 0 });
  }
  const answer = data ? { content: seen.size > 0, current: !isPlaceholderData } : null;
  const shown = readShown({ asked, failed: error !== null, answer });
  if (shown === 'nothing' || shown === 'trouble') return null;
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
  const folders = changedByFolder([...seen.values()]);
  return (
    <Block name="Changed">
      <Rereading rereading={shown === 'rereading'} label="Reading files…" className="space-y-2">
        <Body size="medium" colorRole="on-surface-variant">
          {seen.size} {seen.size === 1 ? 'file' : 'files'}
        </Body>
        <ul className="space-y-1">
          {folders.map((f) => (
            <Body key={f.folder} size="small" component="li" data-changed-folder={f.folder} className="flex min-w-0 items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate font-mono" title={f.folder}>
                {f.folder}
              </span>
              <span className="text-on-surface-variant">{f.files}</span>
              <DiffCount added={f.added} removed={f.removed} />
            </Body>
          ))}
        </ul>
      </Rereading>
    </Block>
  );
}

/** The closeout of the step `step` of the run read, `view`, in the reader. */
function Reader({ view, step, onClose }: { view: RunDetail; step: string; onClose: () => void }) {
  const [now] = useState(() => new Date());
  const own = view.steps.find((s) => s.name === step);
  if (!own) return null;
  const { gave } = stepPartOf(view, step, now);
  if (gave === 'none') return null;
  return <CloseoutReader run={view.id} step={own} gave={gave} isOpen onClose={onClose} />;
}

/**
 * What the done step `step` made: the thing's tag, what it hands to, its line, and Read the thing, which waits until the step is read. A
 * read that fails ends the press and is said under it, so nothing opens later by itself and the next press reads again.
 */
function MadeRow({ run, step, thing }: { run: RunDetail; step: StepView; thing: string }) {
  const [pressed, setPressed] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const { view, error } = useStepView(run.id, step.name, pressed);
  if (pressed && !view && error !== null) {
    setPressed(false);
    setFailed(error);
  }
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
      <PendingButton
        variant="text"
        size="xsmall"
        data-read-made={step.name}
        data-closeout-read
        className="-ml-3"
        pending={pressed && !view}
        onPress={() => {
          setFailed(null);
          setPressed(true);
        }}
      >
        Read the {thing}
      </PendingButton>
      {failed !== null && <ReadTrouble what={`the ${thing}`} error={failed} size="small" />}
      {pressed && view && <Reader view={view} step={step.name} onClose={() => setPressed(false)} />}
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
