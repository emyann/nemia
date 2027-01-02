/**
 * A proposal in the factory's Proposals list (`FactoryProposals`): a row of a day (`ProposalListRow`) and the frame of one that waits on
 * the person (`WaitingProposal`). Each reads the proposal as the list serves it, none of its objects' specs: its outcome, its title linking
 * to its page, one chip for each object it changes with the lines its change adds and removes, the time, who proposed it (a person's mark,
 * or an agent's, with the step of the run it proposed from, linking to that step), who approved or declined it, and two lines of what is
 * said of it (`proposalSaid`) where its phase draws it (`messageToneOf`: a failed one's in the error colour, an applied one's never).
 * Review is the one judgement the list offers, a link to the proposal's page.
 */
import { Bot, UserRound } from 'lucide-react';
import { type Decided, OWNER_USER } from 'objects';
import { Body, Title } from 'ui/ds';
import { CutButton, CutFrame, OutcomeTag, TextLink } from '@/components/look';
import { Decision, Glyph, ObjectChip } from 'ui/parts';
import { dateParts } from 'ui/facts/dateParts';
import { messageToneOf, proposalSaid } from '@/lib/proposalStatus';
import { timeOfDay } from 'ui/facts/timeOfDay';
import { cn } from '@/lib/utils';
import { widensHue, type ProposalListed } from '@/lib/proposals';
import type { ProposalPhase } from 'objects';

/** The phases of a proposal that was declined: the one that reads `declined` where the record names nobody who declined it. */
const DECLINED: readonly ProposalPhase[] = ['declined'];

/** A person's or an agent's mark and name: `UserRound` for a person, `Bot` for an agent. */
function Actor({ name, agent }: { name: string; agent: boolean }) {
  const Mark = agent ? Bot : UserRound;
  return (
    <Body
      size="small"
      component="span"
      data-actor={agent ? 'agent' : 'user'}
      className="inline-flex max-w-full min-w-0 items-center gap-1.5 text-on-surface"
    >
      <Mark aria-hidden="true" size={14} className="flex-none text-on-surface-variant" />
      <span className="truncate" title={name}>
        {name}
      </span>
    </Body>
  );
}

/**
 * Who proposed `proposal`: the agent, else the user (`owner` where the record names none), and for an agent that proposed from a
 * run's step, that step with its glyph, linking to the run's step page.
 * @param props.factory The factory's name.
 * @param props.by The proposal's `proposedBy`.
 */
function ProposedBy({ factory, by }: { factory: string; by: ProposalListed['status']['proposedBy'] }) {
  const step = by.agent !== undefined && by.run !== undefined && by.step !== undefined ? { run: by.run, name: by.step } : undefined;
  return (
    <span data-proposed-by className="contents">
      <span data-who-label className="text-on-surface-variant">
        proposed
      </span>
      <Actor name={by.agent ?? by.user ?? OWNER_USER} agent={by.agent !== undefined} />
      {step && (
        <>
          <span aria-hidden="true" />
          <TextLink
            to="/factories/$factory/runs/$runId/steps/$step"
            params={{ factory, runId: step.run, step: step.name }}
            className="inline-flex max-w-full min-w-0 items-center gap-1.5 text-on-surface-variant"
          >
            <Glyph name="step" size={14} className="flex-none" />
            <span className="truncate" title={step.name}>
              {step.name}
            </span>
          </TextLink>
        </>
      )}
    </span>
  );
}

/** Whose decision an answer was, on a line of its own under the name of who gave it. */
function Whose({ decided }: { decided: Decided | undefined }) {
  return (
    <>
      <span aria-hidden="true" />
      <Decision decided={decided} />
    </>
  );
}

/**
 * Who judged `status`'s proposal, with the word for it: who approved it, or who declined it, and whose decision it was, `not recorded`
 * alone where an old record names nobody; none for a proposal neither approved nor declined.
 * @param props.status The proposal's status.
 */
function Judged({ status }: { status: ProposalListed['status'] }) {
  const approved = status.approvedBy;
  const declined = status.declinedBy;
  if (approved)
    return (
      <span data-judged="approved" className="contents">
        <span data-who-label className="text-on-surface-variant">
          approved
        </span>
        <Actor name={approved.agent ?? approved.user ?? OWNER_USER} agent={approved.by === 'rule' && approved.agent !== undefined} />
        <Whose decided={approved.decided} />
      </span>
    );
  if (declined || DECLINED.includes(status.phase))
    return (
      <span data-judged="declined" className="contents">
        <span data-who-label className="text-on-surface-variant">
          declined
        </span>
        {declined ? (
          <>
            <Actor name={declined.agent ?? declined.user ?? OWNER_USER} agent={declined.agent !== undefined} />
            <Whose decided={declined.decided} />
          </>
        ) : (
          <span>not recorded</span>
        )}
      </span>
    );
  return null;
}

