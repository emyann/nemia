import { useId, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Decided } from 'objects';
import { decisionQuery, type Decidable, type DecideCommand, type Group, type Touched } from '../../lib/api/decision.ts';
import type { RunDetail } from '../../lib/runView';
import { askedSaid, type Answer } from '../../lib/asks';
import { barOf, decidableRun, decisionStamp, isDecidable, mostLines } from '../../lib/decide';
import { inFlight } from '../../lib/factory';
import { readShown } from '../../lib/readShown';
import { type AnswerMode, useAsk } from './Ask';
import { CommandLine } from '../command/CommandLine';
import { HEADING, pathRow, readRows, TrialMerges } from '../step/StepFacts';
import { AskPress } from './AskPress';
import { AskedRow, Asks, ModeChoice, QuestionsForm } from './QuestionsForm';
import { RaiseRow } from './Raise';
import { StepFixes } from './StepFixes';
import { useWhose, WhoseDecision } from './WhoseDecision';
import { container } from 'ui/facts/meaning';
import { OFFERS } from '../../lib/words';
import { Body, TextField } from 'ui/ds';
import { DiffBar, DiffCount, FileName, Reading, ReadingLines, Refusal } from 'ui/parts';
import { Rereading, Facts, ReadTrouble } from '@/components/look';

/**
 * What the command line's decide shows a person of the run `run`, under the run's asks (`AsksOfYou`): read once for the run's state
 * (`decisionQuery`), only while the run has something to decide, and drawn by where that read stands (`readShown`): nothing to decide is
 * said once the api has said so of the run as it is now, and a decision of its state before stays, marked, while it is read again. An api
 * that refuses says why, here. The answers themselves are each in its step's part (`PartAsks`), never here.
 */
export function Decide({ run }: { run: RunDetail }) {
  const asked = decidableRun(run);
  const { data, error, isPlaceholderData } = useQuery({ ...decisionQuery(run.id, decisionStamp(run)), enabled: asked });
  const decision = isDecidable(data) ? data : null;
  const answer = data ? { content: decision !== null, current: !isPlaceholderData } : null;
  const shown = readShown({ asked, failed: error !== null, answer });
  if (shown === 'nothing') return <Body size="medium">Nothing to decide on it now.</Body>;
  if (shown === 'trouble')
    return (
      <ReadTrouble
        what="what there is to decide"
        error={error}
        then={
          <>
            <code>{run.decide}</code> reads it from the command line.
          </>
        }
      />
    );
  if (decision === null)
    return (
      <Reading label="Reading decision…">
        <Body size="medium" component="div">
          <ReadingLines widths={['w-3/4', 'w-1/2', 'w-2/3']} className="gap-2" />
        </Body>
      </Reading>
    );
  return (
    <Rereading rereading={shown === 'rereading'} label="Reading decision…">
      <DecideFrame>
        <DecisionParts runId={run.id} decision={decision} run={run} />
      </DecideFrame>
    </Rereading>
  );
}

/** The Decide section's frame: its heading, and what the board does from it and what it leaves to you. */
function DecideFrame({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Decide" id="decide" className="scroll-mt-4 space-y-5 border border-outline-variant p-4">
      <div className="space-y-1">
        <h2 className="font-semibold" title="Copy a command to run it yourself.">
          Decide
        </h2>
      </div>
      {children}
    </section>
  );
}

/**
 * What there is to decide, in the CLI `decide`'s order: the OVER BUDGET line where a step is held on its budget, what each branch touched,
 * what the run consumed and cost, and the commands — copyable, and none of them run
 * from here: what the board presses is an answer's (`Offers`). `offers` go first. The OVER BUDGET
 * line says why each step past its budget is held, as the CLI's `decide` prints it first: its own amounts, or the step its loop's round
 * would file. A folder run has no branch and nothing to merge, so nothing is said of one: where its work is instead, as the CLI's `decide`
 * says.
 */
