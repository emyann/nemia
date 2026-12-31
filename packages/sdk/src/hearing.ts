/**
 * The half of a running program that hands its hooks the events: one watch of the factory's events, resumed from the place it keeps
 * (`place.ts`). The events of one run are handed over one at a time and in their order, but that one waiting for its next try lets those
 * behind it go first; those of different runs side by side.
 */
import type { Event } from 'objects';
import { NemiaError } from './error.ts';
import { type Entry, type KeptPlace, listensTo, nextOf, type Standing, startOf, triedAgainAfter } from './events.ts';
import { type Arrived, placeIn } from './place.ts';
import type { EventHook } from './program.ts';
import type { EventName, LifecycleEvent } from './types.ts';
import { REOPEN_MS, UNREAD_MS, type Working, callFor, messageOf, outage, start } from './working.ts';

/** How many events may be unsettled before no more is read. */
const MOST_UNSETTLED = 1_000;

/** An event at its place, and how many of its hooks have not ended. */
type Owed = { readonly arrival: Arrived; hooks: number };

/** One event to hand to one hook. */
type Handing = { readonly event: LifecycleEvent; readonly owed: Owed; readonly hook: EventHook['hook']; standing: Standing; tries: number };

/** A map's pairs as labels. */
const labelsOf = (labels: Readonly<Record<string, string>>) => Object.entries(labels).map(([key, value]) => ({ key, value }));

/** What a hook listens to, as it is matched. */
const entryOf = ({ event, narrowed: { workflow, step, labels } }: EventHook) =>
  ({ event, workflow: workflow ?? null, step: step ?? null, labels: labelsOf(labels ?? {}) }) satisfies Entry;

/** The event `served` as a hook is handed it; its name is one a hook of the program names. */
const eventOf = ({ metadata, reason, message, involved, ...served }: Event) => {
  const { labels = {}, name: id, creationTimestamp: at } = metadata;
  const { run = involved.name, workflow, step } = labels;
  return {
    id,
    name: reason as EventName,
    at,
    run,
    message,
    labels,
    ...(workflow === undefined ? {} : { workflow }),
    ...(step === undefined ? {} : { step }),
    ...(served.try === undefined ? {} : { try: served.try }),
  } satisfies LifecycleEvent;
};

/** Whether `err` says the feed no longer holds the place asked. */
const isExpired = (err: unknown) => err instanceof NemiaError && (err.code === 410 || err.code === 400);

/** What hands the events to the hooks: `take` hands one over, and `room` waits while too many are unsettled. */
const handerOf = (working: Working, place: ReturnType<typeof placeIn>) => {
  const { said, clock, failed, log, signal } = working;
  const runs = new Map<string, Handing[]>();
  const hooks = said.events.map((hook) => ({ entry: entryOf(hook), hook: hook.hook }));
  let freed = () => {};

  const settled = (arrival: Arrived) => {
    place.settle(arrival);
    freed();
  };

  const done = (handing: Handing) => {
    const { event, owed } = handing;
    const { run } = event;
    const left = (runs.get(run) ?? []).filter((one) => one !== handing);
    if (left.length === 0) runs.delete(run);
    else runs.set(run, left);
    owed.hooks -= 1;
    if (owed.hooks === 0) settled(owed.arrival);
  };

  const pause = (handing: Handing, ms: number) => {
    handing.standing = 'pausing';
    void clock
      .sleep(ms, signal)
      .then(() => {
        handing.standing = 'ready';
        look(handing.event.run);
      })
      .catch(failed);
  };

  const hand = async (handing: Handing) => {
    const { event, hook } = handing;
    const about = `${event.name} of ${event.run}${event.step === undefined ? '' : ` ${event.step}`}`;
    const handed = await callFor(working, about);
    if (handed === null) return pause(handing, UNREAD_MS);
    try {
      await hook({ ...handed, event });
    } catch (err) {
      if (signal.aborted) return undefined;
      handing.tries += 1;
      const again = triedAgainAfter(handing.tries);
      log(`${about}: ${messageOf(err)}: ${again === null ? `dropped after ${handing.tries} tries` : `tried again in ${again / 1000} s`}`);
      if (again !== null) return pause(handing, again);
    }
    return void done(handing);
  };

  const look = (run: string) => {
    if (signal.aborted) return;
    const handings = runs.get(run) ?? [];
    const next = handings[nextOf(handings.map(({ standing }) => standing))];
    if (next === undefined) return;
    next.standing = 'calling';
    start(working, async () => {
      await hand(next);
      look(run);
    });
  };

  const take = (served: Event) => {
    const event = eventOf(served);
    const arrival = place.takes(event.id);
    if (arrival === null) return;
    const heard = { event: event.name, workflow: event.workflow ?? null, step: event.step ?? null, labels: labelsOf(event.labels) };
    const listening = hooks.filter(({ entry }) => listensTo(entry, heard));
    if (listening.length === 0) return settled(arrival);
    const owed: Owed = { arrival, hooks: listening.length };
    const handings = listening.map(({ hook }) => ({ event, owed, hook, standing: 'ready', tries: 0 }) satisfies Handing as Handing);
    runs.set(event.run, [...(runs.get(event.run) ?? []), ...handings]);
    look(event.run);
  };

  const room = async () => {
    while (place.unsettled() >= MOST_UNSETTLED && !signal.aborted)
      await new Promise<void>((resolve) => {
        freed = resolve;
        signal.addEventListener('abort', () => resolve(), { once: true });
      });
  };

  return { take, room };
};

/**
 * Follows the events and hands them over until the program is stopped or leaves the factory.
 * @param working The program.
 */
export const hearing = async (working: Working) => {
  const { said, stateDirectory, api, clock, log, signal } = working;
  const place = placeIn(stateDirectory);
  const { take, room } = handerOf(working, place);
  const selector = `lifecycle=v1,reason in (${[...new Set(said.events.map(({ event }) => event))].join(',')})`;
  const { well, ended } = outage(working, 'the events');

  const begun = async (kept: KeptPlace, after: string, expired: boolean) => {
    const from = startOf(kept, expired);
    if (from.from === 'place') return after;
    const end = (await api.eventsEnd()) ?? '';
    if (from.skippedSince !== null)
      log(`the place kept in the events is lost: those from ${from.skippedSince} to ${new Date().toISOString()} were skipped`);
    place.startFrom(end);
    return end;
  };

  const { kept, after } = place.read();
  let last = after;
  let started = kept.kind === 'kept';
  let expired = false;
  let since = kept;
  while (!signal.aborted) {
    try {
      if (!started || expired) last = await begun(since, last, expired);
      started = true;
      expired = false;
      for await (const { type, object } of api.watchEvents(selector, last)) {
        well();
        if (type === 'BOOKMARK') place.mark(object.metadata.resourceVersion);
        else if (type === 'ADDED') take(object);
        last = object.metadata.resourceVersion ?? last;
        since = { kind: 'kept', since: new Date().toISOString() };
        await room();
      }
      ended('the watch closed');
    } catch (err) {
      expired = started && isExpired(err);
      if (!expired) ended(messageOf(err));
    }
    await clock.sleep(REOPEN_MS, signal);
  }
};
