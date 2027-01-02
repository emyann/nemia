/**
 * A fix of what blocks as the page fills it and sends it: what is given of each command, the commands filled, the request each makes, and
 * the run through them. `objects` works out every command and request (`act.ts`); nothing here spells one, but for whose decision an answer
 * is: two flags of a command line, which are one key, `decided`, of the request's body, a shape no argument of an act has.
 */
import {
  ACT_WORDS,
  type Act,
  type ActBlank,
  type Args,
  actBlanks,
  actConfirmed,
  actJudged,
  actLine,
  actRequest,
  actWith,
  againPicked,
  type Decided,
  dollarsOf,
  type RefusalRemedy,
} from 'objects';
import { sendAct } from '@/lib/api/acts';
import { pressFrom } from '@/lib/pressFrom';
import type { Picked } from '@/lib/refusal';

/** A fix that is commands to run, the refused call made again after them where a refusal asks it. */
export type Commands = Extract<RefusalRemedy, { acts: unknown }>;

/** What a person gave a fix, as typed or picked, by the place of its command and the argument's key (`givenKey`). */
export type Given = Readonly<Record<string, string>>;

/**
 * Where what is given of an argument is kept.
 * @param at The place of its command in the fix.
 * @param key The argument's key.
 */
export const givenKey = (at: number, key: string) => `${at}.${key}`;

/** What a person is asked for, by each command of the fix, in order. */
const blanksOf = (acts: readonly Act[]) => acts.map((act) => actBlanks(ACT_WORDS, act));

/**
 * What a fix starts with: the one value of each choice that lists no other.
 * @param fix The fix: its commands, and the refused call made again.
 */
export const givenAt = (fix: Commands) =>
  Object.fromEntries(
    blanksOf([...fix.acts, ...(fix.again === undefined ? [] : [fix.again])]).flatMap((blanks, at) =>
      blanks.flatMap((one) =>
        'choice' in one && one.choice.length === 1 ? [[givenKey(at, one.key), String(one.choice[0])] as const] : [],
      ),
    ),
  ) satisfies Given;

/** The value a blank takes from what was typed or picked, after what is written ahead of it; undefined where it is none it takes. */
const valueOf = (blank: ActBlank, text = '') => {
  if ('choice' in blank) {
    const picked = blank.choice.find((one) => String(one) === text);
    return picked === undefined || blank.before === undefined ? picked : `${blank.before}${picked}`;
  }
  if (blank.amount) return dollarsOf(text);
  return text.trim() === '' ? undefined : `${blank.before ?? ''}${text}`;
};

/** What a command is given to say whose decision its answer is, as its flags take it. */
const argsSaying = (decided: Decided) =>
  (decided.how === 'own' ? { own: { value: true } } : { wordOf: { value: decided.of } }) satisfies Act['args'] as Act['args'];

/**
 * `act` saying whose decision it is; null where it answers nothing, which its command's own words say: one with no such flag, or that
 * refuses it beside what the act gives.
 */
const actSaying = (act: Act, decided: Decided) => {
  const said = { command: act.command, args: { ...act.args, ...argsSaying(decided) } } satisfies Act;
  return actJudged(ACT_WORDS, said) === null ? said : null;
};

/**
 * A command of a fix as it would be sent now: its blanks, its line, whether it is confirmed first, whether it answers something, so says
 * whose decision that is, and its request, null until it is filled and an answer's decision said.
 */
export type Filled = {
  readonly blanks: readonly ActBlank[];
  readonly line: string;
  readonly confirmed: boolean;
  readonly answers: boolean;
  readonly request: ReturnType<typeof actRequest>;
};

/**
 * Each command of a fix with what was given of it.
 * @param acts The commands of the fix.
 * @param given What was given.
 * @param namespace The namespace of what is blocked.
 * @param decided Whose decision an answer among them is; null while that waits for a name.
 */
