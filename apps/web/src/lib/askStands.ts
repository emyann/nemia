/**
 * What the board says of one thing a step asks around its gate, without React: how it stands (`askStandsOf`, proved by
 * apps/web/contracts/ask-stands.contract.ts), and the words of a wait's line (`waitWords`), the same at the gate, on the step's page
 * after its approval and in a closeout's view, which differ in the last sentence alone. Every fact is the api's; nothing is worked out.
 */
import type { RunStatusWord } from 'objects';
import type { AskStands, AskStandsOf } from '../../contracts/ask-stands.contract.ts';
import { dollars } from './money.ts';
import type { ViewAsks } from './viewParts.ts';

/** One thing a step asks around its gate, as the api serves it. */
export type AskView = ViewAsks[number];

/** Where an ask is drawn: at the gate before an answer, under the approval, or in a closeout's view, which acts on nothing. */
export type AskPlace = 'gate' | 'after' | 'view';

/**
 * How an ask stands: a thing to do, done or not; a wait met, never met without the person, on work that asks the person, or going on.
 * @param ask The ask's kind, its state, and where what a wait is on stands.
 */
export const askStandsOf: AskStandsOf = (ask) => {
  if (ask.kind === 'do') return ask.state === 'met' ? 'done' : 'toDo';
  if (ask.state === 'met') return 'met';
  if (ask.on?.never) return 'never';
  return ask.on?.needsYou ? 'yours' : 'waits';
};

/** Words as a sentence: a capital first, a full stop last where they end in none. */
const sentence = (words: string) => {
  const said = words.trim();
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[.!?…]$/.test(said) ? '' : '.'}`;
};

/** The steps that wait and what they do, `Implement waits for`; the verb alone where the approval would hold none. */
const leadOf = (before: readonly string[], met: boolean) => {
  const verb = met ? 'waited' : before.length > 1 ? 'wait' : 'waits';
  const names = before.length > 1 ? `${before.slice(0, -1).join(', ')} and ${before.at(-1)}` : before.join('');
  const said = `${names} ${verb} for`.trim();
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
};

/** Where the run a wait is on stands, in the word its line says. */
const STANDS_NOW: Readonly<Record<RunStatusWord, string>> = {
  running: 'working',
  waiting: 'waiting',
  'awaiting approval': 'awaiting approval',
  succeeded: 'succeeded',
  failed: 'failed',
  cancelled: 'cancelled',
};

/** Where an open wait's work is now, a word a fact: its step, its state, what it has spent; `not started` with no run. */
const factsOf = (on: NonNullable<AskView['on']>) => {
  if (on.run === null) return ['not started'];
  const status = on.status === null ? null : STANDS_NOW[on.status];
  return [on.step, status, on.costUsd === null ? null : `${dollars(on.costUsd)} so far`].filter((fact) => fact !== null);
};

/** What the approval does with an open wait, or did: said at the gate and after it, where the wait has steps to hold. */
const holdSaid = (ask: AskView, place: AskPlace, until: string) => {
  if (place === 'view') return '';
  const them = ask.before.length > 1 ? 'them' : 'it';
  if (place === 'after') return ask.holds ? `Held until ${until}.` : 'It holds nothing now.';
  return ask.before.length > 0 ? `Approving now holds ${them} until ${until}.` : 'Approving holds nothing.';
};

/** The last sentences of a wait's line, by how it stands: whether there is anything to do, and what the approval holds. */
const endOf = (ask: AskView, stands: AskStands, place: AskPlace) => {
  if (stands === 'met') return place === 'gate' ? 'It holds nothing.' : '';
  if (stands === 'never') return [sentence(ask.on?.message ?? ''), holdSaid(ask, place, 'you act')].filter(Boolean).join(' ');
  const held = holdSaid(ask, place, 'then');
  if (stands === 'yours') return ['That work waits on you.', held].filter(Boolean).join(' ');
  return place === 'gate' ? `Nothing to do: ${held.charAt(0).toLowerCase()}${held.slice(1)}` : held;
};

/**
 * The words of a wait's line around the title of what it waits for: `lead`, which steps wait; `facts`, where that work is now, none once
 * it is met or can no longer be; `why`, the step's own reason; and `end`, what the person has to do about it, empty for nothing to say.
 * @param ask The wait, as the api serves it.
 * @param place Where the line is drawn, which its last sentence turns on.
 */
export const waitWords = (ask: AskView, place: AskPlace) => {
  const stands = askStandsOf(ask);
  return {
    lead: leadOf(ask.before, stands === 'met'),
    facts: ask.on !== null && (stands === 'waits' || stands === 'yours') ? factsOf(ask.on) : [],
    why: sentence(ask.why),
    end: endOf(ask, stands, place),
  };
};

/**
 * What the to-do section says of its things to do: how many are still open, which never hold the approval, or that all are done; null for
 * none.
 * @param things The things to do.
 */
export const thingsNote = (things: readonly AskView[]) => {
  const open = things.filter((ask) => ask.state === 'open').length;
  if (things.length === 0) return null;
  return open > 0 ? `${open} to do, now or later` : `${things.length} done`;
};
