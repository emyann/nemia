/**
 * The ungranted calls group's handlers (`objects`' `UngrantedCallsGroup`): the calls no role granted, counted, store-wide
 * (`/api/ungrantedcalls`) or those whose request reached a factory (`/api/namespaces/<ns>/ungrantedcalls`), and one by the name the list
 * gave it. Read only where the roles are (`ACCESS_RESOURCES`: the admin's), through the package's Ungranted door.
 */
import { ungrantedCallGet, ungrantedCallsList, ungrantedCallTable } from 'agent-orchestrator';
import { Api } from 'objects';
import { listed } from '../definitions/served.ts';
import { queryOf } from '../factory/parts/index.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered, answeredIn } from '../objects/refused.ts';
import { listOrTable } from '../objects/table.ts';

export const ungrantedCallsHandlers = readsBounded(Api, 'ungrantedcalls', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered(async (s) => listed('UngrantedCall', await s.inRequest(ungrantedCallsList(null)), queryOf(query))),
        ungrantedCallTable,
      ),
    )
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answeredIn(namespace, async (s) => listed('UngrantedCall', await s.inRequest(ungrantedCallsList(namespace)), queryOf(query))),
        ungrantedCallTable,
      ),
    )
    .handle('getAll', ({ params: { name } }) => answered((s) => s.inRequest(ungrantedCallGet(null, name))))
    .handle('get', ({ params: { namespace, name } }) => answeredIn(namespace, (s) => s.inRequest(ungrantedCallGet(namespace, name)))),
);
