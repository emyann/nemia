/**
 * The users group's handlers (`objects`' `UsersGroup`): the users, each name a standing token signs in or a binding names, with its
 * tokens (never a token or its digest) and its roles, listed (`/api/users`) and read by name. No record of a user is kept: they are
 * folded from the tokens and the bindings. Read only where the roles are (`ACCESS_RESOURCES`: the admin's).
 */
import { userGet, usersList, userTable } from 'agent-orchestrator';
import { Api } from 'objects';
import { listed } from '../definitions/served.ts';
import { queryOf } from '../factory/parts/index.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered } from '../objects/refused.ts';
import { listOrTable } from '../objects/table.ts';

export const usersHandlers = readsBounded(Api, 'users', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered(async (s) => listed('User', await s.inRequest(usersList), queryOf(query))),
        userTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(userGet(name)))),
);
