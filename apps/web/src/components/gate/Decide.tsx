import { useId, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import {
  decisionQuery,
  type Decidable,
  type DecideCommand,
  type DiffFile,
  type Group,
  type Lesson,
  type SensitiveDiff,
  type Touched,
} from '../../lib/api/decision.ts';
import { type RetryMode } from '../../lib/api/asks.ts';
import type { RunDetail, StepView } from '../../lib/runView';
import { askedSaid, checkNamed, modeAt, type Answer, type RowAnswer } from '../../lib/asks';
import { barOf, changeOf, decidableRun, decisionStamp, isDecidable, mostLines } from '../../lib/decide';
import { inFlight } from '../../lib/factory';
import { markedRows, unifiedRows } from '../../lib/diffRows';
import { readShown } from '../../lib/readShown';
import { cn } from '../../lib/utils';
import { MODES, Refusal, useAsk } from './Ask';
import { CommandLine } from '../command/CommandLine';
import { Facts, HEADING, pathRow, readRows, TrialMerges } from '../step/Facts';
import { AskedRow, Asks, QuestionsForm } from './Questions';
import { EnoughRow } from '../step/Enough';
import { RaiseRow } from './Raise';
import { SendBackRow } from './SendBackRow';
import { container, dashed, ringed } from '../../lib/meaning';
import { OFFERS } from '../../lib/words';
import { Body, Button, Radio, RadioGroup, Tag, TextField } from '@/components/ui/ds';
import { DiffBar, DiffCount, DiffLines, Pending, Reading, ReadingLines, Rereading } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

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
 * What there is to decide, in the CLI `decide`'s order: the OVER BUDGET line where a step is held on its budget, what each branch touched
 * and the lesson line, the check-affecting files in full, what the run consumed and cost, and the commands — copyable, and none of them run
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
  const { touched, lesson, sensitive, total, cost, overBudget, commands } = decision;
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
        {!inFolders && <LessonChip lesson={lesson} />}
      </div>

      {decision.collisions && <TrialMerges runId={runId} collisions={decision.collisions} />}

      {!inFolders && <InFull sensitive={sensitive} touched={touched} />}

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

/** A step whose next try a person asked for, as the Answer section notes it (`askedOf`). */
type AskedNote = { step: string; try: number; note: string | null };

/**
 * What the board can answer for each step waiting on you (`offersOf`), a row a step, each pressing the step's own command (`kind`) with
 * the words its case says (`OFFERS`): a step whose closeout asks questions as data is answered by choosing (`QuestionsForm`), a raise
 * with its amount (`RaiseRow`), a loop out of rounds approved as it stands (`EnoughRow`), every other a try (`OfferRow`). Each is made by
 * the api through the package's own verb, which writes the ask and nothing else; the next tick files what follows. Then a note for each
 * step whose next try is already asked.
 */
export function Offers({
  runId,
  offers,
  asked = [],
  steps,
}: {
  runId: string;
  offers: readonly Answer[];
  asked?: readonly AskedNote[];
  steps: readonly Pick<StepView, 'name' | 'commands'>[];
}) {
  const lineOf = (offer: Answer) => steps.find((s) => s.name === offer.step)?.commands[offer.kind] ?? '';
  return (
    <section aria-label="Answer" className="space-y-2">
      <Body size="small" component="h3" className={HEADING}>
        Answer
      </Body>
      <ul className="space-y-3">
        {offers.map((offer) => (
          <AnswerRow key={offer.step} runId={runId} offer={offer} line={lineOf(offer)} />
        ))}
        {asked.map((one) => (
          <AskedRow key={one.step} step={one.step} said={one.note ?? `try ${one.try} asked`} />
        ))}
      </ul>
    </section>
  );
}

/**
 * One row of the Answer section, for the offer `offer`, whose command's line is `line` (`step.commands[offer.kind]`): a raise with its
 * amount (`RaiseRow`), a failed step's work sent back (`SendBackRow`), a step whose closeout asks questions as data answered by choosing
 * (`QuestionsForm`), a loop out of rounds
 * approved as it stands (`EnoughRow`), every other a try (`OfferRow`). Drawn wherever a step's answer is: the Decide section, and a
 * step a message links to (`components/nemia/chat/ChatBrought.tsx`). A `<li>`, so its parent is a list.
 */
export function AnswerRow({ runId, offer, line }: { runId: string; offer: Answer; line: string }) {
  if (offer.case === 'raise') return <RaiseRow runId={runId} offer={offer} />;
  if (offer.case === 'send-back') return <SendBackRow runId={runId} offer={offer} />;
  if (offer.case === 'answer' && offer.questions.length > 0) return <QuestionsForm runId={runId} offer={offer} />;
  if (offer.case === 'enough') return <EnoughRow runId={runId} offer={offer} line={line} />;
  return <OfferRow runId={runId} offer={offer} />;
}

/** What a step needs, as its row says it after its name, when it is not a question: a question is drawn as the markdown it is (`Asks`). */
function offerSaid(offer: RowAnswer) {
  if (offer.case === 'answer') return OFFERS.answer.said;
  if (offer.case === 'denied') return OFFERS.denied.said(offer.calls);
  const { said } = OFFERS['try-again'];
  if (offer.failed?.move === 'recheck') return said.machine;
  if (offer.failed?.move === 'person') return said.person;
  return !offer.recheck ? said.unsigned : offer.unfinished ? said.unfinished : said.refused;
}

/** What a check says where only a person can mend it, whole, above the box: the person does it first, then rechecks. */
function PersonsWords({ offer }: { offer: RowAnswer }) {
  if (offer.case !== 'try-again' || offer.failed?.move !== 'person') return null;
  return (
    <Body size="small" data-whole className="font-mono break-words">
      {offer.failed.check}: {offer.failed.whole}
    </Body>
  );
}

/**
 * One step's answer: what it needs, then the box and the button that ask — an answer to a step that signed off blocked, `Try again` for a
 * refused check or an unsigned step — and the api's refusal beside them, verbatim. Once the api has the ask, the row says what the tick
 * does with it, until the run is read again and the step's note says what the CLI's `ls` says: `try 2 asked (…) — the next tick files it`.
 *
 * As the CLI's `decide` offers it, a check that did not finish is run again first, since the run spent no retry on it, and a denied step
 * gets a new session first, since the one it had was denied and carries on the same permissions. A recheck files no session, so it carries
 * no message (`messageRefusal` refuses one) and the box is closed while it is chosen. An answer goes as it was typed, as `--message` takes
 * it; something to tell a try is optional, and none is sent when nothing was written or with a recheck, whatever the closed box still
 * holds.
 */
function OfferRow({ runId, offer }: { runId: string; offer: RowAnswer }) {
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState<RetryMode>(modeAt(offer));
  const field = useId();
  const rechecking = mode === 'recheck';
  const ask = useAsk(runId, offer.step, () => setMessage(''));
  const words = OFFERS[offer.case];
  const recheck = OFFERS['try-again'].recheck;

  if (ask.isSuccess) return <AskedRow step={offer.step} said={askedSaid(ask.data)} />;

  const modes: RetryMode[] =
    offer.case === 'try-again' && offer.recheck
      ? ['continue', 'fresh', 'recheck']
      : offer.case === 'denied'
        ? ['fresh', 'continue']
        : ['continue', 'fresh'];
  return (
    <Body
      size="medium"
      component="li"
      data-offer={offer.case}
      data-kind={offer.kind}
      data-step={offer.step}
      className="space-y-2 border border-yours bg-surface-container-low p-3"
    >
      {offer.case === 'answer' && offer.needs ? (
        <Asks data-said step={offer.step} needs={offer.needs} />
      ) : (
        <p data-said className="break-words">
          <strong>{offer.step}</strong> {offerSaid(offer)}
        </p>
      )}
      <PersonsWords offer={offer} />
      <form
        aria-label={words.form(offer.step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          const said = !rechecking && (offer.case === 'answer' || message.trim()) ? { message } : {};
          ask.mutate({ mode, ...said, ...checkNamed(offer, rechecking) });
        }}
      >
        <TextField
          aria-label={words.field(offer.step)}
          multiline
          value={message}
          onChange={setMessage}
          isDisabled={rechecking}
          placeholder={rechecking ? recheck.placeholder : words.placeholder}
          supportingText={rechecking ? recheck.placeholder : words.placeholder}
        />
        {rechecking && message.trim() && (
          <Body size="small" colorRole="on-surface-variant" data-recheck-note>
            {recheck.note}
          </Body>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <AskPress pending={ask.isPending} held={offer.case === 'answer' && !message.trim()}>
            {words.button}
          </AskPress>
          <RadioGroup
            aria-label={`How to try ${offer.step} again`}
            name={`${field}-mode`}
            orientation="horizontal"
            value={mode}
            onChange={(m) => setMode(m as RetryMode)}
            className="gap-x-3 gap-y-1"
          >
            {modes.map((m) => (
              <Radio key={m} value={m}>
                {MODES[m]} <code className="text-on-surface-variant">--{m}</code>
              </Radio>
            ))}
          </RadioGroup>
        </div>
      </form>
      {ask.isError && <Refusal error={ask.error} />}
    </Body>
  );
}

/**
 * Continue a session the harness blocked, from the banner beside what it said last, as the CLI's `retry` continues it: a continue — with
 * something to tell it, if you like — which the package's `retry()` takes for such a step, and the tick honours by stopping the session,
 * then filing the try, which continues it told what happened. The api's refusal shows beside the button, verbatim. Once the api has the
 * ask, what the tick does with it (`askedSaid`), until the run is read again and the banner says it in the CLI `ls`'s words. Nothing
 * written is a continue with no message, as the CLI's `retry` sends one; something written goes as it was typed, as `--message` takes it.
 */
export function Continue({ runId, step, line }: { runId: string; step: string; line: string }) {
  const [message, setMessage] = useState('');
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
        aria-label={OFFERS.continue.form(step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          ask.mutate({ mode: 'continue', ...(message.trim() ? { message } : {}) });
        }}
      >
        <TextField
          aria-label={OFFERS.continue.field(step)}
          multiline
          value={message}
          onChange={setMessage}
          placeholder={OFFERS.continue.placeholder}
          supportingText={OFFERS.continue.placeholder}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <AskPress pending={ask.isPending} held={false}>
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
 * What one branch touched: a row per group with its +/− bar, then the agent-facing and check-affecting files, each only when there are any
 * — or, where the run's place did not say, the api's sentence saying what the run changed is not known, as it is given.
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
        <>
          <GroupRows groups={radius.groups} />
          <Chips agentFacing={radius.agentFacing} checkAffecting={radius.checkAffecting} />
        </>
      ) : (
        <Body size="medium">nothing — the branch changed no file against the base</Body>
      )}
    </div>
  );
}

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
              <span className="truncate font-mono" title={g.name}>
                {g.name}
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

