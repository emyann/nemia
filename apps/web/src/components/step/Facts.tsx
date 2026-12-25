import type { ReactNode } from 'react';
import { memoryBytesWord } from 'objects';
import type { Bridge } from '../../lib/api/bridge.ts';
import type { Collisions } from '../../lib/api/decision.ts';
import type { PeakMark, StepUsed } from '../../lib/api/usage.ts';
import type { StepCheck, StepLog } from '../../lib/api/tries.ts';
import type { StepView } from '../../lib/runView';
import type { StepFiledView, StepSpecView } from '../../lib/api/judged';
import { stepAnchor } from '../../lib/asks';
import { contextText } from '../../lib/builder';
import { costText, pastBudget } from '../../lib/cost';
import { collisionFacts, type GateFact } from '../../lib/gate';
import { durationWords } from '../../lib/duration';
import { cn } from '../../lib/utils';
import { RouteLink } from '../agent/AgentParts';
import { RankWord } from '../agent/RankWord';
import { CopyButton } from '../command/CopyButton';
import { Instant } from '../time/Instant';
import type { Frozen } from '../../lib/frozen';
import { focusRing } from '../ui/ds/utils';
import { CheckOutput, type CheckRead } from './CheckOutput';
import { Fold } from './part/Fold';
import { Body, Label } from '@/components/ui/ds';

/** A section's heading, set in the kit's small body role (`<Body size="small" component="h3">`): medium weight, in the full ink. */
export const HEADING = 'font-medium';

/** A link's look in a fact's words. */
export const LINK = cn('underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

const STATE = {
  good: 'text-on-surface',
  bad: 'text-failure',
  none: '',
} as const;

/** `facts` of run `runId`, a label and its words a row, each coloured by its state: under a gate, and in the run's Decide section. */
function FactList({ runId, facts, label, className }: { runId: string; facts: readonly GateFact[]; label: string; className?: string }) {
  return (
    <Body size="small" component="div" className="contents">
      <dl aria-label={label} className={cn('grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1', className)}>
        {facts.map((fact, i) => (
          <div key={`${fact.label}-${i}`} className="contents">
            <dt className="text-on-surface-variant">{fact.label}</dt>
            <dd data-fact={fact.label} data-state={fact.state} className={cn('min-w-0 break-words', STATE[fact.state ?? 'none'])}>
              <FactWords runId={runId} fact={fact} />
            </dd>
          </div>
        ))}
      </dl>
    </Body>
  );
}

/** A fact's words, linked to the step's section on the run's page where there is more to read: a review's findings, a check's output. */
function FactWords({ runId, fact }: { runId: string; fact: GateFact }) {
  if (!fact.step) return <>{fact.said}</>;
  return (
    <RouteLink to="/runs/$runId" params={{ runId }} hash={stepAnchor(fact.step)} data-fact-link={fact.step} className={LINK}>
      {fact.said}
    </RouteLink>
  );
}

/**
 * The trial merges a decision read (`Collisions`), in the run's Decide section: the runs in flight on the base and the runs whose
 * branch collides with this one.
 */
export function TrialMerges({ runId, collisions }: { runId: string; collisions: Collisions }) {
  return (
    <section aria-label="Trial merges" className="space-y-1">
      <Label size="medium" component="h3" colorRole="on-surface-variant" title="And onto each run in flight on it.">
        Trial merges onto {collisions.onto}
      </Label>
      <FactList runId={runId} facts={collisionFacts(collisions)} label="Merges" />
    </section>
  );
}

/** Label and value, one per row. A value that is not set reads as a dash. */
export function Facts({ rows }: { rows: Array<[label: string, value: ReactNode]> }) {
  return (
    <Body size="medium" component="div" className="contents">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} data-fact={label} className="contents">
            <dt className="text-on-surface-variant">{label}</dt>
            <dd className="min-w-0 break-words">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </Body>
  );
}

