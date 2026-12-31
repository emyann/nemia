/**
 * A step's `env:` as its file gives it (`withVariables`) and as a draft writes it (`envDrafted`): the variables its session or its command
 * is given, each refused by the one judge of them (`src/variables/variable.ts`). Pure.
 */
import type { EnvNamed } from '../secret/reference.ts';
import type { StepSpec } from '../step/step.ts';
import { envRead, envWritten, variablesBeside } from '../variables/variable.ts';

/**
 * Step `step` with the variables its own `env:` line gives it (`envRead`), read once its harness and what its block and its agent's pass
 * are known, so a variable written in both places is refused.
 * @param step The step as read, over its agent.
 * @param written The text of its own `env:` line; undefined for none.
 * @param gather What collects each refusal of the file (`Gathered`).
 */
export const withVariables = (
  step: StepSpec,
  written: string | undefined,
  gather: { readonly run: <A>(read: () => A) => A | undefined },
) => {
  const env = gather.run(() => envRead(`${step.name}:`, 'env', envWritten(written), variablesBeside(step)));
  return (env === undefined ? step : { ...step, env }) satisfies StepSpec;
};

/**
 * A draft's `env:`, as the map its file writes: the map as given, which the file's own reading judges, or the one its text holds, in YAML
 * flow or as JSON. Undefined for none, and for an empty map; anything else is refused.
 * @param step The step's name.
 * @param drafted The draft's `env`, of any shape.
 */
export const envDrafted = (step: string, drafted: unknown) => {
  const read = typeof drafted === 'string' ? envWritten(drafted) : drafted;
  if (read == null || read === '') return undefined;
  if (typeof read === 'object' && !Array.isArray(read)) return Object.keys(read).length === 0 ? undefined : (read as EnvNamed);
  return envRead(`${step}:`, 'env', read, variablesBeside({ kind: 'command' }));
};
