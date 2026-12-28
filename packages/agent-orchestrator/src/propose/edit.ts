/**
 * One edit of a definition's text (`textEdited`, proved by contracts/definition-edit.contract.ts): the old words, found in one place
 * alone, replaced by the new. Which text of a definition an edit names is `textNamed`'s to say. Pure.
 */
import type { DefinitionEdit } from 'objects';
import type { TextEdited } from '../../contracts/definition-edit.contract.ts';

/** A text of a definition as written: a step's (`step`), another file's of it (`file`), or, with neither, its page's. */
export type DefinitionText = { readonly step?: string; readonly file?: string; readonly text: string };

/**
 * Where among `texts` the one `edit` names stands, -1 where none does.
 * @param texts The texts of the definition edited.
 * @param edit The edit, which names a step, a file or, with neither, the page.
 */
export const textNamed = (texts: readonly DefinitionText[], edit: Pick<DefinitionEdit, 'step' | 'file'>) =>
  texts.findIndex((t) => t.step === edit.step && t.file === edit.file);

/**
 * `text` with `old` replaced by `next` where `old` stands in one place alone; refused where `old` is empty, absent or repeated.
 * @param text The text edited.
 * @param old The words to find, which must stand in the text once.
 * @param next The words put in their place.
 */
export const textEdited: TextEdited = (text, old, next) => {
  if (old === '') return { kind: 'refused', reason: 'empty' };
  if (!text.includes(old)) return { kind: 'refused', reason: 'absent' };
  const at = text.indexOf(old);
  if (text.slice(at + 1).includes(old)) return { kind: 'refused', reason: 'repeated' };
  return { kind: 'edited', text: text.slice(0, at) + next + text.slice(at + old.length) };
};
