/**
 * The proposals group's handlers (`objects`' `Api`): a factory's Proposals, in its namespace, each a named action over its definitions and
 * wiring. Listed (those in one phase by `?fieldSelector=status.phase=<phase>`), at the keyspace's revision they were read at
 * (`proposalsListed`), and read by anyone, the text of a home file one removed for who may approve it alone (`proposalGet`); made by any
 * caller of the factory (`proposeProgram`, 201), undone by a new proposal of any caller of the factory, refused while the proposal has not
 * applied (`undoProgram`, 201), the caller read off the request (`caller`, caller/caller.ts) and never off the body; approved by the
 * person, or by an agent at auto whose roles grant the approval and every change, under a confirmed rule, then applied at once where it is
 * due (`approveProgram`); declined by the person alone, with the words that say why where the body gives some (`declineProgram`). Every
 * judgement is the package's: a handler hands it the caller and the place, and answers what it answers.
 *
 * Each request is answered in its namespace's factory (`answeredWriteIn`): a refusal by who calls (the package's `Forbidden`) is the
 * `Api`'s 403 with its reason, as every refusal is answered by its kind (`refusedAs`); a write the disk refused is `Failed`, a 500 in its
 * own words.
 */
import {
  approveProgram,
  declineProgram,
  proposalGet,
  proposalsListed,
  proposalTable,
  proposeProgram,
  undoProgram,
} from 'agent-orchestrator';
import { Effect } from 'effect';
import { Api } from 'objects';
import type { Served } from '../layer.ts';
import { queryOf } from '../factory/parts/index.ts';
import { answeredWriteIn } from '../objects/refused.ts';
import { listed } from '../definitions/served.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { wantsTable } from '../objects/table.ts';

/**
 * Where a proposal is judged and applied: the store's root, whose factories say their own repositories.
 * @param s The request's services, its caller and the place it is answered in.
 */
const placeOf = (s: Served) => ({ home: s.home });

export const proposalsHandlers = readsBounded(Api, 'proposals', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answeredWriteIn(namespace, async (s) => {
          const read = await s.inRequest(proposalsListed(namespace, query.fieldSelector, placeOf(s)));
          const page = listed('Proposal', read.items, queryOf(query));
          const list = { ...page, metadata: { ...page.metadata, resourceVersion: read.resourceVersion } };
          return table ? proposalTable(list) : list;
        }),
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(proposalGet(s.caller, namespace, name, placeOf(s)))),
    )
    .handle('create', ({ params: { namespace }, payload, query }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(proposeProgram(s.caller, namespace, payload, placeOf(s), query.dryRun === 'All'))),
    )
    .handle('undo', ({ params: { namespace, name }, payload }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(undoProgram(s.caller, namespace, name, placeOf(s), payload))),
    )
    .handle('approve', ({ params: { namespace, name }, payload }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(approveProgram(s.caller, namespace, name, placeOf(s), payload?.decided))),
    )
    .handle('decline', ({ params: { namespace, name }, payload }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(declineProgram(s.caller, namespace, name, payload?.message, payload?.decided))),
    ),
);