/**
 * A step's frontmatter, as rows for `Facts` — and, given what the engine filed its current try with, what it runs with. A field
 * its workflow leaves unset reads as the value the engine filed the task with, marked `default`: `1 · default`, `no limit ·
 * default`. The permission mode reads as the session ran in it, its harness's choice where none was filed: `auto · default`,
 * `read-only · by harness`. One the try was filed with other than the workflow's word — the CLI's `retry --model` — reads as the try's,
 * marked `this try`. For a step not filed, what the workflow says, or a dash. A step on a remote A2A agent (`remoteRows`) reads otherwise.
 *
 * The context is the session's window as the step writes it — `200k` — and the model's whole window where neither the step nor the try has
 * one. `workspace` is a row only where the step says it (`base`, the repository's own checkout rather than a worktree of the run's), and
 * `place` only where it says `folder` (`placeRows`): a detail from an api that does not carry the key has none. `loop` and `rounds`, the
 * edge back and how many rounds it may run, are rows beside `after` on a looping step only. A codex step's fence is its sandbox, which the
 * engine's task files as its permission mode: the same row, under Codex's name (`fenceLabel`). A step filed bridged has a `reach` row: its
 * session's web link, or why it is not up. The effort and the fence are drawn with their level (`RankWord`). A step filed with a memory
 * request or limit, or whose session's peak was measured, has a `memory` row (`memoryWords`): what it asks, its limit and the peak it
 * reached, said apart where it peaked above what it asks.
 *
 * @param spec the step's spec as the api gives it
 * @param filed what the step was filed with, none for a step not filed
 */
export const specRows = (spec: StepSpecView, filed: StepFiledView | null = null) =>
  (isRemote(spec, filed)
    ? remoteRows(spec, filed)
    : [
        ['harness', code(spec.harness)],
        ['model', modelRow(spec.model, filed)],
        ['effort', effortRow(spec, filed)],
        ['context', ranWith(tokensWord(spec.context), filed, (f) => tokensWord(f.contextTokens), "model's whole window")],
        ['after', spec.after.length ? code(spec.after.join(', ')) : null],
        ...placeRows(spec),
        ...(spec.loop === null
          ? []
          : ([
              ['loop', code(spec.loop)],
              ['rounds', spec.rounds],
            ] satisfies Array<[string, ReactNode]>)),
        ['resume', code(spec.resume)],
        [fenceLabel(spec), fenceRow(spec, filed)],
        ['tools', ranWith(toolsWord(spec.tools), filed, (f) => toolsWord(f.tools))],
        ['deadline', ranWith(deadlineWord(spec.deadlineSeconds), filed, (f) => deadlineWord(f.deadlineSeconds), 'no limit')],
        ...(filed?.memory ? ([['memory', <MemoryWords key="memory" memory={filed.memory} />]] satisfies Array<[string, ReactNode]>) : []),
        ...(filed?.bridge
          ? ([['reach', <BridgeWords key="reach" bridge={filed.bridge} data-step-bridge />]] satisfies Array<[string, ReactNode]>)
          : []),
      ]) satisfies Array<[string, ReactNode]>;

/**
 * A bridged session's web link, opened in a new tab, where its bridge is up; why not, in the runtime's words, where it is not. `data` marks
 * the link for the page that draws it.
 */
export function BridgeWords({ bridge, ...data }: { bridge: Bridge } & Record<`data-${string}`, boolean>) {
  if (bridge.url === null)
    return <span data-bridge-why className="wrap-anywhere">{`The web link is not up: ${bridge.why ?? 'its bridge says nothing'}`}</span>;
  return (
    <a href={bridge.url} target="_blank" rel="noreferrer" className={cn(LINK, 'break-all')} {...data}>
      {bridge.url}
    </a>
  );
}

/** The `place` row of a step that works in a folder the run makes: none for one on a repository, which every step was before the key. */
const placeRows = (spec: StepSpecView) =>
  (spec.place === 'folder' ? [['place', code(spec.place)]] : []) satisfies Array<[string, ReactNode]>;

/** A step on a remote A2A agent: its harness names one (`a2a:<name>`), or the api says its try was sent to one. */
const isRemote = (spec: StepSpecView, filed: StepFiledView | null) => !!filed?.remote || !!spec.harness?.startsWith('a2a:');

