/**
 * The one definition of what the api serves of the objects (`Api`): the handlers the api builds from it, the clients that read through
 * it and the OpenAPI document it writes (`OpenApi.fromApi(Api)`) are all made from this, so no layer keeps a shape of its own. Each
 * endpoint says what it does on itself (`OpenApi.Description`), in the api's words.
 *
 * Its groups each live in the file of their concept: `runs` (`run-api.ts`), `steps` (`step-api.ts`), `cards` (`card-api.ts`), the
 * factory and its parts (`factory-api.ts`, its Secrets in `secret-api.ts`, its volumes in `volume-api.ts`), the definitions
 * (`definition-api.ts`), `proposals` (`proposal-api.ts`), the roles and their bindings (`role-api.ts`), and the machine's
 * (`server-api.ts`, `nemia-api.ts`, `readiness.ts`, `upgrade.ts`, `pairing.ts`, `token.ts`).
 * Every refusal is an object with one key, `error`, the sentence that says what to do next; a Conflict carries the `users` that hold
 * the thing too.
 *
 * Here, cluster-scoped beside the factories: group `templates`, the templates Nemia builds in, and each one's documents as the
 * definitions' Schemas; group `subscriptions`, the feed's subscriptions; group `events`, the feed's lines, each in the namespace of the
 * factory it names, a daemon's and the store's that name none in no namespace; and group `discovery`, `GET /api`: every resource the
 * groups serve, its scope and verbs.
 *
 * The runs, the cards, the factories, a factory's MCP servers, the agents and the skills are each listed as their `<Kind>List`, or as
 * the same page's `Table` where the request asks for one (`TABLE_ACCEPT`): two successes of one status. A watch answers no Table.
 */
