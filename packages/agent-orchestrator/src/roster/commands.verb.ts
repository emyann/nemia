/**
 * `nemia agents card`, an entry of the command table, and the agents' list, a handler the api calls beside it: the agents of both places,
 * and
 * one agent's card. The client (`apps/cli`) holds the card's words (`objects`' `COMMAND_WORDS`) and prints what the api answers; the api
 * calls each handler by type, on the repository the request names.
 */
import { Effect } from 'effect';
import { AGENTS_CARD_WORDS, DEFAULT_NAMESPACE } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { definitionRevisionsNow } from '../definition-index/definition-index.store.ts';
import { agentCardRead, agentsRead } from './roster.store.ts';
import type { AgentsRead, CardRead } from './roster.ts';
import type { Handled, Served } from '../command/entry.verb.ts';
import { AgentCardInput, AgentsInput } from '../agents/library.verb.ts';

/** Every agent of both places, the repository's then yours, each read now through the Agent door. */
export const AGENTS: Handled<AgentsRead, AgentsInput> = {
  input: AgentsInput,
  /** None given, no repository's read: the api gives the repository the request is served on. */
  handler: ({ repo }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      return yield* agentsRead({ repo, home: root, namespace: DEFAULT_NAMESPACE, revisions: yield* definitionRevisionsNow() });
    }),
};

/** `nemia agents card`: one agent in the shape of an A2A Agent Card, from the place it is in. */
export const AGENT_CARD: Served<CardRead, AgentCardInput> = {
  ...AGENTS_CARD_WORDS,
  input: AgentCardInput,
  /** None given, no repository's read: the api gives the repository the request is served on. */
  handler: ({ name, repo, from }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      return yield* agentCardRead(name, {
        repo,
        home: root,
        revisions: yield* definitionRevisionsNow(),
        ...(from !== undefined && { from }),
      });
    }),
};
