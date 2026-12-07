/**
 * A factory's proposal, as its page draws it and as her chat draws it under her words (`ChatProposal`): one part, read live, never a
 * copy, in the `form` it is given. The page (`page`) is the trail's, then one line of who proposed and who judged it, its title, its
 * body as Markdown and its objects as chips, then two columns of the part's own width: each object's diff (`ProposalDiff`), and a sticky
 * aside of the Status box, the contents of the changes, its revisions and its name. Under 960 px of its own width it stacks: who
 * proposed it, the text, the changes folded, the decision, each diff, and the facts. The chat (`chat`) is that stack at its narrowest in a
 * frame the Status box's hue edges: the title, each object folded, the decision, and a link to the whole diff. The Status box says only
 * what the record holds (`statusBoxOf`, `PROPOSAL_WORDS`, the machinery's message), with Approve and Decline wherever the api takes
 * them (`PROPOSAL_OFFERS`) and Propose undo once it applied. The board sends no session token, so a click is the person's: the answer
 * is set as the proposal's own read, and the factory's list is read again; a decline is said in the frame's snackbar, and an undo opens
 * the proposal it made.
 */
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Undo2 } from 'lucide-react';
import { OWNER_USER, PROPOSAL_OFFERS, countedAgainst, type Proposal, type ProposalOffers } from 'objects';
import { Instant } from '@/components/time/Instant';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CutFrame, CutPress, Glyph, ObjectChip, OutcomeTag, Pending, Reading, ReadingLines, TextLink, WidensMark } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Markdown } from '@/components/markdown/Markdown';
import { Body, Button, Label, Skeleton, Title } from '@/components/ui/ds';
import { approveProposal, declineProposal, proposalKey, proposalQuery, proposalsKey, undoProposal } from '@/lib/api/proposals';
import { readGone } from '@/lib/api/gone';
import { statusBoxOf } from '@/lib/proposalStatus';
import { useProposalFields, type ProposalFields } from '@/lib/useProposalFields';
import { PROPOSAL_WORDS } from '@/lib/words';
import { sayWritten } from '@/lib/written';
import { ChangesContents, ChangesFolded } from './ProposalChanges';
import { ProposalDiff } from './ProposalDiff';

/** Which judgement a click asked for. */
type Judgement = 'approve' | 'decline' | 'undo';

/** The form the part is drawn in: the proposal's page, or her chat's narrow card. */
type ProposalForm = 'page' | 'chat';

/**
 * The proposal `name` of the factory `factory`, read live, in `form`, with Approve, Decline and Propose undo where its phase takes them.
 * @param props.factory The factory's name.
 * @param props.name The proposal's name.
 * @param props.form The page's form by default, or the chat's.
 */
export function ProposalCard({ factory, name, form = 'page' }: { factory: string; name: string; form?: ProposalForm }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: proposal, error } = useQuery(proposalQuery(factory, name));
  const judge = useMutation({
    mutationFn: (asked: Judgement) =>
      asked === 'approve'
        ? approveProposal(factory, name)
        : asked === 'decline'
          ? declineProposal(factory, name)
          : undoProposal(factory, name),
    onSuccess: (now, asked) => {
      queryClient.setQueryData(proposalKey(factory, now.metadata.name), now);
      if (asked === 'decline') sayWritten('declined', name);
      void queryClient.invalidateQueries({ queryKey: proposalsKey(factory) });
      if (asked === 'undo') void navigate({ to: '/factories/$factory/proposals/$name', params: { factory, name: now.metadata.name } });
    },
  });
  if (!proposal) {
    if (readGone(error))
      return (
        <Body size="medium" colorRole="on-surface-variant" component="p" data-no-proposal={name}>
          {factory} has no proposal named {name}: it was never made, or its factory is gone.
        </Body>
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
          <Title size="medium" component="div">
            <Skeleton className="w-1/2" />
          </Title>
          <div className="flex gap-2">
            <Skeleton shape="rectangle" className="h-6 w-20" />
            <Skeleton shape="rectangle" className="h-6 w-16" />
          </div>
          <Body size="medium" component="div">
            <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} />
          </Body>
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
      form={form}
      judging={judge.isPending ? judge.variables : undefined}
      refused={judge.error?.message ?? null}
      onJudge={ask}
    />
  );
}

