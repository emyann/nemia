/** The words of a factory's triggers on its Automation tab (`AutomationTab`) and its workflow pages. Pure. */
import cronstrue from 'cronstrue';
import type { Trigger } from 'objects';

/**
 * Whether a trigger can spend quota, in words: what its target reaches runs an agent, nothing it reaches does however many cards it
 * queues, or a workflow it reaches does not read. Said apart from what it does now.
 * @param trigger The trigger as the api answered it.
 */
export const quotaWords = (trigger: Pick<Trigger, 'spec' | 'status'>) => {
  const target = trigger.spec.target.name;
  const by = trigger.status.quotaBy ?? target;
  if (trigger.status.quota === 'spends') return `Spends quota: ${by} runs an agent`;
  if (trigger.status.quota === 'free') return `No quota: nothing ${target} reaches runs an agent`;
  return `Quota unknown: ${by} does not read`;
};

/**
 * A cron in words, with the zone it is read in where one is given: "At 09:00 AM, only on Monday (Europe/Paris)". A cron the describer
 * cannot read comes back as written.
 * @param cron The cron expression.
 * @param tz The zone it is read in, or none.
 */
export const cronWords = (cron: string, tz?: string | null) => {
  try {
    const words = cronstrue.toString(cron, { verbose: false });
    return tz ? `${words} (${tz})` : words;
  } catch {
    return tz ? `${cron} (${tz})` : cron;
  }
};

/** What starts a workflow by itself, as a mark's start says it: a bolt for cards, a clock for the time. */
export type Start = { kind: 'cards'; words: string } | { kind: 'time'; words: string };

/**
 * The triggers and schedules of a factory that target `workflow`, in the order served, each as what it starts by: the selector of a cards
 * trigger, a time trigger's cron in words.
 * @param workflow The workflow's name.
 * @param triggers The factory's triggers as the api answered them.
 */
export const startsOf = (workflow: string, triggers: readonly Pick<Trigger, 'spec'>[]) =>
  triggers
    .filter((trigger) => trigger.spec.target.name === workflow)
    .map(({ spec }) =>
      spec.when.kind === 'cards'
        ? ({ kind: 'cards', words: spec.when.labelSelector } satisfies Start)
        : ({ kind: 'time', words: cronWords(spec.when.cron, spec.when.tz) } satisfies Start),
    );
