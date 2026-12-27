/**
 * The counts a workflow declares over its steps' closeouts (`tally:`), read, valued and totalled: `tallyOf` reads a step's line against
 * the schema its `output:` holds, `tallyValuesIn` gives one closeout's values of one tally, and `tallyRowsOf` totals the tries' values per
 * step and tally, over a range and on each of its days, with the runs they come back in. The names are the workflow's: this
 * knows only what a step declares.
 *
 * A tally is a field of the step's closeout: an array counts its items, an integer or a number is its value, and `field.flag` counts the
 * items of an array `field` whose boolean `flag` is `true`, and `field.key=value` the items of an array `field` whose string `key` is
 * exactly `value`, and `field.key=*` the items of an array `field` counted by each distinct non-empty string `key` they have, one tally
 * per value (`field.key=<value>`). A value with nothing measured under it is null, never 0. `boundedTallies` keeps the
 * `TALLY_VALUES_KEPT` most counted values of each step and tally key, and counts and sums the values it leaves out. Pure.
 */
import { refuse, type StepOutput } from '../step/step.ts';
import { isObject } from 'effect/Predicate';

/** One tally of one try: its name as the step writes it, and the try's closeout's value of it, null where none was measured. */
export type TallyFact = { tally: string; value: number | null };

/** What the measured tries of a step give a tally: their values' sum, null with none measured, and how many were measured. */
type TallyCell = { sum: number | null; tries: number; runs: number };

/** A tally of a step, totalled over a range (`total`) and on each of its days (`days`). */
export type TallyRow = { step: string; tally: string; total: TallyCell; days: Array<TallyCell & { day: string }> };

/**
 * What a step's tally key left out past the bound: the key, how many of its values, and their sums summed, null where none was measured.
 */
export type TallyLeft = { step: string; key: string; values: number; sum: number | null };

/** How many values of one step's tally key an answer keeps, the most counted, unless the key is asked whole. */
export const TALLY_VALUES_KEPT = 10;

/** The JSON-Schema types a schema entry says, `type` being a word or a list of words; none where it says none. */
const typesOf = (entry: unknown) => {
  const type = isObject(entry) ? entry.type : undefined;
  return (Array.isArray(type) ? type : [type]).filter((t): t is string => typeof t === 'string');
};

/** The value of an entry that counts the items by each value their key has: `field.key=*`. */
const EACH_VALUE = '*';

/** An entry's parts: its field, the key of the field's items it reads, and the value it counts them by; undefined in none of the forms. */
function partsOf(entry: string) {
  const [fieldKey, value, ...more] = entry.split('=');
  if (fieldKey === undefined) return undefined;
  const [field, key, ...deeper] = fieldKey.split('.');
  if (more.length || deeper.length || !field || key === '' || (value !== undefined && key === undefined)) return undefined;
  return { field, key, value };
}

/** The properties the items of an array entry of a schema declare; none where it declares none. */
const itemPropertiesOf = (entry: unknown) => {
  const items = isObject(entry) ? entry.items : undefined;
  return isObject(items) && isObject(items.properties) ? items.properties : {};
};

/** Why `field.key=*` cannot be tallied against `output`: its items' `key` is not a string, or a string or null. */
function eachValueRefusal(entry: string, field: string, key: string, output: StepOutput) {
  const declared = itemPropertiesOf(output.schema.properties[field])[key];
  const types = typesOf(declared);
  if (
    typesOf(output.schema.properties[field]).includes('array') &&
    types.includes('string') &&
    types.every((t) => t === 'string' || t === 'null')
  )
    return undefined;
  return `\`output: ${output.file}\` declares no string \`${key}\` on the items of an array \`${field}\`, and \`${entry}\` counts the items by each value of their \`${key}\`. Declare it — \`"${key}": { "type": "string" }\` under the items' \`properties\`, or a string or null — or delete the entry`;
}

/** Why `field.key=value` cannot be tallied against `output`, in words after the step's line, or undefined where it can. */
function matchRefusal(entry: string, field: string, key: string, value: string, output: StepOutput) {
  const named = `\`output: ${output.file}\``;
  if (value === EACH_VALUE) return eachValueRefusal(entry, field, key, output);
  if (value === '') return `\`${entry}\` names no value. Name the value of \`${key}\` whose items it counts: \`${field}.${key}=<value>\``;
  const declared = itemPropertiesOf(output.schema.properties[field])[key];
  if (!typesOf(output.schema.properties[field]).includes('array') || !typesOf(declared).includes('string'))
    return `${named} declares no string \`${key}\` on the items of an array \`${field}\`, and \`${entry}\` counts the items whose \`${key}\` is \`${value}\`. Declare it — \`"${key}": { "type": "string" }\` under the items' \`properties\` — or delete the entry`;
  const allowed = isObject(declared) && Array.isArray(declared.enum) ? declared.enum : undefined;
  if (allowed === undefined || allowed.includes(value)) return undefined;
  return `${named} declares the \`${key}\` of the items of \`${field}\` as one of ${allowed.join(', ')}, and \`${value}\` is none of them. Name one of them, or delete the entry`;
}

