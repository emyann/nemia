/**
 * The roles' and cluster roles' groups' handlers (`objects`' `Api`): a factory's Roles in its namespace, and the store-wide ClusterRoles,
 * Nemia's built-in view, edit and admin among them, by name. Listed and read by anyone; written whole and removed as the
 * caller's roles grant, a write
 * only where the caller holds every rule it writes (`Forbidden`, `escalates`), the api's 403, and a built-in name refused
 * (`Invalid`); `?dryRun=All` runs every check and writes nothing. A removal
 * answers the object it removed.
 */
import {
  rolesList,
  roleGet,
  rolePut,
  roleRemove,
  clusterRolesList,
  clusterRoleGet,
  clusterRolePut,
  clusterRoleRemove,
  roleTable,
} from 'agent-orchestrator';
import { listOrTable } from '../objects/table.ts';
import { Api } from 'objects';
import { queryOf } from '../factory/parts/index.ts';
import { listed } from '../definitions/served.ts';
import { answered, answeredWrite, answeredWriteIn } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';

export const rolesHandlers = readsBounded(Api, 'roles', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answeredWriteIn(namespace, async (s) => listed('Role', await s.inRequest(rolesList(namespace)), queryOf(query))),
        roleTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) => answeredWriteIn(namespace, (s) => s.inRequest(roleGet(namespace, name))))
    .handle('put', ({ params: { namespace, name }, payload, query }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(rolePut(s.caller, namespace, name, payload, query.dryRun === 'All'))),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(roleRemove(s.caller, namespace, name))),
    ),
);

export const clusterRolesHandlers = readsBounded(Api, 'clusterroles', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered(async (s) => listed('ClusterRole', await s.inRequest(clusterRolesList), queryOf(query))),
        roleTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(clusterRoleGet(name))))
    .handle('put', ({ params: { name }, payload, query }) =>
      answeredWrite((s) => s.inRequest(clusterRolePut(s.caller, name, payload, query.dryRun === 'All'))),
    )
    .handle('delete', ({ params: { name } }) => answeredWrite((s) => s.inRequest(clusterRoleRemove(s.caller, name)))),
);
