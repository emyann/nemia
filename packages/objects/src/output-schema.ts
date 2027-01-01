/**
 * The one output schema of a step an agent fills: the fields the agent's own schema declares, then those the step's adds. The board merges
 * a proposed step's by it, to draw its views. The orchestrator's loader, whose pure files load no value of this package, merges its own
 * (`mergedOutput`), and its `src/keys/merged-output.test.ts` holds the two equal. Pure.
 */

/** An output schema as its file holds it, as far as the merge reads it: an object's fields, and those it requires. */
type OutputSchema = { readonly properties: Readonly<Record<string, unknown>>; readonly required?: readonly string[] | undefined };

/**
 * The schemas of a step's agent and of the step itself as one: the agent's fields first, then the step's, each required where its own
 * schema requires it, and no other field taken. Undefined where neither declares one. A field both declare is the loader's to refuse; here
 * the step's stands.
 * @param agent The schema the agent's `output:` names; undefined where it declares none.
 * @param own The schema the step's own `output:` names; undefined where it declares none.
 */
export const outputSchemaMerged = <Agent extends OutputSchema, Own extends OutputSchema>(
  agent: Agent | undefined,
  own: Own | undefined,
) => {
  if (agent === undefined && own === undefined) return undefined;
  return {
    ...agent,
    ...own,
    type: 'object' as const,
    properties: { ...agent?.properties, ...own?.properties } as Agent['properties'] & Own['properties'],
    required: [...(agent?.required ?? []), ...(own?.required ?? [])],
    additionalProperties: false as const,
  };
};
