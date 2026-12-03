/**
 * What each of Nemia's three built-in store-wide roles grants (agent-orchestrator, src/role/builtin.ts, `builtinGrants`), Kubernetes'
 * user-facing ClusterRoles `view`, `edit` and `admin`: whether the role grants one verb on one resource of the api's vocabulary (a
 * resource as a rule writes it, a plural or `<plural>/<sub-resource>`, and one of `RESOURCE_VERBS`). `admin` grants every pair; `edit`
 * every pair but those on what grants or reveals access (`access`: the role kinds, delegations, tokens and the like, each a plural, which
 * covers its sub-resources too); `view` the reads (get, list, watch) of the rest. As in Kubernetes, only `admin` reaches roles and
 * bindings, and `view` reads no secret. Each built-in ClusterRole's rules are this answered over every pair of the vocabulary. Pure.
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

const builtinGrantsSpec = spec<(role: BuiltinRoleName, resource: string, verb: ResourceVerb, access: readonly string[]) => boolean>({
  ensures: {
    adminGrantsEverything: {
      description: 'admin grants every verb on every resource, access included',
      condition: ({ input: [role], output }) => role !== 'admin' || output,
    },
    onlyAdminGrantsAccess: {
      description: 'Nothing built in but admin grants any verb on what grants or reveals access, nor on its sub-resources',
      condition: ({ input: [role, resource, , access], output }) => role === 'admin' || !isAccess(resource, access) || !output,
    },
    viewNeverWrites: {
      description: 'view grants no verb that writes: only get, list and watch',
      condition: ({ input: [role, , verb], output }) => role !== 'view' || reads(verb) || !output,
    },
    editWritesTheRest: {
      description: 'edit grants every verb on every resource that is not access',
      condition: ({ input: [role, resource, , access], output }) => role !== 'edit' || isAccess(resource, access) || output,
    },
    viewReadsTheRest: {
      description: 'view grants every read of every resource that is not access',
      condition: ({ input: [role, resource, verb, access], output }) =>
        role !== 'view' || !reads(verb) || isAccess(resource, access) || output,
    },
  },
});

/** `builtinGrants`'s type, which `src/role/builtin.ts` takes: whether a built-in role grants a verb on a resource. */
export type BuiltinGrants = Implementation<typeof builtinGrantsSpec>;
