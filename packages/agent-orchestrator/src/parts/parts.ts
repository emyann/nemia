/**
 * The parts a step signs off with, as data: one shape any agent's `output:` schema may declare a field of (`"x-shape": "parts"`,
 * expanded by `expandShapes` in question.ts as `budgets` is), decoded strictly (`partsOf`) and refused back to its agent where it cannot
 * be started (`partsRefusals`). A workflow node's `forEach: <step>.<field>` starts one run for each part, in the list's order, each
 * `--after` the runs of the parts it needs.
 *
 * Pure. The decision a contract proves is typed by `contracts/parts.contract.ts`.
 */
import type { PartsRefusal } from '../../contracts/parts.contract.ts';
import type { Closeout } from '../closeout/index.ts';
import { fieldsOf, itemsOf, knownSchemas, sameSchema } from '../shape/shape.ts';
import type { StepSpec } from '../step/step.ts';

/** A part: a name the others find it by, a title and a brief for its run, and the names of the earlier parts it needs. */
export type Part = { name: string; title: string; brief: string; after: string[] };

/** The shape a field of parts is, as its schema; strict, as every schema handed to a harness is. */
export const PARTS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'A lowercase word (letters, digits, dashes) the other parts find this one by. Once each.' },
      title: { type: 'string', description: "One line: the part's title, which opens with its area, as a card's does." },
      brief: { type: 'string', description: 'What the part asks of its own run: the work and what it is for, as a brief a person reads.' },
      after: {
        type: 'array',
        items: { type: 'string' },
        description: 'The names of the parts this one needs done first. Each is listed before this part.',
      },
    },
    required: ['name', 'title', 'brief', 'after'],
    additionalProperties: false,
  },
};

/** `PARTS_SCHEMA`, written out once (`knownSchemas`). */
const PARTS_SCHEMAS = knownSchemas([PARTS_SCHEMA]);

/** A part's name: a lowercase word. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The keys a part has, sorted. */
const PART_KEYS = ['after', 'brief', 'name', 'title'];

/**
 * The fields a step's `output:` declares whose schema is `PARTS_SCHEMA`, in the schema's order: none for a step without `output:`.
 * @param step The step whose `output:` is read, or undefined where there is none, which declares no field.
 */
export const partFields = (step: StepSpec | undefined) =>
  Object.entries(step?.output?.schema.properties ?? {})
    .filter(([, schema]) => sameSchema(schema, PARTS_SCHEMAS))
    .map(([name]) => name);

/** One part read, or why it is not one. */
function onePart(value: unknown, at: string) {
  const p = fieldsOf(value);
  if (!p) return `${at} is not an object`;
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const keys = [...Object.keys(p)];
  keys.sort();
  if (keys.join() !== PART_KEYS.join()) return `${at} has the keys ${keys.join(', ') || 'none'}, and a part has ${PART_KEYS.join(', ')}`;
  const { name, title, brief, after } = p;
  if (typeof name !== 'string' || !NAME.test(name)) return `${at}'s \`name\` is not a lowercase word (letters, digits, dashes)`;
  if (typeof title !== 'string' || !title.trim() || title.includes('\n')) return `${at}'s \`title\` is not one line of text`;
  if (typeof brief !== 'string' || !brief.trim()) return `${at}'s \`brief\` is not text`;
  const needs = itemsOf(after);
  if (!needs) return `${at}'s \`after\` is not a list of names`;
  const names = needs.flatMap((n) => (typeof n === 'string' ? [n] : []));
  if (names.length !== needs.length) return `${at}'s \`after\` holds something that is not a name`;
  return { name, title, brief, after: names };
}

/**
 * A field's value read as parts, strictly, or why it is not: an array of parts, each with exactly the keys of `PARTS_SCHEMA`. Whether the
 * names are unique and the needs listed before are `partsRefusal`'s. Read afresh from `value`.
 * @param value The field's value as the closeout gave it, of any shape.
 */
export function partsOf(value: unknown) {
  const items = itemsOf(value);
  if (!items) return { error: 'the parts are not a list' };
  const parts: Part[] = [];
  for (const [i, item] of items.entries()) {
    const p = onePart(item, `part ${i + 1}`);
    if (typeof p === 'string') return { error: p };
    parts.push(p);
  }
  return parts;
}

/**
 * Why `parts` cannot be started, or null: two of one name, and a part that needs one not listed before it (itself, one after it, or one
 * that is none), each in words that say what to write instead.
 * @param parts Each part's name and the names of the parts it needs, in the list's order.
 * @public
 */
export const partsRefusal: PartsRefusal = (parts) => {
  const twice = parts.find((p, i) => parts.some((q, j) => j < i && q.name === p.name));
  if (twice !== undefined) return `${JSON.stringify(twice.name)} names two parts: give each part a name of its own`;
  const stray = parts.find((p, i) => p.after.some((need) => !parts.slice(0, i).some((q) => q.name === need)));
  if (stray !== undefined) {
    return `${JSON.stringify(stray.name)} needs a part that is not listed before it: list a part before the parts that need it, and name only those`;
  }
  return null;
};

/**
 * Why a list of parts is not started, or null where it is: a list that is empty, one that does not decode, or one `partsRefusal` refuses.
 * @param value The field's value as the closeout gave it.
 */
export function partsProblem(value: unknown) {
  const parts = partsOf(value);
  if (!Array.isArray(parts)) return parts.error;
  if (!parts.length) return 'the list is empty: a node that starts a run for each part has none to start';
  return partsRefusal(parts);
}

/**
 * Why the run does not take a closeout's parts fields, each a sentence that names the field, says why and what to do: a field that does
 * not decode, or whose names or needs `partsRefusal` refuses. An empty list is taken: a step may hand on none. None for a closeout not
 * there or unreadable, nor of a field it did not give.
 * @param step The step that closed out, or undefined where it is not in the workflow, which refuses nothing.
 * @param said The step's closeout, an error where it did not read, or undefined where none is there.
 */
export function partsRefusals(step: StepSpec | undefined, said: Closeout | { error: string } | undefined) {
  if (!step || !said || 'error' in said) return [];
  return partFields(step).flatMap((field) => {
    const value = said.output?.[field];
    if (value === undefined) return [];
    const parts = partsOf(value);
    const why = Array.isArray(parts) ? partsRefusal(parts) : parts.error;
    return why === null ? [] : [`\`${field}\` cannot be started as parts: ${why}. Mend the field and sign off again.`];
  });
}
