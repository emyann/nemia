/**
 * The schedules group's handlers (`objects`' `Api`): a factory's schedules as objects, in its namespace, each named by its workflow — a
 * page of them (`scheduleList`), one (`scheduleObject`), the runs they fired read through the app's memo (`ReadMemo.records.factories`),
 * so a warm read reads no finished run's record — written (`nemia apply -f schedule.yaml -n <factory>`) and taken back
 * (`nemia delete schedules/<workflow>`), each entry
 * called by its `input` and answered with what it wrote and the cron it replaced (`written`).
 */
import { FACTORY_SCHEDULE, FACTORY_UNSCHEDULE, scheduleList, scheduleObject, scheduleTable } from 'agent-orchestrator';
import { listOrTable } from '../../objects/table.ts';
import { Api } from 'objects';
import type { Served } from '../../layer.ts';
import { factoryNamed, queryOf } from './parts.ts';
import { answered } from '../../objects/refused.ts';
import { readsBounded } from '../../objects/answer-bound.ts';

/** The schedule `name` of `namespace`, read now, the runs it fired through the app's memo. */
const scheduleIn = (s: Served, namespace: string, name: string) =>
  s.inRequest(scheduleObject(s.home, namespace, name, s.memo.records.factories));

export const schedulesHandlers = readsBounded(Api, 'schedules', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answered((s) => {
          factoryNamed(`GET /api/namespaces/${namespace}/schedules`, namespace, 'params.namespace');
          return s.inRequest(scheduleList(s.home, namespace, queryOf(query), s.memo.records.factories));
        }),
        scheduleTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answered(async (s) => {
        factoryNamed(`GET /api/namespaces/${namespace}/schedules/${name}`, namespace, 'params.namespace');
        return scheduleIn(s, namespace, name);
      }),
    )
    .handle('put', ({ params: { namespace, name }, payload }) =>
      answered(async (s) => {
        factoryNamed(`PUT /api/namespaces/${namespace}/schedules/${name}`, namespace, 'params.namespace');
        const { file, replaced } = await s.inRequest(FACTORY_SCHEDULE.handler({ factory: namespace, workflow: name, ...payload }));
        return { ...(await scheduleIn(s, namespace, name)), written: { file, was: replaced?.cron ?? null } };
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answered(async (s) => {
        factoryNamed(`DELETE /api/namespaces/${namespace}/schedules/${name}`, namespace, 'params.namespace');
        const schedule = await scheduleIn(s, namespace, name);
        const { file } = await s.inRequest(FACTORY_UNSCHEDULE.handler({ factory: namespace, workflow: name }));
        return { ...schedule, written: { file } };
      }),
    ),
);