export const DecideSection = ({ offers = null, ...parts }: DecisionProps & { offers?: ReactNode }) => (
  <DecideFrame>
    {offers}
    <DecisionParts {...parts} />
  </DecideFrame>
);

/**
 * The line saying the run's brief names a skill none of its sessions loaded, in the package's words.
 */
export function UnloadedSkills({ said }: { said: string }) {
  return (
    <Body size="small" data-unloaded-skills>
      {said}
    </Body>
  );
}

/** What `DecisionParts` reads: the run's id, its decision, and where it worked and whether it is in flight, if known. */
type DecisionProps = {
  runId: string;
  decision: Decidable;
  run?: (Pick<RunDetail, 'place' | 'work'> & Parameters<typeof inFlight>[0]) | null;
};

/** What there is to decide, after the answers, as `DecideSection` lists it; a fragment, so its parts sit in the frame's own spacing. */
function DecisionParts({ runId, decision, run = null }: DecisionProps) {
  const { touched, total, cost, overBudget, commands } = decision;
  const inFolders = run?.place === 'folder';
  return (
    <>
      {overBudget && (
        <Body size="small" data-over-budget className={`px-3 py-2 font-mono break-words ${container.yours}`}>
          {overBudget}
        </Body>
      )}

      <div className="space-y-4">
        {inFolders ? (
          <div data-in-folders className="space-y-1">
            <Body size="medium">Worked in its own folders only.</Body>
            <Facts rows={[['work', pathRow(run.work)]]} />
          </div>
        ) : touched.length ? (
          touched.map((t) => <TouchedBranch key={t.branch} touched={t} />)
        ) : (
          <Body size="medium">No branch to read: no step worked on one.</Body>
        )}
      </div>

      {decision.collisions && <TrialMerges runId={runId} collisions={decision.collisions} />}

      <section aria-label="Used" className="space-y-1">
        <Body size="small" component="h3" className={HEADING}>
          Used
        </Body>
        <Facts rows={[['used', total.used], ['cost', total.cost], ...readRows(total), ['every try', cost]]} />
      </section>

      {decision.unloaded && <UnloadedSkills said={decision.unloaded.said} />}

      <Commands commands={commands} moving={run === null || inFlight(run)} />
    </>
  );
}

/**
 * What the board can answer for each step waiting on you (`offersOf`), a row a step (`AnswerRow`). Each is made by the api through the
 * package's own verb, which writes the ask and nothing else; the next tick files what follows.
 */
export function Offers({ runId, offers }: { runId: string; offers: readonly Answer[] }) {
  return (
    <section aria-label="Answer" className="space-y-2">
      <Body size="small" component="h3" className={HEADING}>
        Answer
      </Body>
      <ul className="space-y-3">
        {offers.map((offer) => (
          <AnswerRow key={offer.step} runId={runId} offer={offer} />
        ))}
      </ul>
    </section>
  );
}

/**
 * One step's part of the Answer section, for the offer `offer`: the api's fixes of what stops the step, to press (`StepFixes`), then,
 * where the step asks, its answer (`AskRow`): past the step's budget, with its amount (`RaiseRow`); questions as data answered by choosing
 * (`QuestionsForm`); any other in words (`OfferRow`). Drawn wherever a step's answer is: the Decide section, and a step a message links to
 * (`components/nemia/chat/ChatBrought.tsx`). A `<li>`, so its parent is a list.
 */
export function AnswerRow({ runId, offer }: { runId: string; offer: Answer }) {
  const fixes = offer.blocking && <StepFixes runId={runId} step={offer.step} blocking={offer.blocking} />;
  if (offer.case === 'fix') return fixes;
  return (
    <>
      {fixes}
      <AskRow runId={runId} offer={offer} />
    </>
  );
}

/** The answer to a step that asks: with its amount past its budget, by choosing where it asks questions as data, else in words. */
function AskRow({ runId, offer }: { runId: string; offer: Exclude<Answer, { case: 'fix' }> }) {
  if (offer.case === 'raise') return <RaiseRow runId={runId} offer={offer} />;
  if (offer.questions.length > 0) return <QuestionsForm runId={runId} offer={offer} />;
  return <OfferRow runId={runId} offer={offer} />;
}

