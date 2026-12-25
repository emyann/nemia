/**
 * `nemia template lint`'s judgement of a folder already read (`ReadFolder`): the layout's and each document's rules (`layout.ts`), then
 * what the folder's parts say of each other — a hire, a trigger's target or its selector, a skill, a sibling step, a setting or a file
 * named that the folder lacks, a step's own schema outside its workflow's folder, a `${{ settings.<name> }}` naming no setting its reader
 * declares (a workflow's files, the page's `settings:`; every other file, the manifest's `spec.settings`), two declarations of one name
 * that disagree, and the retired `${{ parameters.<name> }}` and `{param: <name>}` spellings —
 * and each harness's block against the words the runtime gives
 * that harness (`HARNESS_KNOBS`). Pure: every problem comes back at once, the texts read through the function the store hands in.
 */
import { Option, Schema } from 'effect';
import { RoleSpec } from 'objects';
import { gateReachOf, type GateReach } from '../role/gate-role.ts';
import { GATES_NAME } from '../role/builtin.ts';
import { besideRefusals } from './beside-step.ts';
import { HARNESS_KNOBS, passRefusal } from 'agent-runtime/vocabulary';
import { DEFAULT_HARNESS, fenceKeyOf, isRemoteHarness, REMOTE_PREFIX } from '../harness/harness.ts';
import { NEMIA_OPTIONS, NEMIA_VARIABLE_PREFIXES, readKeys, refuseFenceBlock, type FenceBlock } from '../former/former.ts';
import { MAP_KEYS } from '../frontmatter/frontmatter.ts';
import { isReadme, isWorkflowPage, splitFrontmatter, type HarnessPassed } from '../step/step.ts';
import { pageSuggestions, workflowPageParts } from '../folder/folder.ts';
import { budgetOf, countOf, gateOf, givenSkillOf, PLACES, STORE_READS } from '../keys/index.ts';
import { routeOf } from '../route/index.ts';
import { checkFailurePolicyOf, checksOf } from '../check/index.ts';
import { declarationsOf, expressionsIn, SettingError } from '../setting/setting.ts';
import { harnessModelJudged, HARNESS_PROPERTIES, listedFor, modelWords, OVERRIDABLE, type ModelLists } from '../workflow/index.ts';
import { selectorsRefusal } from '../watch/selector.ts';
import { declaredSettings } from './declared.ts';
import { dutiesRefused } from './duties.ts';
import { statesRefused } from './states.ts';
import { BARE_HOST, startingOriginRefusals } from './starting-origin.ts';
import { removedOutputRefusals } from './removed-outputs.ts';
import { removedRefusals } from './upgrade-add-ons.ts';
import { labelValuesOf, requiredLabelsOf } from '../label-spelling/label-spelling.ts';
import {
  documentFile,
  documentRefusals,
  HARNESS_FENCE_KEYS,
  isMap,
  isPathItem,
  layoutRefusals,
  PROFILE_KEYS,
  spelled,
  TEMPLATE_STEP_KEYS,
  type ReadFolder,
  type Refusal,
} from './layout.ts';

/** A key path into a document. */
type At = ReadonlyArray<string | number>;

/**
 * A step of a workflow, read from its file `<step>.md`: its name (the file's), its keys as the loader names them, what its block passes
 * through, and why the file does not read (`error`), none then.
 */
type ReadStep = {
  name: string;
  file: string;
  keys: Readonly<Record<string, string>>;
  passed?: HarnessPassed;
  block?: FenceBlock;
  error?: string;
};

/** A workflow of the folder: its page, its steps by file name, and its machine needs' (`needs:` of its page) by index. */
type ReadWorkflow = {
  file: string;
  steps: readonly ReadStep[];
  needs: ReadonlyArray<Record<string, unknown>>;
  settings: ReadonlyMap<string, { type: unknown; default?: unknown; group?: unknown }>;
  settingsError?: string;
};

/** What the folder holds, by name: its workflows, its agents' specs, its skills, the manifest's spec and its settings. */
type Held = {
  workflows: ReadonlyMap<string, ReadWorkflow>;
  agents: ReadonlyMap<string, Record<string, unknown>>;
  skills: ReadonlySet<string>;
  programs: ReadonlyMap<string, Record<string, unknown>>;
  manifest: Record<string, unknown>;
  settings: ReadonlyMap<string, unknown>;
};

/** The spec of the document in `file`, a map, or an empty one where it is not. */
const specOf = (folder: ReadFolder, file: string) => {
  const doc = folder.documents.get(file);
  return isMap(doc) && isMap(doc.spec) ? doc.spec : {};
};

/** The names of the folders of `holder` (`workflows`, `agents`, `skills`) in `files`. */
const foldersOf = (files: readonly string[], holder: string) => [
  ...new Set(
    files.flatMap((file) => {
      const [, name, ...rest] = file.split('/');
      return file.startsWith(`${holder}/`) && name !== undefined && rest.length ? [name] : [];
    }),
  ),
];

/** Why `key`, written in the step file `file`, has no place in a template: a hire fills a step, and the rest are a factory's alone. */
const unplacedKey = (file: string, key: string) =>
  key === 'agent'
    ? `${file}: \`agent:\` has no place in a template's step file: the manifest's \`hires\` say who fills a step (\`spec.hires: { <workflow>/<step>: <agent> }\`). Remove the line, and hire the agent there.`
    : `${file}: \`${key}:\` has no place in a template's step file, which holds a step's wiring, reads, own closeout schema and tally, and its harness's keys. Remove the line.`;