/** Why `entry` cannot be tallied against `output`, in words after the step's line, or undefined where it can. */
function entryRefusal(entry: string, output: StepOutput) {
  const parts = partsOf(entry);
  const properties = output.schema.properties;
  const named = `\`output: ${output.file}\``;
  if (!parts)
    return `\`${entry}\` is none of a field, \`field.flag\`, \`field.key=value\` and \`field.key=*\`. Name a field of ${named}, one array field and a boolean of its items: \`issues.open\`, or one array field, a string of its items and a value: \`issues.kind=bug\`, or \`*\` for each value: \`issues.kind=*\``;
  const { field, key: flag, value } = parts;
  if (!Object.hasOwn(properties, field))
    return `${named} declares no field \`${field}\`; it declares ${Object.keys(properties).join(', ')}. Name one of them, or delete the entry`;
  if (flag !== undefined && value !== undefined) return matchRefusal(entry, field, flag, value, output);
  const types = typesOf(properties[field]);
  if (flag === undefined) {
    if (types.some((t) => t === 'array' || t === 'integer' || t === 'number')) return undefined;
    return `${named} declares \`${field}\` as ${JSON.stringify(types.length ? types : properties[field])}, and a tally counts an array's items or takes an integer's or a number's value. Name such a field, or delete the entry`;
  }
  if (types.includes('array') && typesOf(itemPropertiesOf(properties[field])[flag]).includes('boolean')) return undefined;
  return `${named} declares no boolean \`${flag}\` on the items of an array \`${field}\`, and \`${entry}\` counts the items whose \`${flag}\` is true. Declare it — \`"${flag}": { "type": "boolean" }\` under the items' \`properties\` — or delete the entry`;
}

/**
 * `tally:` as written, a list like `after:`, read against the step's `output:` schema: each entry is a field of it, `field.flag` or
 * `field.key=value` or `field.key=*`.
 * Undefined for no line. Refused, naming the step's file and the entry: a tally on a step with no `output:`, an entry the schema cannot
 * hold (`entryRefusal`), and an entry given twice. The first is at `output:`, the line it lacks, and the others at `tally:`.
 * @param step The step's name, or its file's, named in a refusal.
 * @param written The `tally:` line as written, or undefined where the step has none.
 * @param output The step's `output:` schema, or undefined where it declares none.
 */
export function tallyOf(step: string, written: string | undefined, output: StepOutput | undefined) {
  if (written === undefined) return undefined;
  const entries = written
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const named = `${step}: \`tally: ${written}\` in ${step.endsWith('.md') ? step : `${step}.md`}`;
  if (!entries.length) return entries;
  if (!output)
    refuse({
      reason: 'FieldValueRequired',
      field: 'output',
      message: `${named} counts fields of the step's closeout, and the step declares no \`output:\`, nor does its agent. Give it an \`output:\` schema that declares them, or delete the line.`,
    });
  const twice = entries.find((entry, i) => entries.indexOf(entry) !== i);
  if (twice !== undefined)
    refuse({ reason: 'FieldValueDuplicate', field: 'tally', message: `${named} names \`${twice}\` twice. Name each tally once.` });
  for (const entry of entries) {
    const why = entryRefusal(entry, output);
    if (why !== undefined) refuse({ reason: 'FieldValueInvalid', field: 'tally', message: `${named}: ${why}.` });
  }
  return entries;
}

/**
 * A closeout's value of one tally entry that is not `field.key=*`: an array's item count, a finite number, or the items counted
 * by a flag or a value.
 */