const AGENT_FACING = 'the next agent reads this';
const CHECK_AFFECTING = 'could make its check pass';

/**
 * The files an agent reads as instructions, each the kit's outlined `Tag` in its hairline, and those that decide what a check means, its
 * outline and ink in yours: what a person weighs, drawn light. Each is titled with why. Nothing for a list that is empty.
 */
export function Chips({ agentFacing, checkAffecting }: { agentFacing: readonly string[]; checkAffecting: readonly string[] }) {
  if (!agentFacing.length && !checkAffecting.length) return null;
  const row = (label: string, files: readonly string[], kind: string, title: string, className: string) =>
    files.length > 0 && (
      <p className="flex items-start gap-1.5">
        <span className="w-28 shrink-0 py-0.5 text-on-surface-variant">{label}</span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {files.map((file) => (
            <Tag
              key={file}
              variant="outlined"
              data-chip={kind}
              title={title}
              className={cn('h-auto min-h-6 min-w-0 max-w-full shrink whitespace-normal py-0.5', className)}
            >
              <span className="break-all font-mono">{file}</span>
            </Tag>
          ))}
        </span>
      </p>
    );
  return (
    <Body size="small" component="div" className="space-y-1.5">
      {row('agent-facing', agentFacing, 'agent-facing', AGENT_FACING, '')}
      {row('check-affecting', checkAffecting, 'check-affecting', CHECK_AFFECTING, 'border-yours text-yours')}
    </Body>
  );
}

