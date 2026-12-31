/**
 * The auth group's handlers (`objects`' `AuthGroup`): who the caller is, and whether it may do a call, as Kubernetes answers them.
 * - `GET /api/selfsubjectreview` — the name and groups the api knows the request's caller by. A user is its name, a session is
 *   `system:<what its token was minted for>:<its factory, or store>:<its name>`, and every caller is in `system:authenticated`. It writes
 *   nothing, so no write record keeps it; `system:discovery` grants it to every caller.
 * - `POST /api/selfsubjectaccessreviews` — for each call asked about, the judgement the call itself would get (`callReviewed`) and the
 * roles that would allow it, a program factories share asked about as the program of the call's factory where it serves it. It writes
 * nothing either: no call asked about is among the ungranted ones.
 */
import { Effect } from 'effect';
import { callerActingIn, callReviewed, Invalid, reviewOf } from 'agent-orchestrator';
import { Api, REVIEWED_MOST, type ResourceAttributes, type SelfSubjectAccessReview } from 'objects';
import { grantCallerOf, reviewedCallOf, runFactoryOf, unnamedIn } from '../caller/index.ts';
import type { Served } from '../layer.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered } from '../objects/refused.ts';

/** Where the asked calls are in the body, as a refusal names them. */
const ASKED = 'payload.spec.resourceAttributes';

/** The refusal of the call `asked`, the `index`th, whose `key` names what no role rule can. */
const unnamed = (asked: ResourceAttributes, index: number, { key, verbs }: NonNullable<ReturnType<typeof unnamedIn>>) => {
  const field = `${ASKED}[${index}].${key}`;
  const fix =
    key === 'verb'
      ? `give one it takes, ${verbs.join(' or ')}`
      : 'give one a role rule names, as runs, or runs with the sub-resource approve (nemia get clusterroles admin -o yaml lists them)';
  return new Invalid({
    message: `${field} is ${JSON.stringify(asked[key] ?? '')}, which no role rule can name there: ${fix}.`,
    details: { causes: [{ reason: 'FieldValueNotSupported', field }] },
  });
};

/** The run `asked` names, or null where it is a call on no run, or on every one. */
const runAsked = ({ resource, name }: ResourceAttributes) => (resource === 'runs' && name !== undefined && name !== '' ? name : null);

/** The calls `asked` as the api judges them, refused whole where they are too many or one is a call no role rule can name. */
const callsOf = async (asked: readonly ResourceAttributes[], s: Served) => {
  if (asked.length > REVIEWED_MOST)
    throw new Invalid({
      message: `${ASKED} holds ${asked.length} calls, and one review answers at most ${REVIEWED_MOST}: ask the rest in another.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: ASKED }] },
    });
  const runs = await s.inRequest(Effect.forEach(asked, (one) => runFactoryOf(runAsked(one), s.caller)));
  return asked.map((one, index) => {
    const wrong = unnamedIn(one);
    if (wrong !== undefined) throw unnamed(one, index, wrong);
    const call = reviewedCallOf(one, runs[index] ?? null);
    if (call === undefined) throw new Error(`no endpoint is found for ${ASKED}[${index}], which a role rule names`);
    return call;
  });
};

export const authHandlers = readsBounded(Api, 'auth', (handlers) =>
  handlers
    .handle('whoami', () => answered(async (s) => reviewOf(s.caller)))
    .handle('canI', ({ payload: { spec } }) =>
      answered(async (s) => {
        const calls = await callsOf(spec.resourceAttributes, s);
        const decisions = await s.inRequest(
          Effect.forEach(calls, ({ request, held, everywhere }) => {
            const caller = callerActingIn(s.caller, request.factory);
            const serves = caller.kind === 'user' ? undefined : caller.shared?.serves;
            return callReviewed(request, grantCallerOf(caller), held, everywhere, serves);
          }),
        );
        const { userInfo } = reviewOf(s.caller).status;
        return {
          apiVersion: 'nemia/v1',
          kind: 'SelfSubjectAccessReview',
          spec,
          status: { userInfo, decisions },
        } satisfies SelfSubjectAccessReview;
      }),
    ),
);
