/**
 * The hires group's handlers (`objects`' `Api`): a factory's Hires as objects, in its namespace, one per step it offers, named
 * `<workflow>.<step>` — a page of them (`hireList`), one (`hireObject`) — an agent hired into the step (`nemia apply -f
 * hire.yaml -n <factory>`) and fired
 * from it (`nemia delete hires/<name>`), each answered with what it wrote and the agent it replaced or fired (`written`). A
 * name two steps join to is
 * read and written by neither: `Conflict`, naming both and the fix.
 */
import { Effect } from 'effect';
import { FACTORY_FIRE, FACTORY_HIRE, hireList, hireObject, hireTable } from 'agent-orchestrator';
import { listOrTable } from '../../objects/table.ts';
import { Api } from 'objects';
import type { Served } from '../../layer.ts';
import { factoryNamed, previewedIf, queryOf } from './parts.ts';
import { answered } from '../../objects/refused.ts';
import { readsBounded } from '../../objects/answer-bound.ts';

/** The Hire `name` of `namespace`, read now. */
const hireIn = (s: Served, namespace: string, name: string) => s.inRequest(hireObject(s.home, namespace, name));

export const hiresHandlers = readsBounded(Api, 'hires', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answered((s) => {
          factoryNamed(`GET /api/namespaces/${namespace}/hires`, namespace, 'params.namespace');
          return s.inRequest(hireList(s.home, namespace, queryOf(query)));
        }),
        hireTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answered(async (s) => {
        factoryNamed(`GET /api/namespaces/${namespace}/hires/${name}`, namespace, 'params.namespace');
        return hireIn(s, namespace, name);
      }),
    )
    .handle('put', ({ params: { namespace, name }, payload, query }) =>
      answered(async (s) => {
        factoryNamed(`PUT /api/namespaces/${namespace}/hires/${name}`, namespace, 'params.namespace');
        const { spec } = await hireIn(s, namespace, name);
        const step = `${spec.workflow}/${spec.step}`;
        return s.inRequest(
          previewedIf(
            query.dryRun,
            Effect.gen(function* () {
              const { file, replaced } = yield* FACTORY_HIRE.handler({ factory: namespace, agent: payload.agent, step });
              return { ...(yield* hireObject(s.home, namespace, name)), written: { file, was: replaced } };
            }),
          ),
        );
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answered(async (s) => {
        factoryNamed(`DELETE /api/namespaces/${namespace}/hires/${name}`, namespace, 'params.namespace');
        const { spec } = await hireIn(s, namespace, name);
        const { file, fired } = await s.inRequest(FACTORY_FIRE.handler({ factory: namespace, step: `${spec.workflow}/${spec.step}` }));
        return { ...(await hireIn(s, namespace, name)), written: { file, was: fired } };
      }),
    ),
);