/** Who did something, and when: a label, a name and a date in three columns that every row of the block shares, a step under its agent. */
type Actor = { label: string; who: string; at: string; step?: { run: string; name: string } };

/** The agent, user or owner that proposed `proposal`, with the step of the run that it was, where a run's. */
const proposerOf = (proposal: Proposal) => {
  const by = proposal.status.proposedBy;
  const step = by.run && by.step ? { run: by.run, name: by.step } : undefined;
  return { label: 'Proposed', who: by.agent ?? by.user ?? OWNER_USER, at: proposal.metadata.creationTimestamp, step };
};

/** Who approved or declined `proposal`, when it has been judged. */
const judgeOf = (proposal: Proposal) => {
  const { approvedBy, declinedBy } = proposal.status;
  if (declinedBy) return { label: 'Declined', who: declinedBy.agent ?? declinedBy.user ?? OWNER_USER, at: declinedBy.at };
  if (!approvedBy) return null;
  const who = approvedBy.by === 'person' ? (approvedBy.user ?? OWNER_USER) : (approvedBy.agent ?? approvedBy.user ?? 'an agent');
  return { label: 'Approved', who, at: approvedBy.at };
};

/**
 * Who proposed and who approved or declined, in one block of three columns: the labels share one left edge, the names another and the
 * dates a third, and an agent's step
 * stands on a line of its own under the agent, a link to the step of its run.
 * @param props.factory The factory's name, for the step's link.
 * @param props.proposal The proposal.
 */
function Who({ factory, proposal }: { factory: string; proposal: Proposal }) {
  const rows: Actor[] = [proposerOf(proposal), judgeOf(proposal)].filter((row) => row !== null);
  return (
    <dl className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-4 gap-y-1">
      {rows.map((row) => (
        <div key={row.label} className="col-span-full grid grid-cols-subgrid items-baseline">
          <Label size="small" component="dt" className="text-on-surface-variant uppercase">
            {row.label}
          </Label>
          <Body size="small" component="dd" className="m-0 flex min-w-0 flex-col">
            <span
              data-proposal-by={row.label === 'Proposed' ? '' : undefined}
              data-proposal-approver={row.label === 'Approved' ? '' : undefined}
              data-proposal-decliner={row.label === 'Declined' ? '' : undefined}
              className="font-mono break-all"
            >
              {row.who}
            </span>
            {row.step && (
              <span className="flex items-center gap-1 text-on-surface-variant">
                <Glyph name="step" size={12} />
                <TextLink
                  to="/factories/$factory/runs/$runId/steps/$step"
                  params={{ factory, runId: row.step.run, step: row.step.name }}
                  className="underline underline-offset-2"
                >
                  {row.step.name}
                </TextLink>
              </span>
            )}
          </Body>
          <Body size="small" component="dd" className="m-0 self-start">
            <Instant at={row.at} className="text-on-surface-variant" />
          </Body>
        </div>
      ))}
    </dl>
  );
}

/**
 * The Status box: what happened, in the machinery's words, and what the person may do. Waiting and failed are edged in their hue; the run
 * that proposes it is linked where it applies when that run ends well.
 */