/** The check-affecting files of each branch in full, collapsed a file each. */
function InFull({ sensitive, touched }: { sensitive: readonly SensitiveDiff[]; touched: readonly Touched[] }) {
  return (
    <section aria-label="In full" className="space-y-2">
      <Body size="small" component="h3" className={HEADING} title="Files a change could edit to pass its check.">
        Check-affecting files
      </Body>
      {sensitive.map(({ branch, files, error }) => (
        <div key={branch} className="space-y-1.5">
          {sensitive.length > 1 && (
            <Body size="small" colorRole="on-surface-variant" className="break-all font-mono">
              {branch}
            </Body>
          )}
          {error ? (
            <Body size="medium" className="text-failure">
              {error}
            </Body>
          ) : files.length ? (
            files.map((file) => (
              <DiffFileView
                key={file.path}
                file={file}
                counts={changeOf(
                  touched.find((t) => t.branch === branch),
                  file.path,
                )}
              />
            ))
          ) : (
            <Body size="medium" colorRole="on-surface-variant">
              none
            </Body>
          )}
        </div>
      ))}
    </section>
  );
}

/**
 * One file's unified diff, folded under its name, in green and rose with both line numbers (`DiffLines`); where the api cut it, how much
 * more the CLI's `decide` prints. Its summary is a flex row, which draws no marker of its own: a chevron says it opens, and turns when
 * it has.
 */
