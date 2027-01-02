import { Body, Label, Tag } from 'ui/ds';
import { CutTag } from 'ui/parts';
import { RollingCount } from 'ui/parts';

/** How a section's count chip is drawn by its meaning: the kit's tag in the section's colour, outlined and quiet where it holds none. */
const COUNT_TAG = {
  yours: { variant: 'filled', color: 'primary' },
  alive: { variant: 'tonal', color: 'alive' },
  rest: { variant: 'filled', color: 'neutral' },
  quiet: { variant: 'outlined', color: 'neutral' },
} as const;

/** A section's count, in the mono face, which rolls when it changes, and its word in small caps; its word alone with no count. */
export function CountWord({ count, word }: { count: number | undefined; word: string }) {
  return (
    <span className="inline-flex items-baseline gap-2.5">
      {count !== undefined && (
        <Body size="large" component="span" className="font-mono">
          <RollingCount value={count} />
        </Body>
      )}
      <Label size="large" component="span" className="uppercase">
        {word}
      </Label>
    </span>
  );
}

/**
 * A section's head, the one the pages of the board share: its count, in the mono face, which rolls when it changes, and its word in small
 * caps, on a cut tag in the section's colour; quiet at zero. With no `count`, its read not in, it is its word alone, quiet, since a
 * figure would say what nobody knows yet; the first figure is then drawn, never rolled to.
 */
export function SectionHead({ count, word, tone }: { count?: number; word: string; tone: 'yours' | 'alive' | 'rest' }) {
  const quiet = count === undefined || count === 0;
  const tag = COUNT_TAG[quiet ? 'quiet' : tone];
  return (
    <h2 className="m-0 flex">
      <CutTag edge={quiet}>
        <Tag
          data-count-chip={count ?? ''}
          data-count-tone={count === undefined ? 'unread' : quiet ? 'quiet' : tone}
          variant={tag.variant}
          color={tag.color}
          className="h-8 px-3"
        >
          <CountWord count={count} word={word} />
        </Tag>
      </CutTag>
    </h2>
  );
}