function StatusBox({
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
  const { phase, message, changes, proposedBy } = proposal.status;
  const box = statusBoxOf({ phase, applyAt: proposal.spec.applyAt ?? 'approval' });
  const offers = PROPOSAL_OFFERS[phase];
  return (
    <CutFrame hue={box.hue} size={24}>
      <div data-proposal-status={box.head} className="flex flex-col gap-3 p-4">
        <Label
          size="medium"
          component="h2"
          className={box.hue === 'none' ? 'text-on-surface-variant uppercase' : 'uppercase'}
          data-meaning={box.hue === 'none' ? undefined : box.hue}
        >
          {box.head}
        </Label>
        <Body size="medium" component="p">
          {PROPOSAL_WORDS[phase].title}
        </Body>
        {message && (
          <Body
            size="small"
            component="p"
            data-proposal-message
            className={box.head === 'failed' ? 'break-words text-failure' : 'break-words text-on-surface-variant'}
          >
            {message}
          </Body>
        )}
        {box.runEnd && proposedBy.run && (
          <Body size="small" component="p" data-proposal-run-end className="text-on-surface-variant">
            When its run ends well:{' '}
            <TextLink
              to="/factories/$factory/runs/$runId"
              params={{ factory, runId: proposedBy.run }}
              className="underline underline-offset-2"
            >
              {proposedBy.run}
            </TextLink>
          </Body>
        )}
        <Judge offers={offers} count={changes.length} judging={judging} refused={refused} onJudge={onJudge} />
      </div>
    </CutFrame>
  );
}

/**
 * Approve (filled) and Decline as `offers` says, and Propose undo, which proposes `count` objects back; each off while a judgement is
 * out (`judging`), the one pressed drawing the kit's small ProgressIndicator; and a refusal of the last click in the api's words.
 */
function Judge({
  offers,
  count,
  judging,
  refused,
  onJudge,
  trailing,
}: {
  trailing?: ReactNode;
  offers: ProposalOffers;
  count: number;
  judging: Judgement | undefined;
  refused: string | null;
  onJudge: (asked: Judgement) => void;
}) {
  const pending = judging !== undefined;
  return (
    <>
      {(offers.approve || offers.decline || offers.undo || trailing) && (
        <div className="flex flex-wrap items-center gap-2">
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
          {offers.undo && (
            <Button
              data-proposal-undo
              variant="outlined"
              icon={judging === 'undo' ? Pending : Undo2}
              isDisabled={pending}
              onPress={() => onJudge('undo')}
            >
              Propose undo
            </Button>
          )}
          {trailing && <span className="ml-auto">{trailing}</span>}
        </div>
      )}
      {offers.undo && (
        <Body size="small" colorRole="on-surface-variant" component="p">
          Proposes {count} {count === 1 ? 'object' : 'objects'} back as they stood.
        </Body>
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

/** The revisions it made and its name, as a list of facts. */
function Facts({ proposal }: { proposal: Proposal }) {
  const revisions = proposal.status.revisions ?? [];
  return (
    <dl data-proposal-facts className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
      <Label size="small" component="dt" className="text-on-surface-variant uppercase">
        Revisions
      </Label>
      <Body size="small" component="dd" className="m-0 font-mono break-all">
        {revisions.length > 0 ? revisions.join(', ') : 'none'}
      </Body>
      <Label size="small" component="dt" className="text-on-surface-variant uppercase">
        Name
      </Label>
      <Body size="small" component="dd" className="m-0 font-mono break-all">
        {proposal.metadata.name}
      </Body>
    </dl>
  );
}

/** The chips of the objects the proposal changes, with counts where the list carries them for its phase (`countedAgainst`). */
function Chips({ proposal, entries }: { proposal: Proposal; entries: readonly ProposalFields[] }) {
  const { phase, before } = proposal.status;
  const counted = countedAgainst({ phase, beforeKept: before !== undefined }) !== 'none';
  return (
    <div data-proposal-chips className="flex flex-wrap gap-2">
      {entries.map(({ change, object, lines, read }) =>
        object ? (
          <span
            key={`${change.resource}/${change.name}`}
            data-proposal-change={`${change.resource}/${change.name}`}
            data-access={change.access}
          >
            <ObjectChip
              kind={object.kind}
              name={change.name}
              phase={phase}
              verb={change.verb}
              access={change.access}
              counts={counted && read === 'ready' ? lines : undefined}
            />
          </span>
        ) : null,
      )}
    </div>
  );
}

/** A section's heading: its word, small and quiet. */
const sectionHead = (word: string) => (
  <Label size="medium" component="h2" className="text-on-surface-variant uppercase">
    {word}
  </Label>
);

type ViewProps = {
  factory: string;
  proposal: Proposal;
  judging: Judgement | undefined;
  refused: string | null;
  onJudge: (asked: Judgement) => void;
};

/** The chat's form: its Status box's hue edges a frame holding the title, the folds, the decision and a link to the page. */
function ProposalChat({ factory, proposal, judging, refused, onJudge, entries }: ViewProps & { entries: readonly ProposalFields[] }) {
  const { phase } = proposal.status;
  const box = statusBoxOf({ phase, applyAt: proposal.spec.applyAt ?? 'approval' });
  return (
    <div
      className="@container/proposal min-w-0"
      data-proposal={proposal.metadata.name}
      data-proposal-phase={phase}
      data-proposal-form="chat"
    >
      <CutFrame hue={box.hue} size={24}>
        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <OutcomeTag phase={phase} />
            {proposal.status.widens && <WidensMark phase={phase} data-proposal-widens="" />}
            <Body size="small" colorRole="on-surface-variant" component="span" className="ml-auto">
              by {proposerOf(proposal).who}
            </Body>
          </div>
          <Body size="medium" component="p" data-proposal-title className="line-clamp-3">
            {proposal.spec.title}
          </Body>
          <ChangesFolded proposal={proposal} entries={entries} form="chat" />
          <Judge
            offers={PROPOSAL_OFFERS[phase]}
            count={proposal.status.changes.length}
            judging={judging}
            refused={refused}
            onJudge={onJudge}
          />
          <TextLink
            to="/factories/$factory/proposals/$name"
            params={{ factory, name: proposal.metadata.name }}
            data-proposal-whole
            className="underline underline-offset-2"
          >
            Read the whole diff
          </TextLink>
        </div>
      </CutFrame>
    </div>
  );
}

/** The page's head and text: its outcome and who judged it, then its title and its body as Markdown. */
function ProposalText({ factory, proposal }: { factory: string; proposal: Proposal }) {
  const { phase, widens } = proposal.status;
  return (
    <>
      <header data-proposal-section="head" className="order-1 col-span-full flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <OutcomeTag phase={phase} />
          {widens && <WidensMark phase={phase} data-proposal-widens="" />}
        </div>
        <Who factory={factory} proposal={proposal} />
      </header>
      <section data-proposal-section="text" className="order-2 col-span-full flex min-w-0 flex-col gap-3">
        <Title size="large" component="h1" data-proposal-title>
          {proposal.spec.title}
        </Title>
        {proposal.spec.body && (
          <div data-proposal-body>
            <Markdown>{proposal.spec.body}</Markdown>
          </div>
        )}
      </section>
    </>
  );
}

/**
 * A proposal as `form` draws it: the chat's card, or the page, whose `data-proposal-section` blocks (head, text, changes, decision,
 * diffs, facts) stack in the order the narrow page lists them, and stand in two columns of a grid of the part's own width,
 * `@container/proposal`, from 960 px.
 */
function ProposalView({ form, ...props }: ViewProps & { form: ProposalForm }) {
  const { factory, proposal } = props;
  const entries = useProposalFields(factory, proposal);
  if (form === 'chat') return <ProposalChat {...props} entries={entries} />;
  const { phase } = proposal.status;
  return (
    <div
      data-proposal={proposal.metadata.name}
      data-proposal-phase={phase}
      data-proposal-form="page"
      className="@container/proposal min-w-0"
    >
      <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-6 @min-[960px]/proposal:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <ProposalText factory={factory} proposal={proposal} />
        <section data-proposal-section="changes" className="order-3 col-span-full flex min-w-0 flex-col gap-3">
          {sectionHead('Changes')}
          <Chips proposal={proposal} entries={entries} />
          <div className="@min-[960px]/proposal:hidden">
            <ChangesFolded proposal={proposal} entries={entries} form="page" />
          </div>
        </section>
        <div
          data-proposal-section="diffs"
          className="order-5 flex min-w-0 flex-col gap-4 @min-[960px]/proposal:col-start-1 @min-[960px]/proposal:row-start-4"
        >
          {entries.map((entry) => (
            <ProposalDiff key={`${entry.change.resource}/${entry.change.name}`} proposal={proposal} entry={entry} />
          ))}
        </div>
        <aside className="contents @min-[960px]/proposal:sticky @min-[960px]/proposal:top-4 @min-[960px]/proposal:col-start-2 @min-[960px]/proposal:row-start-4 @min-[960px]/proposal:flex @min-[960px]/proposal:flex-col @min-[960px]/proposal:gap-6 @min-[960px]/proposal:self-start">
          <div data-proposal-section="decision" className="order-4">
            <StatusBox {...props} />
          </div>
          <div className="order-5 hidden flex-col gap-2 @min-[960px]/proposal:flex">
            {sectionHead('Changes')}
            <ChangesContents proposal={proposal} entries={entries} />
          </div>
          <div data-proposal-section="facts" className="order-6">
            <Facts proposal={proposal} />
          </div>
        </aside>
      </div>
    </div>
  );
}
