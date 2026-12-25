/**
 * The role bindings' and cluster role bindings' groups' handlers (`objects`' `Api`): a factory's RoleBindings in its namespace, and the
 * store-wide ClusterRoleBindings. Listed and read by anyone; written whole and removed as the caller's roles grant, a write
 * only where the caller holds
 * every rule of the role it binds (`Forbidden`, `escalates`);
 * `?dryRun=All` runs every check and writes nothing. A removal answers the object it removed.
 */
import {
  roleBindingsList,
  roleBindingGet,
  roleBindingPut,
  roleBindingRemove,
  clusterRoleBindingsList,
  clusterRoleBindingGet,
  clusterRoleBindingPut,
  clusterRoleBindingRemove,
  roleBindingTable,
} from 'agent-orchestrator';
import { listOrTable } from '../objects/table.ts';
import { Api } from 'objects';
import { queryOf } from '../factory/parts/index.ts';
import { listed } from '../definitions/served.ts';
import { answered, answeredWrite, answeredWriteIn } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';

export const roleBindingsHandlers = readsBounded(Api, 'rolebindings', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answeredWriteIn(namespace, async (s) => listed('RoleBinding', await s.inRequest(roleBindingsList(namespace)), queryOf(query))),
        roleBindingTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) => answeredWriteIn(namespace, (s) => s.inRequest(roleBindingGet(namespace, name))))
    .handle('put', ({ params: { namespace, name }, payload, query }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(roleBindingPut(s.caller, namespace, name, payload, query.dryRun === 'All'))),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, (s) => s.inRequest(roleBindingRemove(s.caller, namespace, name))),
    ),
);

export const clusterRoleBindingsHandlers = readsBounded(Api, 'clusterrolebindings', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered(async (s) => listed('ClusterRoleBinding', await s.inRequest(clusterRoleBindingsList), queryOf(query))),
        roleBindingTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(clusterRoleBindingGet(name))))
    .handle('put', ({ params: { name }, payload, query }) =>
      answeredWrite((s) => s.inRequest(clusterRoleBindingPut(s.caller, name, payload, query.dryRun === 'All'))),
    )
    .handle('delete', ({ params: { name } }) => answeredWrite((s) => s.inRequest(clusterRoleBindingRemove(s.caller, name)))),
);
