/**
 * A run's receipts: where its time went (`Timeline`), each step's check, each step's spec, what its sessions read and spent, what they
 * loaded and where it ran — the machine's detail of the run, each a link that opens it in a sheet.
 */
import type { ReactNode } from 'react';
import { spentTitle } from '@/lib/cost';
import { durationWords } from '@/lib/duration';
import { waitedMs } from '@/lib/factory';
import { RECEIPTS, type Receipt } from '@/lib/receipts';
import type { RunDetail } from '@/lib/runView';
import { transcriptsDuty } from '@/lib/runOwes';
import { ENDED, loadedSkillWord } from '@/lib/words';
import { bytesWords, filesWords, foldersWords, STORAGE_LEAVES_OUT } from 'objects';
import { Checks as TryChecks, code, pathRow, Read, readRows, specRows, spentRows, when } from '../step/StepFacts';
import { Markdown } from 'ui/parts';
import { TextLink, Facts } from '../look';
import { Actor } from 'ui/parts';
import { useLocation, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { Timeline } from './Timeline';
import { StartedFrom } from './TryTag';
import { Body, Label, SideSheet } from 'ui/ds';

/** What a receipt says where the run has nothing of it. */
function Nothing({ children }: { children: ReactNode }) {
  return <Body size="small">{children}</Body>;
}

/** A step's name over what a receipt says of it. */
function OfStep({ name, mark, children }: { name: string; mark: string; children: ReactNode }) {
  return (
    <div data-receipt={mark} data-step={name} className="space-y-1">
      <Body size="small" component="h3" colorRole="on-surface-variant" className="font-mono">
        {name}
      </Body>
      {children}
    </div>
  );
}

/** The current try of the step `step`, whose check its receipt reads; none for a step with no try. */
function currentTry(run: RunDetail, step: RunDetail['steps'][number]) {
  const current = step.current?.try;
  return current === undefined ? null : { runId: run.id, step: step.name, try: current };
}

/** Each step's check: the command the run judges it by, and what refused it where one did. */
function Checks({ run }: { run: RunDetail }) {
  const checked = run.steps.filter((s) => s.check);
  if (!checked.length) return <Nothing>No step of it has a check.</Nothing>;
  return checked.map((s) => (
    <OfStep key={s.name} name={s.name} mark="check">
      {s.check && <TryChecks check={s.check} checks={s.checks} read={currentTry(run, s)} />}
    </OfStep>
  ));
}

/** Each step's spec, as the run froze it, and what its filing took. */
function Specs({ run }: { run: RunDetail }) {
  const specified = run.steps.filter((s) => s.spec);
  if (!specified.length) return <Nothing>No spec: the run froze none.</Nothing>;
  return specified.map((s) => (
    <OfStep key={s.name} name={s.name} mark="spec">
      {s.spec && <Facts rows={specRows(s.spec, s.filed)} />}
    </OfStep>
  ));
}

/**
 * What the run's sessions read and spent: what it cost, every step's tries (`≥` where an ended attempt has none on it), what the same
 * sessions read, by price, where every one of them measured it, and its tokens; then each step's, as its current try used it.
 */
function Tokens({ run }: { run: RunDetail }) {
  const steps = run.steps.filter((s) => s.used || s.spent);
  return (
    <>
      <Body size="medium" component="div" className="space-y-1">
        {run.cost && (
          <p data-run-spent title={spentTitle(run.cost)}>
            <span className="text-on-surface-variant">cost </span>
            <span className="font-mono">{run.cost.said}</span>
          </p>
        )}
        {run.read && (
          <p data-run-read title="Cache reads, cache writes and the largest context.">
            <Read said={run.read.said} peak={run.read.peak} rebuilt={run.read.rebuilt} />
          </p>
        )}
        {run.tokens && (
          <p data-run-tokens>
            <span className="font-mono">{run.tokens.said}</span> <span className="text-on-surface-variant">({run.tokens.split})</span>
          </p>
        )}
        {!run.cost && !run.read && !run.tokens && <Nothing>Nothing of it was measured yet.</Nothing>}
      </Body>
      {steps.map((s) => (
        <OfStep key={s.name} name={s.name} mark="tokens">
          <Facts rows={[['used', s.used?.used], ['cost', s.used?.cost], ...readRows(s.used), ...spentRows(s)]} />
        </OfStep>
      ))}
    </>
  );
}

/** The skills each step's sessions loaded, try by try, and where each was held; a try whose session did not say is left out. */
function Skills({ run }: { run: RunDetail }) {
  const said = run.steps.filter((s) => s.timeline.some((t) => t.skills !== null));
  if (!said.length) return <Nothing>No session said what it loaded.</Nothing>;
  return said.map((s) => (
    <OfStep key={s.name} name={s.name} mark="skills">
      <Facts
        rows={s.timeline.flatMap((t) =>
          t.skills === null
            ? []
            : [[`try ${t.try}`, t.skills.length ? t.skills.map(loadedSkillWord).join(', ') : 'none loaded'] satisfies [string, string]],
        )}
      />
    </OfStep>
  ));
}

/**
 * When the run was torn down and how much that freed, whether its files went too, each at its own time where they went later, and, once its
 * teardown is done, what the api says of it: files kept from beside its worktree. Each place and what it held is on hover.
 */
function tornDownRow({ pruned, teardown }: RunDetail) {
  if (!pruned) return undefined;
  const { at, worktrees, artifacts, work } = pruned;
  const bytes = worktrees.reduce((sum, w) => sum + w.bytes, (artifacts?.bytes ?? 0) + (work?.bytes ?? 0));
  const title = [
    ...worktrees.map((w) => `${w.path}  ${bytesWords(w.bytes)}`),
    ...(work ? [`its work folder  ${bytesWords(work.bytes)}`] : []),
    ...(artifacts ? [`its files  ${bytesWords(artifacts.bytes)}`] : []),
  ].join('\n');
  const later = artifacts && worktrees.length > 0 && artifacts.at !== at;
  return (
    <span data-torn-down data-files-gone={artifacts ? '' : undefined} title={title}>
      {when(at)}, {bytesWords(bytes)} freed{artifacts && ', files gone'}
      {later && <> {when(artifacts.at)}</>}
      {teardown?.state === 'done' && teardown.message !== null && <span className="block wrap-anywhere">{teardown.message}</span>}
    </span>
  );
}

/** Until when the run keeps its work folder and its sessions' transcripts, or that these went, each a row only where it is said. */
function keptRows({ teardown }: RunDetail) {
  const until = (dueAt: string | undefined) => (dueAt === undefined ? null : <span>kept until {when(dueAt)}</span>);
  const work = teardown?.duties.find((duty) => duty.holder === 'nemia' && duty.name === 'work');
  const transcripts = transcriptsDuty(teardown);
  const rows: Array<[string, ReactNode]> = [
    ['work folder', until(work?.dueAt)],
    ['transcripts', transcripts?.state === 'done' ? (transcripts.message ?? 'removed') : until(transcripts?.dueAt)],
  ];
  return rows.filter(([, value]) => value !== null);
}

/** When the run was called off, and who called it off where its record says (`Actor`); nothing for a run never called off. */
function cancelledRow(run: RunDetail) {
  if (!run.cancelledAt) return undefined;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      {when(run.cancelledAt)}
      <Actor actor={run.cancelledBy} />
    </span>
  );
}