export const filledOf = (acts: Commands['acts'], given: Given, namespace: string, decided: Decided | null) =>
  blanksOf(acts).map((blanks, at) => {
    const values = blanks.flatMap((one) => {
      const value = valueOf(one, given[givenKey(at, one.key)]);
      return value === undefined ? [] : [[one.key, value] as const];
    });
    const offered = acts[at];
    const typed = actWith(ACT_WORDS, offered, Object.fromEntries(values));
    const answers = actSaying(typed, { how: 'own' }) !== null;
    const act = (decided && actSaying(typed, decided)) ?? typed;
    const waits = actJudged(ACT_WORDS, act) !== null || (answers && decided === null);
    const request = waits ? null : actRequest(ACT_WORDS, typed, namespace);
    return {
      blanks,
      line: actLine(ACT_WORDS, act) ?? offered.line,
      confirmed: actConfirmed(ACT_WORDS, act),
      answers,
      request: request && answers ? { ...request, body: { ...request.body, decided } } : request,
    } satisfies Filled;
  });

/** The refused call made again as it would be made now: its blanks, its line, and all it changes, null until each blank is given. */
type AgainFilled = { readonly blanks: readonly ActBlank[]; readonly line: string; readonly picked: readonly Picked[] | null };

/**
 * The refused call of a fix with what was given of it, after its commands; undefined where the fix makes none again.
 * @param fix The fix: its commands, whose places come before the call's, and the call.
 * @param given What was given.
 * @param held What the refused call gave, by its command's keys; undefined where its page does not say it.
 */
export const againOf = (fix: Commands, given: Given, held?: Args) => {
  const { acts, again } = fix;
  if (again === undefined) return undefined;
  const blanks = actBlanks(ACT_WORDS, again);
  const filled = Object.fromEntries(
    blanks.flatMap((one) => {
      const value = valueOf(one, given[givenKey(acts.length, one.key)]);
      return value === undefined ? [] : [[one.key, value] as const];
    }),
  );
  const picked = Object.entries(again.args).flatMap(([key, argument]) => {
    const values = 'value' in argument ? [argument.value].flat() : [filled[key]].filter((one) => one !== undefined);
    return values.map((value, at) => ({ key, value, was: at === 0 ? (again.was?.[key] ?? null) : null }) satisfies Picked);
  });
  return {
    blanks,
    line: againPicked(ACT_WORDS, again, filled, held),
    picked: Object.keys(filled).length === blanks.length ? picked : null,
  } satisfies AgainFilled;
};

/**
 * The request of a command, whole, as one text: two commands that make the same one are the same press (`pressFrom`).
 * @param filled The command as it would be sent now.
 */
export const askOf = (filled: Filled) => JSON.stringify(filled.request);

/** How a press ended: every command went, one was refused, or what it was pressed for has moved on and none was sent. */
type Pressed =
  | { readonly end: 'done' }
  | { readonly end: 'moved' }
  | { readonly end: 'refused'; readonly ask: string; readonly error: Error };

/** `thrown` as an error. */
const errorOf = (thrown: unknown) => (thrown instanceof Error ? thrown : new Error(String(thrown)));

/**
 * Runs a press: nothing where what it is for no longer stands; else each command in order from the first the api has not taken, stopping at
 * the first refused.
 * @param commands The commands of the fix, each filled.
 * @param taken The requests an earlier press of it already sent.
 * @param stands Whether the fix is still offered, read again now.
 * @param onTaken Called with every request taken so far, after each.
 */
export async function runPress(
  commands: readonly Filled[],
  taken: readonly string[],
  stands: () => Promise<boolean>,
  onTaken: (taken: readonly string[]) => void,
) {
  if (!(await stands())) return { end: 'moved' } satisfies Pressed as Pressed;
  const asks = commands.map(askOf);
  const from = pressFrom(asks, taken);
  onTaken(asks.slice(0, from));
  for (const [at, { request }] of commands.entries()) {
    if (at < from || request === null) continue;
    const error = await sendAct(request).then(() => null, errorOf);
    if (error !== null) return { end: 'refused', ask: asks[at], error } satisfies Pressed as Pressed;
    onTaken(asks.slice(0, at + 1));
  }
  return { end: 'done' } satisfies Pressed as Pressed;
}