/**
 * A step on a remote A2A agent, as rows: the harness, the agent's address, and what the run itself keeps — `after`, `workspace`, `place`,
 * the deadline. No model, effort, context, fence, tools or resume: the agent runs as its own party configured it, and a `harness's own ·
 * default` row there would say the run chose what nobody here chose. The address is the store's current word; where the store does not
 * declare the agent, it says so.
 */
function remoteRows(spec: StepSpecView, filed: StepFiledView | null) {
  const address = filed?.remote === undefined || filed.remote === null ? null : (filed.remote.address ?? 'no longer in a2a-agents.json');
  return [
    ['harness', code(spec.harness ?? (filed?.remote ? `a2a:${filed.remote.name}` : null))],
    ['agent', filed?.remote?.address ? code(address) : address],
    ['after', spec.after.length ? code(spec.after.join(', ')) : null],
    ...placeRows(spec),
    ['deadline', ranWith(deadlineWord(spec.deadlineSeconds), filed, (f) => deadlineWord(f.deadlineSeconds), 'no limit')],
  ] satisfies Array<[string, ReactNode]>;
}

/**
 * What a step's fence is called on its harness: `sandbox` on codex, whose `sandbox:` it is, and `permission mode` on Claude Code.
 *
 * @param spec the step's spec, read for its harness and its sandbox
 */
const fenceLabel = (spec: Pick<StepSpecView, 'harness' | 'sandbox'>) =>
  spec.harness === 'codex' || spec.sandbox ? 'sandbox' : 'permission mode';

const tokensWord = (tokens: number | null | undefined) => (tokens === null || tokens === undefined ? null : contextText(tokens));
const toolsWord = (tools: readonly string[] | null) => (tools === null ? null : tools.join(', ') || 'none');
/** A deadline in seconds as every duration is said, to the second (`durationWords`): `45s`, `1h 05m`. */
/**
 * What a try's session asked of the machine's memory, its limit and the peak it reached, in words: `asks 1Gi · limit 6Gi · peaked 812Mi`,
 * each part left out where it is not said, `peak not measured` where no peak was kept (one is only under a memory limit), and the peak said
 * apart, `above what it asks`, where it passed what admission counted the session at.
 * @param memory What the try was filed with in memory and peaked at.
 */
const memoryWords = (memory: NonNullable<StepFiledView['memory']>) => {
  const { request, limit, askedBytes, peakBytes, inUsePeakBytes } = memory;
  const above = peakBytes !== null && askedBytes !== null && peakBytes > askedBytes;
  const peak = peakBytes === null ? 'peak not measured' : `peaked ${memoryBytesWord(peakBytes)}`;
  const inUse = inUsePeakBytes === null ? null : `${memoryBytesWord(inUsePeakBytes)} in use at most`;
  const parts = [request === null ? null : `asks ${request}`, limit === null ? null : `limit ${limit}`, peak, inUse].filter(
    (part): part is string => part !== null,
  );
  return { said: parts.join(' · '), above };
};

/** A try's memory in words (`memoryWords`), the peak's excess over what it asks in the failure ink. */
function MemoryWords({ memory }: { memory: NonNullable<StepFiledView['memory']> }) {
  const { said, above } = memoryWords(memory);
  return (
    <span data-step-memory={above ? 'above' : 'within'}>
      {said}
      {above && <span className="text-failure">, above what it asks</span>}
    </span>
  );
}

const deadlineWord = (seconds: number | null) => (seconds === null ? null : durationWords(seconds * 1000, 'second'));

/**
 * One field of what a step runs with: the workflow's word, the engine's where the workflow has none — `unset` where the engine was
 * given none either, for the harness to choose — and the engine's where it filed the try with another.
 */
function ranWith(
  workflow: string | null,
  filed: StepFiledView | null,
  pick: (filed: StepFiledView) => string | null,
  unset = "harness's own",
) {
  const engine = filed && pick(filed);
  if (!filed || (workflow !== null && (engine === null || engine === workflow))) return code(workflow);
  return workflow === null ? (
    <Marked value={engine ?? unset} mark="default" word={engine === null} />
  ) : (
    <Marked value={engine!} mark="this try" title={`The workflow says ${workflow}; this try was filed with ${engine}.`} />
  );
}

/**
 * The model, as `ranWith` reads it — and the model a person's `retry --model` asked this try for, marked `this try`, whatever the
 * workflow says.
 */
