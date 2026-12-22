/**
 * The definitions as groups of the `Api` (`api.ts`): workflows, agents and skills, each in a factory's namespace as the factory resolves
 * it, and the store's library of each, in no namespace, where the person's are written.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { Table } from './table.ts';
import { DefinitionFiles, KeyForm, Workflow, WorkflowCreate, WorkflowList, WorkflowListed, WorkflowWrite } from './workflow.ts';
import { WorkflowStepPage } from './workflow-step-page.ts';
import {
  Agent,
  AgentCard,
  AgentCopied,
  AgentCopy,
  AgentDrafted,
  AgentInstructions,
  AgentInstructionsWrite,
  AgentList,
  AgentListed,
  AgentSources,
  AgentTried,
  AgentTry,
  AgentWrite,
} from './agent.ts';
import {
  Skill,
  SkillDrafted,
  SkillFiles,
  SkillInstall,
  SkillInstallPlan,
  SkillList,
  SkillListed,
  SkillUpdate,
  SkillUpdated,
  SkillWrite,
} from './skill.ts';
import {
  stepName,
  cardParams,
  namespaceParams,
  originQuery,
  instructionsQuery,
  removeQuery,
  repoQuery,
  draftReadQuery,
  libraryParams,
} from './api-params.ts';
import { definitionErrors, dryRunQuery, listQuery } from './api-errors.ts';

/** The definitions and a page of each, named so that the document holds each as a component. */
export const WorkflowObject = Workflow.annotate({ identifier: 'Workflow' });
export const WorkflowListObject = WorkflowList.annotate({ identifier: 'WorkflowList' });
export const AgentObject = Agent.annotate({ identifier: 'Agent' });
export const AgentListObject = AgentList.annotate({ identifier: 'AgentList' });
export const SkillObject = Skill.annotate({ identifier: 'Skill' });
export const SkillListObject = SkillList.annotate({ identifier: 'SkillList' });
/** A namespace's agents and skills, each a page or the same page as a `Table` where the request asks for one, as the cards. */
const AgentListOrTable = [AgentListObject, Table] as const;
const SkillListOrTable = [SkillListObject, Table] as const;
/**
 * What a write answers: the definition whole, or as a list serves it, without its files' content, where the request asks
 * `Prefer: return=minimal` (`RETURN_MINIMAL`, listed.ts). Two successes of one status, the whole first, as a list and its `Table`.
 */
const WorkflowListedObject = WorkflowListed.annotate({ identifier: 'WorkflowListed' });
const AgentListedObject = AgentListed.annotate({ identifier: 'AgentListed' });
const SkillListedObject = SkillListed.annotate({ identifier: 'SkillListed' });
const WorkflowWritten = [WorkflowObject, WorkflowListedObject] as const;
const AgentWritten = [AgentObject, AgentListedObject] as const;
const SkillWritten = [SkillObject, SkillListedObject] as const;
/** What a make answers, a 201 of the definition made, whole or as a list serves it: the namespace's and the library's endpoints alike. */
const WorkflowMade = [
  WorkflowObject.pipe(Schema.annotate({ httpApiStatus: 201 })),
  WorkflowListedObject.pipe(HttpApiSchema.status(201)),
] as const;
const AgentMade = [AgentObject.pipe(Schema.annotate({ httpApiStatus: 201 })), AgentListedObject.pipe(HttpApiSchema.status(201))] as const;
const SkillMade = [SkillObject.pipe(Schema.annotate({ httpApiStatus: 201 })), SkillListedObject.pipe(HttpApiSchema.status(201))] as const;

/**
 * A namespace's workflows: the factory's resolved view of each name, listed and read; a step of one read for its page, in the
 * namespace's factory; a write sent there refused, naming its way. The store's library, in no namespace: the person's workflows beside
 * the builtins, listed with the factories that attach each, read, and the person's made, written whole and removed. And the builder's
 * form (`/api/workflow-keys`), in no namespace and out of the library's paths, where it would read as a workflow's name.
 */
