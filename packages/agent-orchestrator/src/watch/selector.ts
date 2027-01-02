/**
 * What a selector selects of the feed, pure: what a line offers a selector (`selectableOf`), and whether a line is selected (`selects`).
 * The grammar a selector is spelled in, its refusals and its parse, is `src/selector-grammar/selector-grammar.ts`, exported here too.
 *
 * One grammar, Kubernetes': `key=value`, `key!=value`, `key in (a,b)`, `key notin (a,b)` and a bare `key`, which selects a line that
 * carries it at all. Clauses of one selector are separated by commas and all must hold (AND); `-l` given more than once selects a line
 * any one of them holds for (OR). It is read by `nemia watch` here, and by every other surface that selects the feed's lines.
 *
 * **The keys are the line's own vocabulary and a person's labels, never its message**: the five labels a filing carries (`FeedLabels`),
 * every label a person put on the line's run (any key spelled as Kubernetes spells one, an optional prefix and a name, as in
 * `team.example/stage`), and the reserved keys a signed line names — `kind`, `reason`, `on` (what a `Waiting` line waits on), `via`
 * (where an `AwaitingAnswer` line's answer is asked), `type`, `waits`, `source`, `lifecycle` and `decided` (whose decision an answer was, `own` or `relayed`, where who answered said). The message a person reads is prose,
 * worded anew whenever a status is reworded, so nothing selects on it: `-l message=…` is refused. A key no line carries is no refusal, as
 * in Kubernetes: it selects nothing.
 *
 * A label may not take a reserved name (`labelKeysRefusal`), or a line's label would decide what `reason` means to a selector.
 * One a run was given as `lifecycle` or `decided` before that key was reserved stays on the run, and no line offers it to a selector.
 *
 * **A lifecycle event is heard only by who names it** (`lifecycleHeard`): by `lifecycle`, or by its own reason. No selector at all, and one
 * that names neither, take the lines written for a person alone.
 *
 * **A former reason still selects what it did** (`FORMER_REASONS`): a clause on `reason` that names one is held of the line's current
 * reason and of the one it would have been written under (`formerOf`), so `reason=NeedsHuman` and `reason notin (WaitingForSlot)` keep
 * their meaning in a selector typed or stored before the codes were renamed, which is never rewritten.
 */
import type { LifecycleHeard } from '../../contracts/lifecycle-heard.contract.ts';
import { formerOf, isFormerReason } from '../former-reason/former-reason.ts';
import { involvedOf, upgraded, type Codes, type FeedLine } from '../feed/index.ts';
import { RESERVED_KEYS } from '../label-spelling/label-spelling.ts';
import type { Clause, Selectors } from '../selector-grammar/selector-grammar.ts';

export { LABEL_KEYS, RESERVED_KEYS } from '../label-spelling/label-spelling.ts';
export {
  parseSelectors,
  SELECTABLE_KEYS,
  SELECTOR_FORM,
  selectorsRefusal,
  type Clause,
  type Selectors,
} from '../selector-grammar/selector-grammar.ts';

/**
 * Why `keys` cannot be the label keys — a label named as a reserved key, which would decide for a selector what that key means — or
 * undefined where none is. Pure, and asked of `LABEL_KEYS` itself, so a label added under a reserved name is refused by name.
 * @param keys The label keys asked of.
 */
export const labelKeysRefusal = (keys: readonly string[]) => {
  const taken = keys.find((key) => RESERVED_KEYS.includes(key));
  return taken === undefined
    ? undefined
    : `${taken} is a reserved key of a feed line (${RESERVED_KEYS.join(', ')}) and cannot be a label: name the label something else`;
};

/** The reserved keys a run may still hold a label of, given before each was reserved: a line never offers the label for the key. */
const RESERVED_LATE: readonly string[] = ['lifecycle', 'decided'];

/**
 * What `line` offers a selector: a flat map of its keys to their values, read off the signed line (`upgraded`) — `kind` from what it is
 * about, each label it carries, and each reserved key it names. A key the line does not carry is absent, which `=` and `in` never match
 * and `!=` and `notin` always do. The message is no key of it. Pure.
 * @param line The feed line.
 */