/** The step `name` of the workflow folder, read from its file's `text`. */
function readStep(file: string, name: string, text: string) {
  try {
    const { block } = splitFrontmatter(file, text);
    if (block !== null && /^\s*-\s*\{\s*path\s*:/m.test(block))
      throw new Error(
        `${file}: a step file's list takes no \`{ path: <file> }\` item: only an agent's fence list does. Write the lines in the step file, or move them to the agent's list.`,
      );
    const read =
      block === null
        ? undefined
        : readKeys<string>(file, block, (key) => (TEMPLATE_STEP_KEYS.includes(key) ? undefined : unplacedKey(file, key)), MAP_KEYS);
    return {
      name,
      file,
      keys: (read?.meta ?? {}) as Record<string, string>,
      ...(read?.block?.passed && { passed: read.block.passed }),
      ...(read?.block && { block: read.block }),
    } satisfies ReadStep;
  } catch (err) {
    return { name, file, keys: {}, error: err instanceof Error ? err.message : String(err) } satisfies ReadStep;
  }
}

/** The step files of the workflow folder `workflows/<name>`: the `.md` files directly in it that are neither its page nor a README. */
const stepFilesOf = (files: readonly string[], name: string) =>
  files.flatMap((file) => {
    const [, , leaf, ...more] = file.split('/');
    const held = file.startsWith(`workflows/${name}/`) && leaf !== undefined && !more.length;
    return held && leaf.endsWith('.md') && !isReadme(leaf) && !isWorkflowPage(leaf) ? [{ file, name: leaf.slice(0, -'.md'.length) }] : [];
  });

/** The machine needs a page's text declares, and why they do not read where they do not: the store's reader of a page, handed in. */
export type NeedsOf = (text: string) => { needs: ReadonlyArray<object>; why?: string };

/** What `folder` holds, read off its files and documents; `packageSkills`, Nemia's own, count as skills it holds. */
function heldOf(folder: ReadFolder, packageSkills: readonly string[], text: (file: string) => string, needsOf: NeedsOf) {
  const workflows = new Map(
    foldersOf(folder.files, 'workflows').map((name) => {
      const page = `workflows/${name}/WORKFLOW.md`;
      const needs = folder.files.includes(page) ? needsOf(text(page)).needs : [];
      const steps = stepFilesOf(folder.files, name).map((step) => readStep(step.file, step.name, text(step.file)));
      const declared = folder.files.includes(page)
        ? declarationsOf(workflowPageParts(text(page)).settings, `${page}'s settings:`)
        : undefined;
      const settings = new Map(Object.entries(declared?.declared ?? {}).map(([key, setting]) => [key, setting]));
      return [
        name,
        {
          file: page,
          steps,
          needs: needs.map((need) => ({ ...need })),
          settings,
          ...(declared?.error === undefined ? {} : { settingsError: declared.error }),
        },
      ];
    }),
  );
  const agents = new Map(foldersOf(folder.files, 'agents').map((name) => [name, specOf(folder, `agents/${name}/agent.yaml`)]));
  const manifest = specOf(folder, 'nemia.yaml');
  return {
    workflows,
    agents,
    skills: new Set([...foldersOf(folder.files, 'skills'), ...packageSkills]),
    programs: new Map(foldersOf(folder.files, 'programs').map((name) => [name, specOf(folder, `programs/${name}/program.yaml`)])),
    manifest,
    settings: new Map(
      isMap(manifest.settings)
        ? Object.entries(manifest.settings).map(([name, declared]) => [name, isMap(declared) ? declared.type : undefined])
        : [],
    ),
  };
}

/** The strings of a list, by index; none where it is no list. */
const stringsOf = (value: unknown) =>
  (Array.isArray(value)
    ? value.flatMap((item, i) => (typeof item === 'string' ? [[item, i]] : []) satisfies Array<[string, number]>)
    : []) satisfies Array<[string, number]>;

/**
 * Each setting's `whenOrigin` that is not a bare lower-case host on a boolean, and each that the template also asks (`ask: true`),
 * which the volume sets rather than the person.
 */
function originRefusals(held: Held) {
  const settings = isMap(held.manifest.settings) ? held.manifest.settings : {};
  return Object.entries(settings).flatMap(([name, parameter]) => {
    if (!isMap(parameter) || parameter.whenOrigin === undefined) return [];
    const asked =
      parameter.ask === true
        ? [
            {
              file: 'nemia.yaml',
              at: ['spec', 'settings', name, 'ask'],
              message: `${name} is set by the factory's first writable volume (whenOrigin), so it asks nothing of a person: remove ask, or remove whenOrigin.`,
            },
          ]
        : [];
    const at = ['spec', 'settings', name, 'whenOrigin'];
    const host = typeof parameter.whenOrigin === 'string' ? parameter.whenOrigin : JSON.stringify(parameter.whenOrigin);
    const messages = [
      ...(parameter.type === 'boolean'
        ? []
        : [`whenOrigin sets a boolean, and ${name} is a ${String(parameter.type)}: make it type: boolean, or remove whenOrigin.`]),
      ...(BARE_HOST.test(host)
        ? []
        : [`whenOrigin is a bare lower-case host, such as example.org, and ${host} is none: write the host alone.`]),
    ];
    return [...asked, ...messages.map((message) => ({ file: 'nemia.yaml', at, message }))];
  });
}

/** Each manifest setting whose `group` is blank, which names no heading to read it under. */
function groupRefusals(held: Held) {
  const settings = isMap(held.manifest.settings) ? held.manifest.settings : {};
  return Object.entries(settings).flatMap(([name, parameter]) =>
    isMap(parameter) && typeof parameter.group === 'string' && parameter.group.trim() === ''
      ? [
          {
            file: 'nemia.yaml',
            at: ['spec', 'settings', name, 'group'],
            message: `the group of ${name} is blank: write group: <a heading>, or remove it.`,
          },
        ]
      : [],
  );
}

/** What a hire of the manifest names that the folder lacks: a workflow, a step of it, or an agent. */
function hireRefusals(held: Held) {
  const hires = isMap(held.manifest.hires) ? held.manifest.hires : {};
  return Object.entries(hires).flatMap(([key, agent]) => {
    const at = ['spec', 'hires', key];
    const [workflow = '', step, ...more] = key.split('/');
    const read = held.workflows.get(workflow);
    const refusals: string[] = [];
    if (step === undefined || more.length) refusals.push(`hire ${key} is not <workflow>/<step>: name the step it fills.`);
    else if (!read) refusals.push(`hire ${key} names no workflow of workflows/: ${workflow} is not there.`);
    else if (!read.steps.some((s) => s.name === step)) refusals.push(`hire ${key} names no step of ${workflow}: ${step} is not there.`);
    if (typeof agent === 'string' && !held.agents.has(agent))
      refusals.push(`hire ${key} names ${agent}, no agent of agents/: write agents/${agent}/agent.yaml, or hire one there is.`);
    return refusals.map((message) => ({ file: 'nemia.yaml', at, message }));
  });
}

/**
 * What a card trigger of the manifest names that the folder lacks: a target that is no workflow of workflows/, and a selector written
 * whole that does not read. One a setting writes is read once rendered, where an empty one makes no trigger.
 */
function triggerRefusals(held: Held) {
  const triggers = isMap(held.manifest.triggers) ? held.manifest.triggers : {};
  return Object.entries(triggers).flatMap(([name, trigger]) => {
    const at = ['spec', 'triggers', name];
    const t = isMap(trigger) ? trigger : {};
    const target = isMap(t.target) ? t.target : {};
    const refusals: string[] = [];
    if (target.kind !== 'Workflow')
      refusals.push(`trigger ${name} targets a ${String(target.kind)}, and a trigger targets a Workflow: write target.kind: Workflow.`);
    else if (typeof target.name !== 'string' || !held.workflows.has(target.name))
      refusals.push(
        `trigger ${name} targets ${String(target.name)}, no workflow of workflows/: name one there is, or carry workflows/${String(target.name)}/WORKFLOW.md.`,
      );
    const selector = typeof t.selector === 'string' ? t.selector : '';
    const unread = selector.includes('${{') || !selector.trim() ? undefined : selectorsRefusal([selector]);
    if (unread !== undefined) refusals.push(`trigger ${name}'s selector ${unread}`);
    return refusals.map((message) => ({ file: 'nemia.yaml', at, message }));
  });
}

/**
 * The manifest's `labelValues` written whole whose words are no `key=value` labels (`labelValuesOf`). One a setting writes is read once
 * rendered.
 */
function labelValuesRefusals(held: Held) {
  const written = held.manifest.labelValues;
  if (typeof written !== 'string' || written.includes('${{')) return [];
  const parsed = labelValuesOf(written);
  return 'refused' in parsed ? [{ file: 'nemia.yaml', at: ['spec', 'labelValues'], message: `labelValues ${parsed.refused}.` }] : [];
}

/**
 * The manifest's `requiredLabels` written whole whose words are no key a person's label can take (`requiredLabelsOf`). One a setting
 * writes is read once rendered.
 */
function requiredLabelsRefusals(held: Held) {
  const written = held.manifest.requiredLabels;
  if (typeof written !== 'string' || written.includes('${{')) return [];
  const parsed = requiredLabelsOf(written);
  return 'refused' in parsed ? [{ file: 'nemia.yaml', at: ['spec', 'requiredLabels'], message: `requiredLabels ${parsed.refused}.` }] : [];
}

/** A condition's name: lower-case letters, digits and dashes, opening on a letter, as a check's `condition:` is written. */
const CONDITION_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * What a program declares that cannot run or write: a `run:` that is blank, a condition it writes whose name no check could wait on, a
 * state no write could give (`statesRefused`), and a duty that names nothing (`dutiesRefused`).
 */
function programRefusals(held: Held) {
  const refusedDuties = dutiesRefused([...held.programs].map(([name, { writes, duties }]) => ({ name, writes, duties })));
  return [...held.programs].flatMap(([name, spec]) => {
    const file = `programs/${name}/program.yaml`;
    const blank =
      typeof spec.run === 'string' && !spec.run.includes('${{') && spec.run.trim() === ''
        ? [
            {
              file,
              at: ['spec', 'run'],
              message: `the program ${name} has no \`run:\` line, the command the daemon keeps running: write one.`,
            },
          ]
        : [];
    const names = stringsOf(spec.writes)
      .filter(([written]) => !CONDITION_NAME.test(written))
      .map(([written, i]) => ({
        file,
        at: ['spec', 'writes', i],
        message: `the program ${name} writes \`${written}\`, which is no condition's name: lower-case letters, digits and dashes, opening on a letter.`,
      }));
    const duties = refusedDuties
      .filter((refused) => refused.name === name)
      .map(({ at, message }) => ({ file, at: ['spec', ...at], message }));
    const states = statesRefused({ name, writes: spec.writes, states: spec.states }).map(({ at, message }) => ({
      file,
      at: ['spec', ...at],
      message,
    }));
    return [...blank, ...names, ...states, ...duties] satisfies Refusal[];
  });
}

/** The Role documents' names the folder carries, from its `roles/<name>/role.yaml` files. */
const rolesShipped = (folder: ReadFolder) => new Set(foldersOf(folder.files, 'roles'));

/**
 * What a document of access (`roles/`, `rolebindings/`, `clusterrolebindings/`) breaks beyond its envelope and its spec's shape (the
 * store's, `accessSpecRefusals`): a subject that names a namespace, which a template's cannot (its subjects are its factory's), a
 * RoleBinding's Role the template does not carry, and a binding to a role that answers a gate which names one.
 */
function accessRefusals(folder: ReadFolder) {
  const roles = rolesShipped(folder);
  const answered = gatesAnswered(folder);
  return [...folder.documents].flatMap(([file, doc]) => {
    const kind = documentFile(file, folder.name)?.kind;
    if (kind !== 'Role' && kind !== 'RoleBinding' && kind !== 'ClusterRoleBinding') return [];
    const spec = isMap(doc) ? doc.spec : undefined;
    if (!isMap(spec)) return [];
    const refusals: Refusal[] = [];
    const subjects = Array.isArray(spec.subjects) ? spec.subjects : [];
    subjects.forEach((subject, i) => {
      if (isMap(subject) && 'namespace' in subject)
        refusals.push({
          file,
          at: ['spec', 'subjects', i, 'namespace'],
          message: `spec.subjects[${i}] names a namespace, and a template's subjects are its factory's: write none, and the factory's own are bound.`,
        });
    });
    const ref = isMap(spec.roleRef) ? spec.roleRef : {};
    if (kind === 'RoleBinding' && ref.kind === 'Role' && typeof ref.name === 'string' && !roles.has(ref.name))
      refusals.push({
        file,
        at: ['spec', 'roleRef', 'name'],
        message: `spec.roleRef.name is ${ref.name}, no role of roles/: carry roles/${ref.name}/role.yaml, or bind a ClusterRole there is.`,
      });
    const reach = typeof ref.name === 'string' && ref.kind === 'Role' ? answered.get(ref.name) : undefined;
    if (ref.name === GATES_NAME || (reach !== undefined && (reach.every || reach.roles.length > 0)))
      refusals.push({
        file,
        at: ['spec', 'roleRef', 'name'],
        message: `spec.roleRef.name is ${String(ref.name)}, which answers a gate that names a role, and no template hands that to anyone: remove this binding, and whoever holds the role binds it in the factory.`,
      });
    return refusals;
  });
}

/** Which gates each Role document of the folder answers, by the role's name; a document that is no role yet answers none. */
const gatesAnswered = (folder: ReadFolder) =>
  new Map(
    [...folder.documents].flatMap(([file, doc]) => {
      const at = documentFile(file, folder.name);
      const spec = at?.kind === 'Role' && isMap(doc) ? Option.getOrUndefined(roleSpecOf(doc.spec)) : undefined;
      return at?.name !== undefined && spec !== undefined ? [[at.name, gateReachOf(spec.rules)] as const] : [];
    }),
  );

const roleSpecOf = Schema.decodeUnknownOption(RoleSpec);

/**
 * A step's gate that names a role no Role the folder carries answers for: the factory made from it would leave its owner alone to answer.
 * @param step The step as read.
 * @param answered Which gates each role of the folder answers (`gatesAnswered`).
 */
function gateRoleRefusals(step: ReadStep, answered: ReadonlyMap<string, GateReach>) {
  const gate = step.keys.gate;
  if (gate === undefined || !gate.startsWith('{') || gate.includes('${{')) return [];
  try {
    const read = gateOf(step.name, gate);
    if (typeof read !== 'object' || [...answered.values()].some(({ roles }) => roles.includes(read.role))) return [];
    return [
      {
        file: step.file,
        at: ['gate'],
        message: `gate names the role ${read.role}, and no role of roles/ answers for it: carry a role whose rules grant create on gates/answer with ${read.role} among its resourceNames, or name one that is carried.`,
      },
    ] satisfies Refusal[];
  } catch {
    return [];
  }
}

/**
 * The manifest's `firstWorkflow` written whole that names no workflow of workflows/. One a setting writes is read once rendered.
 */
function firstWorkflowRefusals(held: Held) {
  const written = held.manifest.firstWorkflow;
  if (typeof written !== 'string' || written.includes('${{') || held.workflows.has(written)) return [];
  const offered = [...held.workflows.keys()].join(', ') || 'none';
  return [
    {
      file: 'nemia.yaml',
      at: ['spec', 'firstWorkflow'],
      message: `firstWorkflow names ${written}, no workflow of workflows/: set spec.firstWorkflow to one of ${offered}, or delete it.`,
    },
  ];
}

/**
 * What a list of skills at `at` names that the folder lacks and no skill of Nemia's own is; a skill named with its folder
 * (`givenSkillOf`) is the repository's a run is started on, which a template names and never carries, and passes.
 */
const skillRefusals = (file: string, at: At, skills: unknown, held: Held) =>
  stringsOf(skills)
    .filter(([name]) => !held.skills.has(name) && givenSkillOf(name)?.folder === undefined && givenSkillOf(name)?.volume === undefined)
    .map(([name, i]) => ({
      file,
      at: [...at, i],
      message: `skill ${name} is not in skills/, nor one of Nemia's own skills: carry it as skills/${name}/SKILL.md, or name one there is.`,
    })) satisfies Refusal[];

/** The agent hired into `<workflow>/<step>`: its spec, or an empty one where none is. */
const hiredOf = (held: Held, workflow: string, step: unknown) => {
  const hires = isMap(held.manifest.hires) ? held.manifest.hires : {};
  const agent = hires[`${workflow}/${String(step)}`];
  return (typeof agent === 'string' && held.agents.get(agent)) || {};
};

/** What a step's sibling names (`after:`, `loop:`) name that its workflow lacks. */
function siblingRefusals(file: string, at: At, step: Record<string, unknown>, names: readonly unknown[]) {
  const named = [
    ...stringsOf(step.after).map(([name, i]) => [name, [...at, 'after', i]] satisfies [string, At]),
    ...(typeof step.loop === 'string' ? [[step.loop, [...at, 'loop']] as [string, At]] : []),
  ];
  return named
    .filter(([name]) => !names.includes(name) || name === step.name)
    .map(([name, where]) => ({
      file,
      at: where,
      message: `${spelled(where)} names ${name}, no other step of this workflow: name a sibling.`,
    })) satisfies Refusal[];
}

/**
 * What a step's own words name that today's are not: its place, what it reads of the store, and the form of its tallies.
 */
function wordRefusals(file: string, at: At, step: Record<string, unknown>) {
  const refusals: Refusal[] = [];
  const among = (key: string, value: unknown, words: readonly string[], where: At) => {
    if (typeof value === 'string' && !words.includes(value))
      refusals.push({ file, at: where, message: `${spelled(where)} is ${value}, and ${key} is one of ${words.join(', ')}.` });
  };
  among('place', step.place, PLACES, [...at, 'place']);
  for (const [name, i] of stringsOf(step.reads)) among('reads', name, STORE_READS, [...at, 'reads', i]);
  for (const [entry, i] of stringsOf(step.tally))
    if (!/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*(?:=[^=\s]+)?)?$/.test(entry))
      refusals.push({
        file,
        at: [...at, 'tally', i],
        message: `${spelled([...at, 'tally', i])} is ${entry}, none of a field, field.flag and field.key=value of the closeout.`,
      });
  return refusals;
}

