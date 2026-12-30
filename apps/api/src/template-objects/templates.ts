/**
 * The templates group's handlers (`objects`' `Api`): the templates, which no namespace holds, those Nemia builds in listed and read as
 * objects, and those a catalog lists read by `<name>@<catalog>` (`templateList`, `templateObject`), and each one's documents — its
 * workflows, agents, skills and programs — served in the Schemas a namespace serves them in.
 *
 * A template's documents are its render with its settings' defaults (`templateTree`, written once per digest), read as a factory's tree
 * is read: the request placed in a factory of the template's wiring whose tree is the render (`placedIn`), then the definitions' own
 * readers of a tree (`treeWorkflowsHeld`, `treeAgentsHeld`, `treeSkillsHeld`), each held at origin `builtin`, in no namespace, with no
 * revision, which the index counts by a definition's bare name. A workflow is loaded in that factory, handed to the loader whole since
 * the store holds none of a template's, so each of its hires fills its step as in a factory applied from it. Each program runs over the
 * request's own services (`inRequest`), so the builtin folder and the folder of renders are the app's.
 */
import {
  agentTable,
  programTable,
  skillTable,
  templateList,
  templateObject,
  templateProgram,
  templatePrograms,
  templateTable,
  templateTree,
  workflowTable,
  type Factory,
  type TemplateTreeRendered,
} from 'agent-orchestrator';
import { listOrTable } from '../objects/table.ts';
import { Api } from 'objects';
import type { Served } from '../layer.ts';
import { agentObjectsOf, treeAgentsHeld } from '../agents/index.ts';
import { listed, servedNamed, servedOf } from '../definitions/served.ts';
import { skillObjectsOf, treeSkillsHeld } from '../skills/index.ts';
import { treeWorkflowsHeld, workflowObjectsOf } from '../workflows/index.ts';
import { queryOf } from '../factory/parts/parts.ts';
import { answered, answeredWrite } from '../objects/refused.ts';
import { readsBounded } from '../objects/answer-bound.ts';

/**
 * The request's services placed in the render `tree` of a template, as a factory made from it is, with the settings it was rendered with
 * where it has any: its workflows and hires the render's
 * wiring, no schedules, its tree the render's folder, on the request's repository, none where it reads none: its tree, yours and the
 * builtins are read then (`repoLayer`). The render of a template (`templateTree`) or the base of a factory made from one
 * (`appliedTemplateTree`).
 * @param s The request's services.
 * @param tree The render's name, folder, wiring and settings.
 */
export function placedIn(s: Served, tree: TemplateTreeRendered & { settings?: Factory['settings'] }) {
  const factory: Factory = {
    name: tree.name,
    volumes: s.repo === undefined ? [] : [{ path: s.repo, readOnly: false }],
    workflows: tree.workflows,
    hires: tree.hires,
    schedules: {},
    ...(tree.settings === undefined || !Object.keys(tree.settings).length ? {} : { settings: tree.settings }),
    tree: tree.dir,
  };
  return { ...s, factory };
}

/** The list a template's document of `plural` is named in, said by a refusal of one it lacks. */
const listPath = (name: string, plural: string) => `GET /api/templates/${encodeURIComponent(name)}/${plural}`;

/** The one object read of the one served, or a defect: `servedNamed` refused the name before anything was read. */
const theOne = <T>([one]: readonly T[], doc: string) => {
  if (one === undefined) throw new Error(`${doc} was served and then not read.`);
  return one;
};

export const templatesHandlers = readsBounded(Api, 'templates', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered((s) => s.inRequest(templateList(queryOf(query)))),
        templateTable,
      ),
    )
    .handle('get', ({ params: { name } }) => answered((s) => s.inRequest(templateObject(name))))
    .handle('workflows', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite(async (s) => {
          const at = placedIn(s, await s.inRequest(templateTree(name)));
          return listed('Workflow', await workflowObjectsOf(at, servedOf(treeWorkflowsHeld(at, 'builtin'), undefined)), queryOf(query));
        }),
        workflowTable,
      ),
    )
    .handle('workflow', ({ params: { name, doc } }) =>
      answeredWrite(async (s) => {
        const at = placedIn(s, await s.inRequest(templateTree(name)));
        const one = servedNamed(treeWorkflowsHeld(at, 'builtin'), doc, undefined, listPath(name, 'workflows'), 'Workflow');
        return theOne(await workflowObjectsOf(at, [one]), doc);
      }),
    )
    .handle('agents', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite(async (s) => {
          const at = placedIn(s, await s.inRequest(templateTree(name)));
          return listed('Agent', agentObjectsOf(at.home, servedOf(await treeAgentsHeld(at, 'builtin'), undefined)), queryOf(query));
        }),
        agentTable,
      ),
    )
    .handle('agent', ({ params: { name, doc } }) =>
      answeredWrite(async (s) => {
        const at = placedIn(s, await s.inRequest(templateTree(name)));
        const one = servedNamed(await treeAgentsHeld(at, 'builtin'), doc, undefined, listPath(name, 'agents'), 'Agent');
        return theOne(agentObjectsOf(at.home, [one]), doc);
      }),
    )
    .handle('skills', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite(async (s) => {
          const at = placedIn(s, await s.inRequest(templateTree(name)));
          return listed('Skill', await skillObjectsOf(at, servedOf(await treeSkillsHeld(at, 'builtin'), undefined)), queryOf(query));
        }),
        skillTable,
      ),
    )
    .handle('skill', ({ params: { name, doc } }) =>
      answeredWrite(async (s) => {
        const at = placedIn(s, await s.inRequest(templateTree(name)));
        const one = servedNamed(await treeSkillsHeld(at, 'builtin'), doc, undefined, listPath(name, 'skills'), 'Skill');
        return theOne(await skillObjectsOf(at, [one]), doc);
      }),
    )
    .handle('programs', ({ params: { name }, query }) =>
      listOrTable(
        answeredWrite((s) => s.inRequest(templatePrograms(name, queryOf(query)))),
        programTable,
      ),
    )
    .handle('program', ({ params: { name, doc } }) => answeredWrite((s) => s.inRequest(templateProgram(name, doc)))),
);
