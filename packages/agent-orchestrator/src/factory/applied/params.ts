/**
 * A template's parameters given values: each `--set <key>=<value>` read against the manifest's `parameters`, typed as declared, a default
 * filling a value not given (`resolveParams`); each `{param: <name>}` of a document replaced by its value, and each
 * `${{ parameters.<name> }}` inside one of its strings written with it (`substitute`); and each expression of a text written the same
 * way (`interpolated`). A shell's `$VAR` and `${VAR}` are no expression, and stay as they are. Pure.
 */
import type { ExpressionWritten } from '../../../contracts/expression-written.contract.ts';
import { isMap, isParam, writeExpressions, type Parameter } from '../../template/index.ts';

/** A parameter's value: a string, a number or a boolean, as its declaration types it. */
type ParamValue = string | number | boolean;

/** Every declared parameter, by name, with its value. */
export type Params = Readonly<Record<string, ParamValue>>;

/** The value `given` as the parameter `name` of `type` takes it, or why it does not read as one. */
function typed(name: string, type: Parameter['type'], given: string) {
  if (type === 'number') {
    const n = Number(given);
    if (given.trim() === '' || !Number.isFinite(n))
      return [`--set ${name}=${given}: ${name} is a number, and ${given || 'nothing'} is none. Give a number: --set ${name}=<number>.`];
    return n;
  }
  if (type === 'boolean') {
    if (given === 'true' || given === 'false') return given === 'true';
    return [
      `--set ${name}=${given}: ${name} is a boolean, true or false, and ${given || 'nothing'} is neither. Give --set ${name}=true or --set ${name}=false.`,
    ];
  }
  return given;
}

/** The declared parameters' names, as a refusal lists them. */
const declaredWords = (declared: Readonly<Record<string, Parameter>>) => {
  const names = Object.keys(declared).sort();
  return names.length ? `it declares: ${names.join(', ')}` : 'it declares none';
};

/** The value each `--set <key>=<value>` of `sets` gives a key `declared` holds, the last winning; a `--set` refused into `refusals`. */
function givenOf(declared: Readonly<Record<string, Parameter>>, sets: readonly string[], refusals: string[]) {
  const given = new Map<string, string>();
  for (const set of sets) {
    const at = set.indexOf('=');
    const key = set.slice(0, at);
    if (at <= 0)
      refusals.push(`--set ${set}: a parameter is given as <key>=<value>, and this has no key before an =. Write --set <key>=<value>.`);
    else if (!Object.hasOwn(declared, key))
      refusals.push(`--set ${set}: the template declares no parameter ${key}; ${declaredWords(declared)}.`);
    else given.set(key, set.slice(at + 1));
  }
  return given;
}

/**
 * The value of every parameter `declared`, from `sets` (each `<key>=<value>`, the last of a key winning) or its default. Refused, each by
 * name, every one at once: a `--set` with no `=`, a key not declared, a number or a boolean that does not read as one, and a parameter
 * with no default that no `--set` gives.
 * @param declared The parameters the template declares, by name.
 * @param sets The `--set` words given, each `<key>=<value>`.
 */
export function resolveParams(declared: Readonly<Record<string, Parameter>>, sets: readonly string[]) {
  const refusals: string[] = [];
  const given = givenOf(declared, sets, refusals);
  const params: Record<string, ParamValue> = {};
  for (const [name, parameter] of Object.entries(declared).sort(([a], [b]) => a.localeCompare(b))) {
    const written = given.get(name);
    if (written === undefined) {
      if (parameter.default === undefined)
        refusals.push(`${name} has no default, and no --set gives it (${parameter.description}): add --set ${name}=<${parameter.type}>.`);
      else params[name] = parameter.default;
      continue;
    }
    const value = typed(name, parameter.type, written);
    if (Array.isArray(value)) refusals.push(...value);
    else params[name] = value;
  }
  return { params, refusals };
}

/**
 * A factory's `held` parameters as `--set` words a template that `declared` its parameters takes, followed by `sets`, so a `--set` of
 * the same key wins (`givenOf`); and the held keys it does not declare, sorted, which the words leave out. A key of `sets` is not
 * filtered: one the template does not declare is refused by `resolveParams`, never dropped.
 * @param declared The parameters the template declares, by name.
 * @param held The factory's own parameters, by name.
 * @param sets The `--set` words given, each `<key>=<value>`, which follow the held ones.
 */
export function overlaid(declared: Readonly<Record<string, Parameter>>, held: Params, sets: readonly string[]) {
  const kept = Object.entries(held).filter(([key]) => Object.hasOwn(declared, key));
  const dropped = Object.keys(held)
    .filter((key) => !Object.hasOwn(declared, key))
    .sort();
  return { sets: [...kept.map(([key, value]) => `${key}=${String(value)}`), ...sets], dropped };
}

/**
 * What one expression is written as given its parameter's value (`undefined` where the template does not declare it): a plain one as the
 * value, a `case` as its first text where the boolean is true and its second where it is false. Refused: an undeclared parameter, and a
 * `case` over one that is no boolean.
 * @param expression The expression the parser found.
 * @param value The parameter's value, or `undefined` where there is none.
 * @public
 */
export const expressionWritten: ExpressionWritten = (expression, value) => {
  if (value === undefined) return { kind: 'refused', reason: 'undeclared' };
  if (expression.kind === 'plain') {
    if (typeof value === 'string') return { kind: 'written', text: value };
    return { kind: 'written', text: typeof value === 'boolean' ? (value ? 'true' : 'false') : `${value}` };
  }
  if (typeof value !== 'boolean') return { kind: 'refused', reason: 'not-boolean' };
  return { kind: 'written', text: value ? expression.then : expression.otherwise };
};

/**
 * `text` with each expression in it written with the value `params` gives (`expressionWritten`). Refused: a name `params` lacks, and a
 * `case` over a parameter that is no boolean.
 * @param text The text to write.
 * @param params The parameters' values, by name.
 */
export function interpolated(text: string, params: Params) {
  return writeExpressions(text, (expression) => {
    const { name } = expression;
    const written = expressionWritten(expression, Object.hasOwn(params, name) ? params[name] : undefined);
    if (written.kind === 'written') return written.text;
    if (written.reason === 'undeclared')
      throw new Error(
        `\${{ parameters.${name} }} names a parameter the template does not declare: declare ${name} in nemia.yaml's parameters, or remove the expression.`,
      );
    throw new Error(
      `\${{ case(parameters.${name}, ...) }} reads ${name}, which is no boolean: declare ${name} as a boolean in nemia.yaml's parameters, or write \${{ parameters.${name} }}.`,
    );
  });
}

/**
 * `value` with each `{param: <name>}` in it, at any depth, replaced by the value `params` gives, and each `${{ parameters.<name> }}`
 * inside a string written with it (`interpolated`). Refused: a name `params` lacks.
 * @param value The value read from a template's file: a string, a list, a map or a scalar.
 * @param params The parameters' values, by name.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function substitute(value: unknown, params: Params): unknown {
  if (typeof value === 'string') return interpolated(value, params);
  if (isParam(value)) {
    if (!Object.hasOwn(params, value.param))
      throw new Error(`{param: ${value.param}} names a parameter the template does not declare: declare it in nemia.yaml's parameters.`);
    return params[value.param];
  }
  if (Array.isArray(value)) return value.map((v) => substitute(v, params));
  if (isMap(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitute(v, params)]));
  return value;
}
