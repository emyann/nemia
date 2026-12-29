/**
 * The add-ons group's handlers (`objects`' `Api`): the add-ons Nemia builds in, which no namespace holds, listed and read as objects
 * (`addOnList`, `addOnObject`), and each one's picture as its bytes (`addOnIcon`), read only. Each program runs over the request's own
 * services (`inRequest`), so the builtin folder is the app's.
 */
import { Effect } from 'effect';
import { addOnIcon, addOnList, addOnObject, addOnTable } from 'agent-orchestrator';
import { Api } from 'objects';
import { listOrTable } from '../objects/table.ts';
import { queryOf } from '../factory/parts/parts.ts';
import { answered } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { servedFile } from '../objects/served-file.ts';

export const addOnsHandlers = readsBounded(Api, 'addOns', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered((s) => s.inRequest(addOnList(queryOf(query)))),
        addOnTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(addOnObject(name))))
    .handle('icon', ({ params: { name } }) =>
      answered((s) => s.inRequest(addOnIcon(name))).pipe(Effect.map(({ file, bytes }) => servedFile(file, bytes, 'private, no-cache'))),
    ),
);