/**
 * The answer to a step that signed off blocked: what it needs, then the box and the button that ask, and the api's refusal beside them,
 * verbatim. Once the api has the ask, the row says what the tick does with it, until the run is read again and the step's note says what
 * the CLI's `ls` says: `try 2 asked (…) — the next tick files it`. An answer goes as it was typed, as `--message` takes it.
 */
function OfferRow({ runId, offer }: { runId: string; offer: Extract<Answer, { case: 'answer' }> }) {
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState<AnswerMode>('continue');
  const field = useId();
  const ask = useAsk(runId, offer.step, () => setMessage(''));
  const words = OFFERS.answer;
  const whose = useWhose();
  const { decided } = whose;

  if (ask.isSuccess) return <AskedRow step={offer.step} said={askedSaid(ask.data)} />;

  return (
    <Body
      size="medium"
      component="li"
      data-offer={offer.case}
      data-step={offer.step}
      className="space-y-2 border border-yours bg-surface-container-low p-3"
    >
      {offer.needs ? (
        <Asks data-said step={offer.step} needs={offer.needs} />
      ) : (
        <p data-said className="break-words">
          <strong>{offer.step}</strong> {words.said}
        </p>
      )}
      <form
        id={`${field}-form`}
        aria-label={words.form(offer.step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (decided) ask.mutate({ mode, message, decided });
        }}
      >
        <TextField
          aria-label={words.field(offer.step)}
          multiline
          value={message}
          onChange={setMessage}
          supportingText={words.placeholder}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ModeChoice step={offer.step} name={`${field}-mode`} mode={mode} onMode={setMode} />
          <AskPress
            form={`${field}-form`}
            pending={ask.isPending}
            held={!message.trim() || decided === null}
            quiet={Boolean(offer.blocking)}
            aside={<WhoseDecision whose={whose} isDisabled={ask.isPending} />}
          >
            {words.button}
          </AskPress>
        </div>
      </form>
      {ask.isError && <Refusal error={ask.error} />}
    </Body>
  );
}

/**
 * What a continue sends: the words, where any were written, with whose decision they are, which the api refuses beside none; null while
 * that waits for a name.
 * @param message The words as typed, empty where none.
 * @param decided Whose decision they are, null while it waits for a name.
 */
export const continueBody = (message: string, decided: Decided | null) => {
  if (!message.trim()) return { mode: 'continue' } as const;
  return decided && ({ mode: 'continue', message, decided } as const);
};

/**
 * Continue a session the harness blocked, from the banner beside what it said last, as the CLI's `retry` continues it: a continue — with
 * something to tell it, if you like — which the package's `retry()` takes for such a step, and the tick honours by stopping the session,
 * then filing the try, which continues it told what happened. The api's refusal shows beside the button, verbatim. Once the api has the
 * ask, what the tick does with it (`askedSaid`), until the run is read again and the banner says it in the CLI `ls`'s words. Nothing
 * written is a continue with no message, as the CLI's `retry` sends one; something written goes as it was typed, as `--message` takes it.
 */
export function Continue({ runId, step, line }: { runId: string; step: string; line: string }) {
  const [message, setMessage] = useState('');
  const form = useId();
  const whose = useWhose();
  const body = continueBody(message, whose.decided);
  const ask = useAsk(runId, step, () => setMessage(''));
  if (ask.isSuccess) {
    return (
      <Body size="small" data-asked className="font-mono">
        {askedSaid(ask.data)}
      </Body>
    );
  }
  return (
    <div data-continue className="space-y-2">
      <form
        id={form}
        aria-label={OFFERS.continue.form(step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (body) ask.mutate(body);
        }}
      >
        <TextField
          aria-label={OFFERS.continue.field(step)}
          multiline
          value={message}
          onChange={setMessage}
          supportingText={OFFERS.continue.placeholder}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <AskPress
            form={form}
            pending={ask.isPending}
            held={body === null}
            aside={<WhoseDecision whose={whose} isOffered={message.trim() !== ''} isDisabled={ask.isPending} />}
          >
            {OFFERS.continue.button}
          </AskPress>
          <Body size="small">
            as <code>{line}</code> {OFFERS.continue.said}
          </Body>
        </div>
      </form>
      {ask.isError && <Refusal error={ask.error} />}
    </div>
  );
}

