/**
 * The factories and their parts as groups of the `Api` (`api.ts`): the factories, which no namespace holds; and in each factory's
 * namespace its MCP servers (with the store's library of servers, in no namespace), schedules, hires, adds from the library and volumes.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { Table } from './table.ts';
import { PartialObjectMetadata } from './partial.ts';
import {
  Factory,
  FactoryAdopted,
  FactoryAdoptWrite,
  AllFactoryCommands,
  FactoryCommands,
  FactoryCreate,
  FactoryCreated,
  FactoryAdoptPlan,
  FactoryAddPlan,
  FactoryUpgradePlan,
  FactoryResolved,
  FactoryResolveWrite,
  FactoryWrite,
  FactoryUpgraded,
  FactoryUpgradeWrite,
  FactoryList,
  FactoryRemoved,
  FactoryWords,
  FactoryWordsWrite,
  FactoryTrusted,
} from './factory.ts';
import { DefinitionMatches } from './definition-matches.ts';
import { FactoryHome } from './factory-home.ts';
import { FactoryPermissions } from './factory-permissions.ts';
import {
  FactoryExport,
  FactoryExportLink,
  FactoryExportLinkRequest,
  FactoryImported,
  FactoryImportWrite,
  MOVE_CARDS,
} from './factory-move.ts';
import { Hire, HireList, HireWrite } from './hire.ts';
import { LibraryAdd, LibraryAddList, LibraryAddWrite } from './library.ts';
import { SkillUse, SkillUseList, SkillUseSpec } from './skill-use.ts';
import { McpServer, McpServerList, McpServerWrite, SignInCallback, SignInStarted, SignInState, SignedOut } from './mcp-server.ts';
import { Secret, SecretKeyWrite, SecretList, SecretRemoved } from './secret.ts';
import { Schedule, ScheduleList, ScheduleWrite } from './schedule.ts';
import { Trigger, TriggerList, TriggerWrite } from './trigger.ts';
import { Program, ProgramList, ProgramLog } from './program.ts';
import { PROGRAM_LOG_PAGE } from './reads.ts';
import { EDITABLE_KINDS } from './words-definition.ts';
import { Volume, VolumeApply, VolumeList } from './volume.ts';
import {
  cardParams,
  namespaceParams,
  factoryParams,
  factoryOwnParams,
  libraryParams,
  libraryAddParams,
  secretKeyParams,
  secretParams,
  skillUseParams,
} from './api-params.ts';
import { dryRunQuery, Forbidden, InternalError, listQuery, objectErrors, ReadFailed } from './api-errors.ts';
import { RepositoryCommits, RepositoryFile, RepositoryFiles, RepositoryLines, RepositoryMatches } from './repository.ts';
import { UngrantedRow } from './ungranted.ts';
import { ACCESS_MODES, FACTORY_INCLUDES } from './words.ts';

/** The body of `PUT /api/factories/:name/access`: the mode the factory is to be at. */
export const FactoryAccessSet = Schema.Struct({
  mode: Schema.Literals(ACCESS_MODES).annotate({
    description: 'What the factory is to do with a call no role grants: record it, or refuse it.',
  }),
}).annotate({ description: 'The access mode a factory is to be switched to.' });
export type FactoryAccessSet = typeof FactoryAccessSet.Type;

/**
 * What a switch of a factory's access mode answers: the mode it stands at after, whether the request only previewed, and, from the
 * Ungranted records, each kind of call that would now be refused, counted, by who made it.
 */
export const FactoryAccess = Schema.Struct({
  factory: Schema.String.annotate({ description: 'The factory whose mode it is.' }),
  mode: Schema.Literals(ACCESS_MODES).annotate({
    description: 'The mode the factory stands at after the request; on a dry run, the mode it would stand at, the stored one unchanged.',
  }),
  dryRun: Schema.Boolean.annotate({ description: 'Whether the request only previewed the switch: nothing was written.' }),
  refused: Schema.Array(UngrantedRow).annotate({
    description:
      'Each distinct call, from the Ungranted records, that no role grants now and that the factory would refuse at refuse, by who made it; empty at record.',
  }),
}).annotate({ description: "A factory's access mode and the calls it refuses." });
export type FactoryAccess = typeof FactoryAccess.Type;

