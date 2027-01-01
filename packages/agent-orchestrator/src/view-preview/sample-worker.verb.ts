/**
 * The program of the worker thread a sample is checked in (`sampleChecked`, sample-check.verb.ts, which runs this file by its path and
 * stops it): it compiles the schema of each field it is handed and checks the field's value, and answers once. It loads ajv and nothing of
 * ours, which is what keeps its start near a tenth of a second.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { Ajv, type ErrorObject } from 'ajv';
import type { FieldGiven, SampleFault } from './sample-check.verb.ts';

/** The most of the values a schema lists that a fault names. */
const LISTED = 10;

const ajv = new Ajv({
  strict: false,
  logger: false,
  validateFormats: false,
  allErrors: false,
  messages: true,
  code: { optimize: false },
});

/** What ajv says is wrong, in a line: its message, with the key or the values it speaks of where it names none. */
const said = ({ message, params }: ErrorObject) => {
  const named = params as { additionalProperty?: unknown; allowedValues?: unknown };
  if (typeof named.additionalProperty === 'string') return `${message}: ${JSON.stringify(named.additionalProperty)}`;
  if (Array.isArray(named.allowedValues))
    return `${message}: ${named.allowedValues
      .slice(0, LISTED)
      .map((value) => JSON.stringify(value))
      .join(', ')}`;
  return message ?? 'is not what the schema takes';
};

/** The fault of one field, none where its schema takes its value. A union's own error comes last, after its branches'. */
const faultOf = ({ name, schema, value }: FieldGiven) => {
  let valid;
  try {
    valid = ajv.compile(schema);
  } catch (err) {
    if (err instanceof RangeError) throw err;
    return [{ of: 'schema', field: name, at: '', said: (err as Error).message }] satisfies SampleFault[];
  }
  if (valid(value) === true) return [];
  const last = valid.errors?.at(-1);
  return last === undefined
    ? [{ of: 'schema', field: name, at: '', said: 'it answers later (`$async`), and a sample is checked at once' }]
    : [{ of: 'output', field: name, at: last.instancePath, said: said(last) }];
};

parentPort?.postMessage((workerData as readonly FieldGiven[]).flatMap(faultOf));