/**
 * When the run started — its first step filed — and, where it waited before that, for how long: the wait the Factory's card does not count
 * as time at work (`runClock`). Not yet while nothing of it is filed, and never for a run called off first.
 */
function startedRow(run: RunDetail) {
  if (run.startedAt === null) return run.cancelledAt ? 'never: called off first' : 'not yet';
  const waited = waitedMs(run) ?? 0;
  return (
    <span data-started>
      {when(run.startedAt)}
      {waited >= 1000 && `, after waiting ${durationWords(waited, 'second')}`}
    </span>
  );
}

/** What the run holds on the disk: the files its steps left, the folders its work left behind and what it was given, each if it has any. */
const diskRows = ({ storage }: RunDetail) =>
  (storage === undefined
    ? []
    : [
        ['files kept', filesWords(storage.products)],
        ['folders left', foldersWords(storage.byproducts)],
        ...(storage.uploads.count === 0 ? [] : [['given to it', foldersWords(storage.uploads)] satisfies [string, string]]),
      ]) satisfies Array<[string, string]>;

/**
 * Where the run ran: a folder run has no repository, base or branch, and names where its work is instead, the one thing a person needs
 * to find what it made; when it was created and started, when it was called off, when it was torn down, its workflow, and what it was
 * started from.
 */
