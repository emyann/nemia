/**
 * A factory's proposal, as its page draws it and as her chat draws it under her words (`ChatProposal`): one part, read live, never a
 * copy, in the `form` it is given. The page (`page`) is the trail's, then one line of who proposed and who judged it, its title, its body
 * as Markdown and its objects as chips, then two columns of the part's own width: the views it changes, drawn (`ProposalViews`), over
 * each object's diff (`ProposalDiff`), and a sticky aside of the Status box, the contents of the changes, its revisions and its name.
 * Under 960 px of its own width it stacks: who proposed it, the text, the changes folded, the decision, each diff, and the facts. The
 * chat (`chat`) is that stack at its narrowest in a frame the Status box's hue edges: the title, each object folded, the views it
 * changes, the decision, and a link to the whole diff. The Status box says only what the record holds (`statusBoxOf`, `PROPOSAL_WORDS`,
 * and `proposalSaid`: the words of who declined it, else the machinery's message), with Approve and Decline wherever the api takes them
 * (`PROPOSAL_OFFERS`), either the person's own decision unless they say beside them whose it is (`WhoseDecision`), Decline growing into a
 * form that asks why (`DeclineProposal`), and Propose undo once it applied. The board sends
 * no session token, so a click is the person's: the answer is set as the proposal's own read, and the factory's list is read again; a
 * decline folds the form, is said in the frame's snackbar and gives the focus to the part's heading, and an undo opens the proposal it
 * made.
 */
import { widensHue } from '@/lib/proposals';
import { useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Undo2 } from 'lucide-react';
import { OWNER_USER, PROPOSAL_OFFERS, countedAgainst, type Decided, type Proposal, type ProposalOffers } from 'objects';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  CutFrame,
  CutPress,
  OutcomeTag,
  TextLink,
  PendingButton,
  ReadTrouble,
  useWhose,
  WhoseDecision,
  type WhoseHeld,
} from '@/components/look';
import { Decision, Glyph, Moving, MovingGroup, ObjectChip, Reading, ReadingLines, WidensMark, Instant } from 'ui/parts';
import { Markdown } from 'ui/parts';
import { Body, focusRing, Label, Skeleton, Title } from 'ui/ds';
import { approveProposal, declineProposal, proposalKey, proposalQuery, proposalsKey, undoProposal } from '@/lib/api/proposals';
import { readGone } from '@/lib/api/gone';
import { messageToneOf, proposalSaid, statusBoxOf } from '@/lib/proposalStatus';
import { useProposalFields, type ProposalFields } from '@/lib/useProposalFields';
import { PROPOSAL_WORDS } from '@/lib/words';
import { cn } from '@/lib/utils';
import { sayWritten } from '@/lib/written';
import { ChangesContents, ChangesFolded } from './ProposalChanges';
import { DeclineProposal } from './DeclineProposal';
import { ProposalDiff } from './ProposalDiff';
import { ProposalViews } from './ProposalViews';

/** Which judgement a click asked for. */
type Judgement = 'approve' | 'decline' | 'undo';

/** A judgement as it is sent: an undo answers nothing, so it alone says nothing of whose decision it is. */
type Judged = { asked: 'undo' } | { asked: Exclude<Judgement, 'undo'>; message?: string | undefined; decided: Decided };

/**
 * The person's judgement as the part draws it: the one out, the last refusal, whose decision it is, whether Decline's form is open, and how
 * each is asked.
 */
type Judging = {
  out: Judgement | undefined;
  refused: { of: Judgement; error: Error } | null;
  whose: WhoseHeld;
  isDeclining: boolean;
  onDeclining: (open: boolean) => void;
  onJudge: (asked: Judgement, message?: string) => void;
};

/**
 * The judgement of the proposal `name` of `factory`. Its answer is the proposal's own read; the form's close is drawn first
 * (`flushSync`), since the kit holds the focus inside it while it is open, and a decline then gives the focus to `head`: its press goes.
 */
