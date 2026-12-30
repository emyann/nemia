import type { RunDetail, StepView } from '../../lib/runView';
import { spentTitle, tryCostText } from '../../lib/cost';

import { instantWhole } from 'ui/facts/instant';
import { timeToTheSecond } from 'ui/facts/timeOfDay';
import { Body, Title } from 'ui/ds';
import { SideScroll } from 'ui/parts';

/** What a column measures, on its heading's hover: the headings are a word each. */
const HEADING_TITLES: Readonly<Partial<Record<string, string>>> = {
  queued: 'Filed to spawned: the wait for a slot.',
  ran: 'Time at work, each try its own.',
  cost: 'Priced per try once it ends; checks are free.',
};

/** One try of a step on the clock, as its object's status holds it. */
type StepTimelineTry = StepView['timeline'][number];
/** A try's session or its check on the clock. */
type TaskSpan = NonNullable<StepTimelineTry['session']>;
/** A round's total, or the run's. */
type TimelineTotal = RunDetail['timeline']['run'];

/**
 * Where a run's time went: a row for each try's session and each try's check of every step, in the order
 * the run keeps its steps — when it was filed, spawned and ended, how long it queued for a slot and ran itself, what it used itself and
 * what it cost — then each round's total when its loop went round, named by its looping step where more than one loop did, and the
 * run's, each with what its sessions cost. The words are the api's, which are the package's; the times are the engine's
 * instants, shown in this browser's clock. Nothing is drawn for a run with nothing filed.
 */