/**
 * What one branch touched: a row per group with its +/− bar; or, where the run's place did not say, the api's sentence saying what the run
 * changed is not known, as it is given.
 */
export function TouchedBranch({ touched: { branch, radius } }: { touched: Touched }) {
  return (
    <div data-touched={branch} className="space-y-2">
      <Body size="medium">
        <span className="text-on-surface-variant">touched </span>
        <Body size="small" component="span" className="break-all font-mono">
          {branch}
        </Body>
      </Body>
      {'error' in radius ? (
        <Body size="medium" className="text-failure">
          {radius.error}
        </Body>
      ) : radius.changes.length ? (
        <GroupRows groups={radius.groups} />
      ) : (
        <Body size="medium">nothing — the branch changed no file against the base</Body>
      )}
    </div>
  );
}

/** A row a group: its name, cut in its middle where there is no room for it and whole in its title, its files, its bar and its lines. */
function GroupRows({ groups }: { groups: readonly Group[] }) {
  const most = mostLines(groups);
  return (
    <Body size="small" component="div" className="contents">
      <ul
        aria-label="Groups"
        className="grid grid-cols-[minmax(0,max-content)_max-content_minmax(3rem,1fr)_max-content] items-center gap-x-3 gap-y-1"
      >
        {groups.map((g) => {
          const counted = g.files - g.binary;
          return (
            <li key={g.name} data-group={g.name} className="contents">
              <span className="flex min-w-0 font-mono">
                <FileName name={g.name} />
              </span>
              <span className="text-right tabular-nums text-on-surface-variant">
                {g.files} file{g.files === 1 ? '' : 's'}
              </span>
              <GroupBar group={g} most={most} />
              <span className="font-mono tabular-nums">
                {counted > 0 && (
                  <>
                    <DiffCount added={g.added} removed={g.removed} />
                  </>
                )}
                {g.binary > 0 && <span className="text-on-surface-variant">{counted > 0 ? ` · ${g.binary} binary` : 'binary'}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </Body>
  );
}

/** A group's lines as a bar: added then removed, as long as the group's share of the most lines any group on the branch changed. */
export function GroupBar({ group, most }: { group: Pick<Group, 'added' | 'removed'>; most: number }) {
  const { added, removed } = barOf(group, most);
  return <DiffBar added={added} removed={removed} label={`+${group.added} −${group.removed}`} />;
}

/**
 * Land it, drop it: each command on a line of its own with a button that copies it. The board runs none of them: what it
 * presses is an answer's, in the Answer section (`Offers`). With none, a run still `moving` (in flight, `inFlight`) says they may
 * come; a finished one, that nothing is left to decide.
 */
export function Commands({ commands, moving }: { commands: readonly DecideCommand[]; moving: boolean }) {
  return (
    <section aria-label="Commands" className="space-y-2">
      <Body size="small" component="h3" className={HEADING}>
        Commands — copy one to run it
      </Body>
      {commands.length ? (
        <ul className="space-y-2">
          {commands.map((c) => (
            <li key={`${c.label} ${c.command}`} data-command={c.label} className="space-y-0.5">
              <CommandLine command={c} />
            </li>
          ))}
        </ul>
      ) : (
        <Body size="medium" data-no-commands={moving ? 'moving' : 'finished'}>
          {moving ? 'None yet: the run is still moving.' : 'Nothing left to decide.'}
        </Body>
      )}
    </section>
  );
}
