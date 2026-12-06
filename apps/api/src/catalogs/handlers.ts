/**
 * The catalogs' group's handlers (`objects`' `Api`): the catalogs listed and read by anyone, answering the record the store kept at its
 * last read, never the repository. Every write — add, trust label, read again, plugin install and update, remove — is the person's
 * alone: an agent's token is
 * refused `Forbidden`, `person-only`, the api's 403, so no agent labels a catalog official.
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
} from 'agent-orchestrator';
import { Api } from 'objects';
import { queryOf } from '../factory/parts/index.ts';
import { listed } from '../definitions/served.ts';
import { personOnly } from '../caller/index.ts';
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
    .handle('add', ({ payload }) =>
      answeredWrite((s) => {
        personOnly(s, 'POST /api/catalogs', `\`nemia catalogs add ${payload.source}\``);
        return s.inRequest(CATALOGS_ADD.handler(payload));
      }),
    )
    .handle('put', ({ params: { name }, payload: { metadata, spec } }) =>
      answeredWrite((s) => {
        personOnly(s, `PUT /api/catalogs/${name}`, `\`nemia catalogs trust ${name} ${spec.trust}\``);
        return s.inRequest(
          CATALOGS_TRUST.handler({
            name,
            trust: spec.trust,
            source: spec.source,
            ...(spec.ref === undefined ? {} : { ref: spec.ref }),
            ...(metadata.resourceVersion === undefined ? {} : { resourceVersion: metadata.resourceVersion }),
          }),
        );
      }),
    )
    .handle('update', ({ params: { name } }) =>
      answeredWrite((s) => {
        personOnly(s, `POST /api/catalogs/${name}/update`, `\`nemia catalogs update ${name}\``);
        return s.inRequest(CATALOGS_UPDATE.handler({ name }));
      }),
    )
    .handle('install', ({ params: { name }, payload: { plugin } }) =>
      answeredWrite((s) => {
        personOnly(s, `POST /api/catalogs/${name}/install`, `\`nemia plugins add ${plugin}@${name}\``);
        return s.inRequest(PLUGINS_INSTALL.handler({ catalog: name, plugin }));
      }),
    )
    .handle('updatePlugin', ({ params: { name, plugin }, payload }) =>
      answeredWrite((s) => {
        personOnly(s, `POST /api/catalogs/${name}/plugins/${plugin}/update`, `\`nemia plugins update ${plugin}@${name}\``);
        return s.inRequest(
          PLUGINS_UPDATE.handler({
            catalog: name,
            plugin,
            ...(payload.dryRun === undefined ? {} : { dryRun: payload.dryRun }),
            ...(payload.discardEdits === undefined ? {} : { discardEdits: payload.discardEdits }),
          }),
        );
      }),
    )
    .handle('delete', ({ params: { name } }) =>
      answeredWrite((s) => {
        personOnly(s, `DELETE /api/catalogs/${name}`, `\`nemia delete catalog ${name}\``);
        return s.inRequest(catalogRemove(name));
      }),
    ),
);
