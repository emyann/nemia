/**
 * A factory's proposal, as its page draws it and as her chat draws it under her words (`ChatProposal`): one part, read live, never a copy.
 * Its phase in the person's words (`PROPOSAL_WORDS`), a *Widens access* mark where the machinery says it widens, each object it changes
 * (resource, name, verb, and what it does to access) over the diff of its fields (`ProposalDiff`), its title and body,
 * who proposed it and who approved
 * it, the machinery's message as it comes, and Approve and Decline wherever the api takes them (`PROPOSAL_OFFERS`). The board sends no
 * session token, so a click is the person's: the answer is set as the proposal's own read, and the factory's list is read again; a
 * decline, which takes the proposal out of what waits, is said in the frame's snackbar.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  OWNER_USER,
  PROPOSAL_OFFERS,
  type AccessChange,
  type ChangeVerb,
  type Proposal,
  type ProposalChange,
  type ProposalOffers,
} from 'objects';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Instant } from '@/components/time/Instant';
import { Pending, CutPress } from '@/components/look';
import { approveProposal, declineProposal, proposalKey, proposalQuery, proposalsKey } from '@/lib/api/proposals';
import { readGone } from '@/lib/api/gone';
import { ink } from '@/lib/meaning';
import { widensHue } from '@/lib/proposals';
import { cn } from '@/lib/utils';
import { sayWritten } from '@/lib/written';
import { ProposalDiff } from './ProposalDiff';
import { ProposalTags } from './ProposalTags';
import { Reading, ReadingLines } from '@/components/look';
import { Button, Card, CardContent, Skeleton, Title } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/** What a change does to its object, in the person's words. */
const VERB_WORDS: Record<ChangeVerb, string> = { create: 'makes', update: 'changes', delete: 'removes' };

/** What a change does to access, in the person's words. */
const ACCESS_WORDS: Record<AccessChange, string> = {
  widens: 'widens access',
  narrows: 'narrows access',
  same: 'access unchanged',
};

/** Which judgement a click asked for. */
type Judgement = 'approve' | 'decline';

/** The proposal `name` of the factory `factory`, read live, with Approve and Decline where its phase takes them. */
export function ProposalCard({ factory, name }: { factory: string; name: string }) {
  const queryClient = useQueryClient();
  const { data: proposal, error } = useQuery(proposalQuery(factory, name));
  const judge = useMutation({
    mutationFn: (asked: Judgement) => (asked === 'approve' ? approveProposal(factory, name) : declineProposal(factory, name)),
    onSuccess: (now, asked) => {
      queryClient.setQueryData(proposalKey(factory, name), now);
      if (asked === 'decline') sayWritten('declined', name);
      void queryClient.invalidateQueries({ queryKey: proposalsKey(factory) });
    },
  });
  if (!proposal) {
    if (readGone(error))
      return (
        <p data-no-proposal={name} className="text-body-medium text-on-surface-variant">
          {factory} has no proposal named {name}: it was never made, or its factory is gone.
        </p>
      );
    if (error)
      return (
        <div data-proposal-reading={name}>
          <ReadTrouble what="the proposal" error={error} className="text-on-surface-variant" />
        </div>
      );
    return (
      <div data-proposal-reading={name}>
        <Reading label="Reading the proposal…" className="flex flex-col gap-3">
          <Skeleton className="w-1/2 text-title-medium" />
          <div className="flex gap-2">
            <Skeleton shape="rectangle" className="h-6 w-20" />
            <Skeleton shape="rectangle" className="h-6 w-16" />
          </div>
          <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} className="text-body-medium" />
          <div className="flex gap-2">
            <Skeleton shape="rectangle" className="h-10 w-28" />
            <Skeleton shape="rectangle" className="h-10 w-24" />
          </div>
        </Reading>
      </div>
    );
  }
  const ask = (asked: Judgement) => {
    judge.reset();
    judge.mutate(asked);
  };
  return (
    <ProposalView
      factory={factory}
      proposal={proposal}
      judging={judge.isPending ? judge.variables : undefined}
      refused={judge.error?.message ?? null}
      onJudge={ask}
    />
  );
}

/** One change of a proposal: its object, what it does to it and what it does to access, over the diff of its fields (`ProposalDiff`). */
function ChangeRow({ factory, change, proposal }: { factory: string; change: ProposalChange; proposal: Proposal }) {
  const phase = proposal.status.phase;
  return (
    <li data-proposal-change={`${change.resource}/${change.name}`} data-access={change.access} className="flex min-w-0 flex-col gap-2">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-body-medium">
        <span>{VERB_WORDS[change.verb]}</span>
        <code className="font-mono break-all">
          {change.resource}/{change.name}
        </code>
        <span className={cn('text-body-small', change.access === 'widens' ? ink[widensHue(phase)] : 'text-on-surface-variant')}>
          {ACCESS_WORDS[change.access]}
        </span>
      </p>
      <ProposalDiff factory={factory} proposal={proposal} change={change} />
    </li>
  );
}

