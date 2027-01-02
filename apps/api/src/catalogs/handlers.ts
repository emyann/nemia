/**
 * The catalogs' group's handlers (`objects`' `Api`): the catalogs listed and read by anyone, answering the record the store kept
 * at its last read, never the repository. Every write — add, trust label, read again, plugin install and update, remove — is `admin`'s
 * alone (`MACHINE_RESOURCES`): a caller whose roles do not grant it is refused `Forbidden`, `ungranted`, the api's 403. A label that
 * vouches for a catalog nobody vouched for takes the role `unvouched-code` besides, which the owner holds and `admin` does not give: add
 * and put hand their handler the request's caller for it.
 */
import {
  CATALOGS_ADD,
  CATALOGS_TRUST,
  CATALOGS_UPDATE,
  PLUGINS_INSTALL,
  PLUGINS_UPDATE,
  catalogGet,
  catalogRemove,
  catalogsList,
  catalogTable,
  withRequestCaller,
} from 'agent-orchestrator';
import { Api } from 'objects';
import { queryOf } from '../factory/parts/index.ts';
import { listed } from '../definitions/served.ts';
import { listOrTable } from '../objects/table.ts';
import { answered, answeredWrite } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';

export const catalogsHandlers = readsBounded(Api, 'catalogs', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered(async (s) => listed('Catalog', await s.inRequest(catalogsList), queryOf(query))),
        catalogTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(catalogGet(name))))
    .handle('add', ({ payload }) => answeredWrite((s) => s.inRequest(withRequestCaller(s.caller)(CATALOGS_ADD.handler(payload)))))
    .handle('put', ({ params: { name }, query, payload: { metadata, spec } }) =>
      answeredWrite((s) =>
        s.inRequest(
          withRequestCaller(s.caller)(
            CATALOGS_TRUST.handler({
              name,
              trust: spec.trust,
              source: spec.source,
              ...(spec.ref === undefined ? {} : { ref: spec.ref }),
              ...(metadata.resourceVersion === undefined ? {} : { resourceVersion: metadata.resourceVersion }),
              ...query,
            }),
          ),
        ),
      ),
    )
    .handle('update', ({ params: { name } }) => answeredWrite((s) => s.inRequest(CATALOGS_UPDATE.handler({ name }))))
    .handle('install', ({ params: { name }, payload: { plugin } }) =>
      answeredWrite((s) => s.inRequest(PLUGINS_INSTALL.handler({ catalog: name, plugin }))),
    )
    .handle('updatePlugin', ({ params: { name, plugin }, payload }) =>
      answeredWrite((s) =>
        s.inRequest(
          PLUGINS_UPDATE.handler({
            catalog: name,
            plugin,
            ...(payload.dryRun === undefined ? {} : { dryRun: payload.dryRun }),
            ...(payload.discardEdits === undefined ? {} : { discardEdits: payload.discardEdits }),
          }),
        ),
      ),
    )
    .handle('delete', ({ params: { name } }) => answeredWrite((s) => s.inRequest(catalogRemove(name)))),
);
