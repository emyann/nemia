/**
 * A workflow's own parameters (`parameters:` of its page's frontmatter) and a factory's values for them (`workflowParameters`), the pure
 * decisions: why a declaration or a set of values is refused, which value each parameter takes, and a step's text with each
 * `${{ workflow.parameters.<name> }}` written as its value. `contracts/workflow-parameters.contract.ts` proves the three that decide; the
 * load (`parseFolder`) and the Factory door's put ask them.
 */
import type {
  ParameterValue,
  ParameterValues,
  ParameterValuesRefusal,
  ParametersDeclared,
  ParametersDeclaredRefusal,
} from '../../contracts/workflow-parameters.contract.ts';

/** The characters a string value may not hold: each would end a quoted string of a step's YAML or of a check's shell line. */
const UNSAFE = ['"', "'", '`', '\\', '$', '\n', '\r'];

/** Whether `value` is a string holding a character `UNSAFE` names. */
const unsafe = (value: ParameterValue | undefined) => typeof value === 'string' && UNSAFE.some((c) => value.includes(c));

/** Whether `value` is there and of the parameter type `type`, as JavaScript's `typeof` names it. */
const typed = (value: ParameterValue | undefined, type: string | undefined) => value !== undefined && typeof value === type;

const SAFE_WORDS = 'a string with no quote, backquote, backslash, dollar sign or line break';

/**
 * Why a workflow's declared parameters cannot be loaded, or null where they can: a default not of its parameter's type, or a string
 * default holding an unsafe character.
 * @param declared The parameters the workflow declares, by name.
 */
export const parametersDeclaredRefusal: ParametersDeclaredRefusal = (declared) => {
  const wrong = Object.entries(declared).find(([, parameter]) => !typed(parameter.default, parameter.type));
  if (wrong !== undefined)
    return `the parameter ${wrong[0]} declares a default that is not a ${wrong[1].type}: set \`default:\` under it in the page's \`parameters:\` to a ${wrong[1].type}.`;
  const holding = Object.entries(declared).find(([, parameter]) => unsafe(parameter.default));
  if (holding !== undefined)
    return `the parameter ${holding[0]} declares a default that would break a quoted line: set \`default:\` under it in the page's \`parameters:\` to ${SAFE_WORDS}.`;
  return null;
};

/**
 * Why the factory `factory` cannot set `set` for the workflow `workflow`, which declares `declared`, or null where it can: a value for a
 * parameter it does not declare, a value of another type, or a string holding an unsafe character.
 * @param factory The factory's name.
 * @param workflow The workflow's folder name.
 * @param declared The parameters the workflow declares, by name.
 * @param set The values the factory sets, by parameter name.
 */
export const parameterValuesRefusal: ParameterValuesRefusal = (factory, workflow, declared, set) => {
  const fix = `nemia edit factories/${factory}`;
  const names = Object.keys(declared).slice().sort();
  const declares = names.length ? `It declares: ${names.join(', ')}.` : 'It declares none.';
  const undeclared = Object.keys(set).find((name) => !Object.hasOwn(declared, name));
  if (undeclared !== undefined)
    return `${workflow} declares no parameter ${undeclared}. ${declares} Take ${undeclared} out of workflowParameters.${workflow} with ${fix}. Nothing was changed.`;
  const mistyped = Object.entries(set).find(([name, value]) => !typed(value, Object.hasOwn(declared, name) ? declared[name]?.type : undefined));
  if (mistyped !== undefined)
    return `the parameter ${mistyped[0]} of ${workflow} has another type than the value given: set workflowParameters.${workflow}.${mistyped[0]} to a value of the type the workflow declares with ${fix}. Nothing was changed.`;
  const holding = Object.entries(set).find(([, value]) => unsafe(value));
  if (holding !== undefined)
    return `the value of ${holding[0]} for ${workflow} would break a quoted line: set workflowParameters.${workflow}.${holding[0]} to ${SAFE_WORDS} with ${fix}. Nothing was changed.`;
  return null;
};

/**
 * The value each parameter of `declared` takes: the factory's from `set` where it sets one, else its default.
 * @param declared The parameters the workflow declares, by name.
 * @param set The values the factory sets, by parameter name; each for a declared parameter.
 */
export const parameterValues: ParameterValues = (declared, set) =>
  {
    const values: Record<string, ParameterValue> = {};
    for (const [name, parameter] of Object.entries(declared)) values[name] = Object.hasOwn(set, name) ? (set[name] ?? parameter.default) : parameter.default;
    return values;
  };

/** An expression naming a workflow's parameter, spaces inside optional: `${{ workflow.parameters.<name> }}`. */
const EXPRESSION = /\$\{\{\s*workflow\.parameters\.([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/**
 * A step's text with each `${{ workflow.parameters.<name> }}` written as the value of that parameter; or why it cannot be, naming the
 * file and the parameter: an expression for one the workflow declares no value for. Any other `${{ … }}` is left as it is.
 * @param file The step's file, as the refusal names it.
 * @param text The step's text.
 * @param values The value each declared parameter takes (`parameterValues`).
 */
export function parametersWritten(file: string, text: string, values: Readonly<Record<string, ParameterValue>>) {
  let missing: string | undefined;
  const written = text.replace(EXPRESSION, (whole, name: string) => {
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    if (value === undefined) {
      missing ??= name;
      return whole;
    }
    return String(value);
  });
  if (missing !== undefined)
    return {
      error: `${file} uses \${{ workflow.parameters.${missing} }}, and its workflow declares no parameter ${missing}: declare it under \`parameters:\` in the page (WORKFLOW.md), with a type, a description and a default.`,
    };
  return { text: written };
}
