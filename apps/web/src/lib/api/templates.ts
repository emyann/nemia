/**
 * The templates Nemia builds in (`GET /api/templates`), each `objects`' `Template` as the api serves it: what it is, its workflows and
 * agents, and each problem that stops it being applied. Read by the welcome's factory step, which applies one by its name. And the
 * template a factory applied, at the version it applied (`/api/factories/<name>/template`), which the Template tab of its settings
 * draws; not polled, since the applied version holds still, and keyed under the factory so a write that reads the factories again reads
 * them again.
 */
import { queryOptions } from '@tanstack/react-query';
import { factoryTemplate, templates } from './objects.ts';

/** The templates Nemia builds in, in the order the api lists them. Not polled: they change with Nemia's version. */
export const templatesQuery = queryOptions({
  queryKey: ['templates'],
  queryFn: async () => (await templates.list()).items,
});

/**
 * The template the factory `name` applied: its description, parameters, hires and the names of what it brings.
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