function modelRow(workflow: string | null, filed: StepFiledView | null) {
  if (!filed?.askedModel) return ranWith(workflow, filed, (f) => f.model);
  const says = workflow === null ? 'names no model' : `says ${workflow}`;
  return (
    <Marked
      value={filed.model ?? filed.askedModel}
      mark="this try"
      title={`Asked for on this try: ${filed.askedModel}; the workflow ${says}.`}
    />
  );
}

/**
 * The permission mode, as the session ran in it by its attempt's record (`runsIn`): its harness's choice where none was filed, marked
 * `default`, and another mode than the one filed, which its harness put it in — Claude Code dropping `auto` on a model, a Codex sandbox
 * narrowed — marked `by harness`. Where no session has said its mode yet, as `ranWith` reads it.
 */
function modeRow(workflow: string | null, filed: StepFiledView | null) {
  const runs = filed?.runsIn;
  const asFiled = filed && filedFence(filed.fence, workflow);
  if (!filed || !runs) return ranWith(workflow, filed, (f) => filedFence(f.fence, workflow));
  if (runs.by === 'harness') {
    return <Marked value={runs.mode} mark="by harness" title={`Ran in ${runs.mode}; filed with ${filed.fence ?? 'none'}.`} />;
  }
  if (workflow === null) return <Marked value={runs.mode} mark="default" />;
  if (asFiled !== workflow) {
    return (
      <Marked
        value={runs.mode}
        mark="this try"
        title={`The workflow says ${workflow}; this try was filed with ${filed.fence ?? 'none'}.`}
      />
    );
  }
  return runs.mode === workflow ? (
    code(workflow)
  ) : (
    <Marked value={runs.mode} mark="as run" title={`The workflow says ${workflow}, which its harness runs as ${runs.mode}.`} />
  );
}

/** The effort, as `ranWith` reads it, with its level among those its model takes. */
function effortRow(spec: StepSpecView, filed: StepFiledView | null) {
  const said = ranWith(spec.effort, filed, (f) => f.effort);
  if (said === null) return null;
  const on = { harness: spec.harness, model: filed?.model ?? spec.model };
  return (
    <RankWord scale="effort" word={filed?.effort ?? spec.effort} {...on}>
      {said}
    </RankWord>
  );
}

/** The permission mode or the sandbox, as `modeRow` reads it, with its level among its harness's fence words. */
function fenceRow(spec: StepSpecView, filed: StepFiledView | null) {
  const workflow = spec.sandbox ?? spec.fence;
  const said = modeRow(workflow, filed);
  if (said === null) return null;
  const word = filed?.runsIn?.mode ?? filedFence(filed?.fence ?? null, workflow) ?? workflow;
  return (
    <RankWord scale="fence" word={word} harness={spec.harness}>
      {said}
    </RankWord>
  );
}

/**
 * The fence a try was filed with, in the words the workflow uses for it: a task filed `bypassPermissions` for a codex step whose record
 * reads `sandbox: danger-full-access` (a step frozen with `permissionMode: bypassPermissions`, written back under its sandbox) is that
 * sandbox — Codex runs both `-s danger-full-access` — and not a fence of the try's own.
 */
const filedFence = (filed: string | null, workflow: string | null) =>
  filed === 'bypassPermissions' && workflow === 'danger-full-access' ? workflow : filed;

function Marked({ value, mark, word = false, title }: { value: string; mark: string; word?: boolean; title?: string }) {
  return (
    <span data-mark={mark} title={title}>
      <Body size="small" component="span" className={word ? undefined : 'font-mono'}>
        {value}
      </Body>
      <span className="text-on-surface-variant"> · {mark}</span>
    </span>
  );
}

/**
 * A `Facts` value in the mono face, or nothing for none.
 *
 * @param value the text to draw, null for none
 */
export const code = (value: string | null) =>
  value === null ? null : (
    <Body size="small" component="span" className="font-mono">
      {value}
    </Body>
  );

/**
 * A path on the machine, as a `Facts` value: the path, and a button that copies it. A folder run's work is somewhere under the store
 * that nobody typed and nobody remembers, and the board is where a person reads the run — so the path is copyable wherever it is shown,
 * rather than selected out of a line that wraps.
 *
 * @param at the path, null for none
 */
