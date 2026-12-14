/**
 * The factory template group's handlers (`objects`' `Api`): the template a factory applied, at the version it applied, read off the
 * factory's folder (`appliedTemplateObject`, `appliedTemplateTree`, `appliedTemplateFiles`), its documents served as the builtin
 * templates' are: the request placed in a factory whose tree is the factory's base (`placedIn`), then the definitions' own readers of a
 * tree, each held at origin `builtin`, in no namespace, with no revision.
 */
import {
  agentTable,
  appliedTemplateFiles,
  appliedTemplateObject,
  appliedTemplateProgram,
  appliedTemplatePrograms,
  appliedTemplateTree,
  programTable,
  skillTable,
  workflowTable,
} from 'agent-orchestrator';
import { Api } from 'objects';
import { listOrTable } from '../objects/table.ts';
import { agentObjectsOf, treeAgentsHeld } from '../agents/index.ts';
import { listed, servedNamed, servedOf } from '../definitions/served.ts';
import { skillObjectsOf, treeSkillsHeld } from '../skills/index.ts';
import { treeWorkflowsHeld, workflowObjectsOf } from '../workflows/index.ts';
import { queryOf } from '../factory/parts/parts.ts';
import { answered, answeredWrite } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { placedIn } from './templates.ts';

/** The list a factory's applied template names its documents of `plural` in, said by a refusal of one it lacks. */
const listPath = (name: string, plural: string) => `GET /api/factories/${name}/template/${plural}`;

/** The one object read of the one served, or a defect: `servedNamed` refused the name before anything was read. */
const theOne = <T>([one]: readonly T[], doc: string) => {
  if (one === undefined) throw new Error(`${doc} was served and then not read.`);
  return one;
};

export const factoryTemplateHandlers = readsBounded(Api, 'factoryTemplate', (handlers) =>
  handlers
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(appliedTemplateObject(name))))
    .handle('workflows', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite(async (s) => {
          const at = placedIn(s, await s.inRequest(appliedTemplateTree(name)));
          return listed('Workflow', await workflowObjectsOf(at, servedOf(treeWorkflowsHeld(at, 'builtin'), undefined)), queryOf(query));
        }),
        workflowTable,
      ),
    )
    .handle('workflow', ({ params: { name, doc } }) =>
      answeredWrite(async (s) => {
        const at = placedIn(s, await s.inRequest(appliedTemplateTree(name)));
        const one = servedNamed(treeWorkflowsHeld(at, 'builtin'), doc, undefined, listPath(name, 'workflows'), 'Workflow');
        return theOne(await workflowObjectsOf(at, [one]), doc);
      }),
    )
    .handle('agents', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite(async (s) => {
          const at = placedIn(s, await s.inRequest(appliedTemplateTree(name)));
          return listed('Agent', agentObjectsOf(at.home, servedOf(await treeAgentsHeld(at, 'builtin'), undefined)), queryOf(query));
        }),
        agentTable,
      ),
    )
    .handle('agent', ({ params: { name, doc } }) =>
      answeredWrite(async (s) => {
        const at = placedIn(s, await s.inRequest(appliedTemplateTree(name)));
        const one = servedNamed(await treeAgentsHeld(at, 'builtin'), doc, undefined, listPath(name, 'agents'), 'Agent');
        return theOne(agentObjectsOf(at.home, [one]), doc);
      }),
    )
    .handle('skills', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite(async (s) => {
          const at = placedIn(s, await s.inRequest(appliedTemplateTree(name)));
          return listed('Skill', await skillObjectsOf(at, servedOf(await treeSkillsHeld(at, 'builtin'), undefined)), queryOf(query));
        }),
        skillTable,
      ),
    )
    .handle('skill', ({ params: { name, doc } }) =>
      answeredWrite(async (s) => {
        const at = placedIn(s, await s.inRequest(appliedTemplateTree(name)));
        const one = servedNamed(await treeSkillsHeld(at, 'builtin'), doc, undefined, listPath(name, 'skills'), 'Skill');
        return theOne(await skillObjectsOf(at, [one]), doc);
      }),
    )
    .handle('programs', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite((s) => s.inRequest(appliedTemplatePrograms(name, queryOf(query)))),
        programTable,
      ),
    )
    .handle('program', ({ params: { name, doc } }) => answeredWrite((s) => s.inRequest(appliedTemplateProgram(name, doc))))
    .handle('files', ({ params: { name } }) => answered((s) => s.inRequest(appliedTemplateFiles(name)))),
);
