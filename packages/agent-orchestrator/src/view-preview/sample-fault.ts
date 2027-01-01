/** What the check of a preview's sample is handed and what it answers, as the preview, the check and its worker read it. Pure. */

/** A field of an output: its name, the schema it declares and the value the sample gives it. */
export type FieldGiven = { readonly name: string; readonly schema: Record<string, unknown>; readonly value: unknown };

/**
 * One thing wrong: with the schema of a field, which ajv cannot compile, or with the value the sample gives it (`at`, a JSON Pointer under
 * the field, empty for the field itself), and ajv's words for it.
 */
export type SampleFault = {
  readonly of: 'schema' | 'output';
  readonly field: string;
  readonly at: string;
  readonly said: string;
};

/** What stopped a check before its answer: its time, its memory, or a schema nested too deep to read. */
export type SampleStopped = 'time' | 'memory' | 'depth';
