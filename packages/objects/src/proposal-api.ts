/**
 * The group of the factory's proposals (`ProposalsGroup`), in a factory's
 * namespace, added to the one `Api` (`api.ts`) beside the others.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { Conflict, dryRunQuery, InternalError, Forbidden, Invalid, listQuery, NotFound, Unauthorized } from './api-errors.ts';
import { Proposal, ProposalApprove, ProposalCreate, ProposalDecline, ProposalList, ProposalListed, ProposalUndo } from './proposal.ts';
import { Table } from './table.ts';

/** An object a namespace holds, by its namespace and its name. */
const cardParams = {
  namespace: Schema.String.annotate({ description: "The factory's namespace." }),
  name: Schema.String.annotate({ description: "The object's name in the namespace." }),
};

/**
 * The query of a list of proposals: a list's (`listQuery`), and `fieldSelector`, the proposals in one phase, in Kubernetes' spelling:
 * `status.phase=<phase>` (or `==`), or every other phase by `!=`; an empty one, or none, every proposal. Any other is refused `Invalid`,
 * naming the forms it takes.
 */
const proposalListQuery = {
  ...listQuery,
  fieldSelector: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "A fieldSelector in Kubernetes' spelling that keeps the proposals in one phase (status.phase=waiting, or ==), or in every other (status.phase!=applied); empty or absent, every proposal.",
    }),
  ),
};

/** A namespace, for a list in it. */
const namespaceParams = { namespace: cardParams.namespace };

/** The proposals and a page of them, named so that the document holds each as a component. */
const ProposalObject = Proposal.annotate({ identifier: 'Proposal' });
const ProposalListObject = ProposalList.annotate({ identifier: 'ProposalList' });
/** What a write answers: the proposal whole, or as a list serves it where the request asks `Prefer: return=minimal`. */
const ProposalListedObject = ProposalListed.annotate({ identifier: 'ProposalListed' });
/** What a write that files a proposal answers, with a 201: shared, so the document holds one component of each. */
const ProposalCreated = [
  ProposalObject.pipe(Schema.annotate({ httpApiStatus: 201 })),
  ProposalListedObject.pipe(HttpApiSchema.status(201)),
] as const;
const ProposalWritten = [ProposalObject, ProposalListedObject] as const;
/** A page of proposals, or the same page as a `Table` where the request asks for one, as the agents'. */
const ProposalListOrTable = [ProposalListObject, Table] as const;

/** What a proposal's verbs refuse with: an object's refusals, a caller refused or unknown, and a write that failed. */
const proposalErrors = [NotFound, Conflict, Invalid, Forbidden, Unauthorized, InternalError];

/**
 * A factory's proposals, in its namespace: listed (and watched), read, made by any caller of the factory, approved by the person or by an
 * agent at auto whose roles grant the approval and every change, declined by the person, and undone by a new proposal of any caller.
 * Who calls is the request's session token (`Authorization: Bearer`), none being the person.
 */
export class ProposalsGroup extends HttpApiGroup.make('proposals').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/proposals', {
    params: namespaceParams,
    query: proposalListQuery,
    success: ProposalListOrTable,
    error: proposalErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's proposals in its namespace, a page at a time, read by anyone; ?fieldSelector=status.phase=<phase> keeps those in one phase. Answers a ProposalList, or the same page as a Table where the request asks for one: a row per proposal, none of its objects.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/proposals/:name', {
    params: cardParams,
    success: ProposalObject,
    error: proposalErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's proposals by its name: the change of its definitions or wiring it proposes, who proposed it and where it stands. Answers the Proposal.",
  ),
  HttpApiEndpoint.post('create', '/api/namespaces/:namespace/proposals', {
    params: namespaceParams,
    query: { dryRun: dryRunQuery },
    payload: ProposalCreate,
    success: ProposalCreated,
    error: proposalErrors,
  }).annotate(
    OpenApi.Description,
    "Proposes a change of a factory's definitions or wiring, from any caller of the factory, who is read off the request's session token and never off the body. An object carries its spec whole or, for a Workflow, an Agent or a Skill, edits in its place: exact replacements the server makes on the definition's text at the resourceVersion named, an old text absent or found twice refused with nothing filed. The proposal answered holds each object whole. With ?dryRun=All every check runs and nothing is filed: the answer is the Proposal as it would be filed, or the same refusal. Answers the Proposal with a 201.",
  ),
  HttpApiEndpoint.post('undo', '/api/namespaces/:namespace/proposals/:name/undo', {
    params: cardParams,
    payload: ProposalUndo,
    success: ProposalCreated,
    error: proposalErrors,
  }).annotate(
    OpenApi.Description,
    "Proposes undoing a factory's applied proposal: a new proposal, from the caller read off the request's session token, that puts back each object as it stood before (status.before) at its version now and removes each object the proposal made. Refused 409 for a proposal that has not applied. Answers the new Proposal with a 201.",
  ),
  HttpApiEndpoint.post('approve', '/api/namespaces/:namespace/proposals/:name/approve', {
    params: cardParams,
    payload: [ProposalApprove, Schema.Null],
    success: ProposalWritten,
    error: proposalErrors,
  }).annotate(
    OpenApi.Description,
    "Approves a factory's proposal, by the person or by an agent at auto whose roles grant the approval and every change, under a confirmed rule, and applies it at once where it is due. A user who does not hold own-proposals, wider-access or factory-instruction is refused its own proposal, one that widens access or one that changes the factory's instruction, a setting it is written from included (Forbidden, reason Ungranted). The body may be left out, or say in decided whose decision it was, which is the caller's statement and no proof, kept in status.approvedBy.decided and said on the feed. Answers the Proposal as it stands after.",
  ),
  HttpApiEndpoint.post('decline', '/api/namespaces/:namespace/proposals/:name/decline', {
    params: cardParams,
    payload: [ProposalDecline, Schema.Null],
    success: ProposalWritten,
    error: proposalErrors,
  }).annotate(
    OpenApi.Description,
    "Declines a factory's proposal, by the person alone. The body may be left out, or say why in message and whose decision it was in decided, the caller's statement and no proof, each kept in status.declinedBy and said on the feed. Answers the Proposal as it stands after.",
  ),
) {}
