/**
 * The secrets group's handlers (`objects`' `Api`): a factory's Secrets as objects in its namespace — a page of them, one — with which keys
 * are set, when and by whom, and which are awaited and by what; a key's value set, under the name an audit entry gives its caller, or
 * removed; and a Secret removed, answered with who still names it. None answers a value, and no refusal repeats one. An agent's or a step's
 * session is refused every write before it comes here (`callJudged`). The reads and the writes are the package's
 * (`src/secret/object.verb.ts`).
 */
import { removeSecret, reviewOf, secretObject, secretObjects, secretTable, setSecretKey, unsetSecretKey } from 'agent-orchestrator';
import { Api, DRY_RUN_ALL } from 'objects';
import { listed } from '../../definitions/served.ts';
import { readsBounded } from '../../objects/answer-bound.ts';
import { answered, answeredWrite } from '../../objects/refused.ts';
import { listOrTable } from '../../objects/table.ts';
import { factoryNamed, queryOf } from './parts.ts';

/** The route of the Secret `name` of `namespace`, and of a key of it where one is given, as a refusal says it. */
const routeOf = (method: string, namespace: string, name?: string, key?: string) =>
  `${method} /api/namespaces/${namespace}/secrets${name === undefined ? '' : `/${name}`}${key === undefined ? '' : `/keys/${key}`}`;

export const secretsHandlers = readsBounded(Api, 'secrets', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answered(async (s) => {
          factoryNamed(routeOf('GET', namespace), namespace, 'params.namespace');
          return listed('Secret', await s.inRequest(secretObjects(namespace)), queryOf(query));
        }),
        secretTable,
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answered((s) => {
        factoryNamed(routeOf('GET', namespace, name), namespace, 'params.namespace');
        return s.inRequest(secretObject(namespace, name));
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answeredWrite((s) => {
        factoryNamed(routeOf('DELETE', namespace, name), namespace, 'params.namespace');
        return s.inRequest(removeSecret(namespace, name));
      }),
    )
    .handle('setKey', ({ params: { namespace, name, key }, payload: { value }, query }) =>
      answeredWrite((s) => {
        factoryNamed(routeOf('PUT', namespace, name, key), namespace, 'params.namespace');
        return s.inRequest(
          setSecretKey({ factory: namespace, name, key, value }, query.dryRun === DRY_RUN_ALL, reviewOf(s.caller).status.userInfo.username),
        );
      }),
    )
    .handle('unsetKey', ({ params: { namespace, name, key } }) =>
      answeredWrite((s) => {
        factoryNamed(routeOf('DELETE', namespace, name, key), namespace, 'params.namespace');
        return s.inRequest(unsetSecretKey(namespace, name, key));
      }),
    ),
);