function tallyIn(tally: string, output: Record<string, unknown> | undefined) {
  const [fieldKey, match] = tally.split('=');
  if (fieldKey === undefined) return null;
  const [field, key] = fieldKey.split('.');
  if (field === undefined) return null;
  const value = output?.[field];
  if (key !== undefined) {
    const counted = (item: Record<string, unknown>) => (match === undefined ? item[key] === true : item[key] === match);
    return Array.isArray(value) ? value.filter((item) => isObject(item) && counted(item)).length : null;
  }
  if (Array.isArray(value)) return value.length;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * A closeout's values of a tally: for `field.key=*`, one fact per distinct non-empty string `key` of the items of the array `field`,
 * named `field.key=<value>` and valued by how many items have it, none where the closeout holds no array; for any other entry one fact,
 * its value an array's item count, a finite number, the items whose flag is exactly `true`, or the items whose key is exactly the value,
 * null where nothing was measured.
 * @param tally The tally's entry: a field, `field.flag`, `field.key=value` or `field.key=*`.
 * @param output The closeout's output, or undefined where it gave none.
 */
export function tallyValuesIn(tally: string, output: Record<string, unknown> | undefined) {
  const parts = partsOf(tally);
  if (parts?.value !== EACH_VALUE || parts.key === undefined) return [{ tally, value: tallyIn(tally, output) }] satisfies TallyFact[];
  const items = output?.[parts.field];
  const counts = new Map<string, number>();
  for (const item of Array.isArray(items) ? items : []) {
    const given = isObject(item) ? item[parts.key] : undefined;
    if (typeof given === 'string' && given !== '') counts.set(given, (counts.get(given) ?? 0) + 1);
  }
  return [...counts].map(([given, value]) => ({ tally: `${parts.field}.${parts.key}=${given}`, value })) satisfies TallyFact[];
}

/**
 * What a step's tries give one tally: the sum of the values measured, null with none, their count, and the distinct runs whose
 * value is above 0.
 */
const cellOf = (values: ReadonlyArray<{ run: string; value: number | null }>) => {
  const known = values.flatMap((v) => (v.value === null ? [] : [v.value]));
  return {
    sum: known.length ? known.reduce((n, v) => n + v, 0) : null,
    tries: known.length,
    runs: new Set(values.filter((v) => v.value !== null && v.value > 0).map((v) => v.run)).size,
  } satisfies TallyCell;
};

/** A try as a tally row reads it: its run, its step, its day and its tallies. */
type Tallied = { run: string; step: string; day: string; tallies: readonly TallyFact[] };

/**
 * A row per step and tally the tries declare (`TallyRow`), in the order the tries first give them: its total over the tries, and a cell
 * on each of `days`, the sum null on a day no try of it was measured.
 * @param tries The tries, each with its tallies.
 * @param days The days of the rows' cells, in order.
 */
export function tallyRowsOf(tries: readonly Tallied[], days: readonly string[]) {
  const rows = new Map<string, { step: string; tally: string; of: Array<{ run: string; day: string; value: number | null }> }>();
  for (const t of tries)
    for (const { tally, value } of t.tallies) {
      const key = JSON.stringify([t.step, tally]);
      const row = rows.get(key) ?? { step: t.step, tally, of: [] };
      row.of.push({ run: t.run, day: t.day, value });
      rows.set(key, row);
    }
  return [...rows.values()].map(({ step, tally, of }) => ({
    step,
    tally,
    total: cellOf(of),
    days: days.map((day) => ({ day, ...cellOf(of.filter((o) => o.day === day)) })),
  }));
}

/** A tally's key: its name before `=`, which the values of a `field.key=*` entry share; the whole name where it has none. */
const tallyKeyOf = (tally: string) => tally.split('=')[0] ?? tally;

/** A row's count, as the bound ranks it: its total's sum, a row nothing measured ranked below every measured one. */
const countOf = (row: TallyRow) => row.total.sum ?? Number.NEGATIVE_INFINITY;

/**
 * The rows `tallyRowsOf` gave, bounded: of each step and tally key (`tallyKeyOf`), the `TALLY_VALUES_KEPT` values with the highest sum
 * over the range, ties in the order first given, every row kept in the order given (`tallies`); and, for each step and key past the
 * bound, how many values were left out and their sums summed (`TallyLeft`), in the order the keys were first given (`talliesLeft`).
 * @param rows The rows, in the order `tallyRowsOf` gives them.
 * @param whole A tally key asked whole: every value of it kept, on every step; none where every key is bounded.
 */
export function boundedTallies(rows: readonly TallyRow[], whole?: string) {
  const byKey = new Map<string, { step: string; key: string; rows: TallyRow[] }>();
  for (const row of rows) {
    const key = tallyKeyOf(row.tally);
    const id = JSON.stringify([row.step, key]);
    const was = byKey.get(id) ?? { step: row.step, key, rows: [] };
    was.rows.push(row);
    byKey.set(id, was);
  }
  const left = new Set<TallyRow>();
  const talliesLeft: TallyLeft[] = [];
  for (const { step, key, rows: of } of byKey.values()) {
    if (key === whole || of.length <= TALLY_VALUES_KEPT) continue;
    const out = [...of].sort((a, b) => countOf(b) - countOf(a) || of.indexOf(a) - of.indexOf(b)).slice(TALLY_VALUES_KEPT);
    for (const row of out) left.add(row);
    const sums = out.flatMap((row) => (row.total.sum === null ? [] : [row.total.sum]));
    talliesLeft.push({ step, key, values: out.length, sum: sums.length ? sums.reduce((n, s) => n + s, 0) : null });
  }
  return { tallies: rows.filter((row) => !left.has(row)), talliesLeft };
}
