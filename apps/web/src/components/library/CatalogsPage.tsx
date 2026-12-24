import { useRef } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Moving, MovingGroup, useEmptied } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { catalogsQuery } from '@/lib/api/catalogs';
import { AddCatalog } from './AddCatalog';
import { CatalogCard } from './CatalogCard';

/**
 * The catalogs the store reads for items, each a card (name, repository, trust label, what it holds, Update and Remove) linking to its
 * page, and the floating action that adds one (`AddCatalog`). A card that arrives fades in, one removed fades out and the cards after it
 * close the gap, the empty form drawn once the last has gone; the first draw is still. The focus goes to the list once a catalog is
 * removed. Narrow, the cards stack in one column.
 */
export function CatalogsPage() {
  const { data } = useSuspenseQuery(catalogsQuery);
  const { drawn, onExited } = useEmptied(data.length);
  const list = useRef<HTMLElement>(null);
  return (
    <article className="flex flex-col gap-8" data-catalogs-page>
      <section ref={list} aria-label="Catalogs" tabIndex={-1} className={focusRing()}>
        {drawn ? (
          <Body size="medium" component="p" data-catalogs-none className="text-on-surface-variant">
            No catalogs. Press Add a catalog.
          </Body>
        ) : (
          <ul className="grid gap-5 @3xl/page:grid-cols-2 @5xl/page:grid-cols-3">
            <MovingGroup onExited={onExited}>
              {data.map((catalog) => (
                <Moving as="li" moved="card" key={catalog.metadata.name} className="min-w-0">
                  <CatalogCard catalog={catalog} onRemoved={() => list.current?.focus()} />
                </Moving>
              ))}
            </MovingGroup>
          </ul>
        )}
      </section>
      <AddCatalog />
    </article>
  );
}