export function DiffFileView({ file, counts }: { file: DiffFile; counts?: { added: number | null; removed: number | null } }) {
  return (
    <details data-diff={file.path} className="group border border-outline-variant">
      <Body size="small" component="summary" className="flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-surface-container-high">
        <ChevronRight aria-hidden className="size-3.5 shrink-0 text-on-surface-variant transition-transform group-open:rotate-90" />
        <span className="min-w-0 flex-1 truncate font-mono" title={file.path}>
          {file.path}
        </span>
        {counts &&
          (counts.added === null ? (
            <span className="shrink-0 font-mono">binary</span>
          ) : (
            <DiffCount added={counts.added} removed={counts.removed ?? 0} />
          ))}
      </Body>
      <DiffLines rows={markedRows(unifiedRows(file.lines))} />
      {file.cut > 0 && (
        <Body
          size="small"
          colorRole="on-surface-variant"
          data-cut={file.cut}
          title="The CLI's decide prints them all."
          className="border-t border-outline-variant px-2 py-1"
        >
          {file.cut} more line{file.cut === 1 ? '' : 's'}
        </Body>
      )}
    </details>
  );
}

/** The lesson line: sage when the run wrote where the next agent reads, a grey ring when it wrote nothing, dashed when nobody can say. */
export function LessonChip({ lesson }: { lesson: Lesson }) {
  const [text, title, className] =
    lesson.state === 'written'
      ? [`lesson · ${lesson.said}`, 'The run changed a file where the next agent reads.', container.sage]
      : lesson.state === 'nothing'
        ? [lesson.said, 'Nothing learned was written where agents read.', ringed.grey]
        : [`lesson ${lesson.said}`, 'A branch did not read.', dashed.grey];
  return (
    <p>
      <Body
        size="small"
        component="span"
        data-lesson={lesson.state}
        title={title}
        className={cn('inline-block px-2 py-0.5 font-mono', className)}
      >
        {text}
      </Body>
    </p>
  );
}

/**
 * Land it, drop it, once more: each command on a line of its own with a button that copies it. The board runs none of them: what it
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

/** An ask's submit: `Asking…` while its press is out, the kit's small ProgressIndicator in it, else its words; disabled then or `held`. */
function AskPress({ pending, held, children }: { pending: boolean; held: boolean; children: string }) {
  return (
    <Button icon={pending ? Pending : undefined} variant="outlined" type="submit" isDisabled={pending || held}>
      {pending ? 'Asking…' : children}
    </Button>
  );
}
