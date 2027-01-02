/** The factory tags a row or a card shows. */
import { Factory } from 'lucide-react';
import { DEFAULT_NAMESPACE } from 'objects';
import { cn } from '@/lib/utils';
import { LinkedTag, PlainTag } from './LinkedTag';

/**
 * One factory's tag, `data-factory-tag` its name after a factory's mark: a named factory's in colour, linked to its Runs when `linked` and
 * plain text where it sits inside another link, with no tooltip where a card's stretched link lies under it; the default factory's muted,
 * and never linked, since a run of it is read on the Runs page.
 */
export function FactoryTag({ name, linked = false }: { name: string; linked?: boolean }) {
  if (name === DEFAULT_NAMESPACE)
    return <PlainTag glyph={Factory} word={name} data-factory-tag={name} title="Holds runs and cards that name no factory." />;
  if (!linked) return <PlainTag glyph={Factory} word={name} named data-factory-tag={name} title={`In the factory ${name}`} />;
  return (
    <LinkedTag
      to="/factories/$factory"
      params={{ factory: name }}
      glyph={Factory}
      word={name}
      named
      data-factory-tag={name}
      aria-label={`Factory ${name}`}
    />
  );
}

/** The tags of the factories `names`, in their order, each linked when `linked`; nothing for none. */
export function FactoryTags({ names, linked = false, className }: { names: readonly string[]; linked?: boolean; className?: string }) {
  if (!names.length) return null;
  return (
    <span data-factory-tags className={cn('inline-flex flex-wrap items-center gap-1', className)}>
      {names.map((name) => (
        <FactoryTag key={name} name={name} linked={linked} />
      ))}
    </span>
  );
}