export function Timeline({ run }: { run: RunDetail }) {
  const steps = run.steps.filter((step) => step.timeline.length > 0);
  if (!steps.length) return null;
  const { rounds } = run.timeline;
  const went = [...new Set(rounds.map((r) => r.loop))].filter((loop) => rounds.filter((r) => r.loop === loop).length > 1);
  const totals = [...rounds.filter((r) => went.includes(r.loop)), run.timeline.run];

  return (
    <section aria-label="Timeline" className="space-y-2">
      <Title size="small" component="h2">
        Timeline
      </Title>
      <SideScroll label="Timeline" className="border border-outline-variant">
        <Body size="small" component="div" className="contents">
          <table className="w-full text-left tabular-nums">
            <thead className="bg-surface-container text-on-surface-variant">
              <tr>
                {(['step', 'try', 'filed', 'spawned', 'ended', 'queued', 'ran', 'cost', 'used'] as const).map((heading) => (
                  <th key={heading} scope="col" title={HEADING_TITLES[heading]} className="px-2 py-1.5 font-medium whitespace-nowrap">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {steps.flatMap((step) =>
                step.timeline.flatMap((t) => [
                  <TryRow key={`${step.name}/${t.try}`} step={step.name} t={t} />,
                  ...(t.check
                    ? [
                        <SpanRow
                          key={`${step.name}/${t.try}/check`}
                          step={step.name}
                          label={`try ${t.try} check`}
                          task="check"
                          span={t.check}
                          used={null}
                          cost={null}
                        />,
                      ]
                    : []),
                ]),
              )}
            </tbody>
            <tfoot className="border-t border-outline-variant bg-surface-container">
              {totals.map((total) => (
                <TotalRow key={`${total.loop}:${total.round}`} total={total} named={went.length > 1} />
              ))}
            </tfoot>
          </table>
        </Body>
      </SideScroll>
    </section>
  );
}

const CELL = 'px-2 py-1 whitespace-nowrap';

/** A try's label: `try 2 · round 2` past the first round. */
const tryLabel = (t: StepTimelineTry) => `try ${t.try}${t.round > 1 ? ` · round ${t.round}` : ''}`;

/**
 * A session on the clock as the try that filed it ran it: ended when that try's own turn did, though a try that answered it may still work
 * in the session. The session as it is where the try has not started.
 */
const ownSpan = (session: TaskSpan, ran: StepTimelineTry['ran']) =>
  (ran ? { ...session, at: ran.endedAt === null ? session.at : 'ended', endedAt: ran.endedAt, ran: ran.said } : session) satisfies TaskSpan;

/** How long a try or a check ran, in the api's words, in the ink of what is at work while it is. */
function RanCell({ ran, atWork }: { ran: string; atWork: boolean }) {
  return (
    <td data-cell="ran" className={`${CELL} font-mono ${atWork ? 'text-alive' : ''}`}>
      {ran}
    </td>
  );
}

function TryRow({ step, t }: { step: string; t: StepTimelineTry }) {
  const used = t.used?.used ?? null;
  const cost = tryCostText(t);
  if (t.session) return <SpanRow step={step} label={tryLabel(t)} task="session" span={ownSpan(t.session, t.ran)} used={used} cost={cost} />;
  return (
    <tr data-step={step} data-try={t.try} data-task="session" data-at={t.turn ? 'answered' : 'rechecked'}>
      <td className={`${CELL} font-medium`}>{step}</td>
      <td className={`${CELL} font-mono`}>{tryLabel(t)}</td>
      <td colSpan={t.ran ? 4 : 5} className={`${CELL} text-on-surface-variant`}>
        {t.said}
      </td>
      {t.ran && <RanCell ran={t.ran.said} atWork={t.ran.endedAt === null} />}
      <SpendCells cost={cost} used={used} />
    </tr>
  );
}

/**
 * What a row cost and what it used, in the api's words — `not measured`, never $0 — both empty for a check. The cost comes before what
 * it used, which runs long, so a cost is in view without scrolling the table.
 */
function SpendCells({ cost, used }: { cost: string | null; used: string | null }) {
  return (
    <>
      <td data-cell="cost" className={`${CELL} font-mono ${cost?.startsWith('$') ? '' : 'text-on-surface-variant'}`}>
        {cost ?? ''}
      </td>
      <td data-cell="used" className={`${CELL} font-mono text-on-surface-variant`}>
        {used ?? ''}
      </td>
    </>
  );
}

/** A task's row: its instants and times, and for a session what the try that filed it cost and used itself (`SpendCells`). */
function SpanRow({
  step,
  label,
  task,
  span,
  used,
  cost,
}: {
  step: string;
  label: string;
  task: 'session' | 'check';
  span: TaskSpan;
  used: string | null;
  cost: string | null;
}) {
  const lost = span.at === 'unknown';
  return (
    <tr data-step={step} data-task={task} data-at={span.at} className={task === 'check' ? 'text-on-surface-variant' : undefined}>
      <td className={`${CELL} font-medium`}>{task === 'session' ? step : ''}</td>
      <td className={`${CELL} font-mono`}>{label}</td>
      {lost ? (
        <td colSpan={7} data-cell="lost" className={`${CELL} text-on-surface-variant`}>
          no record of {span.taskId}
        </td>
      ) : (
        <>
          <td className={CELL}>{instant(span.filedAt, 'not known')}</td>
          <td className={CELL}>{instant(span.spawnedAt, span.at === 'queued' || span.at === 'starting' ? 'not yet' : '—')}</td>
          <td className={CELL}>{instant(span.endedAt, span.at === 'running' ? 'no end yet' : '—')}</td>
          <td data-cell="queued" className={`${CELL} font-mono`}>
            {span.queued}
          </td>
          <RanCell ran={span.ran} atWork={span.at === 'running'} />
          <SpendCells cost={cost} used={used} />
        </>
      )}
    </tr>
  );
}

/**
 * A total's row: the run's, or a round's — named by its loop's looping step when `named`, as when two loops went round — and what its
 * sessions cost.
 */
function TotalRow({ total, named }: { total: TimelineTotal; named: boolean }) {
  return (
    <tr data-total={total.round === null ? 'run' : `round-${total.round}`} data-loop={total.loop ?? undefined} className="font-medium">
      <td colSpan={2} className={CELL}>
        {total.round === null ? 'run' : `${named ? `${total.loop} ` : ''}round ${total.round}`}
      </td>
      <td colSpan={3} data-cell="wall" className={`${CELL} font-mono`}>
        wall {total.wall}
      </td>
      <td data-cell="queued" className={`${CELL} font-mono`}>
        {total.queued}
      </td>
      <td data-cell="ran" className={`${CELL} font-mono`}>
        {total.ran}
      </td>
      {total.cost ? (
        <td data-cell="cost" title={spentTitle(total.cost)} className={`${CELL} font-mono`}>
          {total.cost.said}
        </td>
      ) : (
        <td data-cell="cost" className={`${CELL} font-mono text-on-surface-variant`}>
          not measured
        </td>
      )}
      {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- the run's row has no `used` of its own: an empty cell */}
      <td className={CELL} />
    </tr>
  );
}

/**
 * An instant the engine wrote down, as a log's timestamp: its time to the second on a 12-hour clock (`timeToTheSecond`), in this
 * browser's time zone, whole on hover (`instantWhole`); `none` where there is none.
 */
function instant(at: string | null, none: string) {
  if (at === null) return <span className="text-on-surface-variant">{none}</span>;
  const date = new Date(at);
  return (
    <time dateTime={at} title={instantWhole(date)} className="font-mono">
      {timeToTheSecond(date)}
    </time>
  );
}
