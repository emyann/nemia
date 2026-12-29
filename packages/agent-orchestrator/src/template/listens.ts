/**
 * The public events a program says it listens to (`listens:` of `programs/<name>/program.yaml`), each narrowed where wanted by a workflow,
 * a step and a run's labels, and why one is refused: for what the entry says alone (`listensRefused`), read as the template is written
 * (`programRefusals`, programs.ts) and again once its settings are rendered (`renderedPrograms`, factory/applied/render.ts), and for a
 * workflow or a step the factory has not (`listensUnheld`), read where the whole is resolved. An entry grants nothing and holds no run.
 * Pure.
 */
import { LIFECYCLE_EVENT_NAMES, STEP_EVENTS, type ProgramListen } from 'objects';
import type { ListenRefusalOf, ListenUnheldOf, StepHeld } from '../../contracts/program-listen.contract.ts';
import { labelRefusal } from '../label-spelling/label-spelling.ts';

/** One program's declaration as its document says it. */
type ListensDeclared = { readonly name: string; readonly listens: unknown };

/** Why an entry of a program is refused: where in its spec, and the words a person mends it by. */
type ListensRefused = { readonly at: readonly (string | number)[]; readonly message: string };

/**
 * Why an entry could never be heard, or null where it could. Proved by tsverify, which knip cannot see. @public
 * @param event The event it names.
 * @param narrowsByStep Whether it is narrowed by a step.
 * @param known The public events.
 * @param namingAStep The public events that name the step they are of.
 */
export const listenRefusal: ListenRefusalOf = (event, narrowsByStep, known, namingAStep) => {
  if (!known.includes(event)) return 'UnknownEvent';
  return narrowsByStep && !namingAStep.includes(event) ? 'NoStep' : null;
};

/**
 * What an entry is narrowed to that the factory has not, or null where it has it all. Proved by tsverify, which knip cannot see. @public
 * @param workflow The workflow it names, or null where it names none.
 * @param step The step it names, or null where it names none.
 * @param workflows The workflows the factory offers.
 * @param steps Their steps.
 */
export const listenUnheld: ListenUnheldOf = (workflow, step, workflows, steps) => {
  if (workflow !== null && !workflows.includes(workflow)) return 'UnknownWorkflow';
  if (step === null) return null;
  return steps.some((one) => one.name === step && (workflow === null || one.workflow === workflow)) ? null : 'UnknownStep';
};

/** The entries `listens` lists that are maps, each with its place in the list. */
const listed = (listens: unknown) =>
  (Array.isArray(listens) ? listens : []).flatMap((entry: unknown, i) =>
    typeof entry === 'object' && entry !== null ? [{ i, entry: entry as Readonly<Record<string, unknown>> }] : [],
  );

/** `value` as text, empty where it is none. */
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** Whether `value` is written by a setting, so read once rendered. */
const isSet = (value: string) => value.includes('${{');

/** The labels an entry is narrowed by, each key with its value as text. */
const labelsOf = (entry: Readonly<Record<string, unknown>>) =>
  typeof entry.labels === 'object' && entry.labels !== null
    ? Object.entries(entry.labels).map(([key, value]) => [key, text(value)] as const)
    : [];

/** What is wrong with the event an entry names, or with its step for that event: none where nothing is. */
const eventRefused = (name: string, i: number, entry: Readonly<Record<string, unknown>>) => {
  const event = text(entry.event);
  if (isSet(event)) return [];
  const step = text(entry.step);
  const refusal = listenRefusal(event, step.trim() !== '' && !isSet(step), LIFECYCLE_EVENT_NAMES, STEP_EVENTS);
  if (refusal === null) return [];
  return [
    refusal === 'UnknownEvent'
      ? {
          at: ['listens', i, 'event'],
          message: `the program ${name} listens to ${event.trim() === '' ? 'no event' : `\`${event}\`, which is no public event`}: event: is one of ${LIFECYCLE_EVENT_NAMES.join(', ')}.`,
        }
      : {
          at: ['listens', i, 'step'],
          message: `the program ${name} listens to \`${event}\` of the step \`${step}\`, an event that names no step, so it would hear nothing: remove step:, or listen to one of ${STEP_EVENTS.join(', ')}.`,
        },
  ] satisfies ListensRefused[];
};