/** The factory's kinds and a page of each, named so that the document holds each as a component. */
const FactoryObject = Factory.annotate({ identifier: 'Factory' });
const FactoryListObject = FactoryList.annotate({ identifier: 'FactoryList' });
const AllFactoryCommandsObject = AllFactoryCommands.annotate({ identifier: 'AllFactoryCommands' });
const FactoryCommandsObject = FactoryCommands.annotate({ identifier: 'FactoryCommands' });
const FactoryTrustedObject = FactoryTrusted.annotate({ identifier: 'FactoryTrusted' });
const FactoryRemovedObject = FactoryRemoved.annotate({ identifier: 'FactoryRemoved' });
const McpServerObject = McpServer.annotate({ identifier: 'McpServer' });
const McpServerListObject = McpServerList.annotate({ identifier: 'McpServerList' });
const PartialObjectMetadataObject = PartialObjectMetadata.annotate({ identifier: 'PartialObjectMetadata' });
const ScheduleObject = Schedule.annotate({ identifier: 'Schedule' });
const ScheduleListObject = ScheduleList.annotate({ identifier: 'ScheduleList' });
const TriggerObject = Trigger.annotate({ identifier: 'Trigger' });
const TriggerListObject = TriggerList.annotate({ identifier: 'TriggerList' });
const HireObject = Hire.annotate({ identifier: 'Hire' });
const HireListObject = HireList.annotate({ identifier: 'HireList' });
const LibraryAddObject = LibraryAdd.annotate({ identifier: 'LibraryAdd' });
const LibraryAddListObject = LibraryAddList.annotate({ identifier: 'LibraryAddList' });
const SkillUseObject = SkillUse.annotate({ identifier: 'SkillUse' });
const SkillUseListObject = SkillUseList.annotate({ identifier: 'SkillUseList' });
const VolumeObject = Volume.annotate({ identifier: 'Volume' });
const VolumeListObject = VolumeList.annotate({ identifier: 'VolumeList' });
const SecretObject = Secret.annotate({ identifier: 'Secret' });
const SecretListObject = SecretList.annotate({ identifier: 'SecretList' });
const SecretRemovedObject = SecretRemoved.annotate({ identifier: 'SecretRemoved' });
/** The factories and a factory's MCP servers, each a page or the same page as a `Table` where the request asks for one, as the cards. */
const FactoryListOrTable = [FactoryListObject, Table] as const;
const McpServerListOrTable = [McpServerListObject, Table] as const;

/**
 * The factories, which no namespace holds, and each one's rules, instruction and command lines; filed, written whole, made from a
 * template, taken over by one, previewed, upgraded and resolved.
 */
