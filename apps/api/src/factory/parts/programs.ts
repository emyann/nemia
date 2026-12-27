/**
 * The programs group's handlers (`objects`' `Api`): a factory's programs as objects, in its namespace — a page of them (`programList`),
 * one (`programObject`) — each with where its task runs now, read off the engine: its phase, its restarts and since when; and a page of
 * what one printed (`programLog`).
 */
import { isRefusal, programList, programLog, programObject, programTable } from 'agent-orchestrator';
import { listOrTable } from '../../objects/table.ts';
import { Api, ReadFailed } from 'objects';
import { factoryNamed, queryOf } from './parts.ts';
import { answered } from '../../objects/refused.ts';
import { readsBounded } from '../../objects/answer-bound.ts';

export const programsHandlers = readsBounded(Api, 'programs', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answered((s) => {
          factoryNamed(`GET /api/namespaces/${namespace}/programs`, namespace, 'params.namespace');
          return s.inRequest(programList(s.e, s.home, namespace, queryOf(query)));
        }),
        programTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answered((s) => {
        factoryNamed(`GET /api/namespaces/${namespace}/programs/${name}`, namespace, 'params.namespace');
        return s.inRequest(programObject(s.e, s.home, namespace, name));
      }),
    )
    .handle('log', ({ params: { namespace, name }, query }) =>
      answered(async (s) => {
        factoryNamed(`GET /api/namespaces/${namespace}/programs/${name}/log`, namespace, 'params.namespace');
        try {
          return await s.inRequest(programLog(s.e, s.home, namespace, name, query));
        } catch (err) {
          if (isRefusal(err)) throw err;
          const why = err instanceof Error ? err.message : String(err);
          throw new ReadFailed({
            message: `Could not read what the program ${name} of the factory ${namespace} printed: ${why}. Ask again; GET /api/namespaces/${namespace}/programs/${name} says whether it runs.`,
          });
        }
      }),
    ),
);
