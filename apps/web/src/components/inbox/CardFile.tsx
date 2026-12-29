import { FileView } from '@/components/look';
import { Glyph } from 'ui/parts';
import { cardFileUrl, cardPreviewUrl, type InboxCardPage } from '@/lib/api/inbox';
import { PICTURE_TYPES } from 'objects';
import { Markdown } from 'ui/parts';

/** Whether a file of the type `mediaType` is a picture the api serves as its own type, and a page may show. */
const isPictureType = (mediaType: string | undefined) => PICTURE_TYPES.some((type) => type === mediaType);

/**
 * A card's body without its first line where that line is its title, which the page's heading says: the body as written otherwise.
 * @param body The card's body.
 * @param title The card's title, the first line of its body.
 */
const withoutTitle = (body: string, title: string | null) => {
  const [first = '', ...rest] = body.split('\n');
  if (title === null || first.replace(/^#+\s*/, '').trim() !== title.trim()) return body;
  return rest.join('\n').replace(/^\n+/, '');
};

/**
 * The card's own file in the file reader: the keys it sets, then its body without its title line, rendered, with a picture its text shows
 * by a file's name drawn from its preview, a link to the picture at its full size; or, with Source, the file as written. A card that does
 * not read shows its source alone.
 * @param props.card The card, as its page reads it.
 */
export function CardFile({ card }: { card: InboxCardPage }) {
  const shown = Object.fromEntries(
    card.files
      .filter((f) => f.kept)
      .map(
        (f) =>
          [f.name, { at: cardFileUrl(card, f.file), picture: isPictureType(f.mediaType) ? cardPreviewUrl(card, f.file) : null }] as const,
      ),
  );
  const body = card.body === null ? null : withoutTitle(card.body, card.title);
  return (
    <FileView
      glyph={<Glyph name="inbox" size={16} />}
      name={card.file.split('/').at(-1) ?? card.file}
      kind="card"
      about={[card.file]}
      content={
        card.error === null
          ? {
              form: 'markdown',
              source: card.source,
              keys: card.keys ?? [],
              read: body !== null && body.trim() !== '' ? <Markdown files={shown}>{body}</Markdown> : null,
            }
          : { form: 'source', source: card.source, language: 'markdown' }
      }
    />
  );
}
