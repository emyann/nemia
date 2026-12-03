/**
 * Nemia, the store's own agent, on the api: the nemia group of `objects`' Api (`NemiaGroup`), each endpoint's handler calling the
 * orchestrator by type — her level read and set (`LEVEL`), the facts she keeps (`MEMORY`), an agent's rules for auto (`POLICY`,
 * `POLICY_PROPOSE`, `POLICY_CONFIRM`, `POLICY_DROP`) and what they reach (`POLICY_REACH`), and her chat (chat.ts). What each takes,
 * answers and refuses is the group's to say (packages/objects/src/nemia-api.ts); a refusal of the orchestrator's is answered
 * by its kind (`answered`, objects/refused.ts).
 */
import type { Effect } from 'effect';
import { LEVEL, MEMORY, POLICY, POLICY_CONFIRM, POLICY_DROP, POLICY_PROPOSE, POLICY_REACH } from 'agent-orchestrator';
import { Api } from 'objects';
import { answered, answeredWrite } from '../objects/refused.ts';
import { chatAnswer, chatPage, chatRead, chatSend, chatStop, chatStream } from './chat.ts';
import { readsBounded } from '../objects/answer-bound.ts';

/**
 * What `GET /api/policy/:name` and its writes answer, as the package types it: read by the board's wire test until it reads `objects`'
 * `PolicyList`.
 */
export type PolicyAnswer = Effect.Success<ReturnType<(typeof POLICY)['handler']>>;

export const nemiaHandlers = readsBounded(Api, 'nemia', (handlers) =>
  handlers
    .handle('level', () => answered((s) => s.inRequest(LEVEL.handler({}))))
    .handle('setLevel', ({ payload }) => answeredWrite((s) => s.inRequest(LEVEL.handler(payload))))
    .handle('memory', ({ query: { fact } }) => answered((s) => s.inRequest(MEMORY.handler(fact === undefined ? {} : { fact }))))
    .handle('policy', ({ params: { name } }) => answered((s) => s.inRequest(POLICY.handler({ name }))))
    .handle('confirmRule', ({ params: { name, id }, payload: { words } }) =>
      answeredWrite((s) => s.inRequest(POLICY_CONFIRM.handler({ name, id, words }))),
    )
    .handle('dropRule', ({ params: { name, id } }) => answeredWrite((s) => s.inRequest(POLICY_DROP.handler({ name, id }))))
    .handle('propose', ({ params: { name }, payload: { words } }) =>
      answeredWrite((s) => s.inRequest(POLICY_PROPOSE.handler({ name, words }))),
    )
    .handle('reach', ({ params: { name }, query: { factory, run } }) =>
      answered((s) =>
        s.inRequest(
          POLICY_REACH.handler({
            name,
            ...(factory === undefined ? {} : { factory }),
            ...(run === undefined ? {} : { runId: run }),
          }),
        ),
      ),
    )
    .handle('chat', ({ query }) => chatPage(query))
    .handle('chatStream', ({ query, headers }) => chatStream(headers['last-event-id'] || query.after || undefined))
    .handle('chatSend', ({ payload }) => chatSend(payload))
    .handle('chatStop', () => chatStop())
    .handle('chatAnswer', ({ payload }) => chatAnswer(payload))
    .handle('chatRead', ({ payload: { through } }) => chatRead(through)),
);