/**
 * One chip for each object `proposal` changes, with the lines its change adds and removes where the list counts them. The change of an
 * object is the one at its place that names it (the machinery writes one change per object, in order); a chip whose change does not
 * name it is drawn with no counts, never with another's.
 * @param props.proposal The proposal as the list serves it.
 */
function Chips({ proposal }: { proposal: ProposalListed }) {
  const { phase, changes } = proposal.status;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Objects it changes">
      {proposal.spec.objects.map((object, at) => {
        const change = changes[at]?.name === object.metadata.name ? changes[at] : undefined;
        return (
          <li key={`${object.kind}/${object.metadata.name}`}>
            <ObjectChip
              kind={object.kind}
              name={object.metadata.name}
              hue={widensHue(phase)}
              verb={object.verb}
              access={change?.access}
              counts={change?.lines}
            />
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A proposal that does not wait on the person, as a row of its day: its outcome, its title and what it changes, the time, and who proposed
 * and approved or declined it. One column where the row has under 560 px of its own, three from there.
 * @param props.factory The factory's name.
 * @param props.proposal The proposal as the list serves it.
 * @param props.timeZone An IANA time zone the time is said in, or undefined for the browser's own.
 */
export function ProposalListRow({ factory, proposal, timeZone }: { factory: string; proposal: ProposalListed; timeZone?: string }) {
  const { name } = proposal.metadata;
  const tone = messageToneOf(proposal.status.phase);
  const said = proposalSaid(proposal.status);
  return (
    <li
      data-factory-proposal={name}
      data-proposal-phase={proposal.status.phase}
      className="@container/row border-t border-outline-variant px-4 py-3 first:border-t-0"
    >
      <div className="grid grid-cols-1 items-start gap-x-4 gap-y-2 @min-[560px]/row:grid-cols-[222px_minmax(0,1fr)_auto]">
        <Body size="small" component="div" className="flex flex-col items-start gap-2 text-on-surface-variant">
          <OutcomeTag phase={proposal.status.phase} />
          <div data-proposal-who className="grid w-[222px] grid-cols-[64px_150px] items-center justify-items-start gap-x-2 gap-y-0.5">
            <ProposedBy factory={factory} by={proposal.status.proposedBy} />
            <Judged status={proposal.status} />
          </div>
        </Body>
        <div className="flex min-w-0 flex-col gap-2">
          <Body size="medium" component="p" className="line-clamp-2">
            <TextLink to="/factories/$factory/proposals/$name" params={{ factory, name }} title={name}>
              {proposal.spec.title}
            </TextLink>
          </Body>
          {said !== undefined && tone !== 'none' && (
            <Body
              size="small"
              component="p"
              data-proposal-message
              className={cn('line-clamp-2 wrap-anywhere', tone === 'failure' ? 'text-error' : 'text-on-surface-variant')}
            >
              {said}
            </Body>
          )}
          <Chips proposal={proposal} />
        </div>
        <Body size="small" component="span" className="text-on-surface">
          <time dateTime={proposal.metadata.creationTimestamp}>{timeOfDay(new Date(proposal.metadata.creationTimestamp), timeZone)}</time>
        </Body>
      </div>
    </li>
  );
}

/**
 * A proposal that waits on the person, in a yellow cut frame: its tag, who proposed it and when, its title and what it changes. Review,
 * which opens its page, is the view's one filled action where `filled`, and a text link on each further one.
 * @param props.factory The factory's name.
 * @param props.proposal The proposal as the list serves it.
 * @param props.filled Whether its Review is the filled button.
 * @param props.timeZone An IANA time zone the time is said in, or undefined for the browser's own.
 */
export function WaitingProposal({
  factory,
  proposal,
  filled,
  timeZone,
}: {
  factory: string;
  proposal: ProposalListed;
  filled: boolean;
  timeZone?: string;
}) {
  const { name } = proposal.metadata;
  const at = new Date(proposal.metadata.creationTimestamp);
  const by = proposal.status.proposedBy;
  const day = dateParts(at, timeZone);
  return (
    <li data-factory-proposal={name} data-proposal-phase={proposal.status.phase} className="list-none">
      <CutFrame hue="yours">
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-4">
            <Body size="medium" component="div" className="flex flex-wrap items-center gap-3">
              <OutcomeTag phase={proposal.status.phase} />
              <span>
                Proposed by <span className="text-on-surface">{by.agent ?? by.user ?? OWNER_USER}</span> at {timeOfDay(at, timeZone)},{' '}
                {day.day} {day.month}
              </span>
            </Body>
            {filled ? (
              <CutButton to="/factories/$factory/proposals/$name" params={{ factory, name }}>
                Review
              </CutButton>
            ) : (
              <TextLink to="/factories/$factory/proposals/$name" params={{ factory, name }}>
                Review
              </TextLink>
            )}
          </div>
          <Title size="medium" component="p">
            {proposal.spec.title}
          </Title>
          <Chips proposal={proposal} />
        </div>
      </CutFrame>
    </li>
  );
}