/** Who proposed `proposal`, in words: the agent, of a run's step where one made it, else the user (`owner` where the record names none). */
const proposerOf = (proposal: Proposal) => {
  const by = proposal.status.proposedBy;
  const who = by.agent ?? by.user ?? OWNER_USER;
  return by.run ? `${who}, in ${by.step ? `${by.step} of ` : ''}${by.run}` : who;
};

/** Who approved `proposal`, in words, or null while none has. */
const approverOf = (proposal: Proposal) => {
  const by = proposal.status.approvedBy;
  if (!by) return null;
  if (by.by === 'person') return by.user ?? OWNER_USER;
  return `${by.agent ?? by.user ?? 'an agent'}, under ${by.rule ? `the rule ${by.rule}` : 'a rule you confirmed'}`;
};

/**
 * A proposal of the factory `factory` as it reads, each change over its diff, with the buttons its phase offers, `judging` the judgement
 * still out; a refusal of the last click in the api's words.
 */
function ProposalView({
  factory,
  proposal,
  judging,
  refused,
  onJudge,
}: {
  factory: string;
  proposal: Proposal;
  judging: Judgement | undefined;
  refused: string | null;
  onJudge: (asked: Judgement) => void;
}) {
  const { phase, widens, changes, message } = proposal.status;
  const offers = PROPOSAL_OFFERS[phase];
  const approver = approverOf(proposal);
  return (
    <Card variant="outlined" data-proposal={proposal.metadata.name} data-proposal-phase={phase} classNames={{ content: 'gap-3' }}>
      <CardContent
        headline={
          <Title size="medium" component="div" className="flex flex-wrap items-center gap-2">
            <span className="font-mono break-all">{proposal.metadata.name}</span>
            <ProposalTags phase={phase} widens={widens} size="medium" />
          </Title>
        }
        supportingText={
          <>
            Proposed by <span data-proposal-by>{proposerOf(proposal)}</span>, <Instant at={proposal.metadata.creationTimestamp} />
            {proposal.spec.applyAt === 'run-end' ? ' · applies when its run ends well' : ''}
            {approver !== null && (
              <>
                {' · approved by '}
                <span data-proposal-approver>{approver}</span>
              </>
            )}
          </>
        }
        classNames={{ header: 'mb-0' }}
      />
      <p data-proposal-title className="text-body-medium">
        {proposal.spec.title}
      </p>
      {proposal.spec.body && (
        <p data-proposal-body className="text-body-medium whitespace-pre-line">
          {proposal.spec.body}
        </p>
      )}
      <ul className="flex flex-col gap-4" aria-label="What it changes">
        {changes.map((change) => (
          <ChangeRow key={`${change.resource}/${change.name}`} factory={factory} change={change} proposal={proposal} />
        ))}
      </ul>
      {message && (
        <p data-proposal-message className="text-body-small break-words text-on-surface-variant">
          {message}
        </p>
      )}
      <Judge offers={offers} judging={judging} refused={refused} onJudge={onJudge} />
    </Card>
  );
}

/**
 * Approve and Decline as `offers` says, both off while a judgement is out (`judging`) and the one it is drawing the kit's small
 * ProgressIndicator, and a refusal of the last click in the api's words.
 */
function Judge({
  offers,
  judging,
  refused,
  onJudge,
}: {
  offers: ProposalOffers;
  judging: Judgement | undefined;
  refused: string | null;
  onJudge: (asked: Judgement) => void;
}) {
  const pending = judging !== undefined;
  return (
    <>
      {(offers.approve || offers.decline) && (
        <div className="flex flex-wrap gap-2">
          {offers.approve && (
            <CutPress data-proposal-approve isDisabled={pending} pending={judging === 'approve'} onPress={() => onJudge('approve')}>
              Approve
            </CutPress>
          )}
          {offers.decline && (
            <Button
              data-proposal-decline
              variant="outlined"
              icon={judging === 'decline' ? Pending : undefined}
              isDisabled={pending}
              onPress={() => onJudge('decline')}
            >
              Decline
            </Button>
          )}
        </div>
      )}
      {refused !== null && (
        <Alert variant="destructive" data-proposal-refused>
          <AlertTitle>Not judged</AlertTitle>
          <AlertDescription className="break-words">{refused}</AlertDescription>
        </Alert>
      )}
    </>
  );
}