function useJudging(factory: string, name: string, head: RefObject<HTMLElement | null>) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isDeclining, setDeclining] = useState(false);
  const whose = useWhose();
  const judge = useMutation({
    mutationFn: (judged: Judged) => {
      if (judged.asked === 'undo') return undoProposal(factory, name);
      return judged.asked === 'approve'
        ? approveProposal(factory, name, judged.decided)
        : declineProposal(factory, name, judged.decided, judged.message);
    },
    onSuccess: (now, { asked }) => {
      flushSync(() => setDeclining(false));
      whose.onTyped(null);
      queryClient.setQueryData(proposalKey(factory, now.metadata.name), now);
      if (asked === 'decline') {
        sayWritten('declined', name);
        head.current?.focus({ preventScroll: true });
      }
      void queryClient.invalidateQueries({ queryKey: proposalsKey(factory) });
      if (asked === 'undo') void navigate({ to: '/factories/$factory/proposals/$name', params: { factory, name: now.metadata.name } });
    },
  });
  return {
    out: judge.isPending ? judge.variables.asked : undefined,
    refused: judge.error ? { of: judge.variables.asked, error: judge.error } : null,
    whose,
    isDeclining,
    onDeclining: (open) => {
      if (open) judge.reset();
      setDeclining(open);
    },
    onJudge: (asked, message) => {
      judge.reset();
      if (asked === 'undo') judge.mutate({ asked });
      else if (whose.decided) judge.mutate({ asked, message, decided: whose.decided });
    },
  } satisfies Judging;
}

/** The form the part is drawn in: the proposal's page, or her chat's narrow card. */
type ProposalForm = 'page' | 'chat';

/**
 * The proposal `name` of the factory `factory`, read live, in `form`, with Approve, Decline and Propose undo where its phase takes them.
 * @param props.factory The factory's name.
 * @param props.name The proposal's name.
 * @param props.form The page's form by default, or the chat's.
 */
