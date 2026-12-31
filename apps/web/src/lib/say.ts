/**
 * The session page's composer, as rules: whether it may send to a step's session and what becomes of the words (`sayable`), and what was
 * said to the step, with what the page has just said, and whose each is (`mergeSaid`). Pure, so the rules are held by proof
 * (`contracts/say-stand.contract.ts`, `contracts/said-by-you.contract.ts`) and by tests without a browser (test/say.test.ts).
 *
 * The facts are the api's — the step's word, its task and tries, the run's cancellation and prune, and `said`, off the run's record and
 * the engine's journal — which are the package's and the engine's. What is said where there is nobody to say anything to is the board's:
 * the composer is not drawn at all, and the stopped band carries these words, which point at where a person can act instead
 * (`components/step/session/SessionBand.tsx`).
 */
import { OWNER_USER } from 'objects';
import type { SaidByYou } from '../../contracts/said-by-you.contract.ts';
import type { SayStand, SayStandOf } from '../../contracts/say-stand.contract.ts';
import type { Said } from './api/asks.ts';
import type { RunDetail, StepView } from './runView.ts';
import { STEP_FACTS, stepState } from './status.ts';
import { sessionToRead, type ShownSaid } from './transcript.ts';

/** Whether the composer may send to a step's session, `kept` where the words wait for it to begin — or why not, and where to go instead. */
export type Sayable = { open: true; kept: boolean } | { open: false; why: string };

/**
 * What becomes of words sent from a step's session page: kept until its session begins, handed to the one in flight, or not taken, and why.
 * @param read The step as a say to it is judged.
 * @public tsverify proves it through this export.
 */
export const sayStandOf: SayStandOf = (read) => {
  if (read.calledOff) return 'calledOff';
  if (!read.filed && read.pruned) return 'pruned';
  if (!read.filed && read.triesBehind) return 'between';
  if (read.say === 'unknown') return 'unknown';
  if (read.say === 'open') return read.begun ? 'live' : 'kept';
  return read.filed ? read.say : 'passed';
};

/** Why nothing is taken, of the step `name`, by what stands in the way, and where a person acts instead. */
const WHY: Record<Exclude<SayStand, 'kept' | 'live'>, (name: string) => string> = {
  calledOff: (name) => `The run was called off; ${name}'s session is stopping.`,
  pruned: () => 'The run was pruned. Retry a step first.',
  between: (name) => `Say it once ${name}'s next try starts.`,
  passed: (name) => `${name} was passed by, so nothing will read it.`,
  paused: (name) => `${name} is paused. Resume it first.`,
  unknown: (name) => `No record of ${name}'s task.`,
  ended: (name) => `${name}'s session has ended. Retry it from the run.`,
};

/**
 * Whether the composer may send to the step's session (`sayStandOf`), read off the run and the step as served. Open while its current try
 * has a session in flight, one filed and not begun, or a first try still to be filed, whose words are kept for it to read as it starts.
 * A held run stays open: a hold stops what is filed next and the answers to a gate, never a session at work, and the CLI's `say` is not
 * refused on it. Its state is read from the step's codes alone, so a step queued for room says as its codes do, and a step under its
 * checks is one whose session ended, whatever they are on. What the page cannot see coming, the api refuses in the package's words or the
 * engine's, and the composer shows that refusal as it is.
 * @param run The run: when it was called off and what was pruned of it, each null where it was not.
 * @param step The step the composer sends to: its name, its task, its tries and attempts, and the codes its state is read from.
 */
export function sayable(
  run: { readonly cancelledAt: RunDetail['cancelledAt']; readonly pruned: unknown },
  step: Pick<StepView, 'name' | 'taskId' | 'phase' | 'reason' | 'on' | 'via' | 'attempts'> & {
    readonly tries: readonly Pick<StepView['tries'][number], 'taskId' | 'attempts' | 'current'>[];
  },
) {
  const state =
    step.reason === 'Checking'
      ? 'checking'
      : stepState({ phase: step.phase, reason: step.reason, on: step.on, via: step.via }, false, false);
  const stand = sayStandOf({
    calledOff: run.cancelledAt !== null,
    pruned: run.pruned !== null,
    filed: step.taskId !== null,
    begun: sessionToRead(step) !== null,
    triesBehind: step.tries.some((t) => !t.current),
    say: STEP_FACTS[state].say,
  });
  if (stand === 'kept' || stand === 'live') return { open: true, kept: stand === 'kept' } satisfies Sayable;
  return { open: false, why: WHY[stand](step.name) } satisfies Sayable;
}

/**
 * Whether words said by `actor` are the viewer's own.
 * @param actor Who said them, as the api serves it; null where the record names nobody.
 * @param me The user the viewer is signed in as; null while the api has not said.
 * @public tsverify proves it through this export.
 */
export const saidByYou: SaidByYou = (actor, me) => {
  if (actor === null) return true;
  return actor.kind === 'user' && (me === null || (actor.user ?? OWNER_USER) === me);
};

/** Whose words `said` are, to the viewer `me`: an agent's and another person's under their name, the factory's as the factory's. */
const whoseOf = ({ actor, from }: Said, me: string | null) => {
  if (actor === undefined && from?.kind === 'agent') return { kind: 'agent', name: from.name } satisfies ShownSaid['who'];
  if (actor?.kind === 'factory') return { kind: 'factory' } satisfies ShownSaid['who'];
  if (saidByYou(actor ?? null, me)) return { kind: 'you' } satisfies ShownSaid['who'];
  return actor?.kind === 'agent'
    ? ({ kind: 'agent', name: actor.agent ?? 'an agent' } satisfies ShownSaid['who'])
    : ({ kind: 'person', name: actor?.user ?? OWNER_USER } satisfies ShownSaid['who']);
};

/**
 * What was said to a step as the api last read it, with what this page has said since that the read does not have yet: once each, in the
 * order said, each with whose it is, where it stands, and whether this page just sent it, which stays so once the read has it.
 * @param read What was said to the step, as the api last read it.
 * @param sent What this page has said to it since.
 * @param how.me The user the viewer is signed in as; null while the api has not said.
 * @param how.kept Whether the step's session has yet to begin, so words said ahead of it are still kept.
 */
export function mergeSaid(
  read: readonly Said[],
  sent: readonly Said[],
  { me, kept }: { readonly me: string | null; readonly kept: boolean },
) {
  const key = (s: Said) => `${s.attempt}:${s.at}`;
  const [known, mine] = [read, sent].map((all) => new Set(all.map(key)));
  return [...read, ...sent.filter((s) => !known.has(key(s)))]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map((s) => {
      const justSent = mine.has(key(s));
      return {
        ...s,
        who: justSent ? { kind: 'you' } : whoseOf(s, me),
        stands: !s.ahead ? 'running' : kept ? 'kept' : 'before',
        justSent,
      } satisfies ShownSaid;
    });
}