import { Schema } from 'effect';
import { Table } from './table.ts';
import { HttpApi, HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { TemplateList } from './template.ts';
import {
  BadRequest,
  Conflict,
  definitionErrors,
  dryRunQuery,
  InternalError,
  Forbidden,
  Invalid,
  listQuery,
  NotFound,
  objectErrors,
  Unauthorized,
  Unjudged,
  WriteFailed,
} from './api-errors.ts';
import { namespaceParams, cardParams, templateParams, documentParams, subscriptionParams, eventNameParams } from './api-params.ts';
import { ProposalsGroup } from './proposal-api.ts';
import { CatalogsGroup } from './catalog-api.ts';
import { AddOnsGroup } from './add-on-api.ts';
import { PlacesGroup } from './place-api.ts';
import { ClusterRoleBindingsGroup, ClusterRolesGroup, RoleBindingsGroup, RolesGroup } from './role-api.ts';
import { RunsGroup } from './run-api.ts';
import { FilesGroup } from './file-api.ts';
import { StepsGroup } from './step-api.ts';
import { NemiaGroup } from './nemia-api.ts';
import { Subscription, SubscriptionList } from './subscription.ts';
import { Event, EventList } from './event.ts';
import { KINDS, type Kind } from './words.ts';
import { APIResourceList } from './discovery.ts';
import { ServerGroup, Subscribed, SubscriptionWrite, Unsubscribed } from './server-api.ts';
import { ReadinessGroup } from './readiness.ts';
import { FoldersGroup } from './folders.ts';
import { UpgradesGroup } from './upgrade.ts';
import { LinksGroup, PairingsGroup } from './pairing.ts';
import { SessionGroup } from './session.ts';
import { TokensGroup } from './token.ts';
import { ProductsGroup } from './product-api.ts';
import { UngrantedCallsGroup } from './ungranted.ts';
import { UsersGroup } from './user.ts';
import { AuditGroup } from './audit.ts';
import { AuthGroup } from './auth.ts';
import { ViewsGroup } from './view-api.ts';
import { CardsGroup } from './card-api.ts';
import {
  FactoriesGroup,
  HiresGroup,
  LibraryAddsGroup,
  McpServersGroup,
  ProgramsGroup,
  SchedulesGroup,
  SkillUsesGroup,
  TriggersGroup,
} from './factory-api.ts';
import { SecretsGroup } from './secret-api.ts';
import { VolumesGroup } from './volume-api.ts';
import {
  AgentListObject,
  AgentObject,
  AgentsGroup,
  SkillListObject,
  SkillObject,
  SkillsGroup,
  WorkflowListObject,
  WorkflowObject,
  WorkflowsGroup,
} from './definition-api.ts';
import { Program, ProgramList } from './program.ts';
import { FactoryTemplateGroup, TemplateObject } from './factory-template-api.ts';
export { BadRequest, Conflict, InternalError, Forbidden, Invalid, NotFound, Unauthorized, Unjudged, WriteFailed };

export { KINDS, type Kind };

/** The cluster's templates, subscriptions and the feed's events, and a page of each, named so that the document holds each. */
const TemplateListObject = TemplateList.annotate({ identifier: 'TemplateList' });
const SubscriptionObject = Subscription.annotate({ identifier: 'Subscription' });
const SubscriptionListObject = SubscriptionList.annotate({ identifier: 'SubscriptionList' });
const EventObject = Event.annotate({ identifier: 'Event' });
const EventListObject = EventList.annotate({ identifier: 'EventList' });

/**
 * The templates, which no namespace holds: those Nemia builds in, listed and read by name, and those a catalog lists, read alone by
 * `<name>@<catalog>` at the commit the catalog read; and each one's documents, its workflows, agents and skills, rendered with its
 * settings' defaults and served in the Schemas a namespace serves them in, with origin `builtin`.
 */
class TemplatesGroup extends HttpApiGroup.make('templates').add(
  HttpApiEndpoint.get('listAll', '/api/templates', {
    query: listQuery,
    success: [TemplateListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the templates Nemia builds in, which no namespace holds, a page at a time. Answers a TemplateList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/templates/:name', { params: templateParams, success: TemplateObject, error: objectErrors }).annotate(
    OpenApi.Description,
    "Reads one template by its name: its version, the instruction and rules it gives a factory, its settings, the agent it hires into each step, and for a catalog's its commit and trust label. Answers the Template. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('workflows', '/api/templates/:name/workflows', {
    params: templateParams,
    query: listQuery,
    success: [WorkflowListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a template's workflows, rendered with its settings' defaults and served as a namespace serves them, with origin builtin. Answers a WorkflowList, or the same page as a Table where the request asks for one. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('workflow', '/api/templates/:name/workflows/:doc', {
    params: documentParams,
    success: WorkflowObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one workflow of a template, rendered with its settings' defaults, its steps filled by the template's hires as in a factory applied from it. Answers the Workflow. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('agents', '/api/templates/:name/agents', {
    params: templateParams,
    query: listQuery,
    success: [AgentListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a template's agents, rendered with its settings' defaults and served as a namespace serves them, with origin builtin. Answers an AgentList, or the same page as a Table where the request asks for one. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('agent', '/api/templates/:name/agents/:doc', {
    params: documentParams,
    success: AgentObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one agent of a template, rendered with its settings' defaults. Answers the Agent. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('skills', '/api/templates/:name/skills', {
    params: templateParams,
    query: listQuery,
    success: [SkillListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a template's skills, rendered with its settings' defaults and served as a namespace serves them, with origin builtin. Answers a SkillList, or the same page as a Table where the request asks for one. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('skill', '/api/templates/:name/skills/:doc', {
    params: documentParams,
    success: SkillObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one skill of a template, rendered with its settings' defaults. Answers the Skill. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('programs', '/api/templates/:name/programs', {
    params: templateParams,
    query: listQuery,
    success: [ProgramList, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a template's programs, the long-lived commands the daemon keeps running for each factory made from it, a page at a time. Answers a ProgramList, or the same page as a Table where the request asks for one. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
  HttpApiEndpoint.get('program', '/api/templates/:name/programs/:doc', {
    params: documentParams,
    success: Program,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one program of a template: the line it runs and the conditions it writes. Answers the Program. The template's name may be <name>@<catalog>: it is then read at the commit the catalog read, which is fetched the first time.",
  ),
) {}

/**
 * The feed's subscriptions, which no namespace holds, listed and read; and a long-lived task given one (`nemia apply -f
 * subscription.yaml`), and one taken
 * away (`nemia delete subscriptions/<name>`).
 */
class SubscriptionsGroup extends HttpApiGroup.make('subscriptions').add(
  HttpApiEndpoint.get('listAll', '/api/subscriptions', {
    query: listQuery,
    success: [SubscriptionListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists the feed's subscriptions, which no namespace holds, a page at a time. Answers a SubscriptionList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/subscriptions/:name', {
    params: subscriptionParams,
    success: SubscriptionObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of the feed's subscriptions by its name: the long-lived task it feeds and what of the feed it carries. Answers the Subscription.",
  ),
  HttpApiEndpoint.put('put', '/api/subscriptions/:name', {
    params: subscriptionParams,
    payload: SubscriptionWrite,
    query: { dryRun: dryRunQuery },
    success: Subscribed,
    error: [...objectErrors, InternalError],
  }).annotate(
    OpenApi.Description,
    "Makes or rewrites a long-lived task's subscription to the feed under the name in the path: the lines its selectors and scope keep, said to it from the feed's end, in digests where asked. It gives the feed to a long-lived task of this store's engine alone, and is no way for a client outside it to be told of the feed. Answers Subscribed, the subscription as written. With ?dryRun=All every check runs and nothing is written: the answer is Subscribed as it would be, or the same refusal.",
  ),
  HttpApiEndpoint.delete('unsubscribe', '/api/subscriptions/:name', {
    params: subscriptionParams,
    success: Unsubscribed,
    error: [...objectErrors, InternalError],
  }).annotate(OpenApi.Description, 'Takes a subscription away, removing its file. Answers Unsubscribed, its name.'),
) {}

/**
 * The feed's lines as events, in the order they were written: all of them, or a namespace's, those of the factory they name; and one by
 * its name, the byte its line starts at — a daemon's or the store's that names no factory in no namespace.
 */
class EventsGroup extends HttpApiGroup.make('events').add(
  HttpApiEndpoint.get('listAll', '/api/events', { query: listQuery, success: [EventListObject, Table], error: objectErrors }).annotate(
    OpenApi.Description,
    "Lists the feed's lines as events, every one, in the order they were written, a page at a time; with watch=true and a resourceVersion, a stream from that byte. Answers an EventList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/events', {
    params: namespaceParams,
    query: listQuery,
    success: [EventListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists the feed's lines as events in one namespace, those naming its factory, in the order they were written, a page at a time. Answers an EventList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('getAll', '/api/events/:name', { params: eventNameParams, success: EventObject, error: objectErrors }).annotate(
    OpenApi.Description,
    "Reads one of the feed's lines as an event by its name, the byte its line starts at, a daemon's or the store's that names no factory among them. Answers the Event.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/events/:name', {
    params: cardParams,
    success: EventObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of the feed's lines as an event by its name, the byte its line starts at, in the namespace of the factory it names. Answers the Event.",
  ),
) {}

/** The api's discovery: every resource it serves, read off this definition (Kubernetes' `/api`, for Nemia's one group version). */
export class DiscoveryGroup extends HttpApiGroup.make('discovery').add(
  HttpApiEndpoint.get('resources', '/api', {
    query: {
      resource: Schema.optionalKey(
        Schema.String.annotate({
          description:
            'One resource to answer alone with its fields, by its plural or singular, and a field of it to answer that field and those under it: skilluses, skilluses.spec. Left out, every resource is listed, without its fields.',
        }),
      ),
    },
    success: APIResourceList.annotate({ identifier: 'APIResourceList' }),
    error: NotFound,
  }).annotate(
    OpenApi.Description,
    "Reads every resource the api serves, read off its own definition: each one's name, singular, kind, scope and verbs, as Kubernetes' /api says them; with ?resource=, that one alone and its fields, each with its type and what it means. Answers APIResourceList.",
  ),
) {}

/**
 * The plural each kind is served by, its paths' collection (`/api/<plural>` and `/api/namespaces/<namespace>/<plural>`): the name of the
 * group that serves it, read off the group (but the AddOn's, whose group is `addOns`).
 */
export const RESOURCE_PLURALS = {
  Run: RunsGroup.identifier,
  Card: CardsGroup.identifier,
  Factory: FactoriesGroup.identifier,
  McpServer: McpServersGroup.identifier,
  Schedule: SchedulesGroup.identifier,
  Trigger: TriggersGroup.identifier,
  Hire: HiresGroup.identifier,
  LibraryAdd: LibraryAddsGroup.identifier,
  SkillUse: SkillUsesGroup.identifier,
  Volume: VolumesGroup.identifier,
  Secret: SecretsGroup.identifier,
  Workflow: WorkflowsGroup.identifier,
  Agent: AgentsGroup.identifier,
  Skill: SkillsGroup.identifier,
  Template: TemplatesGroup.identifier,
  AddOn: 'addons',
  Place: PlacesGroup.identifier,
  Program: ProgramsGroup.identifier,
  Product: ProductsGroup.identifier,
  UngrantedCall: UngrantedCallsGroup.identifier,
  User: UsersGroup.identifier,
  Subscription: SubscriptionsGroup.identifier,
  Event: EventsGroup.identifier,
  Proposal: ProposalsGroup.identifier,
  Role: RolesGroup.identifier,
  ClusterRole: ClusterRolesGroup.identifier,
  RoleBinding: RoleBindingsGroup.identifier,
  ClusterRoleBinding: ClusterRoleBindingsGroup.identifier,
  Catalog: CatalogsGroup.identifier,
} as const satisfies { readonly [K in Kind]: string };

/** Everything the api serves as objects. */
export const Api = HttpApi.make('nemia')
  .add(RunsGroup)
  .add(FilesGroup)
  .add(StepsGroup)
  .add(CardsGroup)
  .add(FactoriesGroup)
  .add(McpServersGroup)
  .add(SchedulesGroup)
  .add(TriggersGroup)
  .add(HiresGroup)
  .add(LibraryAddsGroup)
  .add(SkillUsesGroup)
  .add(SecretsGroup)
  .add(VolumesGroup)
  .add(WorkflowsGroup)
  .add(AgentsGroup)
  .add(SkillsGroup)
  .add(TemplatesGroup)
  .add(FactoryTemplateGroup)
  .add(AddOnsGroup)
  .add(PlacesGroup)
  .add(ProgramsGroup)
  .add(SubscriptionsGroup)
  .add(EventsGroup)
  .add(ProposalsGroup)
  .add(RolesGroup)
  .add(ClusterRolesGroup)
  .add(RoleBindingsGroup)
  .add(ClusterRoleBindingsGroup)
  .add(ProductsGroup)
  .add(UngrantedCallsGroup)
  .add(UsersGroup)
  .add(CatalogsGroup)
  .add(ViewsGroup)
  .add(DiscoveryGroup)
  .add(ServerGroup)
  .add(NemiaGroup)
  .add(ReadinessGroup)
  .add(FoldersGroup)
  .add(UpgradesGroup)
  .add(PairingsGroup)
  .add(LinksGroup)
  .add(TokensGroup)
  .add(AuthGroup)
  .add(SessionGroup)
  .add(AuditGroup);

/** The groups `Api` holds. */
type GroupsOf<A> = A extends HttpApi.HttpApi<string, infer G> ? G : never;

/** Each endpoint of a group as `<group>.<endpoint>`. */
type EndpointNamesOf<G> =
  G extends HttpApiGroup.HttpApiGroup<infer Id extends string, infer E, boolean>
    ? E extends { readonly identifier: infer N extends string }
      ? `${Id}.${N}`
      : never
    : never;

/**
 * The name of an endpoint of `Api`, `<group>.<endpoint>` (`runs.hold`, `server.wait`): what a link to one is typed by, so that a name no
 * endpoint has does not compile.
 */
export type ApiEndpointName = EndpointNamesOf<GroupsOf<typeof Api>>;

/** Each GET endpoint of a group as `<group>.<endpoint>`. */
type GetNamesOf<G> =
  G extends HttpApiGroup.HttpApiGroup<infer Id extends string, infer E, boolean>
    ? E extends { readonly identifier: infer N extends string; readonly method: 'GET' }
      ? `${Id}.${N}`
      : never
    : never;

/**
 * The name of a GET endpoint of `Api`, a read: what the table of how each read is bounded (`READS`) is keyed by, so that a read the `Api`
 * gains with no word on its bound does not compile.
 */
export type ApiGetName = GetNamesOf<GroupsOf<typeof Api>>;
