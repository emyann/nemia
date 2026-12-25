/**
 * What each of Nemia's three built-in store-wide roles grants (agent-orchestrator, src/role/builtin.ts, `builtinGrants`), Kubernetes'
 * user-facing ClusterRoles `view`, `edit` and `admin`: whether the role grants one verb on one resource of the api's vocabulary (a
 * resource as a rule writes it, a plural or `<plural>/<sub-resource>`, and one of `RESOURCE_VERBS`). None of the three grants answering a
 * gate that names a role (`gates`), so such a gate is never held through one of them. Of the rest, `admin` grants every pair; `edit`
 * every pair but those on what grants or reveals access (`access`: the role kinds, tokens, the folders of the machine's disk and the
 * like, each a plural, which covers its sub-resources too), those that answer what waits on a person (`answers`: a step approved or tried
 * again, a proposal approved or declined, each a sub-resource), and the writes of what acts on the machine outside every factory
 * (`machine`: catalogs and their plugins, a need's fix, a harness's turn, an upgrade, a new repository, each covering its sub-resources);
 * `view` the reads (get, list, watch) of every resource but access and answers, the machine's among them. As in Kubernetes, only `admin`
 * reaches roles and bindings, and `view` reads no secret. An answer is `admin`'s alone, so a role that acts but does not answer (`edit`)
 * and one that also answers (`admin`) are told apart by the roles, with no level beside them. Each built-in ClusterRole's rules are this
 * answered over every pair of the vocabulary. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceVerb } from 'objects';

/** The names of the built-in store-wide roles, Kubernetes' user-facing ClusterRoles. */
export type BuiltinRoleName = 'view' | 'edit' | 'admin';

/** Whether `verb` only reads: get, list or watch. */
const reads = (verb: ResourceVerb) => verb === 'get' || verb === 'list' || verb === 'watch';

/** Whether `resource` is one of `under`, or a sub-resource of one (`tokens` covers `tokens/<sub>`). */
const isUnder = (resource: string, under: readonly string[]) =>
  under.some((a) => resource === a || (resource.startsWith(a) && resource.charAt(a.length) === '/'));

/** Whether `resource` is one of `answers`, each a resource as a rule writes it (`runs/approve`), matched whole. */
const isAnswer = (resource: string, answers: readonly string[]) => answers.includes(resource);

/** Whether `resource` is neither access, nor an answer, nor the answer of a gate that names a role: what `view` reads. */
const isReadable = (resource: string, access: readonly string[], answers: readonly string[], gates: readonly string[]) =>
  !isUnder(resource, access) && !isAnswer(resource, answers) && !gates.includes(resource);

/** Whether `verb` on `resource` is what `edit` grants: neither access nor an answer, and no write of the machine. */
const isEditable = (
  resource: string,
  verb: ResourceVerb,
  access: readonly string[],
  answers: readonly string[],
  machine: readonly string[],
  gates: readonly string[],
) => isReadable(resource, access, answers, gates) && (reads(verb) || !isUnder(resource, machine));

const builtinGrantsSpec = spec<
  (
    role: BuiltinRoleName,
    resource: string,
    verb: ResourceVerb,
    access: readonly string[],
    answers: readonly string[],
    machine: readonly string[],
    gates: readonly string[],
  ) => boolean
>({
  ensures: {
    noneAnswersAGateThatNamesARole: {
      description: 'Nothing built in for people, admin included, grants any verb on answering a gate that names a role',
      condition: ({ input: [, resource, , , , , gates], output }) => !gates.includes(resource) || !output,
    },
    adminGrantsTheRest: {
      description:
        'admin grants every verb on every resource but answering a gate that names a role: access, answers and the machine included',
      condition: ({ input: [role, resource, , , , , gates], output }) => role !== 'admin' || gates.includes(resource) || output,
    },
    onlyAdminGrantsAccess: {
      description: 'Nothing built in but admin grants any verb on what grants or reveals access, nor on its sub-resources',
      condition: ({ input: [role, resource, , access], output }) => role === 'admin' || !isUnder(resource, access) || !output,
    },
    onlyAdminAnswers: {
      description: 'Nothing built in but admin grants any verb on an answer to what waits on a person: edit acts but does not answer',
      condition: ({ input: [role, resource, , , answers], output }) => role === 'admin' || !isAnswer(resource, answers) || !output,
    },
    onlyAdminWritesTheMachine: {
      description: 'Nothing built in but admin grants a write of what acts on the machine outside every factory, nor of its sub-resources',
      condition: ({ input: [role, resource, verb, , , machine], output }) =>
        role === 'admin' || reads(verb) || !isUnder(resource, machine) || !output,
    },
    viewNeverWrites: {
      description: 'view grants no verb that writes: only get, list and watch',
      condition: ({ input: [role, , verb], output }) => role !== 'view' || reads(verb) || !output,
    },
    editWritesTheRest: {
      description: 'edit grants every verb on every resource that is neither access nor any answer, but a write of the machine',
      condition: ({ input: [role, resource, verb, access, answers, machine, gates], output }) =>
        role !== 'edit' || !isEditable(resource, verb, access, answers, machine, gates) || output,
    },
    viewReadsTheRest: {
      description: 'view grants every read of every resource that is neither access nor any answer, the machine’s included',
      condition: ({ input: [role, resource, verb, access, answers, , gates], output }) =>
        role !== 'view' || !reads(verb) || !isReadable(resource, access, answers, gates) || output,
    },
  },
});

/** `builtinGrants`'s type, which `src/role/builtin.ts` takes: whether a built-in role grants a verb on a resource. */
export type BuiltinGrants = Implementation<typeof builtinGrantsSpec>;

const adminAloneSpec = spec<(resource: string, verb: ResourceVerb, access: readonly string[], machine: readonly string[]) => boolean>({
  ensures: {
    accessAndTheMachinesWrites: {
      description:
        'A call is admin’s alone exactly where it reaches what grants or reveals access, or writes what acts on the machine outside every factory: what no access mode lets through ungranted',
      condition: ({ input: [resource, verb, access, machine], output }) =>
        output === (isUnder(resource, access) || (!reads(verb) && isUnder(resource, machine))),
    },
  },
});

/**
 * `adminAlone`'s type, which `src/role/builtin.ts` takes: whether a verb on a resource is admin's alone, beside the answers: the api
 * refuses such a call unless a role grants it, at every access mode, as it refuses a call the person keeps (`heldBy`).
 */
export type AdminAlone = Implementation<typeof adminAloneSpec>;
