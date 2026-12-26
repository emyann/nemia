/**
 * The forms of what a condition's writer says beside its status: its reason, what it is about and the address that opens it, one statement
 * of each, which the command's check, the api's body, the served condition and a blocker (`remedy.ts`) read.
 */
import { Schema } from 'effect';

/**
 * The form of a condition's reason, one statement of it: CamelCase from a capital, letters and digits, 1 to 1024 characters. It has no
 * `u` flag on purpose: Effect writes a pattern into the document only for one that has it, and a client importing the document back
 * refuses a pattern.
 */
export const CONDITION_REASON_FORM = /^[A-Z][A-Za-z0-9]{0,1023}$/;

/**
 * A condition's reason: a short CamelCase code, the writer's own, as a Kubernetes condition's is. Nemia checks its form and never its
 * vocabulary. A brand, and no closed union, since the words are the writer's: the closed-state rule asks that no door say a kind as a
 * string, and a brand leaves the document as plain as a string.
 */
export const ConditionReason = Schema.String.annotate({
  description: "A short CamelCase code the condition's writer gives beside its message, such as Queued; its words are the writer's own.",
}).pipe(
  Schema.check(
    Schema.isPattern(CONDITION_REASON_FORM, {
      message: 'A reason is a CamelCase code that starts with a capital, letters and digits only, up to 1024 characters: --reason Queued.',
    }),
  ),
  Schema.brand('ConditionReason'),
);
export type ConditionReason = typeof ConditionReason.Type;

/** Whether a value is a `ConditionReason`: a string of its form. @param value What is asked. */
export const isConditionReason = Schema.is(ConditionReason);

/** The form of a condition's subject, one statement of it: one line of 1 to 64 characters, no space at either end, so it is drawn whole. */
export const CONDITION_SUBJECT_FORM = /^\S(?:.{0,62}\S)?$/;

/** The form of a condition's link, one statement of it: a web address, http or https, of at most 2048 characters and no white space. */
export const CONDITION_LINK_FORM = /^(?=.{1,2048}$)https?:\/\/\S+$/;

/** Whether a text is a condition's subject (`CONDITION_SUBJECT_FORM`). @param text What is asked. */
export const isConditionSubject = (text: string) => CONDITION_SUBJECT_FORM.test(text);

/** Whether a text is a condition's link (`CONDITION_LINK_FORM`), so none that runs is one. @param text What is asked. */
export const isConditionLink = (text: string) => CONDITION_LINK_FORM.test(text);
