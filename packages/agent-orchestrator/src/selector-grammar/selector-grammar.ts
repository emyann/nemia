/**
 * The grammar a selector is spelled in: the keys it may name, the refusal of every malformed form, and the parse of already-checked text.
 * What a selector selects of a line of the feed or of a map of labels is `src/watch/selector.ts`. Apart from it so that what only checks a
 * selector's spelling, as a workflow's page does, loads nothing of the feed. Pure.
 */
import { LABEL_KEYS, labelKeySpellingRefusal, RESERVED_KEYS } from '../label-spelling/label-spelling.ts';

/** Every key a selector may name: the labels and the reserved keys, in that order. */
export const SELECTABLE_KEYS: readonly string[] = [...LABEL_KEYS, ...RESERVED_KEYS];

/** The command line a selector's refusals end on, so a person reads what the grammar takes from any one of them. */
export const SELECTOR_FORM =
  '-l <key>=<value>, -l <key>!=<value>, -l "<key> in (<a>,<b>)", -l "<key> notin (<a>,<b>)" or -l <key> for a line that carries it; ' +
  `commas between clauses, which all must hold, and -l again for another selector, of which one must. The keys: ${SELECTABLE_KEYS.join(', ')}, ` +
  'and any label a person put, its key an optional prefix and a name (team.example/stage)';

/** One clause of a selector, parsed: a key compared with one value, with a list, or named alone for a line that carries it. */
export type Clause =
  | { readonly key: string; readonly op: '='; readonly value: string }
  | { readonly key: string; readonly op: '!='; readonly value: string }
  | { readonly key: string; readonly op: 'in'; readonly values: readonly string[] }
  | { readonly key: string; readonly op: 'notin'; readonly values: readonly string[] }
  | { readonly key: string; readonly op: 'exists' };

/** Every selector given, parsed: the clauses of one all hold, and one selector of them does (AND within, OR across). */
export type Selectors = readonly (readonly Clause[])[];

/** A word that may be a bare key: no space, operator or parenthesis in it. */
const BARE = /^[^\s=!(),]+$/;

/** The one key a selector refuses however it is spelled: the message, prose a person reads, which nothing selects on. */
const PROSE_KEYS: readonly string[] = ['message'];

/** A clause naming a list: its key, `in` or `notin`, and the values between its parentheses. */
const LISTED = /^([^\s=!()]+)\s+(in|notin)\s*\(([^()]*)\)$/;

/** A clause comparing one value: its key, `=` or `!=`, and the value after it. */
const COMPARED = /^([^\s=!()]+)\s*(!=|=)(.*)$/;

/** Where a word says a list is meant, however it is spelled: `in` or `notin` as a word of the clause. */
const MEANS_LIST = /(^|\s)(in|notin)(\s|\()/;

/**
 * `text` split into its clauses on the commas outside parentheses, so a list's commas stay in their clause — or undefined where a
 * parenthesis is left open, which no split could read.
 */
function clausesOf(text: string) {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
    if (depth < 0) return undefined;
  }
  if (depth !== 0) return undefined;
  out.push(text.slice(start));
  return out;
}

/** The refusal of `key`, where a selector may not name it, or undefined. */
const keyRefusal = (key: string) => {
  if (PROSE_KEYS.includes(key))
    return `${key} is prose a person reads, and nothing selects on it: a selector names a key such as ${SELECTABLE_KEYS.join(', ')} — ${SELECTOR_FORM}`;
  const refusal = labelKeySpellingRefusal(key);
  return refusal === undefined ? undefined : `${refusal} — ${SELECTOR_FORM}`;
};

/** The refusal of a value a selector cannot hold: empty, or spelling a comma or a parenthesis, which the grammar reads itself. */
const valueRefusal = (key: string, op: string, value: string) => {
  if (!value) return `${key}${op} takes a value: ${SELECTOR_FORM}`;
  if (/[(),]/.test(value)) return `${JSON.stringify(value)} is no value of a selector, which reads ( ) and , itself: ${SELECTOR_FORM}`;
  return undefined;
};

