/**
 * An old proposal's reason read as a title and a body (agent-orchestrator, src/proposal/rewrite.ts, `whyTitled`): what the rewrite of a
 * record of before titles makes of its `spec.why`. The reason is read trimmed; its first sentence is the title and the rest, trimmed,
 * the body, absent where nothing is left. A sentence ends at the first `. `, `! ` or `? ` (its stop kept in the title), or at the first
 * line break (`\n` or `\r`, the title then trimmed at its end), whichever comes first; a reason with neither is its title whole. So a
 * title is one line and opens the reason, and nothing of the reason is lost but the white space around the cut.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A reason read as a title and a body: the body undefined where the reason is one sentence. */
export type WhyTitled = { readonly title: string; readonly body: string | undefined };

/** The lesser of two positions. */
const lesser = (a: number, b: number) => (a < b ? a : b);

/** Where `mark` first is in `text`, or the text's length where it is not. */
const at = (text: string, mark: string) => {
  const i = text.indexOf(mark);
  return i < 0 ? text.length : i;
};

/** Where the first line of `text` ends: its first line break of either kind, or its length. */
const lineEnd = (text: string) => lesser(at(text, '\n'), at(text, '\r'));

/** Where the first stop of a sentence is in `text`: a `.`, `!` or `?` followed by a space, or the text's length. */
const stopAt = (text: string) => lesser(lesser(at(text, '. '), at(text, '! ')), at(text, '? '));

/** Whether the reason `text` ends its first sentence at a stop, before any line break. */
const endsAtStop = (text: string) => stopAt(text) < lineEnd(text);

/** Whether the reason `text` ends its first sentence at a line break, no stop before it. */
const endsAtLine = (text: string) => lineEnd(text) <= stopAt(text) && lineEnd(text) < text.length;

/** What follows the first sentence of `text`, untrimmed: after its stop, or after its line break; empty where it is one sentence. */
const restOf = (text: string) =>
  endsAtStop(text) ? text.slice(stopAt(text) + 1) : endsAtLine(text) ? text.slice(lineEnd(text) + 1) : '';

const whyTitledSpec = spec<(why: string) => WhyTitled>({
  requires: ({ input: [why] }) => why.trim() !== '',
  ensures: {
    titleIsFirstSentence: {
      description: "A reason whose first sentence ends at a stop is titled by that sentence, its stop kept",
      condition: ({ input: [why], output }) => !endsAtStop(why.trim()) || output.title === why.trim().slice(0, stopAt(why.trim()) + 1),
    },
    titleIsFirstLine: {
      description: 'A reason whose first line ends before any stop is titled by that line, trimmed at its end',
      condition: ({ input: [why], output }) =>
        !endsAtLine(why.trim()) || output.title === why.trim().slice(0, lineEnd(why.trim())).trimEnd(),
    },
    oneSentenceWhole: {
      description: 'A reason of one sentence on one line is its title whole, with no body',
      condition: ({ input: [why], output }) =>
        endsAtStop(why.trim()) || endsAtLine(why.trim()) || (output.title === why.trim() && output.body === undefined),
    },
    titleOneLine: {
      description: 'A title made from a reason is one line',
      condition: ({ output }) => !output.title.includes('\n') && !output.title.includes('\r'),
    },
    titleNotBlank: {
      description: 'A title made from a reason is never blank',
      condition: ({ output }) => output.title.trim() !== '',
    },
    bodyIsTheRest: {
      description: 'The body is what follows the first sentence, trimmed, and absent where nothing but white space follows it',
      condition: ({ input: [why], output }) =>
        restOf(why.trim()).trim() === '' ? output.body === undefined : output.body === restOf(why.trim()).trim(),
    },
  },
});

/** `whyTitled`'s type, which `src/proposal/rewrite.ts` takes. */
export type WhyTitledOf = Implementation<typeof whyTitledSpec>;