export const pathRow = (at: string | null) =>
  at === null ? null : (
    <span data-path className="flex items-start gap-1">
      <Body size="small" component="span" className="min-w-0 break-all font-mono">
        {at}
      </Body>
      <CopyButton text={at} what="the path" />
    </span>
  );

type Priced = Pick<StepView, 'spent' | 'budget' | 'taskId' | 'current'>;

/**
 * A `spent` row for `Facts`, where one says more than the current try's `cost` does: for a step with a cap, what its tries have cost of it
 * (`$4.25 of $3`), red once they have cost it or more; for one tried more than once, what every try cost together. None otherwise. A filed
 * step nobody priced reads `not measured`, never $0.
 *
 * @param step the step, read for its spend, its budget, its task and its current try
 */
export function spentRows(step: Priced) {
  if (!step.budget && (step.current?.try ?? 0) < 2) return [] satisfies Array<[string, ReactNode]>;
  const text = costText(step);
  if (!text) return [['spent', step.taskId ? 'not measured' : null]] satisfies Array<[string, ReactNode]>;
  const over = pastBudget(step);
  return [
    [
      'spent',
      <Body
        size="small"
        component="span"
        key="spent"
        data-spent={over ? 'over' : 'within'}
        className={`font-mono ${over ? 'font-semibold text-failure' : ''}`}
      >
        {text}
      </Body>,
    ],
  ] satisfies Array<[string, ReactNode]>;
}

/**
 * A `read` row for `Facts`, beside a step's `cost`: what its sessions read, by price, in the CLI `decide`'s words, where anything measured
 * it. None where nothing did — a runner that counted its input as one number has nothing to say here, which is not 0.
 *
 * @param used what the step's sessions used, none where nothing measured it
 */
export function readRows(used: StepUsed | null | undefined) {
  return (used?.read ? [['read', <Read key="read" said={used.read} peak={used.peak} rebuilt={used.rebuilt} />]] : []) satisfies Array<
    [string, ReactNode]
  >;
}

/**
 * The `unread` row of a step's facts: why the runtime could not read its session alone, whole and wrapping, in its words — a long sentence
 * naming a file and a field. None for a step whose session was read.
 *
 * @param words why the session could not be read, null where it was
 */
export const unreadRows = (words: string | null) =>
  (words
    ? [
        [
          'unread',
          <Body size="small" component="span" key="unread" data-unread className={cn('', WARN)}>
            {words}
          </Body>,
        ],
      ]
    : []) satisfies Array<[string, ReactNode]>;

const WARN = 'text-on-surface';

/**
 * What sessions read, by price: the counts — `read 21.4M · wrote 412k · peak 167k` — and, beneath, a resumed session that wrote its
 * context to the cache again. The peak is marked where it reached the step's `context:` cap or passed 200k with none, and so is the
 * rebuild: each is a session that paid for a context it need not have carried, or carried again. The words are the package's (`readWords`).
 * Where no peak was measured, the compactions (`compacted at its 200k cap`) stand in its place among the counts.
 */
export function Read({ said, peak, rebuilt }: { said: string; peak: PeakMark; rebuilt: number }) {
  const parts = said.split(' · ');
  const counts = parts.filter((part) => /^(read|wrote|peak|compacted)\b/.test(part));
  const rest = parts.filter((part) => !counts.includes(part));
  return (
    <span data-read className="block">
      {counts.length > 0 && (
        <Body size="small" component="span" className="font-mono">
          {counts.map((part, i) => (
            <span key={part}>
              {i > 0 && ' · '}
              {/^(peak|compacted)\b/.test(part) && peak ? (
                <span data-peak={peak} className={`font-semibold ${WARN}`} title={PEAK_TITLE[peak]}>
                  {part}
                </span>
              ) : (
                part
              )}
            </span>
          ))}
        </Body>
      )}
      {rebuilt > 0 &&
        rest.map((part) => (
          <Body
            size="small"
            component="span"
            key={part}
            data-rebuilt={rebuilt}
            className={`block font-semibold ${WARN}`}
            title={REBUILT_TITLE}
          >
            {part}
          </Body>
        ))}
    </span>
  );
}

