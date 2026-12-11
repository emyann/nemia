/**
 * A workflow's parameters and a factory's values for them, judged (agent-orchestrator, src/folder/parameters.ts): why a workflow's own
 * declaration is refused (`parametersDeclaredRefusal`), why a factory's values for one workflow are refused (`parameterValuesRefusal`),
 * and the value each declared parameter takes (`parameterValues`): the factory's where it sets one, else the workflow's default. A
 * workflow declares them in its page's frontmatter (`parameters:`), each a type, a description and a default; a factory sets them in its
 * spec (`workflowParameters`), by the workflow's name then the parameter's. A value is written into the workflow's step files at load, in
 * place of each `${{ workflow.parameters.<name> }}`, so a string value may hold no character that would end a quoted YAML or shell string
 * there. The words of each refusal are nobody's law, only that they are a sentence.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { TemplateParameterType } from 'objects';

/** A parameter's value: a string, a number or a boolean, as a template's parameter takes. */
export type ParameterValue = string | number | boolean;

/**
 * A parameter a workflow declares in its page's frontmatter: its type, what it is for, and the value it takes where its factory sets
 * none.
 */
export type WorkflowParameter = {
  readonly type: TemplateParameterType;
  readonly description: string;
  readonly default: ParameterValue;
};

/** The parameters a workflow declares, by name. */
export type ParametersDeclared = Readonly<Record<string, WorkflowParameter>>;

/** The values a factory sets for one workflow's parameters, by name. */
export type ParametersSet = Readonly<Record<string, ParameterValue>>;

/** The characters a string value may not hold: each would end a quoted string of a step's YAML or of a check's shell line. */
const UNSAFE = ['"', "'", '`', '\\', '$', '\n', '\r'];

/** Whether `value` is a string holding a character `UNSAFE` names. */
const unsafe = (value: ParameterValue | undefined) => typeof value === 'string' && UNSAFE.some((c) => value.includes(c));

/** Whether `value` is there and of the parameter type `type`, as JavaScript's `typeof` names it. */
const typed = (value: ParameterValue | undefined, type: TemplateParameterType | undefined) =>
  value !== undefined && typeof value === type;

/** Whether the default `declared` gives the parameter `name` is of its own type and safe. */
const soundDefault = (declared: ParametersDeclared, name: string) =>
  typed(declared[name]?.default, declared[name]?.type) && !unsafe(declared[name]?.default);

/** Whether the value `set` gives the parameter `name` is for one `declared` declares, of its type, and safe. */
const soundValue = (declared: ParametersDeclared, set: ParametersSet, name: string) =>
  Object.hasOwn(declared, name) && typed(set[name], declared[name]?.type) && !unsafe(set[name]);

const parametersDeclaredRefusalSpec = spec<(declared: ParametersDeclared) => string | null>({
  ensures: {
    defaultOfItsType: {
      description: 'A declaration whose default is not of its own type is refused',
      condition: ({ input: [declared], output }) =>
        Object.keys(declared).every((name) => typed(declared[name]?.default, declared[name]?.type)) || output !== null,
    },
    safeDefault: {
      description: 'A declaration whose default is a string holding a quote, a backslash, a dollar or a line break is refused',
      condition: ({ input: [declared], output }) =>
        Object.keys(declared).every((name) => !unsafe(declared[name]?.default)) || output !== null,
    },
    takesWhatItCan: {
      description: 'A declaration whose every default is of its type and safe is never refused',
      condition: ({ input: [declared], output }) =>
        !Object.keys(declared).every((name) => soundDefault(declared, name)) || output === null,
    },
  },
});
/**
 * Why a workflow's declared parameters cannot be loaded, or null where they can: a default not of its parameter's type, or a string
 * default holding an unsafe character.
 */
export type ParametersDeclaredRefusal = Implementation<typeof parametersDeclaredRefusalSpec>;

const parameterValuesRefusalSpec = spec<
  (factory: string, workflow: string, declared: ParametersDeclared, set: ParametersSet) => string | null
>({
  ensures: {
    onlyDeclared: {
      description: 'A value for a parameter the workflow does not declare is refused',
      condition: ({ input: [, , declared, set], output }) =>
        Object.keys(set).every((name) => Object.hasOwn(declared, name)) || output !== null,
    },
    ofItsType: {
      description: "A value not of its parameter's declared type is refused",
      condition: ({ input: [, , declared, set], output }) =>
        Object.keys(set).every((name) => !Object.hasOwn(declared, name) || typed(set[name], declared[name]?.type)) ||
        output !== null,
    },
    safe: {
      description: 'A string value holding a quote, a backslash, a dollar or a line break is refused',
      condition: ({ input: [, , , set], output }) => Object.keys(set).every((name) => !unsafe(set[name])) || output !== null,
    },
    takesWhatItCan: {
      description: 'Values each for a declared parameter, of its type and safe, are never refused',
      condition: ({ input: [, , declared, set], output }) =>
        !Object.keys(set).every((name) => soundValue(declared, set, name)) || output === null,
    },
  },
});
/**
 * Why the factory `factory` cannot set `set` for the workflow `workflow`, which declares `declared`, or null where it can: a value for a
 * parameter it does not declare, a value of another type, or a string holding an unsafe character; each refusal naming the
 * parameters the workflow declares and `nemia edit factories/<factory>`.
 */
export type ParameterValuesRefusal = Implementation<typeof parameterValuesRefusalSpec>;

const parameterValuesSpec = spec<(declared: ParametersDeclared, set: ParametersSet) => Record<string, ParameterValue>>({
  requires: ({ input: [declared, set] }) => Object.keys(set).every((name) => Object.hasOwn(declared, name)),
  ensures: {
    eachDeclared: {
      description: 'Every parameter the workflow declares takes a value',
      condition: ({ input: [declared], output }) => Object.keys(declared).every((name) => Object.hasOwn(output, name)),
    },
    noneUndeclared: {
      description: 'No parameter the workflow does not declare takes a value',
      condition: ({ input: [declared], output }) => Object.keys(output).every((name) => Object.hasOwn(declared, name)),
    },
    factoryWins: {
      description: "A parameter the factory sets takes the factory's value",
      condition: ({ input: [, set], output }) => Object.keys(set).every((name) => output[name] === set[name]),
    },
    defaultOtherwise: {
      description: "A parameter the factory sets none for takes the workflow's default",
      condition: ({ input: [declared, set], output }) =>
        Object.keys(declared).every((name) => Object.hasOwn(set, name) || output[name] === declared[name]?.default),
    },
  },
});
/** The value each parameter of `declared` takes: the factory's from `set` where it sets one, else its default. */
export type ParameterValues = Implementation<typeof parameterValuesSpec>;
