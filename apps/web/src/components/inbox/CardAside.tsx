import { Children } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Run, StepPhase } from 'objects';
import { Reading, ReadingLines } from '@/components/look';
import { Body, Skeleton, Title } from '@/components/ui/ds';
import { ReadRefusal } from '@/lib/api/read';
import { runObjectQuery } from '@/lib/api/run';
import { chainCardQuery, type InboxCardPage } from '@/lib/api/inbox';
import { workflowNameOf } from '@/lib/api/workflows';
import { startedCard } from '@/lib/inbox';
import { joinAt, joinSaid } from '@/lib/joinSays';
import { Instant } from '../time/Instant';
import { CardStateChip, SentBackBy } from './InboxParts';

/**
 * Whether the card has a run, a send-back or a neighbour in a chain to say: the aside is not drawn for a card with none.
 * @param card The card, as its page reads it.
 */
export const asideShown = (card: InboxCardPage) =>
  startedCard(card) || (card.sentBackBy?.length ?? 0) > 0 || (card.after?.length ?? 0) > 0 || card.followedBy.length > 0;

/** A run is read again unless it is gone (404) or its steps do not read (502), which another read will not mend. */
const retryRun = (count: number, error: unknown) =>
  !(error instanceof ReadRefusal && (error.status === 404 || error.status === 502)) && count < 3;

/** What a run that cannot be read says: its own words, or that it is no longer kept (404). */
const unreadWords = (error: unknown) =>
  error instanceof ReadRefusal && error.status === 404 ? 'no longer kept' : error instanceof Error ? error.message : String(error);

/** Which step phases are a step at work, so no reader compares a phase with a word. */
const STEP_AT_WORK = {
  pending: false,
  running: true,
  waiting: false,
  succeeded: false,
  failed: false,
  stopped: false,
} satisfies Record<StepPhase, boolean>;

/** Where a run is, when it started and what it has cost: the line under its id. */
function RunLine({ run }: { run: Run }) {
  const { status } = run;
  const waiting = status.waitingOnYou.at(0);
  const working = status.steps.find((step) => STEP_AT_WORK[step.phase])?.name;
  const join = joinAt(status);
  const at = waiting !== undefined ? `waits on you at ${waiting}` : working === undefined ? null : `at ${working}`;
  const where = join ? joinSaid(join) : at;
  return (
    <Body size="small" colorRole="on-surface-variant" component="p" className="flex flex-wrap gap-x-1.5">
      {where !== null && <span>{where}</span>}
      {status.startedAt !== null && (
        <span>
          started <Instant at={status.startedAt} />
        </span>
      )}
      {status.cost !== null && <span className="tabular-nums">· ${status.cost.usd.toFixed(2)}</span>}
    </Body>
  );
}

/**
 * One run the card started: its id linked to its page, its workflow and its state's tag, then where it is (at the step at work, or
 * waiting on you at one), when it started and what it has cost where that is measured. A run that does not read says why in the api's
 * words, with no tag; one gone says it is no longer kept.
 */
function RunRow({ id }: { id: string }) {
  const { data: run, error, isPending } = useQuery({ ...runObjectQuery(id), retry: retryRun });
  const workflow = run?.metadata.labels?.workflow;
  return (
    <li data-card-run={id} className="min-w-0 space-y-1">
      <Body size="medium" component="div" className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Link to="/runs/$runId" params={{ runId: id }} className="font-mono wrap-anywhere underline underline-offset-2">
          {id}
        </Link>
        {workflow !== undefined && (
          <Body size="small" colorRole="on-surface-variant" component="span" className="font-mono">
            {workflowNameOf(workflow)}
          </Body>
        )}
        {run !== undefined && <CardStateChip state={run.status.phase} />}
        {isPending && <Skeleton className="reading-late w-16" />}
      </Body>
      {run !== undefined && <RunLine run={run} />}
      {isPending && (
        <Reading label="Reading run…">
          <Body size="small" component="div">
            <ReadingLines widths={['w-2/3']} />
          </Body>
        </Reading>
      )}
      {error !== null && (
        <Body size="small" colorRole="on-surface-variant" component="p" className="italic">
          {unreadWords(error)}
        </Body>
      )}
    </li>
  );
}

/**
 * One card the page's card runs after, or that runs after it: its title linked to its page and its word, or its name where it does
 * not read.
 */
function ChainRow({ name }: { name: string }) {
  const { data: entry, isPending } = useQuery(chainCardQuery(name));
  return (
    <li data-card-chain={name} className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Body size="medium" component="span" className="min-w-0 wrap-anywhere">
        <Link to="/inbox/$name" params={{ name }} className="underline underline-offset-2">
          {entry?.title ?? name}
        </Link>
      </Body>
      {entry != null && <CardStateChip state={entry.state} />}
      {isPending && (
        <Reading label="Reading card…">
          <Body size="medium" component="div">
            <Skeleton className="w-16" />
          </Body>
        </Reading>
      )}
      {!isPending && entry == null && (
        <Body size="small" colorRole="on-surface-variant" component="span">
          not read
        </Body>
      )}
    </li>
  );
}

/** A section of the aside: its heading and its list. */
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  if (Children.count(children) === 0) return null;
  return (
    <section aria-label={label} className="space-y-2">
      <Title size="small" component="h2">
        {label}
      </Title>
      <ul className="space-y-3">{children}</ul>
    </section>
  );
}

/**
 * Beside the card's file: each run the card started, the runs that sent it back, the cards it runs after and the cards that run after it.
 * Each section is left out where it is empty. Each run and each neighbour is read on its own, by the keys the run and card pages use, so a
 * feed event refreshes it.
 * @param props.card The card, as its page reads it.
 */
export function CardAside({ card }: { card: InboxCardPage }) {
  return (
    <aside aria-label="Runs and chain" className="min-w-0 space-y-6">
      <Section label="Runs">
        {card.startedAs.map((id) => (
          <RunRow key={id} id={id} />
        ))}
      </Section>
      {card.sentBackBy !== undefined && <SentBackBy runs={card.sentBackBy} />}
      {(card.after?.length ?? 0) > 0 && (
        <Section label="Runs after">
          {(card.after ?? []).map((name) => (
            <ChainRow key={name} name={name} />
          ))}
        </Section>
      )}
      {card.followedBy.length > 0 && (
        <Section label="Then">
          {card.followedBy.map((name) => (
            <ChainRow key={name} name={name} />
          ))}
        </Section>
      )}
    </aside>
  );
}