/** The words of a comma list, each trimmed, the empty ones dropped. */
const listOf = (written: string | undefined) =>
  (written ?? '')
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);

/** The profile of the block a step file writes for the harness it runs on: its model, effort, context, fence and what it passes through. */
function profileOf(step: ReadStep) {
  const profile: Record<string, unknown> = {};
  for (const key of ['model', 'effort', 'context', 'codeMode', 'tracing']) if (step.keys[key] !== undefined) profile[key] = step.keys[key];
  const fence = Object.fromEntries(HARNESS_FENCE_KEYS.flatMap((key) => (step.keys[key] === undefined ? [] : [[key, step.keys[key]]])));
  if (Object.keys(fence).length) profile.fence = fence;
  if (step.passed?.env !== undefined) profile.env = step.passed.env;
  if (step.passed?.options !== undefined) profile.options = step.passed.options;
  return profile;
}

/** The refusal of a step file's harness block where it is not the harness the step runs on (`refuseFenceBlock`), as the loader does. */
function blockRefusals(step: ReadStep, runsOn: string) {
  try {
    refuseFenceBlock(step.file, step.block, runsOn);
    return [];
  } catch (err) {
    return [{ file: step.file, at: [], message: err instanceof Error ? err.message : String(err) }] satisfies Refusal[];
  }
}

