/**
 * `nemia apply -f subscription.yaml` and `nemia delete subscriptions/<name>`: a long-lived task given a subscription to the
 * feed, and one taken away, on
 * `POST /api/subscriptions/:name` and `DELETE /api/subscriptions/:name` too. What a subscription is told, and when, is the daemon's
 * deliverer (`deliver.verb.ts`); its file is put and dropped through the Subscription door (`SubscriptionDoor`), at the store's root the
 * handler is given (`StoreRoot`).
 *
 * A verb: it reads the task off the engine (`EngineService`, `asked`) before it puts the subscription, and the feed's size, where
 * the subscription's news starts.
 */
import { Effect, Schema } from 'effect';
import { SubscriptionWrite } from 'objects';
import type { Handled } from '../command/entry.verb.ts';
import { FeedDoor } from '../feed/feed.store.ts';
import { feedCursorText } from '../feed/index.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { EngineService, asked, type TaskView } from '../runtime-client.ts';
import { SubscriptionDoor } from './subscription.store.ts';
import { SubscriptionName } from '../feed/feed.model.ts';
import { NEMIA_SUBSCRIPTION } from '../nemia/index.ts';
import { formerHints } from '../former-reason/former-reason.ts';
import {
  DEFAULT_DIGEST_EVERY,
  DEFAULT_SELECTORS,
  SUBSCRIBE_FORM,
  subscribeRefusalOf,
  subscriptionNameRefusal,
  type Subscription,
} from './subscription.ts';

/**
 * What `nemia apply -f subscription.yaml` answers: the subscription put, under its name, and a sentence for each former word
 * one of its selectors still
 * says (`formerHints`), none where none does.
 */
export type Subscribed = { name: string; subscription: Subscription; hints?: string[] };

/**
 * What `nemia apply -f subscription.yaml`'s handler takes: the subscription's name, and the body `POST
 * /api/subscriptions/:name` takes (objects'
 * `SubscriptionWrite`): the task, the selectors (`-l`), the minutes (`--digest-every`) and the agent whose bindings scope its lines
 * (`agent`); and `dryRun`, which checks everything and puts nothing.
 */
export const SubscribeInput = Schema.Struct({
  name: Schema.String,
  ...SubscriptionWrite.fields,
  dryRun: Schema.optionalKey(Schema.Boolean),
});
export type SubscribeInput = typeof SubscribeInput.Type;

/** What `nemia delete subscriptions/<name>`'s handler takes: the subscription's name. */
export const UnsubscribeInput = Schema.Struct({ name: Schema.String });
export type UnsubscribeInput = typeof UnsubscribeInput.Type;

/** What a subscription takes, as the refusal of any other task says it: no command files one by hand, and Nemia's own is her keeper's. */
const TAKES =
  "a subscription takes a long-lived task already open on the store's engine, and Nemia's own, with its subscription, is filed by her keeper";

/**
 * The refusal (`Conflict`) of a subscription named `name` given or taken away by hand where the name is Nemia's, which her keeper alone
 * puts and drops, or undefined.
 */
const reservedRefusal = (name: string) =>
  name === NEMIA_SUBSCRIPTION
    ? new Conflict({
        details: { kind: 'Subscription', name, causes: [{ reason: 'Reserved', field: 'metadata.name' }] },
        message: `the subscription ${name} is Nemia's own, put and taken away by her keeper: a RoleBinding naming the agent nemia in a factory gives it (nemia apply -f binding.yaml -n <factory>), and the last binding taken away takes it away.`,
      })
    : undefined;

/**
 * The words a subscription is asked for in: its name, its task, the selectors given (else the default), its minutes, and the agent whose
 * bindings
 * scope its lines (`agent`), where given.
 *
 * A list given empty comes to the default too, and never to an empty filter, which `selects` takes every line of the feed for: the api's
 * body schema takes `"selectors": []` as a list of text, and `-l` given no selector is refused before this.
 */
const askedOf = (input: Partial<SubscribeInput>) => ({
  name: input.name ?? '',
  task: input.task ?? '',
  selectors: input.selectors?.length ? [...input.selectors] : [...DEFAULT_SELECTORS],
  digestEvery: input.digestEvery ?? DEFAULT_DIGEST_EVERY,
  ...(input.agent === undefined ? {} : { agent: input.agent }),
});

