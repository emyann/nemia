/**
 * The places group's handlers (`objects`' `Api`): the places Nemia builds in, which no namespace holds, listed and read as objects
 * (`placeList`, `placeObject`), read only. Each program runs over the request's own services (`inRequest`), so the place is the app's.
 */
import { placeList, placeObject, placeTable } from 'agent-orchestrator';
import { Api } from 'objects';
import { queryOf } from '../factory/parts/index.ts';
import { listOrTable } from '../objects/table.ts';
import { answered } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';

export const placesHandlers = readsBounded(Api, 'places', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered((s) => s.inRequest(placeList(s.home, queryOf(query)))),
        placeTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(placeObject(s.home, name)))),
);