/** What each step of each workflow breaks: its file, a sibling it lacks, its words, its schema, its skills and its block. */
function stepRefusals(folder: ReadFolder, held: Held) {
  const answered = gatesAnswered(folder);
  return [...held.workflows].flatMap(([workflow, { steps }]) => {
    const names = steps.map((step) => step.name);
    return steps.flatMap((step) => {
      if (step.error !== undefined) return [{ file: step.file, at: [], message: step.error }] satisfies Refusal[];
      const hired = hiredOf(held, workflow, step.name);
      const inherited = typeof hired.harness === 'string' ? hired.harness : undefined;
      const harness = step.keys.harness ?? inherited ?? DEFAULT_HARNESS;
      const profile = profileOf(step);
      const checked = {
        name: step.name,
        after: listOf(step.keys.after),
        loop: step.keys.loop,
        place: step.keys.place,
        reads: listOf(step.keys.reads),
        tally: listOf(step.keys.tally),
      };
      return [
        ...siblingRefusals(step.file, [], checked, names),
        ...wordRefusals(step.file, [], checked),
        ...valueRefusals(step),
        ...gateRoleRefusals(step, answered),
        ...blockRefusals(step, harness),
        ...besideRefusals(folder, step, workflow),
        ...skillRefusals(step.file, ['skills'], listOf(step.keys.skills), held),
        ...harnessRefusals(
          step.file,
          [],
          {
            ...(step.keys.harness !== undefined && { harness: step.keys.harness }),
            ...(Object.keys(profile).length > 0 && { [isRemoteHarness(harness) ? DEFAULT_HARNESS : harness]: profile }),
          },
          inherited,
        ),
      ] satisfies Refusal[];
    });
  }) satisfies Refusal[];
}

