/** The API frame: metadata, errors, discovery, the client, reads, watch, tables, events and files. */
export { API_VERSION, DEFAULT_NAMESPACE, ListMeta, ObjectMeta, PATH_NAME_MOST, listOf } from './meta.ts';
export { type ApiShape, type EndpointKeys, type EndpointShape, UNTAKEN_QUERY, endpointKeysOf, endpointOf } from './endpoint-keys.ts';
export { jsonBodied } from './write-body.ts';
export { stepField, stepOfField } from './step-field.ts';
export { suggestionLine, wordAt } from './cause-fix.ts';
export { Answered, apiClient, type ApiClient, type ApiClientOptions, READ_BOUND_MS, timedOut, uploadBoundMs } from './api-client.ts';
export {
  Api,
  type ApiEndpointName,
  type ApiGetName,
  BadRequest,
  Conflict,
  InternalError,
  Invalid,
  KINDS,
  type Kind,
  NotFound,
  Forbidden,
  Unauthorized,
  Unjudged,
  WriteFailed,
  DiscoveryGroup,
  RESOURCE_PLURALS,
} from './api.ts';
export { GraphEdge, GraphNode, ObjectGraph } from './graph.ts';
export { Subscription, SubscriptionList, SubscriptionScope, SubscriptionSpec, SubscriptionStatus } from './subscription.ts';
export { Event, EventBlocker, EventInvolved, EventList, EventRequest } from './event.ts';
export { AnyObjectList, BookmarkObject, WatchedObject, watchEventOf } from './watch.ts';
export {
  APIResource,
  APIResourceList,
  type ApiRoute,
  type KindPlural,
  type Resource,
  type RouteMethod,
  kindRoutesOf,
  resourcesOf,
  routeOf,
} from './discovery.ts';
export {
  APPLY_RULES,
  applyPlanOf,
  applyReadOf,
  type ApplyEndpoint,
  type ApplyObject,
  type ApplyRequests,
  type ApplyServed,
  type ApplyUnplanned,
  type ApplyUnread,
  type ApplyWrite,
  type MadeBy,
} from './apply.ts';
export { deletedKindOf, deleteSwitchesOf, factoryDeleteQuery, productsFateOf, runDeleteQuery } from './delete-switches.ts';
export type { DeletedKind, DeleteSwitches, DeleteSwitchesVerdict, ProductsFate } from '../contracts/delete-switches.contract.ts';
export { type FieldRow, fieldRowsOf } from './explain.ts';
export { endpointsOfVerbs, kindRouteOf, type KindAsk, type KindRoute, type KindScope } from './kind-route.ts';
export { METADATA_ACCEPT, PartialAnswer, PartialObjectMetadata, wholeOf } from './partial.ts';
export { keysPicked, keysWith, keyUnheld, keyUnknown } from './keys-asked.ts';
export { Table, TABLE_ACCEPT, TableColumnDefinition, TableRow, tableLines, type TableAsked, pagesWithoutTable } from './table.ts';
export {
  Gone,
  NotAcceptable,
  ReadFailed,
  RequestEntityTooLarge,
  Status,
  StatusCause,
  StatusDetails,
  UnsupportedMediaType,
} from './api-errors.ts';
export { CARD_FILES_BYTES_MOST, CARD_FILES_MOST, PICTURE_TYPES, type PictureMediaType } from './file.ts';
export { UploadLink, UploadLinkRequest } from './file-api.ts';
export { FILE_DIGEST, FILE_ID_PREFIX, FILE_KEPT_FOR, FILE_LIMIT, FileObject, FilePointer } from './file.ts';
export {
  ANSWER_MOST,
  BODY_PAGE,
  CHECK_OUTPUT_PAGE,
  DAEMON_LOG_PAGE,
  LIST_PAGE,
  LOG_TAIL,
  PROGRAM_LOG_PAGE,
  STEP_FILES_PAGE,
  type PageBounds,
} from './reads.ts';
export { READS, type ReadBound, type ReadShape, readsUnbounded, SHORT_FIELD, TRANSCRIPT_PAGE } from './reads.ts';
export { DEFINITION_MATCHES_PAGE } from './reads.ts';
export { REPOSITORY_COMMITS_PAGE, REPOSITORY_FILES_PAGE, REPOSITORY_LINES_PAGE, REPOSITORY_MATCHES_PAGE } from './reads.ts';
export { includedOf } from './included.ts';
export { getReadsOf, type GetRead, type ReadReason, readsUnlinked, UNLINKED_READS, unlinkedReadsOf } from './read-verbs.ts';
export type { UnlinkedBreak, UnlinkedBreakReason } from './read-verbs.ts';
export { refusedIn, type RefusedPlace } from './refused.ts';
export { pageJudged, pageRefusedAs, type PageAnswered } from './list-page.ts';
export { LISTED_WITHOUT, RETURN_MINIMAL, asListed, filesHeld, filesLeftOut, prefersMinimal } from './listed.ts';
