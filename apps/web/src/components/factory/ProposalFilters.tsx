/**
 * The filter rail of the factory's Proposals list (`FactoryProposals`): five groups, Status, Proposer, Workflow, Agent and Factory, each a
 * word and its choices with a mark and the count of what it would show (`filterCounts`). A choice is a link that writes the page's
 * address (`replace`), so the choice survives a reload; the group takes one, and pressing the chosen one clears it. A choice that would
 * show none stays, in grey.
 */
import { Bot, ShieldAlert, UserRound } from 'lucide-react';
import { PROPOSAL_PHASES, type ProposalPhase } from 'objects';
import { Glyph, TextLink } from '@/components/look';
import { Body, Label } from '@/components/ui/ds';
import { paint } from '@/lib/meaning';
import type { FilterCount } from '@/lib/proposals';
import type { ProposalFilterChoice, ProposalFilterGroup } from '../../../contracts/proposal-filter.contract.ts';
import { PROPOSAL_WORDS } from '@/lib/words';
import { cn } from '@/lib/utils';

/** The rail's groups in the order it draws them, each with its one-word label. */
const GROUPS: readonly { group: ProposalFilterGroup; label: string }[] = [
  { group: 'status', label: 'Status' },
  { group: 'proposer', label: 'Proposer' },
  { group: 'workflow', label: 'Workflow' },
  { group: 'agent', label: 'Agent' },
  { group: 'factory', label: 'Factory' },
];

/** Whether `word` is a phase, which a Status choice's mark is the hue of. */
const isPhase = (word: string): word is ProposalPhase => PROPOSAL_PHASES.some((phase) => phase === word);

/** The mark before a choice: a phase's dot, the shield of widens, a person's or an agent's mark, or the kind's glyph. */
function Mark({ group, choice }: { group: ProposalFilterGroup; choice: FilterCount }) {
  if (group === 'status')
    return isPhase(choice.value) ? (
      <span
        aria-hidden="true"
        className="size-2 flex-none rounded-full"
        style={{ backgroundColor: paint[PROPOSAL_WORDS[choice.value].hue] }}
      />
    ) : (
      <ShieldAlert aria-hidden="true" size={15} className="flex-none" />
    );
  if (group === 'proposer') {
    const Icon = choice.agent === true ? Bot : UserRound;
    return <Icon aria-hidden="true" size={15} className="flex-none" />;
  }
  return <Glyph name={group === 'workflow' ? 'workflows' : group === 'agent' ? 'agents' : 'factory'} size={15} className="flex-none" />;
}

/** The words of a Status choice: a phase's word, or `widens access`. */
const wordOf = (group: ProposalFilterGroup, value: string) =>
  group === 'status' ? (isPhase(value) ? PROPOSAL_WORDS[value].word : 'widens access') : value;

/**
 * The rail of `factory`'s proposals: each group's choices with their counts, `choice` marked current.
 * @param props.factory The factory's name.
 * @param props.counts Each group's choices and what each would show.
 * @param props.choice The choices the page's address holds.
 */
export function ProposalFilters({
  factory,
  counts,
  choice,
}: {
  factory: string;
  counts: Record<ProposalFilterGroup, readonly FilterCount[]>;
  choice: ProposalFilterChoice;
}) {
  return (
    <nav aria-label="Filter the proposals" data-proposal-filters className="flex flex-col gap-5">
      {GROUPS.map(({ group, label }) =>
        counts[group].length === 0 ? null : (
          <section key={group} data-filter-group={group} aria-label={label} className="flex flex-col gap-1">
            <Label size="medium" component="h2" className="px-2 pb-1 text-on-surface-variant uppercase">
              {label}
            </Label>
            <ul className="flex flex-col">
              {counts[group].map((one) => {
                const current = choice[group] === one.value;
                return (
                  <li key={one.value}>
                    <TextLink
                      to="/factories/$factory/proposals"
                      params={{ factory }}
                      search={{ ...choice, [group]: current ? undefined : one.value }}
                      replace
                      aria-current={current ? 'true' : undefined}
                      data-filter-current={current || undefined}
                      data-filter-choice={one.value}
                      className={cn(
                        'block px-2 py-1',
                        current ? 'bg-secondary-container text-on-secondary-container' : 'hover:bg-surface-container-high',
                        one.count === 0 && !current && 'text-on-surface-variant',
                      )}
                    >
                      <Body size="medium" component="span" className="flex items-center gap-2">
                        <Mark group={group} choice={one} />
                        <span className="min-w-0 flex-1 truncate">{wordOf(group, one.value)}</span>
                        <Body
                          size="small"
                          component="span"
                          data-filter-count
                          className={cn('font-mono', one.count === 0 ? 'text-outline' : 'text-on-surface-variant')}
                        >
                          {one.count}
                        </Body>
                      </Body>
                    </TextLink>
                  </li>
                );
              })}
            </ul>
          </section>
        ),
      )}
    </nav>
  );
}
