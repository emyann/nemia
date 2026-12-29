/** An example's view, filled the way Nemia fills it before it serves one: a closeout's, or a gate's. */
import { writtenGateViewOf, writtenViewOf } from 'ui/facts/writtenView';
import type { Example } from './examples.ts';

/**
 * The view an example draws.
 * @param example The example.
 */
export const filledOf = (example: Example) => {
  const { gate, view, schema, output, made } = example;
  return gate ? writtenGateViewOf(view, schema, output, made ?? {}) : writtenViewOf(view, schema, output);
};