const PEAK_TITLE: Record<Exclude<PeakMark, null>, string> = {
  cap: 'Hit its context: cap; the conversation was compacted.',
  large: 'Over 200k context, no cap.',
};
const REBUILT_TITLE = 'Cache rebuilt: wrote its context again at 20× the price.';

/**
 * The command a step is judged by, and of a step with several, its name, result, exit and how long it ran (`namedRows`); once it
 * failed its check, what it exited with and the last lines of
 * each stream: its output first, where a test runner says what failed, then its stderr. Where the check was filed and `read` names its
 * try, a fold that reads all it printed (`CheckOutput`).
 */
export function Check({
  check: { name, command, refused, taskId, verdict, started, ended },
  read,
  named = false,
}: {
  check: Frozen<StepCheck>;
  read: CheckRead | null;
  named?: boolean;
}) {
  const title = named ? `Check ${name}` : 'Check';
  return (
    <section aria-label={title} className="space-y-2">
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {title}
      </Label>
      <Facts
        rows={[
          ...(named ? namedRows(verdict, started, ended) : []),
          ['command', code(command)],
          ...(refused
            ? [
                [
                  'refused',
                  <Body size="small" component="span" key="refused" className="font-mono font-semibold text-failure">
                    {refused.exit}
                  </Body>,
                ] as [string, ReactNode],
              ]
            : []),
        ]}
      />
      {refused?.unreadable && (
        <Body size="small" className="text-failure">
          {refused.unreadable}
        </Body>
      )}
      {refused?.stdout && <Stream name="output" log={refused.stdout} />}
      {refused && refused.stderr.lines.length > 0 && <Stream name="stderr" log={refused.stderr} />}
      {read && taskId !== null && (
        <Fold name="check-output" title="All it printed" open={refused !== null}>
          <CheckOutput read={read} />
        </Fold>
      )}
    </section>
  );
}

/**
 * The rows a check of several draws above its command: its result (`not filed` for one never run), the code it exited with where it gave
 * one, and how long it ran once it ended.
 * @param verdict The check's verdict, null where it was never filed.
 * @param started When its task started, null where it has not.
 * @param ended When it ended, null where it has not.
 */
const namedRows = (verdict: Frozen<StepCheck>['verdict'], started: string | null, ended: string | null) =>
  [
    ['result', verdict?.result ?? 'not filed'],
    ...(typeof verdict?.exit === 'number' ? [['exit', code(String(verdict.exit))]] : []),
    ...(started && ended ? [['ran', durationWords(Date.parse(ended) - Date.parse(started), 'second')]] : []),
  ] as [string, ReactNode][];

/**
 * A try's checks: the one it is judged by (`check`), as `Check` draws it, or for a step with several, each under its name with its result,
 * and a fold that reads all it printed by its name.
 */
export function Checks({
  check,
  checks,
  read,
}: {
  check: Frozen<StepCheck>;
  checks: readonly Frozen<StepCheck>[] | undefined;
  read: CheckRead | null;
}) {
  if (!checks || checks.length < 2) return <Check check={check} read={read} />;
  return checks.map((c) => <Check key={c.name} check={c} read={read && { ...read, check: c.name }} named />);
}

/** One of a refused check's streams, as the api cut it: its last lines, and whether there were more. */
function Stream({ name, log }: { name: string; log: Frozen<StepLog> }) {
  if (!log.lines.length) return <Body size="small">No {name}.</Body>;
  return (
    <div className="space-y-1">
      <Body size="small" colorRole="on-surface-variant">
        {log.truncated ? `The last ${log.lines.length} lines of its ${name}` : `Its ${name}`}
      </Body>
      <Body size="small" component="div" className="contents">
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words bg-surface-container-highest p-2 font-mono leading-snug">
          {log.lines.join('\n')}
        </pre>
      </Body>
    </div>
  );
}

/**
 * An ISO instant as a `Facts` value: the page's words, whole on hover (`Instant`).
 *
 * @param iso the instant, as an ISO string
 */
export const when = (iso: string) => <Instant at={iso} />;