function Where({ run }: { run: RunDetail }) {
  return (
    <>
      <Facts
        rows={[
          ...(run.place === 'folder'
            ? ([['work', pathRow(run.work)]] satisfies Array<[string, ReactNode]>)
            : ([
                ['repo', code(run.repo)],
                ['base', code(run.baseRef)],
                ['branch', code(run.branch)],
              ] satisfies Array<[string, ReactNode]>)),
          ['created', when(run.createdAt)],
          ['started', startedRow(run)],
          [ENDED.cancelled.word, cancelledRow(run)],
          ['torn down', tornDownRow(run)],
          ...keptRows(run),
          ['workflow', code(run.workflowDir)],
          ...diskRows(run),
        ]}
      />
      {run.storage && <Nothing>{STORAGE_LEAVES_OUT}</Nothing>}
      <StartedFrom run={run} />
    </>
  );
}

/** The sheet a receipt opens: its title, then its body. */
const TITLES: Record<Receipt, string> = {
  ask: 'The ask',
  timeline: 'Timeline',
  checks: 'Checks',
  specs: 'Specs',
  tokens: 'Tokens',
  skills: 'Skills',
  where: 'Where it ran',
};

/** The whole ask: the run's brief, and the card it was started from. */
function Ask({ run }: { run: RunDetail }) {
  return (
    <div data-receipt="ask" className="space-y-3">
      <Markdown>{run.brief}</Markdown>
      {run.fromNote && (
        <Body size="medium" data-from={run.from?.inbox}>
          {run.fromNote}
        </Body>
      )}
    </div>
  );
}

/** What a receipt holds, where the run has something of it: its body, or nothing. */
function filled(run: RunDetail, receipt: Receipt) {
  if (receipt === 'timeline') return run.steps.some((s) => s.timeline.length > 0);
  if (receipt === 'checks') return run.steps.some((s) => s.check);
  if (receipt === 'specs') return run.steps.some((s) => s.spec);
  if (receipt === 'tokens') return Boolean(run.cost || run.read || run.tokens || run.steps.some((s) => s.used || s.spent));
  if (receipt === 'skills') return run.steps.some((s) => s.timeline.some((t) => t.skills !== null));
  return true;
}

/** The body of the receipt `receipt`. */
function Body_({ run, receipt }: { run: RunDetail; receipt: Receipt }) {
  if (receipt === 'ask') return <Ask run={run} />;
  if (receipt === 'timeline') return <Timeline run={run} />;
  if (receipt === 'checks') return <Checks run={run} />;
  if (receipt === 'specs') return <Specs run={run} />;
  if (receipt === 'tokens') return <Tokens run={run} />;
  if (receipt === 'skills') return <Skills run={run} />;
  return <Where run={run} />;
}

/**
 * The run's receipts, at the foot of its page: a link to each that the run has something of, to the same page with `?receipt=<name>`;
 * the receipt named in the address opens in the kit's side sheet over the page. A link pushes the address, so Back closes the sheet and
 * closing goes back; a sheet opened by an address typed or pasted closes by replacing it.
 */
export function Receipts({ run }: { run: RunDetail }) {
  const open = useSearch({ strict: false }).receipt;
  const navigate = useNavigate();
  const router = useRouter();
  const here = useLocation({ select: (l) => (l.state as { receiptFrom?: boolean }).receiptFrom === true });
  const shown = RECEIPTS.filter((r) => filled(run, r));
  const named = RECEIPTS.find((r) => r === open);
  return (
    <section aria-label="Receipts" data-receipts className="space-y-2 border-t border-outline-variant pt-4">
      <Label size="large" component="h2" colorRole="on-surface-variant">
        Receipts
      </Label>
      <Body size="medium" component="div" className="contents">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {shown.map((r) => (
            <li key={r}>
              <TextLink
                to="."
                search={(prev) => ({ ...prev, receipt: r })}
                state={(prev) => ({ ...prev, receiptFrom: true })}
                data-receipt-link={r}
                className="underline"
              >
                {TITLES[r]}
              </TextLink>
            </li>
          ))}
        </ul>
      </Body>
      <SideSheet
        variant="modal"
        isOpen={named !== undefined}
        onClose={() => {
          if (here) router.history.back();
          else void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, receipt: undefined }), replace: true });
        }}
        title={named ? TITLES[named] : ''}
        className="sm:w-[min(48rem,calc(100vw-56px))]"
      >
        {named && (
          <div data-receipt-sheet={named} className="space-y-3">
            <Body_ run={run} receipt={named} />
          </div>
        )}
      </SideSheet>
    </section>
  );
}
