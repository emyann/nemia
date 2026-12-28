/**
 * One edit of a definition's text (agent-orchestrator, src/propose/edit.ts, `textEdited`): the text `old`, found in one place alone, is
 * replaced by `next`, and every other character of the text is kept. A proposal that carries edits in place of a spec has each made in
 * its order, on the text the one before it left. An edit whose `old` says nothing, stands nowhere in the text or stands in it more than
 * once is refused, so a change is never made in a place the caller did not name. Two places that overlap (`aa` in `aaa`) are two.
 *
 * Which text an edit names, whether the object it names was read at the version served, and whether the edited text says anything new
 * the object reads are the caller's to judge, around this one.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why an edit is refused: `old` is empty, stands nowhere in the text, or stands in it more than once. */
export type EditRefusal = 'empty' | 'absent' | 'repeated';

/** What an edit answers: the text edited, or why it is refused. */
export type TextEdit = { readonly kind: 'edited'; readonly text: string } | { readonly kind: 'refused'; readonly reason: EditRefusal };

/** Whether `old` stands in `text` again past the start of its first place, one that overlaps it included. */
const standsAgain = (text: string, old: string) => text.slice(text.indexOf(old) + 1).includes(old);

/** Whether `old` stands in one place of `text` alone. */
const standsOnce = (text: string, old: string) => old !== '' && text.includes(old) && !standsAgain(text, old);

/** The most characters a string holds here: past what the engine can (2^29 - 24 in V8), so no text a caller has is ruled out. */
const MOST = 536_870_912;

const textEditedSpec = spec<(text: string, old: string, next: string) => TextEdit>({
  requires: ({ input: [text, old] }) => text.length <= MOST && old.length <= MOST,
  ensures: {
    emptyRefused: {
      description: 'An edit that says no text to find is refused as empty',
      condition: ({ input: [, old], output }) => old !== '' || (output.kind === 'refused' && output.reason === 'empty'),
    },
    absentRefused: {
      description: 'An edit whose old text stands nowhere is refused as absent',
      condition: ({ input: [text, old], output }) => text.includes(old) || (output.kind === 'refused' && output.reason === 'absent'),
    },
    repeatedRefused: {
      description: 'An edit whose old text stands in more than one place is refused as repeated',
      condition: ({ input: [text, old], output }) =>
        old === '' || !text.includes(old) || !standsAgain(text, old) || (output.kind === 'refused' && output.reason === 'repeated'),
    },
    onceEdited: {
      description: 'An edit whose old text stands in one place alone is made',
      condition: ({ input: [text, old], output }) => !standsOnce(text, old) || output.kind === 'edited',
    },
    replacedInPlace: {
      description: 'The edited text is the text with the new words where the old ones stood, all before and after them kept',
      condition: ({ input: [text, old, next], output }) =>
        output.kind !== 'edited' || output.text === text.slice(0, text.indexOf(old)) + next + text.slice(text.indexOf(old) + old.length),
    },
  },
});

/** `textEdited`'s type, which `src/propose/edit.ts` takes. */
export type TextEdited = Implementation<typeof textEditedSpec>;
