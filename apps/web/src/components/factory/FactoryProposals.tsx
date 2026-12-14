/**
 * The factory's proposals, on their own page of the factory (`/factories/$factory/proposals`): a line of how many there are, how
 * many wait and how many widen access; the filter rail (`ProposalFilters`) beside the list; what waits on the person first, each
 * in a yellow cut frame with its Review (`WaitingProposal`); then every other proposal in the days it was made, newest first
 * (`ProposalListRow`). The choices of the rail are the page's address (`proposalsSearch`), and where one is on a bar above the
 * list says what is shown, with Show all. A factory with none says so in one line; one whose list does not read says why, as
 * every page does (`ReadTrouble`); the route's loader reads the list before the page is drawn.
 */
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { PROPOSAL_OFFERS } from 'objects';
import { CutFrame, Plate } from '@/components/look';
import { Body, Button, Label } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { proposalsQuery } from '@/lib/api/proposals';
import {
  choiceHeld,
  filterCounts,
  proposalDays,
  proposalFactsOf,
  proposalsInOrder,
  proposalShown,
  type ProposalDay,
  type ProposalListed,
} from '@/lib/proposals';
import { useNow } from '@/lib/useNow';
import type { ProposalFilterChoice } from '../../../contracts/proposal-filter.contract.ts';
import { ProposalFilters } from './ProposalFilters';
import { ProposalListRow, WaitingProposal } from './ProposalListRow';

/** `count` of `one`, as a person says it: `1 proposal`, `2 proposals`. */
const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * What waits on the person: the plate, and each proposal in its yellow frame, the first one's Review the filled button; nothing where
 * none waits.
 * @param props.factory The factory's name.
 * @param props.waiting The proposals that wait, newest first.
 * @param props.timeZone An IANA time zone the times are said in, or undefined for the browser's own.
 */
function WaitingOnYou({ factory, waiting, timeZone }: { factory: string; waiting: readonly ProposalListed[]; timeZone?: string }) {
  if (waiting.length === 0) return null;
  return (
    <section data-proposals-waiting aria-label="Waiting on you" className="flex flex-col gap-3">
      <div>
        <Plate count={waiting.length} title="Waiting on you" />
      </div>
      <ul className="flex flex-col gap-4">
        {waiting.map((proposal, at) => (
          <WaitingProposal key={proposal.metadata.name} factory={factory} proposal={proposal} filled={at === 0} timeZone={timeZone} />
        ))}
      </ul>
    </section>
  );
}

/**
 * The days the other proposals were made on, newest first, each with its heading and its rows in one cut frame.
 * @param props.factory The factory's name.
 * @param props.days The days, as `proposalDays` groups them.
 * @param props.timeZone An IANA time zone the times are said in, or undefined for the browser's own.
 */
function Days({ factory, days, timeZone }: { factory: string; days: readonly ProposalDay<ProposalListed>[]; timeZone?: string }) {
  return days.map((day) => (
    <section key={day.key} data-proposals-day={day.key} aria-label={day.label} className="flex flex-col gap-2">
      <Label size="medium" component="h2" className="text-on-surface-variant uppercase">
        {day.label} <span className="font-mono">{day.proposals.length}</span>
      </Label>
      <CutFrame>
        <ul>
          {day.proposals.map((proposal) => (
            <ProposalListRow key={proposal.metadata.name} factory={factory} proposal={proposal} timeZone={timeZone} />
          ))}
        </ul>
      </CutFrame>
    </section>
  ));
}

/** Show all: the kit's outlined button, which writes an address with no choice (`replace`). */
function ShowAll() {
  const navigate = useNavigate();
  return (
    <Button variant="outlined" size="xsmall" onPress={() => void navigate({ to: '.', search: {}, replace: true })}>
      Show all
    </Button>
  );
}

/**
 * The proposals of the factory `factory` that the choices `choice` keep, listed whole; a line that it has none, or why they do not read.
 * @param props.factory The factory's name.
 * @param props.choice The choices the page's address holds.
 * @param props.now The instant that says which day is today, the clock's by default.
 * @param props.timeZone An IANA time zone the days and times are said in, or undefined for the browser's own.
 */
export function FactoryProposals({
  factory,
  choice,
  now,
  timeZone,
}: {
  factory: string;
  choice: ProposalFilterChoice;
  now?: Date;
  timeZone?: string;
}) {
  const { data, error } = useQuery(proposalsQuery(factory));
  const clock = useNow(60_000);
  if (error) return <ReadTrouble what={`the proposals of ${factory}`} error={error} />;
  if (!data) return null;
  if (data.length === 0)
    return (
      <Body size="medium" component="p" data-no-proposals={factory} className="text-on-surface-variant">
        No proposals. Changes to this factory that its agents propose.
      </Body>
    );
  const facts = data.map((proposal) => ({ proposal, facts: proposalFactsOf(proposal) }));
  const held = choiceHeld(
    facts.map((f) => f.facts),
    choice,
  );
  const filtered = Object.keys(held).length > 0;
  const shown = facts.filter((f) => proposalShown(f.facts, held)).map((f) => f.proposal);
  const waiting = proposalsInOrder(shown).filter((p) => PROPOSAL_OFFERS[p.status.phase].approve);
  const days = proposalDays(shown, now ?? new Date(clock), timeZone);
  const counts = filterCounts(
    facts.map((f) => f.facts),
    held,
  );
  const waitingAll = facts.filter((f) => PROPOSAL_OFFERS[f.facts.phase].approve).length;
  const widensAll = facts.filter((f) => f.facts.widens).length;
  return (
    <section aria-label="Proposals" data-factory-proposals={factory} className="flex flex-col gap-5">
      <Body size="medium" component="p" data-proposals-summary className="text-on-surface-variant">
        Changes to this factory that its agents propose.
        <br />
        {counted(data.length, 'proposal')} · {waitingAll} waiting · {widensAll} {widensAll === 1 ? 'widens' : 'widen'} access
      </Body>
      <div className="grid grid-cols-[220px_minmax(0,1fr)] items-start gap-8">
        <ProposalFilters factory={factory} counts={counts} choice={held} />
        <div className="flex min-w-0 flex-col gap-6">
          {filtered && (
            <Body size="medium" component="div" data-proposals-filtered className="flex items-center justify-between gap-4">
              <p>
                {shown.length === 0 ? `None of ${data.length} match` : `Showing ${counted(shown.length, 'proposal')} of ${data.length}`}
              </p>
              <ShowAll />
            </Body>
          )}
          <WaitingOnYou factory={factory} waiting={waiting} timeZone={timeZone} />
          <Days factory={factory} days={days} timeZone={timeZone} />
        </div>
      </div>
    </section>
  );
}
