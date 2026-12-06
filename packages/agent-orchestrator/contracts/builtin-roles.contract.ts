/**
 * What each of Nemia's three built-in store-wide roles grants (agent-orchestrator, src/role/builtin.ts, `builtinGrants`), Kubernetes'
 * user-facing ClusterRoles `view`, `edit` and `admin`: whether the role grants one verb on one resource of the api's vocabulary (a
 * resource as a rule writes it, a plural or `<plural>/<sub-resource>`, and one of `RESOURCE_VERBS`). `admin` grants every pair; `edit`
 * every pair but those on what grants or reveals access (`access`: the role kinds, tokens and the like, each a plural, which covers its
 * sub-resources too) and those that answer what waits on a person (`answers`: a step approved or tried again, a proposal approved or
 * declined, each a sub-resource); `view` the reads (get, list, watch) of the rest. As in Kubernetes, only `admin` reaches roles and
 * bindings, and `view` reads no secret. An answer is `admin`'s alone, so a role that acts but does not answer (`edit`) and one that also
 * answers (`admin`) are told apart by the roles, with no level beside them. Each built-in ClusterRole's rules are this answered over every
 * pair of the vocabulary. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceVerb } from 'objects';

/** The names of the built-in store-wide roles, Kubernetes' user-facing ClusterRoles. */
export type BuiltinRoleName = 'view' | 'edit' | 'admin';

/** Whether `verb` only reads: get, list or watch. */
const reads = (verb: ResourceVerb) => verb === 'get' || verb === 'list' || verb === 'watch';

/** Whether `resource` is one of `access`, or a sub-resource of one (`tokens` covers `tokens/<sub>`). */
const isAccess = (resource: string, access: readonly string[]) =>
  access.some((a) => resource === a || (resource.startsWith(a) && resource.charAt(a.length) === '/'));

/** Whether `resource` is one of `answers`, each a resource as a rule writes it (`runs/approve`), matched whole. */
const isAnswer = (resource: string, answers: readonly string[]) => answers.includes(resource);

/** Whether `resource` is neither access nor an answer: what `edit` writes and `view` reads. */
const isRest = (resource: string, access: readonly string[], answers: readonly string[]) =>
  !isAccess(resource, access) && !isAnswer(resource, answers);

const builtinGrantsSpec = spec<
  (role: BuiltinRoleName, resource: string, verb: ResourceVerb, access: readonly string[], answers: readonly string[]) => boolean
>({
  ensures: {
    adminGrantsEverything: {
      description: 'admin grants every verb on every resource, access and answers included',
      condition: ({ input: [role], output }) => role !== 'admin' || output,
    },
    onlyAdminGrantsAccess: {
      description: 'Nothing built in but admin grants any verb on what grants or reveals access, nor on its sub-resources',
      condition: ({ input: [role, resource, , access], output }) => role === 'admin' || !isAccess(resource, access) || !output,
    },
    onlyAdminAnswers: {
      description: 'Nothing built in but admin grants any verb on an answer to what waits on a person: edit acts but does not answer',
      condition: ({ input: [role, resource, , , answers], output }) => role === 'admin' || !isAnswer(resource, answers) || !output,
    },
    viewNeverWrites: {
      description: 'view grants no verb that writes: only get, list and watch',
      condition: ({ input: [role, , verb], output }) => role !== 'view' || reads(verb) || !output,
    },
    editWritesTheRest: {
      description: 'edit grants every verb on every resource that is neither access nor an answer',
      condition: ({ input: [role, resource, , access, answers], output }) =>
        role !== 'edit' || !isRest(resource, access, answers) || output,
    },
    viewReadsTheRest: {
      description: 'view grants every read of every resource that is neither access nor an answer',
      condition: ({ input: [role, resource, verb, access, answers], output }) =>
        role !== 'view' || !reads(verb) || !isRest(resource, access, answers) || output,
    },
  },
});

/** `builtinGrants`'s type, which `src/role/builtin.ts` takes: whether a built-in role grants a verb on a resource. */
export type BuiltinGrants = Implementation<typeof builtinGrantsSpec>;
