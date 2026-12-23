/** The cards a field finds by the words typed in it, for a card that runs after another. */
import { useQuery } from '@tanstack/react-query';
import { inboxPageQuery } from '@/lib/api/inbox';

/**
 * The cards in play the words `text` find, as a field's suggestions; whether the ones for these words are still being read, those held
 * then being of the words before; and why they could not be read. No words find none.
 * @param text The words typed.
 * @param without The names of the cards not to offer.
 */
export function useCardsFound(text: string, without: readonly string[]) {
  const asked = text.trim() !== '';
  const { data, isPending, isPlaceholderData, error } = useQuery({
    ...inboxPageQuery({ fieldSelector: 'status.inPlay=true', search: text, limit: 8 }),
    enabled: asked,
  });
  const suggestions = (asked ? (data?.entries ?? []) : [])
    .filter((e) => !without.includes(e.name))
    .map((e) => ({ id: e.name, label: e.title ?? e.name, hint: e.name }));
  return { suggestions, reading: asked && (isPending || isPlaceholderData), error: asked ? error : null };
}