export class WorkflowsGroup extends HttpApiGroup.make('workflows').add(
  HttpApiEndpoint.get('listLibrary', '/api/workflows', {
    query: { ...listQuery, ...originQuery },
    success: [WorkflowListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "The store's library of workflows: the person's beside the builtins, each with the factories that attach it and what shadows it.",
  ),
  HttpApiEndpoint.get('getLibrary', '/api/workflows/:name', {
    params: libraryParams,
    query: originQuery,
    success: WorkflowObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "One workflow of the store's library by its name, the person's first, with the factories that attach it.",
  ),
  HttpApiEndpoint.put('replaceLibrary', '/api/workflows/:name', {
    params: libraryParams,
    payload: WorkflowWrite,
    query: { dryRun: dryRunQuery },
    success: WorkflowWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a workflow of the person's library whole, at the resourceVersion it was read at; a builtin's is written as the person's copy, and a name nothing holds is made, with its first step and no resourceVersion. A step is sent as its keys and note, or as its whole file, read by the same reader as a file on disk; a file with problems is refused 422, one cause for each, with its line and column. With ?dryRun=All every check runs and nothing is written: the answer is the workflow as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('deleteLibrary', '/api/workflows/:name', {
    params: libraryParams,
    query: { ...removeQuery, ...repoQuery },
    success: WorkflowWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a workflow of the person's library; refused with a 409 naming each factory that attaches it, and a builtin is never removed.",
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/workflows', {
    params: namespaceParams,
    query: { ...listQuery, ...originQuery },
    success: [WorkflowListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a namespace's workflows, a page at a time: in default, the api's repository and your library; in a factory's, the workflows attached to it. Each name is served once, the first origin that holds it, unless ?origin= reads one origin's. Answers a WorkflowList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/workflows/:name', {
    params: cardParams,
    query: originQuery,
    success: WorkflowObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a namespace's workflows by its name: its steps as their files write them, the steps resolved, its typed graph and the revision a run started on it pins. Answers the Workflow.",
  ),
  HttpApiEndpoint.post('create', '/api/namespaces/:namespace/workflows', {
    params: namespaceParams,
    payload: WorkflowCreate,
    query: { dryRun: dryRunQuery },
    success: WorkflowMade,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Refused: a workflow is made in the library (PUT /api/workflows/<name>), never in a namespace. With ?dryRun=All the same refusal is answered.',
  ),
  HttpApiEndpoint.put('replace', '/api/namespaces/:namespace/workflows/:name', {
    params: cardParams,
    payload: WorkflowWrite,
    query: { dryRun: dryRunQuery },
    success: WorkflowWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Saves a factory's own workflow whole, at the resourceVersion it was read at: every step file is checked as the library's write checks it (a file with problems is refused 422, one cause for each, with its line and column), then the change is filed as a proposal and approved by the caller in one call, and the answer is the workflow as it is now, with status.savedAs naming the proposal. A stale resourceVersion is a 409, and a caller who cannot approve it is refused 403; neither writes anything. With ?dryRun=All every check runs and nothing is written: the answer is the workflow with its steps as the save would leave them. A builtin's or the person's workflow is changed at the library (PUT /api/workflows/<name>), a repository's workflow in its repository, by a commit there: each is refused 422.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/workflows/:name', {
    params: cardParams,
    query: { ...removeQuery, ...repoQuery },
    success: WorkflowWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Removes one of your workflows, in default alone, at the ?resourceVersion= it was read at. Answers the Workflow as it was.',
  ),
  HttpApiEndpoint.get('step', '/api/namespaces/:namespace/workflows/:name/steps/:step', {
    params: { ...cardParams, step: stepName },
    query: originQuery,
    success: WorkflowStepPage,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one step of a workflow for its page, in the namespace's factory: what it would be told by layer, the agent hired into it and the factories that hire into it, its skills, servers and rules as the agent's share and the step's, the words in each layer, where each common key comes from, and its newest runs. Answers WorkflowStepPage.",
  ),
  HttpApiEndpoint.get('keys', '/api/workflow-keys', { success: KeyForm, error: definitionErrors }).annotate(
    OpenApi.Description,
    "The builder's form: every key a step takes, with its kind and what it means.",
  ),
  HttpApiEndpoint.post('read', '/api/workflows/read', {
    query: draftReadQuery,
    payload: DefinitionFiles,
    success: WorkflowCreate,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads a workflow's files as a person keeps them into the spec a create or a replace would send, its steps filled as a run in the ?factory= named would read them; nothing is written. Answers WorkflowCreate.",
  ),
) {}

/**
 * A namespace's agents, as the workflows: listed, read and read as a card, a write sent there refused, naming its way; and an agent's
 * custom instructions are the library's. The store's library, in no namespace: the person's agents
 * beside the builtins, listed with who uses each, read, the person's made, written and removed, tried, an agent file copied into it, and
 * the custom instructions, one record per agent's name, read and written (null clears). And where agent files are looked for
 * (`/api/agent-sources`), out of the library's paths,
 * where it would read as an agent's name.
 */
export class AgentsGroup extends HttpApiGroup.make('agents').add(
  HttpApiEndpoint.get('listLibrary', '/api/agents', {
    query: { ...listQuery, ...originQuery },
    success: AgentListOrTable,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "The store's library of agents: the person's beside the builtins, each with the factories that use it and what shadows it.",
  ),
  HttpApiEndpoint.get('getLibrary', '/api/agents/:name', {
    params: libraryParams,
    query: originQuery,
    success: AgentObject,
    error: definitionErrors,
  }).annotate(OpenApi.Description, "One agent of the store's library by its name, the person's first, with the factories that use it."),
  HttpApiEndpoint.put('replaceLibrary', '/api/agents/:name', {
    params: libraryParams,
    payload: AgentWrite,
    query: { dryRun: dryRunQuery },
    success: AgentWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Writes an agent of the person's library whole, at the resourceVersion it was read at; a builtin's is written as the person's copy, which shadows it, and a name nothing holds is made, with no resourceVersion. With ?dryRun=All every check runs and nothing is written: the answer is the Agent as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('deleteLibrary', '/api/agents/:name', {
    params: libraryParams,
    query: { ...removeQuery, ...repoQuery },
    success: AgentWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Removes an agent of the person's library; refused with a 409 naming each factory that uses it, and a builtin is never removed.",
  ),
  HttpApiEndpoint.post('tryLibrary', '/api/agents/:name/try', {
    params: libraryParams,
    payload: AgentTry,
    success: AgentTried.pipe(Schema.annotate({ httpApiStatus: 201 })),
    error: definitionErrors,
  }).annotate(OpenApi.Description, "Tries an agent of the person's library on a short brief, in a folder of its own, under a small cap."),
  HttpApiEndpoint.post('copyLibrary', '/api/agents/:name/copy', {
    params: libraryParams,
    payload: AgentCopy,
    success: AgentCopied,
    error: definitionErrors,
  }).annotate(OpenApi.Description, "Copies an agent file the store knows of into the person's library, under the name in the path."),
  HttpApiEndpoint.put('putInstructions', '/api/agents/:name/instructions', {
    params: libraryParams,
    query: instructionsQuery,
    payload: AgentInstructionsWrite,
    success: AgentInstructions,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Writes the person's custom instructions for an agent's name, which every factory's steps on it are told; words null clears them, and the answer says in removed whether there were words to remove.",
  ),
  HttpApiEndpoint.get('instructions', '/api/agents/:name/instructions', {
    params: libraryParams,
    query: instructionsQuery,
    success: AgentInstructions,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads a person's custom instructions for an agent's name, Nemia's included, told to whichever agent of that name a run finds: its file, its words, and why the file does not read where it does not. Answers AgentInstructions.",
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/agents', {
    params: namespaceParams,
    query: { ...listQuery, ...originQuery, ...repoQuery },
    success: AgentListOrTable,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a namespace's agents, a page at a time: the repository's, the user library's added to it and, in a factory made from a template, its tree's, each with the steps that name it and the hires that fill a step with it. ?origin= reads one origin's. Answers an AgentList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/agents/:name', {
    params: cardParams,
    query: originQuery,
    success: AgentObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a namespace's agents by its name, with the steps that name it, the hires and factories that use it, and the revision its file holds now. Answers the Agent.",
  ),
  HttpApiEndpoint.post('create', '/api/namespaces/:namespace/agents', {
    params: namespaceParams,
    payload: AgentWrite,
    query: { dryRun: dryRunQuery },
    success: AgentMade,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Refused: an agent is made in the library (PUT /api/agents/<name>), never in a namespace. With ?dryRun=All the same refusal is answered.',
  ),
  HttpApiEndpoint.put('replace', '/api/namespaces/:namespace/agents/:name', {
    params: cardParams,
    payload: AgentWrite,
    query: { dryRun: dryRunQuery },
    success: AgentWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Saves a factory's own agent whole, at the resourceVersion it was read at: the change is checked as the library's write checks it, filed as a proposal and approved by the caller in one call, and the answer is the agent as it is now, with status.savedAs naming the proposal. A stale resourceVersion is a 409, and a caller who cannot approve it is refused 403; neither writes anything. With ?dryRun=All every check runs and nothing is written: the answer is the agent as the save would leave it. A builtin's or the person's agent is written in the library (PUT /api/agents/<name>), a repository's in its repository, by a commit there: each is refused 422.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/agents/:name', {
    params: cardParams,
    query: { ...removeQuery, ...repoQuery },
    success: AgentWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Removes one of your agents, in default alone, at the ?resourceVersion= it was read at; one a step still names is a Conflict, naming the steps. Answers the Agent as it was.',
  ),
  HttpApiEndpoint.get('card', '/api/namespaces/:namespace/agents/:name/card', {
    params: cardParams,
    query: { ...originQuery, ...repoQuery },
    success: AgentCard,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Reads an agent as an A2A Agent Card, with the truth about it: it is not served over A2A, and why says what the card leaves out. Answers AgentCard.',
  ),
  HttpApiEndpoint.get('sources', '/api/agent-sources', {
    query: {
      path: Schema.optionalKey(
        Schema.String.annotate({
          description: "A folder of agent files on the api's machine, listed besides those the store knows of; absent, the store's alone.",
        }),
      ),
    },
    success: AgentSources,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "The agent files the store knows of, to copy into the person's library: each repository's, the library's, and those of a folder named.",
  ),
  HttpApiEndpoint.post('read', '/api/agents/read', { payload: DefinitionFiles, success: AgentDrafted, error: definitionErrors }).annotate(
    OpenApi.Description,
    "Reads an agent's file as a person keeps it into the spec a create or a replace would send, in no namespace; nothing is written. Answers AgentDrafted.",
  ),
) {}

/**
 * A namespace's skills: listed and read, a write sent there refused, naming its way. The store's library, in no namespace: the person's
 * skills beside the builtins, listed with who uses each, read, the person's made, written and removed, a builtin one copied to the
 * person's, and a folder's files by path.
 */
export class SkillsGroup extends HttpApiGroup.make('skills').add(
  HttpApiEndpoint.get('listLibrary', '/api/skills', {
    query: { ...listQuery, ...originQuery },
    success: SkillListOrTable,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "The store's library of skills: the person's beside the builtins, each with the factories that use it and what shadows it.",
  ),
  HttpApiEndpoint.get('getLibrary', '/api/skills/:name', {
    params: libraryParams,
    query: originQuery,
    success: SkillObject,
    error: definitionErrors,
  }).annotate(OpenApi.Description, "One skill of the store's library by its name, the person's first, with the factories that use it."),
  HttpApiEndpoint.put('replaceLibrary', '/api/skills/:name', {
    params: libraryParams,
    payload: SkillWrite,
    query: { dryRun: dryRunQuery },
    success: SkillWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a skill of the person's library whole, at the resourceVersion it was read at; a builtin's is written as the person's copy, which shadows it, and a name nothing holds is made, with no resourceVersion. With ?dryRun=All every check runs and nothing is written: the answer is the Skill as it would read, or the same refusal; a builtin is not copied.",
  ),
  HttpApiEndpoint.delete('deleteLibrary', '/api/skills/:name', {
    params: libraryParams,
    query: removeQuery,
    success: SkillWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a skill of the person's library; refused with a 409 naming each factory that uses it, and a builtin is never removed.",
  ),
  HttpApiEndpoint.post('copyLibrary', '/api/skills/:name/copy', {
    params: libraryParams,
    success: SkillMade,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Copies a builtin skill into the person's library, recording the builtin's digest so a later change is flagged.",
  ),
  HttpApiEndpoint.post('install', '/api/skills/install', {
    payload: SkillInstall,
    success: [...SkillMade, SkillInstallPlan.pipe(HttpApiSchema.status(200))],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Installs a skill from its source into the person's library: its whole folder at one commit, pinned, with its license beside it. Refused with a 409 where the library holds that name already, or where a commit is given that the ref no longer names. With dryRun it writes nothing and answers the SkillInstallPlan: the commit, license and digest an install would pin.",
  ),
  HttpApiEndpoint.post('update', '/api/skills/:name/update', {
    params: libraryParams,
    payload: SkillUpdate,
    success: SkillUpdated,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Updates an installed skill to the commit its ref names now, and answers the files it changed; with dryRun it writes nothing. Refused with a 409 naming the edited files where the person's library holds an edit, unless discardEdits is set.",
  ),
  HttpApiEndpoint.get('filesLibrary', '/api/skills/:name/files', {
    params: libraryParams,
    query: originQuery,
    success: SkillFiles,
    error: definitionErrors,
  }).annotate(OpenApi.Description, "The files of a skill of the store's library, by path."),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/skills', {
    params: namespaceParams,
    query: { ...listQuery, ...originQuery },
    success: SkillListOrTable,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a namespace's skills, a page at a time: the factory's tree's, the repository's, the user library's and Nemia's builtin it has added, each name served once, the first origin that holds it, unless ?origin= reads one origin's. Answers a SkillList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/skills/:name', {
    params: cardParams,
    query: originQuery,
    success: SkillObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a namespace's skills by its name: its SKILL.md as a draft and the folder's other text files. Answers the Skill.",
  ),
  HttpApiEndpoint.post('create', '/api/namespaces/:namespace/skills', {
    params: namespaceParams,
    payload: SkillWrite,
    query: { dryRun: dryRunQuery },
    success: SkillMade,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Refused: a skill is made in the library (PUT /api/skills/<name>), never in a namespace. With ?dryRun=All the same refusal is answered.',
  ),
  HttpApiEndpoint.put('replace', '/api/namespaces/:namespace/skills/:name', {
    params: cardParams,
    payload: SkillWrite,
    query: { dryRun: dryRunQuery },
    success: SkillWritten,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Refused: a skill is written in the library (PUT /api/skills/<name>), never in a namespace. With ?dryRun=All the same refusal is answered.',
  ),
  HttpApiEndpoint.get('files', '/api/namespaces/:namespace/skills/:name/files', {
    params: cardParams,
    query: originQuery,
    success: SkillFiles,
    error: definitionErrors,
  }).annotate(OpenApi.Description, "Lists the files of a skill's folder by their path in it, SKILL.md among them. Answers SkillFiles."),
  HttpApiEndpoint.post('read', '/api/skills/read', { payload: DefinitionFiles, success: SkillDrafted, error: definitionErrors }).annotate(
    OpenApi.Description,
    "Reads a skill's files as a person keeps them into the spec a create or a replace would send, in no namespace; nothing is written. Answers SkillDrafted.",
  ),
) {}
