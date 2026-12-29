/**
 * What the programs of a template declare they take in a run's setup or teardown (`duties:` of `programs/<name>/program.yaml`), and why one
 * is refused: read as the template is written (`programRefusals`, programs.ts), and again once its settings are rendered
 * (`renderedPrograms`, factory/applied/render.ts), so a duty that names nothing is refused before any run reaches it. Pure.
 */
import { DUTY_PHASES, type ProgramDuty } from 'objects';
import { OWN_DUTIES } from '../duty/index.ts';

/** One program's declaration as its document says it. */
type DutiesDeclared = { readonly name: string; readonly writes: unknown; readonly duties: unknown };

/** Why a duty of a program is refused: the program, where in its spec, and the words a person mends it by. */
export type DutyRefused = { readonly name: string; readonly at: readonly (string | number)[]; readonly message: string };

/** The duties `declared` lists that are maps, each with its place in the list. */
const listed = (declared: DutiesDeclared) =>
  (Array.isArray(declared.duties) ? declared.duties : []).flatMap((duty: unknown, i) =>
    typeof duty === 'object' && duty !== null ? [{ i, duty: duty as Readonly<Record<string, unknown>> }] : [],
  );

/** `value` as text, empty where it is none. */
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** What is wrong with the condition a duty names, apart from what other duties name: null where nothing is. */
const conditionRefused = (name: string, condition: string, writes: unknown) => {
  const written: unknown[] = Array.isArray(writes) ? writes : [];
  if (condition.trim() === '' || !written.includes(condition))
    return `the program ${name} takes a duty answered by ${condition.trim() === '' ? 'no condition' : `\`${condition}\``}, and it writes ${written.map(String).join(', ') || 'none'}: name one of its writes:, or add it there.`;
  if (OWN_DUTIES.some((own) => own === condition))
    return `the program ${name} takes a duty named \`${condition}\`, a name Nemia's own duties have (${OWN_DUTIES.join(', ')}): give the condition another name, in writes: and here.`;
  return null;
};

/** What is wrong with when a duty is asked: null where nothing is. */
const phaseRefused = (name: string, duty: Readonly<Record<string, unknown>>) => {
  const phase = text(duty.phase);
  if (!DUTY_PHASES.some((p) => p === phase))
    return {
      key: 'phase',
      message: `the program ${name} takes a duty in ${phase || 'no phase'}: phase: is one of ${DUTY_PHASES.join(', ')}.`,
    };
  if (phase === 'teardown' && duty.optional === true)
    return {
      key: 'optional',
      message: `the program ${name} says its teardown duty is optional: a run waits for one a set time and then goes on, so optional: is a setup duty's alone. Remove it.`,
    };
  return null;
};

/** The refusal of a duty whose condition another duty of the factory already has: null where none has. */
const takenRefused = (name: string, condition: string, holder: string | undefined) =>
  holder === undefined
    ? null
    : `the program ${name} takes the duty \`${condition}\`, which ${holder} already takes: one condition answers one duty of a factory, so give this one a name of its own.`;

/** Whether `value` is written by a setting, so read once rendered. */
const isSet = (value: string) => value.includes('${{');

/**
 * Why each duty the programs declare is refused: its condition is blank or none the program writes, it is a name of Nemia's own duties, its
 * phase is none, it is optional in teardown, or another duty of the factory has its name. A value a setting writes is left out, and read
 * once rendered. Pure.
 * @param programs Every program of the template or factory, its add-ons' among them, as its document says it.
 */
export function dutiesRefused(programs: readonly DutiesDeclared[]) {
  const holders = new Map<string, string>();
  return programs.flatMap((declared) =>
    listed(declared).flatMap(({ i, duty }) => {
      const { name, writes } = declared;
      const condition = text(duty.condition);
      const phase = isSet(text(duty.phase)) ? null : phaseRefused(name, duty);
      const refused: DutyRefused[] = phase === null ? [] : [{ name, at: ['duties', i, phase.key], message: phase.message }];
      if (isSet(condition)) return refused;
      const message = conditionRefused(name, condition, writes) ?? takenRefused(name, condition, holders.get(condition));
      if (!holders.has(condition)) holders.set(condition, name);
      return message === null ? refused : [...refused, { name, at: ['duties', i, 'condition'], message }];
    }),
  );
}

/**
 * The duties a program's rendered document declares, whole: each with whether a run starts without it. What `dutiesRefused` refuses is
 * left out. Pure.
 * @param declared The program's document, its settings rendered.
 */
export const dutiesOf = (declared: DutiesDeclared) =>
  listed(declared).flatMap(({ duty }) => {
    const phase = DUTY_PHASES.find((p) => p === duty.phase);
    return phase === undefined ? [] : [{ condition: text(duty.condition), phase, optional: duty.optional === true } satisfies ProgramDuty];
  });
