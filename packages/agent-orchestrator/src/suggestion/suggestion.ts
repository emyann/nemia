/**
 * What a workflow suggests starts it (`suggests:` of its WORKFLOW.md's frontmatter): a time, a card its selector matches, or both, each in
 * a Trigger's own words. It starts nothing: a person accepts one by writing its Trigger, or leaves it out. Pure.
 */
import { refuse } from '../step/step.ts';
import { selectorsRefusal } from '../selector-grammar/selector-grammar.ts';

/** One start a workflow suggests, as a Trigger's `when` says it. */
export type Suggestion =
  | { readonly kind: 'time'; readonly cron: string; readonly brief: string; readonly tz?: string }
  | { readonly kind: 'cards'; readonly labelSelector: string };

/** How a suggestion is written, said in each refusal. */
const FORM = 'write `- kind: time` with its `cron:` and `brief:`, or `- kind: cards` with its `labelSelector:`';

/** Whether `value` is a text that says something. */
const said = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** The keys each kind takes. */
const KEYS = { time: ['kind', 'cron', 'brief', 'tz'], cards: ['kind', 'labelSelector'] } as const;

/** Why the suggestion `given` does not read, in words that end a sentence, or undefined where it does. */
function unreadBy(given: Readonly<Record<string, unknown>>) {
  if (given.kind !== 'time' && given.kind !== 'cards') return FORM;
  const other = Object.keys(given).find((key) => !(KEYS[given.kind as keyof typeof KEYS] as readonly string[]).includes(key));
  if (other !== undefined) return `\`${other}\` is no key of a ${given.kind} suggestion: ${FORM}`;
  if (given.kind === 'cards') return said(given.labelSelector) ? selectorsRefusal([given.labelSelector]) : FORM;
  if (!said(given.cron) || !said(given.brief) || (given.tz !== undefined && !said(given.tz))) return FORM;
  const fields = given.cron.trim().split(/\s+/).length;
  return fields === 5 || fields === 6 ? undefined : `\`cron: ${given.cron}\` has ${fields} fields, and a cron has five or six`;
}

/**
 * The starts a page's `suggests:` lists, none where it has none. One that does not read is refused, naming it, and so is a second of one
 * kind: a workflow has one schedule in a factory.
 * @param suggests The page's `suggests:` as its frontmatter reads it, or undefined.
 */
export function suggestionsOf(suggests: unknown) {
  if (suggests === undefined) return [] as Suggestion[];
  if (!Array.isArray(suggests))
    refuse({
      reason: 'FieldValueInvalid',
      field: 'page.suggests',
      message: `WORKFLOW.md's \`suggests:\` is a list of what may start the workflow: ${FORM}.`,
    });
  const kinds = new Set<unknown>();
  return suggests.map((one: unknown, i) => {
    const given = one !== null && typeof one === 'object' && !Array.isArray(one) ? (one as Record<string, unknown>) : {};
    const why = unreadBy(given) ?? (kinds.has(given.kind) ? `it is the second of kind ${String(given.kind)}: keep one` : undefined);
    if (why !== undefined)
      refuse({
        reason: 'FieldValueInvalid',
        field: `page.suggests[${i}]`,
        message: `WORKFLOW.md's \`suggests:\`, item ${i + 1}, does not read: ${why}.`,
      });
    kinds.add(given.kind);
    return given as Suggestion;
  });
}