/**
 * The values of a step file's keys that hold no expression, read by the loader's own readers: a budget, a count, a gate, a route, a
 * failure policy and the checks, each refused at its key where the loader would refuse it when a run loads the workflow.
 * @param step The step as read.
 */
function valueRefusals(step: ReadStep) {
  const keys = step.keys;
  const held = (key: string) => {
    const value = keys[key];
    return value !== undefined && !value.includes('${{') ? value : undefined;
  };
  const readers: Array<[string, (value: string) => unknown]> = [
    ['budget', (v) => budgetOf(step.name, v)],
    ['gate', (v) => gateOf(step.name, v)],
    ['route', (v) => routeOf(step.name, v)],
    ['checkFailurePolicy', (v) => checkFailurePolicyOf(step.name, v)],
    ['rounds', (v) => countOf(step.name, 'rounds', v)],
    ['retries', (v) => countOf(step.name, 'retries', v)],
    ['deadlineSeconds', (v) => countOf(step.name, 'deadlineSeconds', v)],
    ['checks', (v) => checksOf(step.name, held('check'), v)],
  ];
  return readers.flatMap(([key, read]) => {
    const value = held(key);
    if (value === undefined) return [];
    try {
      read(value);
      return [];
    } catch (err) {
      return [{ file: step.file, at: [key], message: err instanceof Error ? err.message : String(err) }] satisfies Refusal[];
    }
  });
}

/**
 * What each workflow's machine needs (`spec.needs`) break beyond their shape (`layout.ts`): a name declared twice in one workflow, and a
 * `fills` naming no need of the builtin places (`placeNeeds`), whose fixes it would go before.
 */
function needRefusals(held: Held, placeNeeds: readonly string[]) {
  return [...held.workflows].flatMap(([workflow, { file, needs }]) => {
    const names = needs.map((need) => need.name);
    return needs.flatMap((need, i) => {
      const at = ['needs', i];
      const twice = names.indexOf(need.name) !== i;
      const fills = need.fills;
      return [
        ...(twice
          ? [{ file, at: [...at, 'name'], message: `need ${String(need.name)} is declared twice in ${workflow}: declare each once.` }]
          : []),
        ...(typeof fills === 'string' && !placeNeeds.includes(fills)
          ? [
              {
                file,
                at: [...at, 'fills'],
                message: `fills names ${fills}, which no builtin place declares${placeNeeds.length ? ` (${placeNeeds.join(', ')})` : ''}: name one of those, or remove fills to make it a need of ${workflow}'s own.`,
              },
            ]
          : []),
      ];
    });
  });
}

