import type { StepField, StepOfField } from '../contracts/step-field.contract.ts';

/**
 * The field of a cause about a workflow's step, as Kubernetes' field paths write a key: `steps[<name>]`, and `.<key>` after it where the
 * cause is about one key of the step's file.
 * @param step The step's name.
 * @param key The key of the step's file the cause is about, or undefined where it is about the step as a whole.
 */
export const stepField: StepField = (step, key) => (key === undefined ? 'steps[' + step + ']' : 'steps[' + step + '].' + key);

/**
 * The step a cause's field names: what `stepField` wrote, read back. A field of any other form (`payload.spec.nodes`) names none.
 * @param field A cause's `field`.
 */
export const stepOfField: StepOfField = (field) => {
  const open = 'steps[';
  if (!field.startsWith(open)) return undefined;
  const rest = field.slice(open.length);
  const close = rest.indexOf(']');
  if (close < 0 || (close !== rest.length - 1 && rest.charAt(close + 1) !== '.')) return undefined;
  return rest.slice(0, close);
};
