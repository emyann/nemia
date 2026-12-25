/**
 * What a person asked of a run and it has not picked up yet, a step at a time: whether an ask still waits (`askPends`, proved by
 * contracts/pending-ask.contract.ts), and which steps it is laid on (`asksLaid`). Pure.
 *
 * An ask is a row a verb writes at once, and a run's observed status is what the run controller wrote on its last pass, so a read lays the
 * one over the other: the list, the run read alone and the feed's stream all through `asksLaid`, off the same row.
 */
import { PENDING_ASK_ACTS, type PendingAsk, type PendingAskAct, type RunStepStatus } from 'objects';
import type { AskPends, AskStands } from '../../contracts/pending-ask.contract.ts';

/**
 * Whether an ask still waits for the run to pick it up (proved by contracts/pending-ask.contract.ts).
 * @param ask The ask: its act, the try or the round it names, and whether the record has answered it or set it aside.
 * @param stands Where its step stands by the observed status and by the record.
 */
export const askPends: AskPends = (ask, stands) => {
  if (ask.act === 'approve' || ask.act === 'accept') return !ask.spent && ask.n === stands.observed && stands.waits;
  return ask.n > stands.observed && (!ask.spent || stands.recorded >= ask.n);
};

/** An ask as its row holds it: its name, whether it is spent, when it was asked, and of a merge the loop and the gate it answers. */
export type AskRead = {
  readonly name: string;
  readonly spent: number;
  readonly at: string | null;
  readonly loop: string | null;
  readonly gate: string | null;
};

/** A run's asks with, for each step its record holds, the tries and the rounds filed after the first. */
export type AsksRead = {
  readonly asks: readonly AskRead[];
  readonly filed: Readonly<Record<string, { readonly tries: number; readonly rounds: number }>>;
};

/** Which ask a name says: its act, its step and its number, the counter a spent one of the same name carries left out. */
const placeOf = (name: string) => {
  const [, word, step, n] = /^([a-z]+)-(.+)-(\d+)(?:\.\d+)?$/.exec(name) ?? [];
  const act = PENDING_ASK_ACTS.find((one) => one === word);
  return act === undefined || step === undefined ? undefined : { act, step, n: Number(n) };
};

/** Where `step` stands for an ask of `act`. */
const standsOf = (act: PendingAskAct, step: RunStepStatus, filed: AsksRead['filed']) => {
  const after = filed[step.name];
  if (act === 'round') return { observed: step.current?.round ?? 1, recorded: 1 + (after?.rounds ?? 0), waits: false } satisfies AskStands;
  return {
    observed: step.current?.try ?? 1,
    recorded: 1 + (after?.tries ?? 0),
    waits: act === 'approve' ? step.gate?.awaiting === true : step.reason === 'AwaitingRound',
  } satisfies AskStands;
};

/**
 * Whether an ask of the step `of` is laid on `step`: the step itself, and for work sent back every step not done that offers the same loop:
 * the loop's own step, the failed one that sends back to it, and the gate whose files it carries.
 */
const reaches = (act: PendingAskAct, of: string, ask: AskRead, step: RunStepStatus) => {
  if (act !== 'round' && act !== 'merge') return step.name === of;
  if (step.phase === 'succeeded') return false;
  const loop = ask.loop ?? of;
  return step.name === of || step.name === loop || step.name === ask.gate || step.sendBack?.step === loop;
};

/**
 * `steps` with, on each a person's ask still waits for, that ask (`pendingAsk`), the last asked where several do.
 * @param steps The steps as the run's observed status says them.
 * @param read The run's asks and what its record has filed.
 */
export const asksLaid = (steps: readonly RunStepStatus[], read: AsksRead) => {
  const byName = new Map(steps.map((step) => [step.name, step]));
  const pending = read.asks
    .flatMap((ask) => {
      const place = placeOf(ask.name);
      const step = place && byName.get(place.step);
      if (place === undefined || step === undefined) return [];
      const held = { act: place.act, n: place.n, spent: ask.spent === 1 };
      return askPends(held, standsOf(place.act, step, read.filed)) ? [{ ...place, ask }] : [];
    })
    .sort((a, b) => (a.ask.at ?? '').localeCompare(b.ask.at ?? ''));
  return steps.map((step) => {
    const last = pending.filter((one) => reaches(one.act, one.step, one.ask, step)).at(-1);
    if (last === undefined) return step;
    const pendingAsk: PendingAsk = { act: last.act, at: last.ask.at };
    return { ...step, pendingAsk };
  });
};