export function selectableOf(line: FeedLine) {
  const signed = upgraded(line);
  const labels: Readonly<Record<string, string | undefined>> = signed.labels ?? {};
  const on: Record<string, string> = {};
  for (const [key, value] of Object.entries(labels)) if (value !== undefined && !RESERVED_LATE.includes(key)) on[key] = value;
  on.kind = involvedOf(signed).kind;
  for (const [key, value] of [
    ['reason', signed.reason],
    ['on', signed.on],
    ['via', signed.via],
    ['type', signed.type],
    ['waits', signed.waits],
    ['source', signed.source],
    ['lifecycle', signed.lifecycle],
    ['decided', 'decided' in signed ? signed.decided?.how : undefined],
  ] as const)
    if (value !== undefined) on[key] = value;
  return on;
}

/** Whether `clause` holds of `value`, the line's under its key, or undefined where the line carries none. Pure. */
function holds(clause: Clause, value: string | undefined) {
  if (clause.op === 'exists') return value !== undefined;
  if (clause.op === '=') return value === clause.value;
  if (clause.op === '!=') return value !== clause.value;
  const listed = value !== undefined && clause.values.includes(value);
  return clause.op === 'in' ? listed : !listed;
}

/** The values a clause names: its one, or its list. */
const named = (clause: Clause) => (clause.op === 'exists' ? [] : clause.op === '=' || clause.op === '!=' ? [clause.value] : clause.values);

/**
 * Whether `clause` holds of `line`, whose keys are `on`: a clause on `reason` naming a former code is held of the line's current reason and
 * its former one together — one of them listed for `=` and `in`, neither for `!=` and `notin`; every other clause of the key it names.
 * The line's codes are read as its writer wrote them, which a newer `nemia` may have written outside the table: `formerOf` matches only
 * the codes it knows.
 */
function holdsOf(clause: Clause, line: FeedLine, on: Readonly<Record<string, string>>) {
  const value = on[clause.key];
  if (clause.key !== 'reason' || !named(clause).some(isFormerReason)) return holds(clause, value);
  const former = value === undefined ? undefined : formerOf({ reason: value, on: on.on, via: on.via } as Codes, involvedOf(line).kind);
  const listed = [value, former].some((v) => v !== undefined && named(clause).includes(v));
  return clause.op === '=' || clause.op === 'in' ? listed : !listed;
}

/**
 * Whether a selector asks for a line by its name: always for a line written for a person, and for a lifecycle event only where a clause
 * takes the key `lifecycle`, or the event's own reason. Proved by `contracts/lifecycle-heard.contract.ts`.
 * @param lifecycle Whether the line is a lifecycle event.
 * @param reason The line's reason.
 * @param clauses The selector's clauses.
 * @public
 */
export const lifecycleHeard: LifecycleHeard = (lifecycle, reason, clauses) =>
  !lifecycle || clauses.some((c) => c.takes && (c.key === 'lifecycle' || (c.key === 'reason' && c.values.includes(reason))));

/** `clause` as `lifecycleHeard` asks of it: `!=` and `notin` leave out what they name. */
const askingOf = (clause: Clause) => ({ key: clause.key, takes: clause.op !== '!=' && clause.op !== 'notin', values: named(clause) });

/**
 * Whether `line` is selected by `selectors`: every clause of one selector holds of it (AND), and one selector of them does (OR) — and
 * every line where none was given, but a lifecycle event, which only a selector that names it takes (`lifecycleHeard`). Pure.
 * @param selectors The parsed selectors (`parseSelectors`).
 * @param line The feed line.
 */
export function selects(selectors: Selectors, line: FeedLine) {
  const lifecycle = line.lifecycle !== undefined;
  if (selectors.length === 0) return !lifecycle;
  const on = selectableOf(line);
  return selectors.some(
    (clauses) => lifecycleHeard(lifecycle, on.reason ?? '', clauses.map(askingOf)) && clauses.every((clause) => holdsOf(clause, line, on)),
  );
}

/**
 * Whether `labels`, a flat map such as a run's `metadata.labels` or a card's, is selected by `selectors`: the same clauses as a feed
 * line's, held of the map's keys alone (AND within a selector, OR across them), and every map where none was given. Pure.
 * @param selectors The parsed selectors (`parseSelectors`).
 * @param labels The flat map of label keys to their values.
 */
export function selectsLabels(selectors: Selectors, labels: Readonly<Record<string, string>>) {
  if (selectors.length === 0) return true;
  return selectors.some((clauses) => clauses.every((clause) => holds(clause, labels[clause.key])));
}
