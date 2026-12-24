/**
 * A call a step's session was refused, as the one-shot the feed writes of it, and the key every one-shot is counted under. A refusal's
 * reason can change after its line is written, which is what sets it apart from the feed's other one-shots (`takenBack`). Pure.
 */
import type { UncheckedReason } from 'objects';
import { DENIED, NOT_CHECKED, type InvolvedKind, type Reason } from './reason.ts';

/**
 * One call a step's sessions were denied, as a pass read it off the task's view: the step, the try it belongs to (from 1, as the task's
 * attempts are ordered), the call in the runtime's words (`denialText`), and why nobody judged it where the runtime says so. What a
 * `ToolDenied` one-shot is written from, or a `ToolUnchecked` one where nobody judged the call (`denialOnce`), in the order the runtime
 * journalled them. A call's reason is known once its turn ends: one first said denied while the session worked gets a `ToolUnchecked`
 * line then, and keeps the first, which holds no place of a judged call's (`takenBack`).
 */
export type FeedDenial = { step: string; try: number; call: string; unchecked?: UncheckedReason };

/**
 * Where the fold counts one occurrence of a one-shot: the reason its word names, what the line is about (`foldKey`'s shape, so `forget`
 * reads the run off it), the try it belongs to, and the note that tells one occurrence from another — the note last, so `holdOnce` reads
 * it back off the key. A run id and a step name are slugs and carry no `#`, so the note is what follows the second one.
 * @param involved What the line is about.
 * @param reason The reason its word names.
 * @param tried The try it belongs to, where it is of one.
 * @param note The note it carries, where it has one.
 */
export const onceKey = (
  involved: { kind: InvolvedKind; name: string },
  reason: Reason,
  tried: number | undefined,
  note: string | undefined,
) => `${reason} ${involved.kind}/${involved.name}#${tried ?? 0}#${note ?? ''}`;

/**
 * What a one-shot is about: the same `Involved` a line of it carries.
 * @param run The run it is of.
 * @param step The step of that run it is of, where it is of one.
 */
export const onceInvolved = (run: string, step: string | undefined) =>
  (step === undefined ? { kind: 'Run', name: run } : { kind: 'Step', name: `${run}/${step}` }) satisfies {
    kind: InvolvedKind;
    name: string;
  };

/**
 * One call a step's sessions were denied, as the one-shot the feed writes of it: the call in its word and as a field of its own.
 * @param d The call, as the pass read it.
 */
export const denialOnce = (d: FeedDenial) => ({
  step: d.step,
  word: `${d.unchecked === undefined ? DENIED : NOT_CHECKED}${d.call}`,
  note: `try ${d.try}`,
  call: d.call,
  try: d.try,
});

/**
 * How many `ToolDenied` lines the feed holds of calls since found unjudged, by the key they are counted under: written while the session
 * worked, each is now offered as `ToolUnchecked`, and left in the count it would hide the next judged call of that try for good
 * (`oncePast`). A line is a judged denial's first, where one of `denials` has the same call, so none is written twice in the same words.
 * Pure.
 * @param held How many `ToolDenied` lines of each key name each call, as the fold counted them (`FeedFold.denied`).
 * @param run The run the denials are of.
 * @param denials Every call its steps' sessions were denied, as the pass read them.
 */
export function takenBack(held: ReadonlyMap<string, ReadonlyMap<string, number>>, run: string, denials: readonly FeedDenial[]) {
  const back = new Map<string, number>();
  const keyOf = (d: FeedDenial) => onceKey(onceInvolved(run, d.step), 'ToolDenied', d.try, denialOnce(d).note);
  for (const key of new Set(denials.filter((d) => d.unchecked !== undefined).map(keyOf))) {
    const ofKey = denials.filter((d) => keyOf(d) === key);
    let count = 0;
    for (const [call, written] of held.get(key) ?? []) {
      const same = ofKey.filter((d) => d.call === call);
      const unjudged = same.filter((d) => d.unchecked !== undefined).length;
      count += Math.min(unjudged, Math.max(0, written - (same.length - unjudged)));
    }
    back.set(key, count);
  }
  return back;
}