/** What is wrong with the labels an entry is narrowed by: a key no run's label has, or a value no selector reads. */
const labelsRefusedIn = (name: string, i: number, entry: Readonly<Record<string, unknown>>) =>
  labelsOf(entry).flatMap(([key, value]) => {
    if (isSet(key) || isSet(value)) return [];
    const refused = value === '' ? `${key} has no value: write the value the run's label has` : labelRefusal(key, value);
    return refused === undefined
      ? []
      : [
          {
            at: ['listens', i, 'labels', key],
            message: `the program ${name} listens by the label \`${key}\`: ${refused}.`,
          } satisfies ListensRefused,
        ];
  });

/** The narrowings an entry may leave blank once rendered, where a setting says "every one". */
const NARROWINGS = ['workflow', 'step'] as const;

/**
 * Why each entry a program listens by is refused, at its place in the program's spec: its event is no public one, it names a step on an
 * event that names none, a label no run could carry, or a workflow or a step left blank as it is written. A value a setting writes is left
 * out, and read once rendered. Pure.
 */
export const listensRefused = ({ name, listens }: ListensDeclared) =>
  listed(listens).flatMap(({ i, entry }) => [
    ...eventRefused(name, i, entry),
    ...NARROWINGS.flatMap((key) =>
      typeof entry[key] === 'string' && entry[key].trim() === ''
        ? [
            {
              at: ['listens', i, key],
              message: `the program ${name} listens to a blank ${key}: name one, or remove ${key}: to listen to every one.`,
            } satisfies ListensRefused,
          ]
        : [],
    ),
    ...labelsRefusedIn(name, i, entry),
  ]);

/** `listens`, rendered, with each narrowing its settings render blank left out: it listens to every one. */
const withoutBlanks = (listens: unknown) =>
  listed(listens).map(({ entry }) => {
    const labels = labelsOf(entry).filter(([, value]) => value !== '');
    const { event } = entry;
    return {
      event,
      ...Object.fromEntries(NARROWINGS.flatMap((key) => (text(entry[key]).trim() === '' ? [] : [[key, text(entry[key])]]))),
      ...(labels.length === 0 ? {} : { labels: Object.fromEntries(labels) }),
    };
  });

/**
 * The entries a program's rendered document listens by, whole, and why any is refused: a narrowing a setting renders blank is left out,
 * and so is an entry refused. Pure.
 */
export const listensOf = ({ name, listens }: ListensDeclared) => {
  const entries = withoutBlanks(listens);
  const refused = listensRefused({ name, listens: entries });
  const kept = entries.flatMap(({ event, ...narrowed }) => {
    const known = LIFECYCLE_EVENT_NAMES.find((one) => one === event);
    return known === undefined ? [] : [{ event: known, ...narrowed } satisfies ProgramListen];
  });
  return { listens: kept, refused };
};

/**
 * Why each entry of the programs listens to nothing the factory has, a line each: a workflow it does not offer, or a step that workflow has
 * not, or no workflow of it has. A line names the entry by what it says and never
 * by its place, so one broken before an upgrade reads the same after it (`mergeBreaks`). Pure.
 * @param programs The programs of the factory's tree, by name, with what each listens to.
 * @param workflows The workflows the factory offers.
 * @param steps Their steps.
 */
export const listensUnheld = (
  programs: Readonly<Record<string, { readonly listens?: readonly ProgramListen[] }>>,
  workflows: readonly string[],
  steps: readonly StepHeld[],
) =>
  Object.entries(programs).flatMap(([name, { listens = [] }]) =>
    listens.flatMap(({ event, workflow = null, step = null }) => {
      const unheld = listenUnheld(workflow, step, workflows, steps);
      if (unheld === null) return [];
      const at = `programs/${name}/program.yaml: the program ${name} listens to \`${event}\` of`;
      return unheld === 'UnknownWorkflow'
        ? [`${at} the workflow \`${workflow}\`, which the factory does not have: name one of its workflows in that entry of spec.listens.`]
        : [
            `${at} the step \`${step}\`, which ${workflow === null ? 'no workflow of the factory has' : `its workflow \`${workflow}\` does not have`}: name one of its steps in that entry of spec.listens.`,
          ];
    }),
  );
