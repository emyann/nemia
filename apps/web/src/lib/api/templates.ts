/**
 * The templates Nemia builds in (`GET /api/templates`), each `objects`' `Template` as the api serves it: what it is, its workflows and
 * agents, and each problem that stops it being applied. Read by the form that creates a factory, which applies one by its name. And the
 * Library's Templates and a template's page, which read one with its workflows and agents, one a catalog lists too, by `<name>@<catalog>`:
 * kept under its catalog's key, so a write to the catalog reads it again or drops it. And the
 * template a factory applied, at the version it applied (`/api/factories/<name>/template`), which the Template tab of its settings
 * draws; not polled, since the applied version holds still, and keyed under the factory so a write that reads the factories again reads
 * them again.
 */
import { queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import { AgentList, Template, WorkflowList } from 'objects';
import { sourceParts } from '../catalogTemplates.ts';
import { CATALOGS_KEY } from './catalogs.ts';
import { call, factoryTemplate, listed, read, templates } from './objects.ts';
import { everyPage } from './read.ts';

/** The templates Nemia builds in, in the order the api lists them. Not polled: they change with Nemia's version. */
export const templatesQuery = queryOptions({
  queryKey: ['templates'],
  queryFn: async () => (await templates.list()).items,
});

/** The bound of a read of a catalog's template, in milliseconds: the first one fetches the template's commit from its repository. */
const FETCH_BOUND_MS = 120_000;

/** How the template `name` is read: its key, and for one a catalog lists the key under its catalog's, the longer bound and no retry. */
const askOf = (name: string) => {
  const { name: own, catalog } = sourceParts(name);
  return catalog === undefined
    ? { queryKey: ['templates', name], bound: {}, once: {} }
    : { queryKey: [...CATALOGS_KEY, catalog, 'templates', own], bound: { boundMs: FETCH_BOUND_MS }, once: { retry: false } };
};

/**
 * The template `name`, as the Library's page of it and the form that makes a factory from it read it.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 */
export const templateQuery = (name: string) => {
  const { queryKey, bound, once } = askOf(name);
  return queryOptions({
    ...once,
    queryKey,
    queryFn: () => call((c) => c.templates.get({ params: { name } }), { ...read(Template), ...bound }),
  });
};

/**
 * The workflows of the template `name`, rendered with its settings' defaults.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 */
export const templateWorkflowsQuery = (name: string) => {
  const { queryKey, bound, once } = askOf(name);
  return queryOptions({
    ...once,
    queryKey: [...queryKey, 'workflows'],
    queryFn: async () =>
      (
        await everyPage((asked) =>
          call((c) => c.templates.workflows({ params: { name }, query: asked }).pipe(Effect.flatMap(listed)), {
            ...read(WorkflowList),
            ...bound,
          }),
        )
      ).items,
  });
};

/**
 * The agents of the template `name`.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 */
export const templateAgentsQuery = (name: string) => {
  const { queryKey, bound, once } = askOf(name);
  return queryOptions({
    ...once,
    queryKey: [...queryKey, 'agents'],
    queryFn: async () =>
      (
        await everyPage((asked) =>
          call((c) => c.templates.agents({ params: { name }, query: asked }).pipe(Effect.flatMap(listed)), {
            ...read(AgentList),
            ...bound,
          }),
        )
      ).items,
  });
};

/**
 * The template the factory `name` applied: its description, settings, hires and the names of what it brings.
 * @param name The factory's name.
 */
export const appliedTemplateQuery = (name: string) =>
  queryOptions({ queryKey: ['factories', name, 'template'], queryFn: () => factoryTemplate.get(name) });

/**
 * The workflows of the template the factory `name` applied.
 * @param name The factory's name.
 */
export const appliedWorkflowsQuery = (name: string) =>
  queryOptions({
    queryKey: ['factories', name, 'template', 'workflows'],
    queryFn: async () => (await factoryTemplate.workflows(name)).items,
  });

/**
 * The agents of the template the factory `name` applied.
 * @param name The factory's name.
 */
export const appliedAgentsQuery = (name: string) =>
  queryOptions({ queryKey: ['factories', name, 'template', 'agents'], queryFn: async () => (await factoryTemplate.agents(name)).items });

/**
 * The skills of the template the factory `name` applied.
 * @param name The factory's name.
 */
export const appliedSkillsQuery = (name: string) =>
  queryOptions({ queryKey: ['factories', name, 'template', 'skills'], queryFn: async () => (await factoryTemplate.skills(name)).items });

/**
 * The programs of the template the factory `name` applied.
 * @param name The factory's name.
 */
export const appliedProgramsQuery = (name: string) =>
  queryOptions({
    queryKey: ['factories', name, 'template', 'programs'],
    queryFn: async () => (await factoryTemplate.programs(name)).items,
  });

/**
 * The files of the template the factory `name` applied, and the text of its rules.
 * @param name The factory's name.
 */
export const appliedFilesQuery = (name: string) =>
  queryOptions({ queryKey: ['factories', name, 'template', 'files'], queryFn: () => factoryTemplate.files(name) });
