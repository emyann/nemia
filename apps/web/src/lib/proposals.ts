/**
 * What the board decides of a factory's proposals: the order the factory page lists them in (`proposalBefore`,
 * `proposalsInOrder`), proved by `contracts/proposal.contract.ts`, and what its filter shows (`proposalShown`, proved by
 * `contracts/proposal-filter.contract.ts`), counts (`filterCounts`), reads of the address (`proposalsSearch`) and groups by day
 * (`proposalDays`). Which of Approve and Decline a phase offers is objects' `PROPOSAL_OFFERS`. Pure.
 */
import { format } from 'date-fns';
import { OWNER_USER, PROPOSAL_OFFERS, PROPOSAL_PHASES, type ProposalList, type ProposalPhase } from 'objects';
import type { ProposalBefore, ProposalOrderFacts } from '../../contracts/proposal.contract.ts';
import type {
  ProposalFilterChoice,
  ProposalFilterFacts,
  ProposalFilterGroup,
  ProposalShown,
  ProposalStatusChoice,
} from '../../contracts/proposal-filter.contract.ts';
import { zoneOf } from './timeOfDay.ts';

/**
 * What waits on the person first, then the newer of one kind first; even where nothing tells them apart.
 * @public tsverify proves it through this export.
 * @param a The facts of the first proposal: whether it waits on the person, and when it was made.
 * @param b The facts of the second proposal, as the first's.
 */
export const proposalBefore: ProposalBefore = (a: ProposalOrderFacts, b: ProposalOrderFacts) => {
  if (a.waiting !== b.waiting) return a.waiting ? -1 : 1;
  if (a.at === b.at) return 0;
  return a.at > b.at ? -1 : 1;
};

/** What the order is read off: a proposal's phase and when it was made, as the list serves them. */
type Ordered = { readonly status: { readonly phase: ProposalPhase }; readonly metadata: { readonly creationTimestamp: string } };

/** What the order reads of `proposal`: whether it waits, and when it was made (none read as the oldest). */
const orderFactsOf = (proposal: Ordered) => {
  const at = Date.parse(proposal.metadata.creationTimestamp);
  return { waiting: PROPOSAL_OFFERS[proposal.status.phase].approve, at: Number.isFinite(at) && at >= 0 ? at : 0 };
};

/**
 * `list` in the order the factory page lists it (`proposalBefore`), a new array; the api's order kept where nothing tells two apart.
 * @param list The factory's proposals, as the list serves them, in the api's order.
 */
export const proposalsInOrder = <P extends Ordered>(list: readonly P[]) =>
  [...list].sort((a, b) => proposalBefore(orderFactsOf(a), orderFactsOf(b)));

/**
 * The hue a proposal's *Widens access* mark and its widening changes are drawn in: `yours` while it waits on the person, who judges it,
 * and grey once it is judged, since `yours` says only what waits on them.
 * @param phase The proposal's phase.
 */
export const widensHue = (phase: ProposalPhase) => (PROPOSAL_OFFERS[phase].approve ? 'yours' : 'grey');

/** A proposal as the list serves it. */
export type ProposalListed = ProposalList['items'][number];

/** What the rail reads of a proposal: the filter's facts, and whether the proposer is an agent. */
export type ListedFacts = ProposalFilterFacts & { readonly proposerIsAgent?: boolean };

/**
 * Whether the proposal whose facts are `facts` is shown under `choice`: it holds the choice of every group chosen in.
 * @public tsverify proves it through this export.
 * @param facts What the filter reads of the proposal.
 * @param choice The choices the address holds, at most one a group.
 */
export const proposalShown: ProposalShown = (facts: ProposalFilterFacts, choice: ProposalFilterChoice) =>
  (choice.status === undefined || (choice.status === 'widens' ? facts.widens : facts.phase === choice.status)) &&
  (choice.proposer === undefined || facts.proposer === choice.proposer) &&
  (choice.workflow === undefined || facts.workflows.includes(choice.workflow)) &&
  (choice.agent === undefined || facts.agents.includes(choice.agent)) &&
  (choice.factory === undefined || facts.factories.includes(choice.factory));

/**
 * What the filter reads of `proposal`: its phase, whether it widens access, who proposed it (the agent, else the user, `owner` where the
 * record names none), and the names of the workflows, agents and factories it changes.
 * @param proposal The proposal as the list serves it.
 */
export function proposalFactsOf(proposal: ProposalListed) {
  const by = proposal.status.proposedBy;
  const named = (kind: 'Workflow' | 'Agent' | 'Factory') =>
    proposal.spec.objects.filter((o) => o.kind === kind).map((o) => o.metadata.name);
  return {
    phase: proposal.status.phase,
    widens: proposal.status.widens,
    proposer: by.agent ?? by.user ?? OWNER_USER,
    proposerIsAgent: by.agent !== undefined,
    workflows: named('Workflow'),
    agents: named('Agent'),
    factories: named('Factory'),
  } satisfies ListedFacts;
}

/** The status words the address may hold: a phase, or `widens`. */
const STATUS_CHOICES: readonly ProposalStatusChoice[] = [...PROPOSAL_PHASES, 'widens'];

/**
 * The choices an address holds, each kept where it reads: a status is a phase or `widens`, every other group a non-empty name. Anything
 * else is dropped, so a page opened plainly holds none.
 * @param search The page's search, as the router parsed it.
 */