/**
 * The refusal of a task no subscription can tell: one never filed (`NotFound`), one not long-lived (`Invalid`), whose session ends with its
 * turn, or one settled (`Conflict`), which is told nothing more — or undefined.
 */
function taskRefusal(name: string, task: string, state: TaskView['state']) {
  const on = (reason: 'FieldValueNotFound' | 'FieldValueInvalid' | 'SessionEnded') => ({
    kind: 'Subscription' as const,
    name,
    causes: [{ reason, field: 'payload.task' }],
  });
  if (!state.filedAt)
    return new NotFound({
      message: `no task ${task} is filed on the store's engine: ${TAKES}. With the id of one, ${SUBSCRIBE_FORM}.`,
      details: on('FieldValueNotFound'),
    });
  if (state.restartPolicy !== 'Always')
    return new Invalid({
      message: `the task ${task} is not long-lived, so its session ends with its turn and is told nothing: ${TAKES}.`,
      details: on('FieldValueInvalid'),
    });
  if (state.settled)
    return new Conflict({
      message: `the task ${task} has settled (${state.settled}) and is told nothing more: ${TAKES}.`,
      details: on('SessionEnded'),
    });
  return undefined;
}

/**
 * Puts the subscription asked for, its news starting at the feed's end, once the engine says its task is long-lived and open. Refused
 * first, as `Invalid`, what `subscribeRefusalOf` refuses of what was asked, whoever asks. Under `dryRun` every check runs, the door's too,
 * and nothing is put: the answer is what the put would answer.
 */
const subscribe = Effect.fn('subscribe')(function* (input: SubscribeInput) {
  const wanted = askedOf(input);
  const wrong = subscribeRefusalOf(wanted);
  if (wrong !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message: wrong.message,
        details: { kind: 'Subscription', name: wanted.name, causes: [{ reason: 'FieldValueInvalid', field: wrong.field }] },
      }),
    );
  const { name, task, selectors, digestEvery, agent } = wanted;
  const reserved = reservedRefusal(name);
  if (reserved) return yield* Effect.fail(reserved);
  const e = yield* EngineService;
  const refused = taskRefusal(name, task, (yield* asked('view', e.view(task))).state);
  if (refused) return yield* Effect.fail(refused);
  const subscription: Subscription = {
    task,
    selectors,
    digestEvery,
    from: feedCursorText(yield* (yield* FeedDoor).lines.end()),
    ...(agent === undefined ? {} : { scope: { agent } }),
  };
  yield* (yield* SubscriptionDoor).subscriptions.put(SubscriptionName.read(name), subscription, {
    dryRun: input.dryRun === true,
  });
  const hints = selectors.flatMap(formerHints);
  return { name, subscription, ...(hints.length ? { hints } : {}) } satisfies Subscribed;
});

/**
 * `nemia apply -f subscription.yaml`: a long-lived task given a subscription to the feed (`subscribe`). With `dryRun` on its input it
 * checks everything, the engine's view of the task and the door's refusals included, and puts nothing.
 */
export const SUBSCRIBE: Handled<Subscribed, SubscribeInput> = {
  input: SubscribeInput,
  handler: (input) => subscribe(input),
};

/**
 * A subscription taken away (the general `delete` of subscriptions), its file removed alone (`subscriptions.drop`); the deliverer's
 * next read of the subscriptions stops it and removes its `<name>.state.json` (`subscriptionsOnce` in `deliver.verb.ts`). Refused
 * (`Invalid`): a name that is no subscription's, whoever asks.
 */
export const UNSUBSCRIBE: Handled<{ name: string }, UnsubscribeInput> = {
  input: UnsubscribeInput,
  handler: ({ name }) =>
    Effect.gen(function* () {
      const unnamed = subscriptionNameRefusal(name);
      if (unnamed !== undefined)
        return yield* Effect.fail(
          new Invalid({
            message: unnamed,
            details: { kind: 'Subscription', name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
          }),
        );
      const reserved = reservedRefusal(name);
      if (reserved) return yield* Effect.fail(reserved);
      yield* (yield* SubscriptionDoor).subscriptions.drop(SubscriptionName.read(name));
      return { name };
    }),
};
