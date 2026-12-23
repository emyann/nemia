/**
 * The skilluses group's handlers (`objects`' `Api`): a factory's list of the skills it uses, as objects in its namespace named by the
 * skill — a page of them, one — each with where its skill is stored, who gets it (the row's choice, else the starting value of where it
 * is stored), the agents and steps that name it, and whether it is missing; a row put (who gets a skill, a library or Nemia's own skill
 * added to the list by it) and forgotten (`DELETE`). Skills of the factory's folders are rows by themselves; a row whose skill is found
 * nowhere any more reads `missing` and says the fix. The decisions are the package's (`skillGetsOf`, `skillUseStateOf`,
 * `skillUseRefusal`); this reads what is on disk and writes the list.
 */
import path from 'node:path';
import {
  BUILTIN_WORKFLOW_SKILLS,
  dropSkillUse,
  homeSkillsOff,
  putSkillUse,
  readSkillList,
  skillGetsOf,
  skillListStamp,
  skillNamers,
  skillUseRefusal,
  skillUseStateOf,
  skillUseTable,
  libraryVolumesOf,
  type SkillList,
} from 'agent-orchestrator';
import { givenSkillOf } from 'agent-orchestrator/workflow';
import { API_VERSION, Api, Invalid, NotFound, type SkillGets, type SkillHeldIn, type SkillUse, type SkillUseSpec } from 'objects';
import { Effect } from 'effect';
import type { Served } from '../../layer.ts';
import { answeredWriteIn } from '../../objects/refused.ts';
import { wantsTable } from '../../objects/table.ts';
import { readsBounded } from '../../objects/answer-bound.ts';
import { listed } from '../../definitions/served.ts';
import { skillsFoundIn } from '../../skills/handlers.ts';
import { skillFoldersIn } from '../../workflows/builder.ts';
import { factoryNamed, queryOf } from './parts.ts';

/** The route of the row `name` of `namespace`, as a refusal says it. */
const routeOf = (method: string, namespace: string, name: string) => `${method} /api/namespaces/${namespace}/skilluses/${name}`;

/** Where a skill held outside the factory's folders is stored: the library's or Nemia's own, which a row adds to the list. */
const outside = (storedIn: SkillHeldIn | null) => storedIn === 'library' || storedIn === 'builtin';

/** Where a skill a built-in workflow holds is stored: beside its agents, where its steps look before the library. */
const WITH_WORKFLOW = { heldIn: 'builtin', volume: null, switchedOn: true } as const;

/** The repository's folder a row's skill is named with (`<folder>:<name>`), or null for any other name. */
const folderOf = (name: string) => givenSkillOf(name)?.folder ?? null;

/** The words a missing skill says, naming the fix. */
const missingFix = (namespace: string, name: string, { remembered, workflowOnly }: { remembered: boolean; workflowOnly: boolean }) => {
  const given = givenSkillOf(name);
  if (given?.folder !== undefined)
    return `No repository of ${namespace} holds the skill ${given.name} in its folder ${given.folder}: write it among the skills of that folder, or take ${name} off what names it.`;
  if (workflowOnly)
    return `Only the steps of Nemia's built-in workflows find ${name}: copy it into your library with nemia copy skills/${name} and use it with nemia skills use ${name} --gets named --factory ${namespace}, or take it off what names it and forget any row with nemia skills drop ${name} --factory ${namespace}.`;
  return remembered
    ? `${name} is no longer found in ${namespace}'s folders or the library: put the skill back, or forget the row with nemia skills drop ${name} --factory ${namespace}.`
    : `An agent or a step of ${namespace} names ${name}, which is found nowhere: install it with nemia skills add <source> and use it with nemia skills use ${name} --gets named --factory ${namespace}, or take its name off the skills line.`;
};

/**
 * Every row of the factory `namespace`'s list, as objects: the skills its folders hold, those its list holds a row of, and those an
 * agent or a step names, each by name — one named with its folder (`<folder>:<name>`) as itself, got only where it is named. A name a
 * built-in workflow holds is found there while its own steps alone name it and the list holds no row of it.
 * @param s The request's services, placed in the factory.
 * @param namespace The factory's name, `default` among them.
 * @param list The list the rows are read over, the factory's own as it is where none is given.
 */