export function proposalsSearch(search: Record<string, unknown>) {
  const name = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);
  const status = STATUS_CHOICES.find((one) => one === search.status);
  const { proposer: by, workflow: flow, agent: who, factory: kept } = search;
  const [proposer, workflow, agent, factory] = [by, flow, who, kept].map(name);
  return {
    ...(status === undefined ? {} : { status }),
    ...(proposer === undefined ? {} : { proposer }),
    ...(workflow === undefined ? {} : { workflow }),
    ...(agent === undefined ? {} : { agent }),
    ...(factory === undefined ? {} : { factory }),
  } satisfies ProposalFilterChoice;
}

/** The group each of the names a choice holds is listed in the rail under. */
const NAME_FACTS: Record<Exclude<ProposalFilterGroup, 'status'>, (facts: ListedFacts) => readonly string[]> = {
  proposer: (facts) => [facts.proposer],
  workflow: (facts) => facts.workflows,
  agent: (facts) => facts.agents,
  factory: (facts) => facts.factories,
};

/**
 * `choice` with each choice no proposal holds dropped: a link with a value a group does not have (an old or a mistyped one) shows the
 * whole group, never an empty list.
 * @param facts The facts of every proposal of the factory.
 * @param choice The choices the address holds.
 */
export function choiceHeld(facts: readonly ListedFacts[], choice: ProposalFilterChoice) {
  const held = { ...choice };
  if (choice.status !== undefined && !facts.some((f) => proposalShown(f, { status: choice.status }))) delete held.status;
  for (const group of ['proposer', 'workflow', 'agent', 'factory'] as const) {
    const value = choice[group];
    if (value !== undefined && !facts.some((f) => NAME_FACTS[group](f).includes(value))) delete held[group];
  }
  return held satisfies ProposalFilterChoice;
}

/** One choice of a group in the rail: its word, and how many proposals would show if it were picked. */
export type FilterCount = { readonly value: string; readonly count: number; readonly agent?: boolean };

/**
 * The rail's choices for each group and their counts. A choice is counted as faceted search counts: the proposals shown under the other
 * groups' choices and this one, so a group ignores its own choice. A group lists what the whole list holds: Status in the order of the
 * phases then `widens`, the others by how many proposals hold each, then by name.
 * @param facts The facts of every proposal of the factory.
 * @param choice The choices the address holds.
 */
export function filterCounts(facts: readonly ListedFacts[], choice: ProposalFilterChoice) {
  const counted = (group: ProposalFilterGroup, value: string) =>
    facts.filter((f) => proposalShown(f, { ...choice, [group]: value })).length;
  const status = STATUS_CHOICES.filter((one) => facts.some((f) => proposalShown(f, { status: one }))).map(
    (value) => ({ value, count: counted('status', value) }) satisfies FilterCount,
  );
  const named = (group: Exclude<ProposalFilterGroup, 'status'>) => {
    const whole = new Map<string, { total: number; agent: boolean }>();
    for (const f of facts)
      for (const value of new Set(NAME_FACTS[group](f)))
        whole.set(value, { total: (whole.get(value)?.total ?? 0) + 1, agent: group === 'proposer' && f.proposerIsAgent === true });
    return [...whole]
      .sort(([a, x], [b, y]) => y.total - x.total || (a < b ? -1 : a > b ? 1 : 0))
      .map(
        ([value, { agent }]) => ({ value, count: counted(group, value), ...(group === 'proposer' ? { agent } : {}) }) satisfies FilterCount,
      );
  };
  return {
    status,
    proposer: named('proposer'),
    workflow: named('workflow'),
    agent: named('agent'),
    factory: named('factory'),
  } satisfies Record<ProposalFilterGroup, readonly FilterCount[]>;
}

/** The proposals made on one local day, newest first, under the day's heading. */
export type ProposalDay<P> = { readonly key: string; readonly label: string; readonly proposals: readonly P[] };

/**
 * The proposals that do not wait on the person, grouped by the local day they were made, newest day first. A day's heading is
 * `TODAY · SUN 6 DEC` for today and `SAT 5 DEC` otherwise, with the year added when it is not this year's.
 * @param list The proposals as the list serves them.
 * @param now The instant that says which day is today.
 * @param timeZone An IANA time zone, or undefined for the browser's own.
 */
export function proposalDays<P extends Ordered>(list: readonly P[], now: Date, timeZone?: string) {
  const zone = zoneOf(timeZone);
  const today = format(now, 'yyyy-MM-dd', zone);
  const thisYear = format(now, 'yyyy', zone);
  const days: { key: string; label: string; proposals: P[] }[] = [];
  for (const proposal of proposalsInOrder(list)) {
    if (PROPOSAL_OFFERS[proposal.status.phase].approve) continue;
    const at = new Date(proposal.metadata.creationTimestamp);
    const key = format(at, 'yyyy-MM-dd', zone);
    const last = days.at(-1);
    if (last?.key === key) last.proposals.push(proposal);
    else {
      const year = format(at, 'yyyy', zone) === thisYear ? '' : ` ${format(at, 'yyyy', zone)}`;
      const words = `${format(at, 'EEE d MMM', zone)}${year}`.toUpperCase();
      days.push({ key, label: key === today ? `TODAY · ${words}` : words, proposals: [proposal] });
    }
  }
  return days satisfies readonly ProposalDay<P>[];
}