/** The refusal of the values between a list's parentheses: none at all, or one of them empty. */
const listRefusal = (key: string, list: string) => {
  const values = list.split(',').map((v) => v.trim());
  if (!list.trim()) return `${key} in () takes a value at least: ${SELECTOR_FORM}`;
  if (values.some((v) => !v)) return `${key} in (${list}) holds an empty value: ${SELECTOR_FORM}`;
  return undefined;
};

/**
 * Why `text` is no clause of a selector — or undefined where it is one: a clause empty, a key the feed has none of, `==` where `=` is
 * meant, a list with no parentheses or none between them, a value the grammar reads itself, and anything else, which has no operator at
 * all. Pure.
 */
function clauseRefusal(text: string) {
  const t = text.trim();
  if (!t) return `a selector holds an empty clause: ${SELECTOR_FORM}`;
  const [, listedKey, , list] = LISTED.exec(t) ?? [];
  if (listedKey !== undefined && list !== undefined) return keyRefusal(listedKey) ?? listRefusal(listedKey, list);
  if (MEANS_LIST.test(t))
    return `${JSON.stringify(t)} names a list and spells it with no (values) after ${/notin/.test(t) ? 'notin' : 'in'}: ${SELECTOR_FORM}`;
  if (t.includes('==')) return `${JSON.stringify(t)} compares with ==, and a selector compares with one =: ${SELECTOR_FORM}`;
  const [, key, op, value] = COMPARED.exec(t) ?? [];
  if (key !== undefined && op !== undefined && value !== undefined) return keyRefusal(key) ?? valueRefusal(key, op, value.trim());
  if (BARE.test(t)) return keyRefusal(t);
  return `${JSON.stringify(t)} is no clause of a selector: it names no operator: ${SELECTOR_FORM}`;
}

/**
 * Why the selectors `values` spell are refused before anything is read — in the words of the first that is wrong — or undefined where
 * every one of them is a selector. A selector with no clause at all is refused too: `-l ''` and `-l ,` select nothing and say nothing.
 * Pure: what the api's feed refuses a label query in (422), and what a loader of a stored selector throws.
 * @param values The selectors as typed, one per `-l` given.
 */
export function selectorsRefusal(values: readonly string[]) {
  for (const value of values) {
    const clauses = clausesOf(value);
    if (clauses === undefined) return `${JSON.stringify(value)} leaves a ( open: ${SELECTOR_FORM}`;
    if (!clauses.some((c) => c.trim())) return `${JSON.stringify(value)} is no selector: it holds no clause — ${SELECTOR_FORM}`;
    for (const clause of clauses) {
      const refusal = clauseRefusal(clause);
      if (refusal) return refusal;
    }
  }
  return undefined;
}

/** One clause of checked text, parsed (`selectorsRefusal` first): its key, its operator, and its value or values. */
function clauseOf(text: string) {
  const t = text.trim();
  const [, listedKey, listOp, list] = LISTED.exec(t) ?? [];
  if (listedKey !== undefined && list !== undefined) {
    const values = list.split(',').map((v) => v.trim());
    return (listOp === 'notin' ? { key: listedKey, op: 'notin', values } : { key: listedKey, op: 'in', values }) satisfies Clause;
  }
  const [, key, op, compared] = COMPARED.exec(t) ?? [];
  if (key !== undefined && compared !== undefined) {
    const value = compared.trim();
    return (op === '!=' ? { key, op: '!=', value } : { key, op: '=', value }) satisfies Clause;
  }
  return { key: t, op: 'exists' } satisfies Clause;
}

/**
 * The selectors `values` spell, parsed: one list of clauses for each `-l` given, in the order given, and none at all for none, which
 * selects every line. Text already held to the grammar (`selectorsRefusal`): what it refuses, this does not read. Pure.
 * @param values The selectors as typed, one per `-l` given.
 */
export const parseSelectors = (values: readonly string[]) =>
  values.map((value) => (clausesOf(value) ?? []).filter((c) => c.trim()).map(clauseOf)) satisfies Selectors;
