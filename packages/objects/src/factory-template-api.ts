/**
 * The template a factory applied, read at the version it applied, as a sub-resource of the factory (`/api/factories/:name/template`):
 * the `Template` as it was when the factory's controller kept it, its workflows, agents, skills and programs as the factory was given
 * them, and its files. A group of the `Api` (`api.ts`).
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { Table } from './table.ts';
import { Template, TemplateFiles } from './template.ts';
import { definitionErrors, listQuery, objectErrors } from './api-errors.ts';
import { factoryParams } from './api-params.ts';
import { AgentListObject, AgentObject, SkillListObject, SkillObject, WorkflowListObject, WorkflowObject } from './definition-api.ts';
import { Program, ProgramList } from './program.ts';

/** The Template, named so that the document holds it once, shared with the templates group's reads. */
export const TemplateObject = Template.annotate({ identifier: 'Template' });

/** A factory's name and the name of one of its applied template's documents. */
const documentParams = {
  ...factoryParams,
  doc: Schema.String.annotate({ description: "The name of the document in the template, as the template's list of that kind names it." }),
};

/** The template a factory applied, at the version it applied, and its documents and files. */
export class FactoryTemplateGroup extends HttpApiGroup.make('factoryTemplate').add(
  HttpApiEndpoint.get('get', '/api/factories/:name/template', {
    params: factoryParams,
    success: TemplateObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads the template a factory applied, at the version it applied, even where the template Nemia ships now is at another: its description, its parameters with their defaults, its hires, and the names of its workflows, agents, skills, programs, triggers, access files and MCP servers. Answers the Template.',
  ),
  HttpApiEndpoint.get('workflows', '/api/factories/:name/template/workflows', {
    params: factoryParams,
    query: listQuery,
    success: [WorkflowListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    "Lists the workflows of the template a factory applied, as it was rendered for the factory, each step's agent filled by its hires. Answers a WorkflowList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('workflow', '/api/factories/:name/template/workflows/:doc', {
    params: documentParams,
    success: WorkflowObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one workflow of the template a factory applied, as it was rendered for the factory. Answers the Workflow.',
  ),
  HttpApiEndpoint.get('agents', '/api/factories/:name/template/agents', {
    params: factoryParams,
    query: listQuery,
    success: [AgentListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the agents of the template a factory applied, as it was rendered for the factory. Answers an AgentList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('agent', '/api/factories/:name/template/agents/:doc', {
    params: documentParams,
    success: AgentObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one agent of the template a factory applied, as it was rendered for the factory. Answers the Agent.',
  ),
  HttpApiEndpoint.get('skills', '/api/factories/:name/template/skills', {
    params: factoryParams,
    query: listQuery,
    success: [SkillListObject, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the skills of the template a factory applied, as it was rendered for the factory. Answers a SkillList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('skill', '/api/factories/:name/template/skills/:doc', {
    params: documentParams,
    success: SkillObject,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one skill of the template a factory applied, as it was rendered for the factory. Answers the Skill.',
  ),
  HttpApiEndpoint.get('programs', '/api/factories/:name/template/programs', {
    params: factoryParams,
    query: listQuery,
    success: [ProgramList, Table],
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the programs of the template a factory applied, a page at a time. Answers a ProgramList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('program', '/api/factories/:name/template/programs/:doc', {
    params: documentParams,
    success: Program,
    error: definitionErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one program of the template a factory applied: the line it runs and the conditions it writes. Answers the Program.',
  ),
  HttpApiEndpoint.get('files', '/api/factories/:name/template/files', {
    params: factoryParams,
    success: TemplateFiles.annotate({ identifier: 'TemplateFiles' }),
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads every file of the template a factory applied, at the version it applied, in base64, and the text of the rules its base holds. Answers TemplateFiles.',
  ),
) {}