/** Why a page's `suggests:` does not read, or undefined where it does or there is none. */
function unreadSuggestion(page: string) {
  try {
    pageSuggestions(page);
    return undefined;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

/**
 * What a workflow's page (`WORKFLOW.md`) lacks or holds wrongly: a frontmatter that does not read, no one-line `description:`, which is
 * what the workflow is for, `needs:` that do not read as machine needs, and `suggests:` that do not read as what may start it.
 */
function workflowPageRefusals(held: Held, text: (file: string) => string, files: readonly string[], needsOf: NeedsOf) {
  return [...held.workflows].flatMap(([, { file }]) => {
    if (!files.includes(file)) return [];
    const words = text(file);
    const parts = workflowPageParts(words);
    const refusals: Refusal[] = [];
    if (parts.error !== undefined)
      refusals.push({ file, at: [], message: `${file}'s frontmatter does not read: ${parts.error}. Mend it, as YAML.` });
    else if (parts.description === null || parts.description.includes('\n'))
      refusals.push({
        file,
        at: ['description'],
        message: `${file} says no one-line description: add \`description: <what this workflow is for>\` to its frontmatter, on one line.`,
      });
    const why = needsOf(words).why;
    if (why !== undefined)
      refusals.push({
        file,
        at: ['needs'],
        message: `${file}'s frontmatter declares no needs that read (${why}): mend its \`needs:\` list, each a name, a message and a check.`,
      });
    const unread = unreadSuggestion(words);
    if (unread !== undefined) refusals.push({ file, at: ['suggests'], message: `${file}: ${unread}` });
    return refusals;
  });
}

/** What an agent breaks: a skill the folder lacks, a word of its `overridable` that no step may override, and its blocks. */
const agentRefusals = (held: Held) =>
  [...held.agents].flatMap(([name, spec]) => {
    const file = `agents/${name}/agent.yaml`;
    return [
      ...skillRefusals(file, ['spec', 'skills'], spec.skills, held),
      ...overridableRefusals(file, spec.overridable),
      ...harnessRefusals(file, ['spec'], spec, undefined),
    ];
  }) satisfies Refusal[];

/**
 * The model each harness block of an agent names, judged against the list its harness recorded (`modelWords`): an alias, a word the
 * harness does not list, or a model that drops the block's mode or effort, refused at the block's `model`. None where no list is recorded.
 */
const modelRefusals = (held: Held, lists: ModelLists | undefined) =>
  [...held.agents].flatMap(([name, spec]) =>
    Object.keys(HARNESS_KNOBS).flatMap((harness) => {
      const block = spec[harness];
      if (!isMap(block) || typeof block.model !== 'string') return [];
      const fence = isMap(block.fence) ? block.fence : {};
      const key = fenceKeyOf(harness);
      const word = key === undefined ? undefined : fence[key];
      const effort = typeof block.effort === 'string' ? block.effort : undefined;
      const judged = harnessModelJudged(block.model, harness, typeof word === 'string' ? word : undefined, effort, lists);
      const words = modelWords(block.model, judged, listedFor(harness, lists));
      return words === undefined ? [] : [{ file: `agents/${name}/agent.yaml`, at: ['spec', harness, 'model'], message: words }];
    }),
  ) satisfies Refusal[];

/** Each word of an agent's `overridable` that is none of `OVERRIDABLE`, refused at its place, as the agent's file refuses it. */
const overridableRefusals = (file: string, offered: unknown) =>
  (Array.isArray(offered) ? offered : []).flatMap((word, i) => {
    if (typeof word !== 'string') return [];
    if ((HARNESS_PROPERTIES as readonly string[]).includes(word)) {
      return [
        {
          file,
          at: ['spec', 'overridable', i],
          message: `\`${word}\` is a property of the harness, which is always a step's to override: take it off \`overridable\`.`,
        },
      ];
    }
    return (OVERRIDABLE as readonly string[]).includes(word)
      ? []
      : [
          {
            file,
            at: ['spec', 'overridable', i],
            message: `\`${word}\` is not something a step may override: name those of ${OVERRIDABLE.join(', ')} this agent offers, or remove \`overridable\`, and a step may override all of them.`,
          },
        ];
  });

/**
 * What the harness and blocks of `holder`, an agent's spec or a step's overrides at `at`, break: a harness that is none, any block where
 * the harness is an `a2a:` agent, and each block against its harness's knobs (`profileRefusals`). `inherited` is the harness of the agent
 * a step hires, read where its overrides name none.
 */
function harnessRefusals(file: string, at: At, holder: Record<string, unknown>, inherited: string | undefined) {
  const written = holder.harness;
  const refusals: Refusal[] = [];
  const names = Object.keys(HARNESS_KNOBS);
  if (written !== undefined && (typeof written !== 'string' || !(names.includes(written) || /^a2a:[a-z0-9-]+$/.test(written))))
    refusals.push({
      file,
      at: [...at, 'harness'],
      message: `harness ${JSON.stringify(written)} is no harness: one of ${names.join(', ')}, or ${REMOTE_PREFIX}<agent>.`,
    });
  const harness = typeof written === 'string' ? written : (inherited ?? DEFAULT_HARNESS);
  for (const block of names.filter((name) => name in holder)) {
    if (isRemoteHarness(harness))
      refusals.push({
        file,
        at: [...at, block],
        message: `${spelled([...at, block])} is a block for ${block}, and the harness is ${harness}: a remote agent picks its own model and fences itself. Remove the block.`,
      });
    else if (isMap(holder[block])) refusals.push(...profileRefusals(file, [...at, block], block, holder[block]));
  }
  return refusals;
}

/** The knobs of one harness, as `HARNESS_KNOBS` holds them. */
type Knobs = (typeof HARNESS_KNOBS)[string];

/**
 * Why the fence key `key`, valued `value`, is not one of `harness`'s fence (`fence`), or undefined: another harness's key, or a word it
 * lacks.
 */
function fenceRefusal(harness: string, fence: Knobs['fence'], key: string, value: unknown) {
  if (key === fence.key)
    return typeof value === 'string' && !fence.words.includes(value)
      ? `${value} is no word ${harness} fences by: one of ${fence.words.join(', ')}.`
      : undefined;
  if (fence.lists.includes(key)) return undefined;
  return `${harness} is fenced by ${[fence.key, ...fence.lists].join(', ')}, and ${key} is another harness's fence key: remove it.`;
}

/**
 * What `profile`, the block of `harness` at `at`, breaks of its harness's knobs: its effort, context, fence and options. Nothing for a
 * harness `HARNESS_KNOBS` has no knobs of, which no caller hands it: a block is named by a harness there.
 */
function profileRefusals(file: string, at: At, harness: string, profile: Record<string, unknown>) {
  const knobs = HARNESS_KNOBS[harness];
  if (knobs === undefined) return [];
  const refusals: Refusal[] = [];
  const refuse = (where: At, message: string | undefined) => {
    if (message !== undefined) refusals.push({ file, at: where, message: `${spelled(where)}: ${message}` });
  };
  if (typeof profile.effort === 'string' && !knobs.effort.includes(profile.effort))
    refuse([...at, 'effort'], `${profile.effort} is no effort ${harness} knows: one of ${knobs.effort.join(', ')}.`);
  if ('context' in profile && !knobs.context) refuse([...at, 'context'], `${harness} takes no context window: remove it.`);
  for (const [key, value] of Object.entries(isMap(profile.fence) ? profile.fence : {}))
    refuse([...at, 'fence', key], fenceRefusal(harness, knobs.fence, key, value));
  for (const key of Object.keys(isMap(profile.options) ? profile.options : {})) refuse([...at, 'options', key], optionRefusal(knobs, key));
  for (const name of Object.keys(isMap(profile.env) ? profile.env : {})) refuse([...at, 'env', name], variableRefusal(knobs, name));
  return refusals;
}

/**
 * Why `key` may not be an option of `harness`'s block: a fence key, a key of the block, or what the runtime refuses to pass through
 * (`passRefusal`: a flag it sets itself, one that would widen the fence, one the harness does not read).
 */
function optionRefusal(knobs: Knobs, key: string) {
  if (HARNESS_FENCE_KEYS.includes(key)) return `${key} is a fence key, read by nemia: write it under fence, never in options.`;
  if ((PROFILE_KEYS as readonly string[]).includes(key)) return `${key} is a key of the block: write it beside options, never in it.`;
  if (Object.hasOwn(NEMIA_OPTIONS, key)) return `${key} is a word Nemia has: write ${NEMIA_OPTIONS[key]} instead, and remove it.`;
  return passRefusal(knobs, 'option', key)?.message;
}

/**
 * Why `name` may not be a variable of `harness`'s block `env`: one Nemia sets on every session (`WF_…`, `NEMIA_…`), or what the runtime
 * refuses to pass through (`passRefusal`).
 */
function variableRefusal(knobs: Knobs, name: string) {
  if (NEMIA_VARIABLE_PREFIXES.some((prefix) => name.startsWith(prefix)))
    return `${name} is a variable Nemia sets on every session: remove it.`;
  return passRefusal(knobs, 'env', name)?.message;
}

/** Each retired spelling of a setting in a string: `${{ parameters.<name> }}`, also under `case(`. */
const retiredIn = (text: string) =>
  [...text.matchAll(/\$\{\{\s*(?:case\(\s*)?parameters\.([A-Za-z_][A-Za-z0-9_]*)/g)].map((match) => match[1] ?? '');

type Found = { params: Array<[string, At]>; paths: Array<[string, At]>; cases: Array<[string, At]>; retired: Array<[string, At]> };

/** Notes into `found` each setting expression and each retired spelling of a string `value` at `at`. */
function stringRefs(value: string, at: At, found: Found) {
  for (const { name, expression } of expressionsIn(value)) {
    found.params.push([name, at]);
    if (expression.kind === 'case') found.cases.push([name, at]);
  }
  for (const name of retiredIn(value)) found.retired.push([name, at]);
}

/**
 * Every `${{ settings.<name> }}` of a string and every `{ path }` in `value`, each where it stands, and each retired `{ param }` and
 * `${{ parameters.<name> }}`.
 */
function refsIn(value: unknown, at: At, found: Found) {
  if (typeof value === 'string') stringRefs(value, at, found);
  else if (isMap(value) && Object.keys(value).length === 1 && typeof value.param === 'string') found.retired.push([value.param, at]);
  else if (isMap(value) && Object.keys(value).length === 1 && typeof value.path === 'string') found.paths.push([value.path, at]);
  else if (Array.isArray(value)) value.forEach((item, i) => refsIn(item, [...at, i], found));
  else if (isMap(value)) for (const [key, held] of Object.entries(value)) refsIn(held, [...at, key], found);
}

/** The files `{ path }` names in the folder's documents, those inside it, each as the layout reads a path. */
const namedPaths = (folder: ReadFolder) =>
  new Set(
    [...folder.documents.values()].flatMap((doc) => {
      const found = { params: [], paths: [] as Array<[string, At]>, cases: [], retired: [] };
      refsIn(doc, [], found);
      return found.paths.map(([path]) => path).filter((path) => !pathRefusal(path));
    }),
  );

/** Why a `{ path }` is no file of a folder: absolute, or leaving it by `..`. */
const pathRefusal = (path: string) =>
  path.startsWith('/') || path.split('/').includes('..') || path === ''
    ? `${path} is not a file of the template: a path is relative to its root, never absolute, never through ..`
    : undefined;

/** The refusal of a `case` or block at `where` over the setting `name`, which is declared with a type other than boolean. */
const notBoolean = (name: string, where: string, declaredIn: string) =>
  `${where}: case(settings.${name}, ...) reads ${name}, which ${declaredIn} does not declare as a boolean: declare it type: boolean, or write \${{ settings.${name} }}.`;

/** The refusal of the retired spelling of a setting `name` at `where`. */
const retiredSpelling = (name: string, where: string) =>
  `${where}: the spelling of a setting as a parameter is retired: write \${{ settings.${name} }} in the text, and declare ${name} under settings.`;

/** What each document's `{ param }` and `{ path }` name that the folder lacks: a setting the manifest does not declare, or a file. */
function refRefusals(folder: ReadFolder, held: Held) {
  return [...folder.documents].flatMap(([file, doc]) => {
    const found = {
      params: [] as Array<[string, At]>,
      paths: [] as Array<[string, At]>,
      cases: [] as Array<[string, At]>,
      retired: [] as Array<[string, At]>,
    };
    refsIn(doc, [], found);
    const retired = found.retired.map(([name, at]) => ({ file, at, message: retiredSpelling(name, spelled(at)) }));
    const params = found.params
      .filter(([name]) => !held.settings.has(name))
      .map(([name, at]) => ({
        file,
        at,
        message: `${spelled(at)} names the setting ${name}, which nemia.yaml does not declare: declare it under spec.settings.`,
      }));
    const cases = found.cases
      .filter(([name]) => held.settings.has(name) && held.settings.get(name) !== 'boolean')
      .map(([name, at]) => ({ file, at, message: notBoolean(name, spelled(at), 'nemia.yaml') }));
    const paths = found.paths.flatMap(([path, at]) => {
      const why =
        pathRefusal(path) ??
        (folder.files.includes(path) ? undefined : `${path} is not in the template: carry the file, or name one there is.`);
      return why === undefined ? [] : [{ file, at, message: `${spelled(at)}: ${why}` }];
    });
    return [...retired, ...params, ...cases, ...paths];
  });
}

/** The file a `Text` value names (`{ path }`), else `file`, the one the render reads in its place. */
const textFile = (value: unknown, file: string) =>
  value === undefined ? file : isMap(value) && typeof value.path === 'string' ? value.path : undefined;

/**
 * The files of `folder` that read settings, each with the declarations of its reader: each workflow's page and step files (frontmatter
 * and body, read when the workflow loads, against its page's `settings:`), each agent's instruction, `NEMIA.md` and `RULES.md` (read when
 * the template is rendered, against the manifest's `spec.settings`), or the file each names in its place. A carried file (a script, a
 * skill's files, a schema) is none.
 */
function readingTexts(folder: ReadFolder, held: Held) {
  const present = (file: string | undefined) => file !== undefined && folder.files.includes(file);
  const workflows = [...held.workflows].flatMap(([name, workflow]) =>
    [workflow.file, ...workflow.steps.map((step) => step.file)]
      .filter(present)
      .map((file) => ({ file, settings: workflow.settings, in: `workflows/${name}/WORKFLOW.md's settings:` })),
  );
  const own = [
    ...[...held.agents].map(([name, spec]) => textFile(spec.instructions, `agents/${name}/instructions.md`)),
    textFile(held.manifest.instruction, 'NEMIA.md'),
    textFile(held.manifest.rules, 'RULES.md'),
  ]
    .filter((file): file is string => present(file))
    .map((file) => ({ file, settings: held.settings, in: "nemia.yaml's spec.settings" }));
  return [...workflows, ...own.filter((text) => !workflows.some((w) => w.file === text.file))];
}

/** The type a declaration of a setting holds, whether a page's or the manifest's. */
const typeOf = (declared: unknown) => (isMap(declared) ? declared.type : declared);

/**
 * Each `${{ settings.<name> }}` of the texts that read settings that names no setting its reader declares, each `case` or block over one
 * that is no boolean, each block that is not whole lines, and each retired `${{ parameters.<name> }}`, at its line.
 */
function textRefusals(folder: ReadFolder, held: Held, text: (file: string) => string) {
  return readingTexts(folder, held).flatMap((reader) => {
    const { file } = reader;
    const words = text(file);
    const at = (index: number) => {
      const before = words.slice(0, index).split('\n');
      return { file, at: [], line: before.length, col: (before.at(-1)?.length ?? 0) + 1 };
    };
    let found: ReturnType<typeof expressionsIn>;
    try {
      found = expressionsIn(words);
    } catch (err) {
      if (!(err instanceof SettingError)) throw err;
      return [{ file, at: [], message: err.message }];
    }
    const retired = [...words.matchAll(/\$\{\{\s*(?:case\(\s*)?parameters\.([A-Za-z_][A-Za-z0-9_]*)/g)].map((match) => ({
      ...at(match.index),
      message: retiredSpelling(match[1] ?? '', 'a text'),
    }));
    const reads = found.flatMap(({ name, index, expression }) => {
      const declared = reader.settings.has(name);
      if (declared && (expression.kind === 'plain' || typeOf(reader.settings.get(name)) === 'boolean')) return [];
      return [
        {
          ...at(index),
          message: declared
            ? notBoolean(name, 'a text', reader.in)
            : `\${{ settings.${name} }} names the setting ${name}, which ${reader.in} does not declare: declare it there (its type, its description and a default), or remove the expression.`,
        },
      ];
    });
    return [...retired, ...reads];
  });
}

/** Each page whose `settings:` does not read, and each setting two declarations hold with another type, default or group. */
function declarationRefusals(held: Held) {
  const manifest = isMap(held.manifest.settings) ? held.manifest.settings : {};
  const seen = new Map<string, { type: unknown; default?: unknown; group?: unknown; where: string }>();
  for (const [name, declared] of Object.entries(manifest))
    if (isMap(declared)) seen.set(name, { type: declared.type, default: declared.default, group: declared.group, where: 'nemia.yaml' });
  const refusals: Refusal[] = [];
  for (const [name, workflow] of held.workflows) {
    if (workflow.settingsError !== undefined) refusals.push({ file: workflow.file, at: ['settings'], message: workflow.settingsError });
    for (const [key, declared] of workflow.settings) {
      const before = seen.get(key);
      if (before === undefined) seen.set(key, { ...declared, where: workflow.file });
      else if (before.type !== declared.type || before.default !== declared.default)
        refusals.push({
          file: workflow.file,
          at: ['settings', key],
          message: `${key} is declared here with type ${String(declared.type)} and default ${JSON.stringify(declared.default)}, and in ${before.where} with type ${String(before.type)} and default ${JSON.stringify(before.default)}: a factory holds one value for a name, so declare it alike in every place (workflows/${name}).`,
        });
      else if (before.group !== declared.group)
        refusals.push({
          file: workflow.file,
          at: ['settings', key],
          message: `${key} is declared here with group ${JSON.stringify(declared.group ?? null)}, and in ${before.where} with group ${JSON.stringify(before.group ?? null)}: name the same group in every place that declares it, or none in all (workflows/${name}).`,
        });
    }
  }
  return refusals;
}

/** The harness blocks of `holder`, an agent's spec: each key a harness's name, whose value is a map. */
const blocksIn = (holder: Record<string, unknown>) =>
  Object.keys(HARNESS_KNOBS).flatMap((name) => {
    const block = holder[name];
    return isMap(block) ? [block] : [];
  });

/** The files the `{ path }` items of every harness block's fence lists name, an agent's, each once. */
function sharedFiles(held: Held) {
  const named = [...held.agents.values()]
    .flatMap(blocksIn)
    .flatMap((block) =>
      Object.values(isMap(block.fence) ? block.fence : {}).flatMap((list) =>
        Array.isArray(list) ? list.flatMap((item) => (isPathItem(item) ? [item.path] : [])) : [],
      ),
    );
  return [...new Set(named)];
}

/**
 * Each file a fence list's `{ path }` names that is not a YAML list of strings, refused at the file: the render writes its lines into
 * every list that names it (`withSharedLines`). A file the folder lacks, or a path that leaves it, is `refRefusals`'.
 */
const sharedFileRefusals = (folder: ReadFolder, held: Held, lines: (file: string) => readonly string[] | undefined) =>
  sharedFiles(held)
    .filter((file) => folder.files.includes(file) && lines(file) === undefined)
    .map((file) => ({
      file,
      at: [],
      message: `${file} is named by a fence list's {path:}, and its lines are a YAML list of strings, one rule each, with a comment saying why: write it so.`,
    }));

/**
 * Every problem of the template `folder`, by file in order: the layout's and each document's (`layout.ts`), a hire, skill, sibling step,
 * setting or file named that the folder lacks, a `whenOrigin` that is no bare host on a boolean or is asked (`ask`), a blank `group`, a
 * step's words, each harness's block against the runtime's knobs for it, and an undeclared setting's expression in a text that reads
 * settings, at its line.
 * `packageSkills`: Nemia's place and builtin skills, each a skill the folder need not carry; `text`, the words of one of its files, by its
 * path; `lines`, the lines of a file of shared lines, or undefined where it is no YAML list of strings; `placeNeeds`, the names of the
 * needs the builtin places declare, which a workflow's need may fill. None for a template that passes.
 * @param folder The template's folder as read: its files and documents.
 * @param packageSkills Nemia's place and builtin skills, each a skill the folder need not carry.
 * @param text The words of one of the folder's files, by its path.
 * @param lines The lines of a file of shared lines, by its path, or undefined where it is no YAML list of strings.
 * @param needsOf The store's reader of the needs a workflow page declares in its frontmatter.
 * @param placeNeeds The names of the needs the builtin places declare, which a workflow's need may fill.
 * @param lists The models each harness lists, as the store recorded them, which each agent's model is judged against; undefined for none.
 */
export function checkTemplate(
  folder: ReadFolder,
  packageSkills: readonly string[],
  text: (file: string) => string,
  lines: (file: string) => readonly string[] | undefined,
  needsOf: NeedsOf,
  placeNeeds: readonly string[] = [],
  lists?: ModelLists,
) {
  const held = heldOf(folder, packageSkills, text, needsOf);
  const documents = [...folder.documents].flatMap(([file, doc]) =>
    documentFile(file, folder.name) ? documentRefusals(file, doc, folder.name) : [],
  );
  const all = [
    ...layoutRefusals(folder, namedPaths(folder)),
    ...documents,
    ...hireRefusals(held),
    ...triggerRefusals(held),
    ...labelValuesRefusals(held),
    ...requiredLabelsRefusals(held),
    ...programRefusals(held),
    ...accessRefusals(folder),
    ...firstWorkflowRefusals(held),
    ...originRefusals(held),
    ...startingOriginRefusals(held.manifest),
    ...removedRefusals(held.manifest, Object.keys(declaredSettings(folder, text))),
    ...removedOutputRefusals(held.manifest, (file) => (folder.files.includes(file) ? text(file) : undefined)),
    ...groupRefusals(held),
    ...agentRefusals(held),
    ...modelRefusals(held, lists),
    ...stepRefusals(folder, held),
    ...needRefusals(held, placeNeeds),
    ...workflowPageRefusals(held, text, folder.files, needsOf),
    ...declarationRefusals(held),
    ...refRefusals(folder, held),
    ...sharedFileRefusals(folder, held, lines),
    ...textRefusals(folder, held, text),
  ];
  return all.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)) satisfies Refusal[] as Refusal[];
}
