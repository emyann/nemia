/** How a field's name written by a machine is said to a person: as the title over what it holds. */
import { fieldWords } from 'objects';

/**
 * A field's name as a part's title: its words in sentence case, as `workedOut` reads "Worked out".
 * @param name The field's name.
 */
export function partTitle(name: string) {
  const words = fieldWords(name);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
