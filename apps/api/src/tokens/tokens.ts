/**
 * The tokens group's handlers (`objects`' `TokensGroup`): the standing tokens listed, minted and retired, each by the person alone
 * (`personOnly`), through the package's entries (`TOKEN_LS`, `TOKEN_ADD`, `TOKEN_RM`) run with `inRequest`, each refusal answered by the
 * one map (`answeredWrite`, objects/refused.ts).
 * - `GET /api/tokens` — the standing tokens the store keeps, by name and holder, never a token or its digest.
 * - `POST /api/tokens` — a token minted under `name`, the person's, or with `roles` an agent's (`agent`, left out, is named after the
 *   token), bound to `factory` (store-wide where left out), holding `roles` (each a ClusterRole or a Role of the factory) and expiring
 *   at `expiresAt` (left out: never); answered 201 with the token, this once. 409 for a name already kept, 422 for a name that is none, a
 * factory with no roles, an agent with no role, a Role with no factory, a role that is not kept, or an
 * `expiresAt` that is no time after now.
 * - `DELETE /api/tokens/:name` — the token named retired: a request presenting it is refused from then on. 404 for none of that name.
 *
 * Each 403 (`Forbidden`, reason `person-only`) unless the caller is the person: a token an agent holds never mints another, lists the
 * others or retires one.
 */
import { Invalid, TOKEN_ADD, TOKEN_LS, TOKEN_RM } from 'agent-orchestrator';
import { Api } from 'objects';
import { personOnly } from '../caller/index.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { answeredWrite } from '../objects/refused.ts';

export const tokensHandlers = readsBounded(Api, 'tokens', (handlers) =>
  handlers
    .handle('list', () =>
      answeredWrite((s) => {
        personOnly(s, 'GET /api/tokens', '`nemia token ls`');
        return s.inRequest(TOKEN_LS.handler({}));
      }),
    )
    .handle('mint', ({ payload }) =>
      answeredWrite((s) => {
        personOnly(s, 'POST /api/tokens', `\`nemia token add ${payload.name}\``);
        const { roles, ...rest } = payload;
        const odd = (roles ?? []).find((role) => role.name.includes(',') || role.name !== role.name.trim());
        if (odd !== undefined)
          throw new Invalid({
            message: `the role name "${odd.name}" holds a comma or surrounding spaces, and names no one role: name each role alone, as roles: [{ kind: "ClusterRole", name: "view" }].`,
          });
        const named = (kind: 'ClusterRole' | 'Role') =>
          (roles ?? [])
            .filter((role) => role.kind === kind)
            .map((role) => role.name)
            .join(',');
        return s.inRequest(
          TOKEN_ADD.handler({
            ...rest,
            ...(named('ClusterRole') === '' ? {} : { clusterroles: named('ClusterRole') }),
            ...(named('Role') === '' ? {} : { roles: named('Role') }),
          }),
        );
      }),
    )
    .handle('retire', ({ params }) =>
      answeredWrite((s) => {
        personOnly(s, `DELETE /api/tokens/${params.name}`, `\`nemia token rm ${params.name}\``);
        return s.inRequest(TOKEN_RM.handler({ name: params.name }));
      }),
    ),
);