async function rowsOf(s: Served, namespace: string, list: SkillList = readSkillList(s.home, namespace)) {
  const namers = await s.inRequest(skillNamers(s.home, namespace));
  const found = await skillsFoundIn(
    s,
    namers.flatMap(({ skills }) => skills),
  );
  const home = s.factory?.tree === undefined ? undefined : path.join(s.factory.tree, 'home');
  const off = homeSkillsOff(home);
  const names = [
    ...new Set([
      ...[...found].filter(([, held]) => !outside(held.heldIn)).map(([name]) => name),
      ...Object.keys(list),
      ...namers.flatMap(({ skills }) => skills),
    ]),
  ].sort();
  const withWorkflow = new Set(skillFoldersIn(BUILTIN_WORKFLOW_SKILLS));
  const byWorkflow = (name: string) => withWorkflow.has(name) && namers.every(({ skills, builtin }) => builtin || !skills.includes(name));
  const heldAs = (name: string) => {
    const held = found.get(name);
    return held !== undefined && outside(held.heldIn) && list[name] === undefined && byWorkflow(name) ? WITH_WORKFLOW : held;
  };
  const born = skillListStamp(s.home, namespace);
  const startOf = (held: ReturnType<typeof found.get>, name: string) =>
    held === undefined || folderOf(name) !== null
      ? 'named'
      : skillGetsOf({ storedIn: held.heldIn, switchedOn: held.switchedOn, chosen: null, homeOff: false });
  const getsOf = (held: ReturnType<typeof found.get>, chosen: SkillGets | null, name: string) =>
    held === undefined || folderOf(name) !== null
      ? (chosen ?? 'named')
      : skillGetsOf({ storedIn: held.heldIn, switchedOn: held.switchedOn, chosen, homeOff: off.has(name) });
  return names.flatMap((name) => {
    const held = heldAs(name);
    const row = list[name];
    const namedBy = namers.filter(({ skills }) => skills.includes(name)).map(({ by, name: who }) => ({ by, name: who }));
    const workflowOnly = held?.heldIn === 'builtin' && withWorkflow.has(name);
    const state = skillUseStateOf({
      storedIn: held?.heldIn ?? null,
      remembered: row !== undefined,
      named: namedBy.length > 0,
      byWorkflow: byWorkflow(name),
      workflowOnly,
    });
    if (state === 'absent') return [];
    return [
      {
        apiVersion: API_VERSION,
        kind: 'SkillUse',
        metadata: { name, namespace, creationTimestamp: born, resourceVersion: '' },
        spec: { gets: row?.gets ?? startOf(held, name), ...(row?.repository !== undefined && { repository: row.repository }) },
        status: {
          state: state === 'missing' ? 'missing' : 'listed',
          storedIn: held?.heldIn ?? null,
          volume: held?.volume ?? null,
          folder: folderOf(name),
          gets: getsOf(held, row?.gets ?? null, name),
          chosen: row !== undefined,
          workflowOnly,
          homeOff: off.has(name),
          namedBy,
          ...(state === 'missing' && { message: missingFix(namespace, name, { remembered: row !== undefined, workflowOnly }) }),
        },
      } satisfies SkillUse,
    ];
  });
}

/** Judges a put or a delete of the row `name`: refused as the package says, answered NotFound or Invalid. */
async function judged(
  s: Served,
  route: string,
  namespace: string,
  name: string,
  write: { does: 'put'; spec: SkillUseSpec } | { does: 'delete' },
) {
  const folder = folderOf(name);
  if (write.does === 'put' && folder !== null)
    throw new Invalid({
      message: `${route}: ${name} is read from the repository's folder ${folder}, and only a step or an agent that names it gets it: write ${name} on its skills line.`,
      details: { kind: 'SkillUse', name },
    });
  const found = (await skillsFoundIn(s, [])).get(name) ?? null;
  const list: SkillList = readSkillList(s.home, namespace);
  const repository = write.does === 'put' ? (write.spec.repository ?? null) : null;
  const known = repository !== null && libraryVolumesOf(s.factory ?? { volumes: [] }).some((v) => v.name === repository && !v.readOnly);
  const refused = skillUseRefusal({
    does: write.does,
    storedIn: found?.heldIn ?? null,
    remembered: list[name] !== undefined,
    gets: write.does === 'put' ? write.spec.gets : null,
    repository,
    repositoryKnown: known,
  });
  if (refused === null) return found;
  throw refused.kind === 'NotFound'
    ? new NotFound({ message: `${route}: ${refused.message}`, details: { kind: 'SkillUse', name } })
    : new Invalid({ message: `${route}: ${refused.message}`, details: { kind: 'SkillUse', name } });
}

/** The row `name` as it reads now, over `list` where one is given, or NotFound for a name no row has. */
async function rowNamed(s: Served, namespace: string, name: string, route: string, list?: SkillList) {
  const row = (await rowsOf(s, namespace, list)).find((one) => one.metadata.name === name);
  if (row === undefined)
    throw new NotFound({
      details: { kind: 'SkillUse', name },
      message: `${route}: ${namespace} has no row of ${name}: list its skills with nemia get skilluses -n ${namespace}, or use one with nemia skills use ${name} --gets named --factory ${namespace}.`,
    });
  return row;
}

export const skillUsesHandlers = readsBounded(Api, 'skilluses', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answeredWriteIn(namespace, async (s) => {
          factoryNamed(`GET /api/namespaces/${namespace}/skilluses`, namespace, 'params.namespace');
          const page = listed('SkillUse', await rowsOf(s, namespace), queryOf(query));
          return table ? skillUseTable(page) : page;
        }),
      ),
    )
    .handle('get', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, async (s) => {
        factoryNamed(routeOf('GET', namespace, name), namespace, 'params.namespace');
        return rowNamed(s, namespace, name, routeOf('GET', namespace, name));
      }),
    )
    .handle('put', ({ params: { namespace, name }, payload, query }) =>
      answeredWriteIn(namespace, async (s) => {
        const route = routeOf('PUT', namespace, name);
        factoryNamed(route, namespace, 'params.namespace');
        await judged(s, route, namespace, name, { does: 'put', spec: payload });
        const put = putSkillUse(
          s.home,
          namespace,
          name,
          { gets: payload.gets, ...(payload.repository !== undefined && { repository: payload.repository }) },
          { dryRun: query.dryRun === 'All' },
        );
        return rowNamed(s, namespace, name, route, query.dryRun === 'All' ? put : undefined);
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, async (s) => {
        const route = routeOf('DELETE', namespace, name);
        factoryNamed(route, namespace, 'params.namespace');
        await judged(s, route, namespace, name, { does: 'delete' });
        const was = await rowNamed(s, namespace, name, route);
        dropSkillUse(s.home, namespace, name);
        return was;
      }),
    ),
);