export function ProposalCard({ factory, name, form = 'page' }: { factory: string; name: string; form?: ProposalForm }) {
  const head = useRef<HTMLElement>(null);
  const { data: proposal, error } = useQuery(proposalQuery(factory, name));
  const judging = useJudging(factory, name, head);
  if (!proposal) {
    if (readGone(error))
      return (
        <Body size="medium" colorRole="on-surface-variant" component="p" data-no-proposal={name}>
          No proposal named {name} in {factory}.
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
  return <ProposalView factory={factory} proposal={proposal} form={form} judging={judging} head={head} />;
}

/**
 * Who did something, and when: a label, a name and a date in three columns that every row of the block shares, an agent's step or whose
 * decision an answer was under the name.
 */
type Actor = {
  label: string;
  who: string;
  at: string;
  step?: { run: string; name: string };
  /** Of an answer, whose decision it was, as who gave it said. */
  answer?: { decided: Decided | undefined };
};

/** The agent, user or owner that proposed `proposal`, with the step of the run that it was, where a run's. */
const proposerOf = (proposal: Proposal) => {
  const by = proposal.status.proposedBy;
  const step = by.run && by.step ? { run: by.run, name: by.step } : undefined;
  return { label: 'Proposed', who: by.agent ?? by.user ?? OWNER_USER, at: proposal.metadata.creationTimestamp, step };
};

/** Who approved or declined `proposal`, and whose decision they said it was, when it has been judged. */
const judgeOf = (proposal: Proposal) => {
  const { approvedBy, declinedBy } = proposal.status;
  if (declinedBy)
    return {
      label: 'Declined',
      who: declinedBy.agent ?? declinedBy.user ?? OWNER_USER,
      at: declinedBy.at,
      answer: { decided: declinedBy.decided },
    };
  if (!approvedBy) return null;
  const who = approvedBy.by === 'person' ? (approvedBy.user ?? OWNER_USER) : (approvedBy.agent ?? approvedBy.user ?? 'an agent');
  return { label: 'Approved', who, at: approvedBy.at, answer: { decided: approvedBy.decided } };
};

/**
 * Who proposed and who approved or declined, in one block of three columns: the labels share one left edge, the names another and the
 * dates a third, and an agent's step
 * stands on a line of its own under the agent, a link to the step of its run, as whose decision an answer was does under who gave it.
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
            {row.answer && <Decision decided={row.answer.decided} />}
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
 * The Status box: what happened, in the machinery's words or those of who declined it, and what the person may do. Waiting and
 * failed are edged in their hue; the run that proposes it is linked where it applies when that run ends well.
 */
function StatusBox({ factory, proposal, judging, head }: ViewProps) {
  const { phase, changes, proposedBy } = proposal.status;
  const said = proposalSaid(proposal.status);
  const box = statusBoxOf({ phase, applyAt: proposal.spec.applyAt ?? 'approval' });
  const offers = PROPOSAL_OFFERS[phase];
  const tone = messageToneOf(phase);
  return (
    <CutFrame hue={box.hue} size={24}>
      <div data-proposal-status={box.head} className="flex flex-col gap-3 p-4">
        <Label
          size="medium"
          component="h2"
          ref={head}
          tabIndex={-1}
          className={focusRing({ className: box.hue === 'none' ? 'w-fit text-on-surface-variant uppercase' : 'w-fit uppercase' })}
          data-meaning={box.hue === 'none' ? undefined : box.hue}
        >
          {box.head}
        </Label>
        <Body size="medium" component="p">
          {PROPOSAL_WORDS[phase].title}
        </Body>
        {said && tone !== 'none' && (
          <Body
            size="small"
            component="p"
            data-proposal-message
            className={cn('max-w-full whitespace-pre-line wrap-anywhere', tone === 'failure' ? 'text-failure' : 'text-on-surface-variant')}
          >
            {said}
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
        <Judge offers={offers} count={changes.length} judging={judging} />
      </div>
    </CutFrame>
  );
}

/**
 * Approve (filled) and Decline as `offers` says, and Propose undo, which proposes `count` objects back; each off while a judgement is
 * out, the one pressed drawing its wait, and both waiting while whose decision it is has no name; and a refusal of the last click in the
 * api's words, a decline's in its own form. A press the phase takes no more fades where it stands, so Decline's form folds back into it.
 */
function Judge({ offers, count, judging }: { offers: ProposalOffers; count: number; judging: Judging }) {
  const { out, refused, whose, isDeclining, onDeclining, onJudge } = judging;
  const pending = out !== undefined;
  const unnamed = whose.decided === null;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        <MovingGroup>
          {offers.approve && (
            <Moving key="approve" as="span" moved="card" className="inline-flex">
              <CutPress
                data-proposal-approve
                isDisabled={pending || unnamed}
                pending={out === 'approve'}
                onPress={() => onJudge('approve')}
              >
                Approve
              </CutPress>
            </Moving>
          )}
          {offers.decline && (
            <Moving key="decline" as="span" moved="card" className="inline-flex">
              <DeclineProposal
                isOpen={isDeclining}
                onOpenChange={onDeclining}
                declining={out === 'decline'}
                isDisabled={unnamed || (pending && out !== 'decline')}
                refused={refused?.of === 'decline' ? refused.error : null}
                onDecline={(message) => onJudge('decline', message)}
              />
            </Moving>
          )}
          {offers.undo && (
            <Moving key="undo" as="span" moved="card" className="inline-flex">
              <PendingButton
                pending={out === 'undo'}
                data-proposal-undo
                variant="outlined"
                icon={Undo2}
                isDisabled={pending}
                onPress={() => onJudge('undo')}
              >
                Propose undo
              </PendingButton>
            </Moving>
          )}
        </MovingGroup>
        <WhoseDecision whose={whose} isOffered={offers.approve || offers.decline} isDisabled={pending} />
      </div>
      {offers.undo && (
        <Body size="small" colorRole="on-surface-variant" component="p">
          Proposes {count} {count === 1 ? 'object' : 'objects'} back as they stood.
        </Body>
      )}
      {refused !== null && refused.of !== 'decline' && (
        <Alert variant="destructive" data-proposal-refused>
          <AlertTitle>Not judged</AlertTitle>
          <AlertDescription className="break-words">{refused.error.message}</AlertDescription>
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
              hue={widensHue(phase)}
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
  judging: Judging;
  /** What takes the focus once a decline is answered: the Status box's heading, the title in the chat. */
  head: RefObject<HTMLElement | null>;
};

/** The chat's form: its Status box's hue edges a frame holding the title, the folds, the decision and a link to the page. */
function ProposalChat({ factory, proposal, judging, head, entries }: ViewProps & { entries: readonly ProposalFields[] }) {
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
            {proposal.status.widens && <WidensMark hue={widensHue(phase)} data-proposal-widens="" />}
            <Body size="small" colorRole="on-surface-variant" component="span" className="ml-auto">
              by {proposerOf(proposal).who}
            </Body>
          </div>
          <Body
            ref={head}
            tabIndex={-1}
            size="medium"
            component="p"
            data-proposal-title
            className={focusRing({ className: 'line-clamp-3' })}
          >
            {proposal.spec.title}
          </Body>
          <ChangesFolded proposal={proposal} entries={entries} form="chat" />
          <ProposalViews factory={factory} proposal={proposal} entries={entries} />
          <Judge offers={PROPOSAL_OFFERS[phase]} count={proposal.status.changes.length} judging={judging} />
          <TextLink
            to="/factories/$factory/proposals/$name"
            params={{ factory, name: proposal.metadata.name }}
            data-proposal-whole
            className="underline underline-offset-2"
          >
            Full diff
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
          {widens && <WidensMark hue={widensHue(phase)} data-proposal-widens="" />}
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
          <ProposalViews factory={factory} proposal={proposal} entries={entries} />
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