export class FactoriesGroup extends HttpApiGroup.make('factories').add(
  HttpApiEndpoint.get('listAll', '/api/factories', { query: listQuery, success: FactoryListOrTable, error: objectErrors }).annotate(
    OpenApi.Description,
    'Lists the factories, which no namespace holds, a page at a time, the default first; ?labelSelector= keeps those whose labels match. Answers a FactoryList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/factories/:name', {
    params: factoryParams,
    query: {
      include: Schema.optionalKey(
        Schema.Literals(FACTORY_INCLUDES).annotate({
          description:
            'A part the read answers beside the factory: settings, each setting it declares and what reads it, in status.settings.',
        }),
      ),
    },
    success: FactoryObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one factory by its name: its repositories, workflows, places, settings and status. With ?include=settings its status.settings holds each setting it declares with its type, its default, the value it holds and what of the factory reads it, and the files whose settings could not be read; a change is a proposal of the Factory naming that setting alone, at the version answered. Answers the Factory.',
  ),
  HttpApiEndpoint.put('put', '/api/factories/:name', {
    params: factoryParams,
    query: { dryRun: dryRunQuery },
    payload: FactoryWrite,
    success: FactoryObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a factory's spec whole, at the resourceVersion it was read at: the workflows it offers and the repository each works on, its harness settings, revisions policy, cost lines, label values, radius, first workflow and settings. A setting it adds, changes or leaves out is checked as a proposal's is (Invalid, naming the setting, where nothing declares it or its value is of another type); one left as it is never is, and one left out is taken off. It makes no factory (NotFound, naming nemia factory add) and changes none of its hires, volumes, template (Invalid, naming each: a Hire or a Volume is written by its own PUT, the template by nemia factory upgrade). Answers the Factory as it reads after, with the file written. With ?dryRun=All nothing is written: it runs every check the write runs and answers the Factory as the write would leave it, with the file it would write.",
  ),
  HttpApiEndpoint.put('setAccess', '/api/factories/:name/access', {
    params: factoryParams,
    query: { dryRun: dryRunQuery },
    payload: FactoryAccessSet,
    success: FactoryAccess,
    error: [...objectErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Switches a factory's access mode, record or refuse, which only the person writes. At refuse a call from a session, a command node or a program that no role grants is answered 403 (Forbidden, reason ungranted) and kept in the Ungranted records; at record it is answered as it always was and kept. Answers FactoryAccess: the mode and, from the Ungranted records, each kind of call that would now be refused, by agent, step or program. With ?dryRun=All nothing is written. The switch warns and never blocks. A factory the store does not list is NotFound, naming nemia get factories.",
  ),
  HttpApiEndpoint.get('words', '/api/factories/:name/words', {
    params: factoryParams,
    success: FactoryWords,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads a factory's words: its rules (the file they are kept in, their words, and why that file does not read) and its instruction (where it is kept, its words, why the file there does not read, and whether the store keeps text for it). Answers FactoryWords.",
  ),
  HttpApiEndpoint.put('putWords', '/api/factories/:name/words', {
    params: factoryParams,
    payload: FactoryWordsWrite,
    success: FactoryWords,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Writes one part of a factory's words, the one the body names: its rules, the text the store keeps for its instruction, or where its instruction is kept (place); null clears it. A body naming none or more than one part is refused (Invalid), and writes nothing. Answers FactoryWords as they read now, with removed on the part a clear took off.",
  ),
  HttpApiEndpoint.get('commands', '/api/factories/:name/commands', {
    params: factoryParams,
    success: FactoryCommandsObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads the command lines a person types for a factory, built off the command table: each of its verbs with the factory's name filled in, and the line that takes back each schedule and volume. Answers FactoryCommands.",
  ),
  HttpApiEndpoint.get('commandsAll', '/api/factorycommands', { success: AllFactoryCommandsObject, error: objectErrors }).annotate(
    OpenApi.Description,
    "Reads the command lines of every factory in one answer: the default factory included, in the order the factories list gives, each as the factory's own commands read answers it. Answers AllFactoryCommands.",
  ),
  HttpApiEndpoint.delete('delete', '/api/factories/:name', {
    params: factoryParams,
    success: FactoryRemovedObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Removes a factory: its file, and the folder of the instruction and rules the store kept for it; a trust given to its places is left. Answers FactoryRemoved.',
  ),
  HttpApiEndpoint.post('trust', '/api/factories/:name/trust', {
    params: factoryParams,
    success: FactoryTrustedObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Trusts a factory's places again where the store runs, asking each harness that keeps a trust. Answers FactoryTrusted, what was asked for each place.",
  ),
  HttpApiEndpoint.post('create', '/api/factories', {
    payload: FactoryCreate,
    query: { dryRun: dryRunQuery },
    success: [FactoryCreated, FactoryAddPlan],
    error: [...objectErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Files a new factory with the volumes the body names, none at all included, each a folder of this machine by its whole path or a git URL it clones, its writable ones trusted unless the body says not to. With a template in the body, makes the factory from it, its settings from the body's sets, the template kept under the store once the factory is filed. Answers FactoryCreated, with the template, where it is read and the tree the factory runs from where it was made from one. A template a catalog lists, <name>@<catalog>, is pinned to the commit the catalog read, and made only by the plan its preview printed: with ?dryRun=All nothing is filed and nothing sent is kept, and it answers FactoryAddPlan, the template, what it installs, its digest and the line that makes the factory, a read. A plan that says personOnly is refused to an agent's session (Forbidden, reason PersonOnly).",
  ),
  HttpApiEndpoint.get('export', '/api/factories/:name/export', {
    params: factoryParams,
    query: {
      cards: Schema.optionalKey(
        Schema.Literals(MOVE_CARDS).annotate({
          description: "Whether the factory's cards follow it to another store (follow, the default) or stay on the source (stay).",
        }),
      ),
      link: Schema.optionalKey(
        Schema.String.annotate({ description: 'The secret of an export link, in its url already, which stands in for a token once.' }),
      ),
    },
    success: FactoryExport,
    error: [...objectErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Reads a factory whole for another store to file, its cards following it unless ?cards=stay; nothing of the source is written. Answers FactoryExport. Read at an export link's url it needs no token: a link the store does not keep is NotFound, one of another factory Forbidden, one used or lapsed Conflict, and whatever is answered for its own factory spends it.",
  ),
  HttpApiEndpoint.post('exportLink', '/api/factories/:name/export/link', {
    params: factoryParams,
    payload: FactoryExportLinkRequest,
    success: FactoryExportLink,
    error: [...objectErrors, Forbidden, InternalError],
  }).annotate(
    OpenApi.Description,
    "Makes a link that reads this factory's export with no token, as whoever asks for it here: used once, within ten minutes. The export is made first, so a factory no move takes is refused here and no link is made. Answers FactoryExportLink, once: its url, when it lapses, the command line that saves the export as a file, and what stays on this store. To move the factory, save the export, send that file to the namespace default of the other store (upload_link there), then import it there by the File's id. Nothing of this store is changed: remove the factory here once it runs there, and delete the saved file, which holds its whole folder.",
  ),
  HttpApiEndpoint.get('home', '/api/factories/:name/home', {
    params: factoryParams,
    success: FactoryHome.annotate({ identifier: 'FactoryHome' }),
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads a factory's home whole, as a run copies it: every file of its tree's home/ and the digest a run's copy is named by, for a client to render read-only. Answers FactoryHome.",
  ),
  HttpApiEndpoint.get('permissions', '/api/factories/:name/permissions', {
    params: factoryParams,
    success: FactoryPermissions.annotate({ identifier: 'FactoryPermissions' }),
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads a factory's permissions whole: the permission rules of the settings files of its home and each volume with which sessions read each, and for each step of each workflow it runs, its agent, fence, skills and MCP servers. Answers FactoryPermissions.",
  ),
  HttpApiEndpoint.get('search', '/api/factories/:name/search', {
    params: factoryParams,
    query: {
      pattern: Schema.String.annotate({
        description:
          "What a line holds to match: a regular expression as JavaScript's RegExp reads it, \\d, \\b and lookarounds among them; or the text itself with fixed.",
      }),
      fixed: Schema.optionalKey(Schema.String.annotate({ description: 'true to read pattern as the text itself, no character special.' })),
      ignoreCase: Schema.optionalKey(Schema.String.annotate({ description: 'true to match upper and lower case alike.' })),
      kind: Schema.optionalKey(
        Schema.Literals(EDITABLE_KINDS).annotate({ description: 'Searches the definitions of this kind alone; absent, all three.' }),
      ),
      limit: listQuery.limit,
      continue: Schema.optionalKey(
        Schema.String.annotate({ description: 'The token the page before answered, to read the page after it; absent, the first page.' }),
      ),
    },
    success: DefinitionMatches,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Searches a factory's own workflows, agents and skills, those a proposal can change, for the lines that match, a page at a time: a builtin's, the library's and a repository's are not searched. The regular expressions are JavaScript's, where a repository's search reads git's. Answers DefinitionMatches, each line by its definition's kind, name and version and the step or file that holds it, as an edit of a proposal names them.",
  ),
  HttpApiEndpoint.post('import', '/api/factories/:name/import', {
    params: factoryParams,
    payload: FactoryImportWrite,
    success: FactoryImported,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Files a factory exported from another store under the name in the path, from the export sent to the namespace default first as a File, its repositories and volumes given as this machine's folders or git URLs. All of it is checked before anything is written; where it is refused or fails, no factory, folder or card is left here, the other store is as it was, and the File can be named again. A repository already cloned stays, and the next call uses it. Answers FactoryImported, with the places a harness does not trust yet.",
  ),
  HttpApiEndpoint.post('adopt', '/api/factories/:factory/adopt', {
    params: factoryOwnParams,
    payload: FactoryAdoptWrite,
    query: { dryRun: dryRunQuery },
    success: [FactoryAdopted, FactoryAdoptPlan],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Takes over a hand-made factory by the template the body sends, following the plan its preview printed. Answers FactoryAdopted: its file, the template it is now made from and the tree it runs from. With ?dryRun=All it takes nothing over and keeps nothing sent: it previews the takeover and answers FactoryAdoptPlan, the plan and its digest, a read.',
  ),
  HttpApiEndpoint.post('upgrade', '/api/factories/:factory/upgrade', {
    params: factoryOwnParams,
    payload: FactoryUpgradeWrite,
    query: { dryRun: dryRunQuery },
    success: [FactoryUpgraded, FactoryUpgradePlan],
    error: [...objectErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Files a factory's upgrade onto a newer version of its template, from the template the body sends where it sends one, and attaches, moves or detaches its add-ons. Answers FactoryUpgraded: the versions, its file, the settings it drops and how many conflicts wait for a choice. With ?dryRun=All it files nothing and keeps nothing sent: it previews the merge and answers FactoryUpgradePlan, each conflict with its sides and the plan's digest, a read. An upgrade whose plan says personOnly is refused to an agent's session (Forbidden, reason PersonOnly).",
  ),
  HttpApiEndpoint.post('resolve', '/api/factories/:factory/resolve', {
    params: factoryOwnParams,
    payload: FactoryResolveWrite,
    success: FactoryResolved,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Records the choice for one conflict of a factory's upgrade, proposed by the caller as an owner's resolution. Answers FactoryResolved, with the proposals the merge waits on.",
  ),
) {}

/**
 * A factory's MCP servers, in its namespace, and their sign-in; and the store's library of servers, in no namespace: the person's, kept
 * once for every factory that adds one, beside those Nemia offers.
 */
export class McpServersGroup extends HttpApiGroup.make('mcpservers').add(
  HttpApiEndpoint.get('listLibrary', '/api/mcpservers', {
    query: listQuery,
    success: [McpServerListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "The store's library of MCP servers: the person's, recorded once for every factory that adds one, beside those Nemia offers, each with the factories that add it.",
  ),
  HttpApiEndpoint.get('getLibrary', '/api/mcpservers/:name', {
    params: libraryParams,
    success: McpServerObject,
    error: objectErrors,
  }).annotate(OpenApi.Description, "One MCP server of the store's library, the person's or a builtin, by its name."),
  HttpApiEndpoint.put('putLibrary', '/api/mcpservers/:name', {
    params: libraryParams,
    query: { dryRun: dryRunQuery },
    payload: McpServerWrite,
    success: McpServerObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Records an MCP server in the person's library, whole, its headers kept masked; a factory gets it once it adds it. With ?dryRun=All every check runs and nothing is written: the answer is the McpServer as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('deleteLibrary', '/api/mcpservers/:name', {
    params: libraryParams,
    success: McpServerObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Takes an MCP server off the person's library; refused with a 409 naming each factory that adds it, and a builtin is never taken off.",
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/mcpservers', {
    params: namespaceParams,
    query: listQuery,
    success: McpServerListOrTable,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's MCP servers in its namespace, a page at a time, each header's value masked, and a local one with where its install stands; ?labelSelector= keeps those whose labels match. Answers an McpServerList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/mcpservers/:name', {
    params: cardParams,
    success: [McpServerObject, PartialObjectMetadataObject],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's MCP servers by its name, each header's value masked. Answers the McpServer, or its PartialObjectMetadata, read from the record without asking the harness for its state, where the request's Accept asks for it.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/mcpservers/:name', {
    params: cardParams,
    query: { dryRun: dryRunQuery },
    payload: McpServerWrite,
    success: McpServerObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Records an MCP server in a factory under the name in the path: a remote one by its url, a header sent as the mask keeping the value stored, or a local one by its package at an exact version, which Nemia then installs once on this machine. Answers the McpServer as it reads after, with the file written and the address or the package it replaced. With ?dryRun=All nothing is written and the harness is not asked: it runs every check the write runs and answers the McpServer as the write would leave it, its state not read.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/mcpservers/:name', {
    params: cardParams,
    success: McpServerObject,
    error: objectErrors,
  }).annotate(OpenApi.Description, 'Takes an MCP server off a factory. Answers the McpServer as it was, with the file written.'),
  HttpApiEndpoint.post('signIn', '/api/namespaces/:namespace/mcpservers/:name/sign-in', {
    params: cardParams,
    success: SignInStarted,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Starts signing a factory's remote MCP server in; a local one signs in to nothing and is refused. Answers SignInStarted: a code to type at the provider's page, where its provider offers one, or an address to open in the browser.",
  ),
  HttpApiEndpoint.get('signInState', '/api/namespaces/:namespace/mcpservers/:name/sign-in', {
    params: cardParams,
    success: SignInState,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads where signing a factory's MCP server in stands, with the code or address a waiting sign-in answered. Answers SignInState.",
  ),
  HttpApiEndpoint.post('signInCallback', '/api/namespaces/:namespace/mcpservers/:name/sign-in/callback', {
    params: cardParams,
    payload: SignInCallback,
    success: SignInState,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Completes a sign-in by the browser with the address the person's browser was sent to, which no answer or log carries. Answers SignInState.",
  ),
  HttpApiEndpoint.delete('signOut', '/api/namespaces/:namespace/mcpservers/:name/sign-in', {
    params: cardParams,
    success: SignedOut,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Cancels a waiting sign-in of a factory's MCP server, or signs it out, removing what it held. Answers SignedOut.",
  ),
) {}

/** A factory's schedules, in its namespace, each named by its workflow. */
export class SchedulesGroup extends HttpApiGroup.make('schedules').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/schedules', {
    params: namespaceParams,
    query: listQuery,
    success: [ScheduleListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's schedules in its namespace, a page at a time, each with the runs it fired. Answers a ScheduleList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/schedules/:name', {
    params: cardParams,
    success: ScheduleObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's schedules by its workflow's name, with the runs it fired. Answers the Schedule.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/schedules/:name', {
    params: cardParams,
    query: { dryRun: dryRunQuery },
    payload: ScheduleWrite,
    success: ScheduleObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a factory's schedule of the workflow named in the path, the cron the body sends. Answers the Schedule as it reads after, with the file written and the cron it replaced. With ?dryRun=All nothing is written: it runs every check the write runs and answers the object as the write would leave it.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/schedules/:name', {
    params: cardParams,
    success: ScheduleObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Takes back a factory's schedule of the workflow named in the path. Answers the Schedule as it was, with the file written.",
  ),
) {}

/**
 * A factory's triggers, in its namespace: its schedules as the time kind, each named by its workflow, and its card triggers, each by its
 * own name, defined in its file or by its template.
 */
export class TriggersGroup extends HttpApiGroup.make('triggers').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/triggers', {
    params: namespaceParams,
    query: listQuery,
    success: [TriggerListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's triggers in its namespace, a page at a time, each with whether it can spend quota and what it does now: the cards it queues, or its next fire. Answers a TriggerList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/triggers/:name', {
    params: cardParams,
    success: TriggerObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's triggers by its name, with whether it can spend quota and what it does now. Answers the Trigger.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/triggers/:name', {
    params: cardParams,
    query: { dryRun: dryRunQuery },
    payload: TriggerWrite,
    success: TriggerObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a factory's trigger named in the path: a card labelSelector and its target, or a cron, named by its workflow, which writes the schedule. Answers the Trigger as it reads after, with the file written. With ?dryRun=All nothing is written: it runs every check the write runs and answers the object as the write would leave it.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/triggers/:name', {
    params: cardParams,
    success: TriggerObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Takes back a factory's own trigger named in the path, a schedule of the time kind. Answers the Trigger as it was, with the file written.",
  ),
) {}

/** A factory's hires, in its namespace, one per step it offers, each named `<workflow>.<step>`. */
export class HiresGroup extends HttpApiGroup.make('hires').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/hires', {
    params: namespaceParams,
    query: listQuery,
    success: [HireListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's hires in its namespace, a page at a time, one per step it offers, each named <workflow>.<step>. Answers a HireList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/hires/:name', {
    params: cardParams,
    success: HireObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's hires, by <workflow>.<step>: the step and the agent hired into it. Answers the Hire.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/hires/:name', {
    params: cardParams,
    query: { dryRun: dryRunQuery },
    payload: HireWrite,
    success: HireObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Hires the agent the body names into the step. Answers the Hire as it reads after, with the file written and the agent it replaced. With ?dryRun=All nothing is written: it runs every check the write runs and answers the object as the write would leave it.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/hires/:name', {
    params: cardParams,
    success: HireObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Fires the agent hired into the step. Answers the Hire as it reads after, with the file written and the agent it fired.',
  ),
) {}

/**
 * A factory's adds from the store's library, in its namespace, each named `<kind>.<name>`: what the factory resolves of the library. A
 * factory with no record of its adds has those its workflows resolve today, until the first add or removal writes the record.
 */
export class LibraryAddsGroup extends HttpApiGroup.make('libraryadds').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/libraryadds', {
    params: namespaceParams,
    query: listQuery,
    success: [LibraryAddListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "The library items a factory has added, each with what it is there: resolved, shadowed by the factory's own, missing from the library, or behind it. A local MCP server's add holds the server the factory runs.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/libraryadds/:name', {
    params: libraryAddParams,
    success: LibraryAddObject,
    error: objectErrors,
  }).annotate(OpenApi.Description, 'One add of a library item in a factory, by `<kind>.<name>`, with what it is there.'),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/libraryadds/:name', {
    params: libraryAddParams,
    query: { dryRun: dryRunQuery },
    payload: [LibraryAddWrite, Schema.Null],
    success: LibraryAddObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Adds a library item to a factory, so its runs resolve it; refused as NotFound where the library holds no such item. A local MCP server is copied into the add, and the factory runs that copy until it is added again; where the body gives the server the caller was shown and the library holds another local one now, the add is refused as Conflict. Idempotent. With ?dryRun=All every check runs and nothing is written: the answer is the LibraryAdd as it would read, or the same refusal.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/libraryadds/:name', {
    params: libraryAddParams,
    success: LibraryAddObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Takes an add off a factory, missing from the library or not; refused as NotFound where it was not added.',
  ),
) {}

/**
 * A factory's list of the skills it uses, in its namespace, each row named by its skill: who gets it, where it is stored and who names it.
 * The skills of the factory's folders are in it by themselves; a library or Nemia's own skill is in it once put.
 */
export class SkillUsesGroup extends HttpApiGroup.make('skilluses').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/skilluses', {
    params: namespaceParams,
    query: listQuery,
    success: [SkillUseListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the skills a factory uses, a page at a time: the skills of its folders and those it added, each with where it is stored, who gets it and who names it. Answers a SkillUseList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/skilluses/:name', {
    params: skillUseParams,
    success: SkillUseObject,
    error: objectErrors,
  }).annotate(OpenApi.Description, "Reads one row of a factory's skill list by its skill's name. Answers the SkillUse."),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/skilluses/:name', {
    params: skillUseParams,
    query: { dryRun: dryRunQuery },
    payload: SkillUseSpec,
    success: SkillUseObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Says who gets a skill in a factory, adding a library or Nemia's own skill to its list; refused as NotFound where no skill of that name is found, and as Invalid where it is given to one repository and no repository is named or the one named is not the factory's. Idempotent. With ?dryRun=All every check runs and nothing is written: the answer is the SkillUse as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/skilluses/:name', {
    params: skillUseParams,
    success: SkillUseObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a factory's row for a skill from its list: a library or Nemia skill is no longer added, and a skill found in a folder is served again as that folder gives it. Refused as NotFound where the list holds no row for it.",
  ),
) {}

/** A file of a factory's repository, by the volume that holds it and its path. */
const repositoryFileParams = {
  ...cardParams,
  file: Schema.String.annotate({
    description:
      "The file's path from the repository's root, given as it is (`docs/bar.md`) to a tool or a command, which encode it; a client that writes the request's path itself encodes it whole as one segment, its `/` as `%2F`. One that climbs out (`..`) or is absolute is refused, and a link is never followed.",
  }),
};

/** The commit a read of a repository is of: the base branch where neither is asked. */
const commitQuery = {
  ref: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The branch, tag or commit to read, any the machine's copy holds; absent, the base branch, fetched first where it was not in the last minute. Not taken with run.",
    }),
  ),
  run: Schema.optionalKey(
    Schema.String.annotate({
      description: "A run of this factory on this repository, to read its work at its one branch, by the run's id. Not taken with ref.",
    }),
  ),
};

/** The page of a read of a repository: how many items, and the token of the page before. */
const pageQuery = {
  limit: listQuery.limit,
  continue: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The token the page before answered, to read the page after it, at the same commit; absent, the first page.',
    }),
  ),
};

/**
 * The `match` query of a read of a repository's files.
 * @param does What the read does with the files the pattern names.
 */
const matchQuery = (does: string) =>
  Schema.optionalKey(
    Schema.String.annotate({
      description: `${does}, from the repository's root: * and ? stay within one folder, and ** crosses them (src/**/*.ts).`,
    }),
  );

/** What a read of a repository refuses with: an object's refusals, and a place that was not heard in time, to be asked again. */
const repositoryErrors = [...objectErrors, ReadFailed];

/** What every read of a repository says of the commit it reads. */
const READ_AT =
  "It reads what is committed, never a file changed and not committed: the base branch, fetched first, or the ref or the run asked, and the answer says the commit and when the base branch was last fetched. The factory's writable volumes are read, and its read-only ones that have an origin.";

/**
 * A factory's Secrets, in its namespace: read by which keys are set and which are awaited, never a value; a value written by its one key,
 * the key in the path, so that the audit, which keeps a request's path and no body, says which was written and never what.
 */
export class SecretsGroup extends HttpApiGroup.make('secrets').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/secrets', {
    params: namespaceParams,
    query: listQuery,
    success: [SecretListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's Secrets, a page at a time: each that has a key set or that something names, with which keys are set, when, and which are awaited and by whom. It never serves a value. Answers a SecretList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/secrets/:name', {
    params: secretParams,
    success: SecretObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one Secret of a factory by its name: which keys are set, when, and which are awaited and by whom, never a value. NotFound where no key of it is set and nothing names it. Answers the Secret.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/secrets/:name', {
    params: secretParams,
    success: SecretRemovedObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Removes a Secret of a factory with every value it holds. What still names a key of it waits until the key is set again. Answers SecretRemoved, naming each.',
  ),
  HttpApiEndpoint.put('setKey', '/api/namespaces/:namespace/secrets/:name/keys/:key', {
    params: secretKeyParams,
    query: { dryRun: dryRunQuery },
    payload: SecretKeyWrite,
    success: SecretObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Sets the value of one key of a Secret, making the Secret or the key where there is none and replacing the value where there is one; what waited for it starts. Refused to an agent's and a step's session, whatever its roles. No answer or refusal repeats the value. With ?dryRun=All every check runs and nothing is written: the answer is the Secret as it stands, or the same refusal.",
  ),
  HttpApiEndpoint.delete('unsetKey', '/api/namespaces/:namespace/secrets/:name/keys/:key', {
    params: secretKeyParams,
    success: SecretObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Removes one key of a Secret and its value; what names it waits until it is set again. NotFound where the key has no value. Refused to an agent's and a step's session, whatever its roles. Answers the Secret as it reads after.",
  ),
) {}

/** A factory's volumes, in its namespace, by their stored names: mounted or rewritten (`put`), taken off, and their code read. */
export class VolumesGroup extends HttpApiGroup.make('volumes').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/volumes', {
    params: namespaceParams,
    query: listQuery,
    success: [VolumeListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's volumes in its namespace, a page at a time, each with the runs in play that mount it. Answers a VolumeList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/volumes/:name', {
    params: cardParams,
    success: VolumeObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's volumes by its stored name, with the runs in play that mount it. Answers the Volume.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/volumes/:name', {
    params: cardParams,
    query: {
      noTrust: Schema.optionalKey(
        Schema.String.annotate({
          description: 'true to leave a new writable volume untrusted, which a harness that keeps a trust is otherwise asked for.',
        }),
      ),
      dryRun: dryRunQuery,
    },
    payload: VolumeApply,
    success: VolumeObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Writes a volume of a factory: one it does not have is mounted, its path a folder of this machine by its whole path or a git URL it clones, and a writable one is trusted unless ?noTrust=true; one it has is given the mark and switches the body gives, and a path other than the one it mounts is Invalid. Answers the Volume as it reads after, with the file written. With ?dryRun=All every check runs and nothing is cloned, written or trusted: the answer is the Volume as it would read, or the same refusal; whether a git URL clones is not checked.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/volumes/:name', {
    params: cardParams,
    success: VolumeObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Takes a volume off a factory, by its stored name. Answers the Volume as it was, with the file written.',
  ),
  HttpApiEndpoint.get('files', '/api/namespaces/:namespace/volumes/:name/files', {
    params: cardParams,
    query: {
      path: Schema.optionalKey(
        Schema.String.annotate({
          description: "The folder to list, by its path from the repository's root; absent, the root. Not taken with match.",
        }),
      ),
      match: matchQuery('Lists, across every folder, the files whose path this pattern names'),
      ...commitQuery,
      ...pageQuery,
    },
    success: RepositoryFiles,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Lists the files of a factory's repository at one commit, a page at a time: the entries of one folder, folders among them, or, by match, every file a pattern names. ${READ_AT} Answers RepositoryFiles, each entry with its kind and a file's size.`,
  ),
  HttpApiEndpoint.get('lines', '/api/namespaces/:namespace/volumes/:name/files/:file', {
    params: repositoryFileParams,
    query: {
      from: Schema.optionalKey(Schema.String.annotate({ description: 'The line to read from, counted from 1; absent, the first.' })),
      limit: pageQuery.limit,
      ...commitQuery,
    },
    success: RepositoryLines,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Reads the lines of one text file of a factory's repository at one commit, a page at a time, each under its number. ${READ_AT} Answers RepositoryLines, with the line to read on from. NotFound where the commit has no file at the path; Invalid for a binary file, whose bytes its content address serves, and for one past 64 MiB.`,
  ),
  HttpApiEndpoint.get('content', '/api/namespaces/:namespace/volumes/:name/files/:file/content', {
    params: repositoryFileParams,
    query: commitQuery,
    success: RepositoryFile,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Reads one file of a factory's repository at one commit as its bytes, any kind of file up to 64 MiB. An MCP client reads it as the resource nemia:///api/namespaces/<factory>/volumes/<volume>/files/<file>/content, the file's path encoded as one segment, so a host can mount it. ${READ_AT} The headers say so here: content-location the address at the commit read, nemia-fetched-at when the base branch was last fetched, and nemia-unfetched, percent-encoded, why it could not be just now.`,
  ),
  HttpApiEndpoint.get('search', '/api/namespaces/:namespace/volumes/:name/search', {
    params: cardParams,
    query: {
      pattern: Schema.String.annotate({
        description:
          "What a line holds to match: an extended regular expression as git's grep -E reads it, where \\d, \\b and lookarounds do not work as elsewhere ([0-9] for a digit); or the text itself with fixed.",
      }),
      fixed: Schema.optionalKey(Schema.String.annotate({ description: 'true to read pattern as the text itself, no character special.' })),
      ignoreCase: Schema.optionalKey(Schema.String.annotate({ description: 'true to match upper and lower case alike.' })),
      match: matchQuery('Searches only the files whose path this pattern names'),
      ...commitQuery,
      ...pageQuery,
    },
    success: RepositoryMatches,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Searches the text files of a factory's repository at one commit for the lines that match, a page at a time, binary files and links left out. The regular expressions are git's extended ones: \\d and lookarounds do not work. ${READ_AT} Answers RepositoryMatches, each line with its path and number, a long one cut, and how many match in all.`,
  ),
  HttpApiEndpoint.get('commits', '/api/namespaces/:namespace/volumes/:name/commits', {
    params: cardParams,
    query: {
      path: Schema.optionalKey(
        Schema.String.annotate({ description: 'Answers only the commits that touched this file or folder; absent, every commit.' }),
      ),
      ...commitQuery,
      ...pageQuery,
    },
    success: RepositoryCommits,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Reads the history of a factory's repository back from one commit, the latest first, a page at a time. ${READ_AT} Answers RepositoryCommits, each with its author's name, its date and its message, and no email address.`,
  ),
) {}

/** A factory's programs, in its namespace: the long-lived commands its template declares, each with where its task runs now. */
export class ProgramsGroup extends HttpApiGroup.make('programs').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/programs', {
    params: namespaceParams,
    query: listQuery,
    success: [ProgramList, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's programs in its namespace, a page at a time, each with its phase, its restarts and since when. Answers a ProgramList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/programs/:name', {
    params: cardParams,
    success: Program,
    error: objectErrors,
  }).annotate(OpenApi.Description, "Reads one of a factory's programs by its name, with where its task runs now. Answers the Program."),
  HttpApiEndpoint.get('log', '/api/namespaces/:namespace/programs/:name/log', {
    params: cardParams,
    query: {
      attempt: Schema.optionalKey(
        Schema.String.annotate({
          description:
            'The start of the program to read the last lines of, a whole number from 1; absent, the latest. Not with from or before.',
        }),
      ),
      from: Schema.optionalKey(
        Schema.String.annotate({ description: "The position to read on from, a page's next. Not with attempt or before." }),
      ),
      before: Schema.optionalKey(
        Schema.String.annotate({ description: "The position to read the lines before, a page's before. Not with attempt or from." }),
      ),
      limit: Schema.optionalKey(
        Schema.String.annotate({
          description: `The most lines to answer, a whole number from 1: ${PROGRAM_LOG_PAGE.byDefault} where absent, and never more than ${PROGRAM_LOG_PAGE.most}.`,
        }),
      ),
    },
    success: ProgramLog,
    error: [...objectErrors, ReadFailed],
  }).annotate(
    OpenApi.Description,
    "Reads what one of a factory's programs printed, its standard output and error as one, a page at a time: the last lines of its latest start where no place is named, those before or after a position a page gave, or the last lines of an earlier start. A read takes at most 256 KiB, so a page of long lines holds fewer than it asked. The latest output is kept, a few MiB of each of the last five starts, and older output is deleted: a read of a place whose lines are gone answers the first ones kept, and gone says so. Answers ProgramLog. Invalid for a position given before the program's declaration or its factory changed, since what it printed until then is not kept.",
  ),
) {}
