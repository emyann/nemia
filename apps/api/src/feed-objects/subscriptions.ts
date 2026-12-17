/**
 * The subscriptions group's handlers (`objects`' `Api`): the feed's subscriptions, which no namespace holds, listed and read as objects
 * through the package's Subscription door (`subscriptionList`, `subscriptionObject`), at the app's `StoreRoot`; and a long-lived task
 * given one and one taken away, by `nemia apply -f subscription.yaml`'s and `nemia delete subscriptions/<name>`'s entries
 * (`SUBSCRIBE`, `UNSUBSCRIBE`),
 * called by type.
 *
 * - `POST /api/subscriptions/:name` — the body `{ task, selectors?, digestEvery?, agent? }` (objects' `SubscriptionWrite`), `selectors`
 *   a list as `-l` given many times, `agent` the agent whose bindings scope its lines (a run's lines are carried where a binding names
 *   that agent in its factory), stored as the subscription's `scope`: the daemon's deliverer says the feed to the task from the feed's
 *   end. A name that names no file is a 400
 *   before anything is read; a task never filed on the store's engine a 404 (`NotFound`); one not long-lived, a selector the feed's
 *   grammar refuses, minutes not above zero and an `agent` that is no name a 422 (`Invalid`), in the package's words; a name Nemia's
 *   own or a task settled a 409 (`Conflict`), and a name taken a 409 with the reason `AlreadyExists`. Its 201 is
 *   `{ name, subscription }`, as written. `?dryRun=All` runs every one of those checks and writes nothing, answering the same.
 * - `DELETE /api/subscriptions/:name` — the subscription taken away, its file removed; it reads no body. None by that name is a 404
 *   (`NotFound`). Its 200 is `{ name }`.
 */
import { Effect } from 'effect';
import {
  SUBSCRIBE,
  subscriptionList,
  subscriptionNameRefusal,
  subscriptionObject,
  subscriptionTable,
  UNSUBSCRIBE,
} from 'agent-orchestrator';
import { listOrTable } from '../objects/table.ts';
import { Api, BadRequest } from 'objects';
import { queryOf } from '../factory/parts/parts.ts';
import { answered, answeredWrite } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';

/** A subscription's name that names no file of its own, refused before anything is read: a 400 in the package's words. */
const misnamed = (name: string) => {
  const wrong = subscriptionNameRefusal(name);
  return wrong === undefined
    ? Effect.void
    : Effect.fail(
        new BadRequest({
          message: wrong,
          details: { kind: 'Subscription', name, causes: [{ reason: 'FieldValueInvalid', field: 'params.name' }] },
        }),
      );
};

export const subscriptionsHandlers = readsBounded(Api, 'subscriptions', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered((s) => s.inRequest(subscriptionList(queryOf(query)))),
        subscriptionTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(subscriptionObject(name))))
    .handle('put', ({ params: { name }, payload, query }) =>
      Effect.andThen(
        misnamed(name),
        answeredWrite((s) => s.inRequest(SUBSCRIBE.handler({ ...payload, name, ...(query.dryRun === 'All' ? { dryRun: true } : {}) }))),
      ),
    )
    .handle('unsubscribe', ({ params: { name } }) =>
      Effect.andThen(
        misnamed(name),
        answeredWrite((s) => s.inRequest(UNSUBSCRIBE.handler({ name }))),
      ),
    ),
);
