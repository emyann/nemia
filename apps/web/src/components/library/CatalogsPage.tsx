import { useRef, useState } from 'react';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { CATALOG_TRUSTS, type CatalogTrust } from 'objects';
import { CutPress, CutTextField, Moving, MovingGroup, TextLink, useEmptied } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Body, Label, Segment, SegmentedButton, Title } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { WriteRefusal } from '@/lib/api/read';
import { addCatalog, CATALOGS_KEY, catalogsQuery } from '@/lib/api/catalogs';
import { CatalogCard } from './CatalogCard';

/** Whether the api refused a catalog's source as naming one skill, which the Library adds and a catalog does not. */
const namesOneSkill = (error: Error | null) =>
  error instanceof WriteRefusal && error.causes.some((cause) => cause.reason === 'FieldValueNotSupported' && cause.field === 'source');

/**
 * The form that adds a catalog from its source, with the label to give it (unreviewed first). A refusal is said in the api's words; one of
 * a source that names one skill offers to add that skill to the Library.
 */
function AddCatalog() {
  const queryClient = useQueryClient();
  const [source, setSource] = useState('');
  const [trust, setTrust] = useState<CatalogTrust>('unreviewed');
  const add = useMutation({
    mutationFn: addCatalog,
    onSuccess: () => setSource(''),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CATALOGS_KEY }),
  });
  return (
    <section data-add-catalog aria-labelledby="add-catalog-head" className="flex max-w-xl flex-col gap-3">
      <Title size="medium" component="h2" id="add-catalog-head">
        Add a catalog
      </Title>
      <CutTextField label="Source" value={source} onChange={setSource} placeholder="owner/repo or a URL" />
      <div className="flex flex-col gap-1.5">
        <Label size="large" component="span" id="add-catalog-trust-label" className="text-on-surface-variant">
          Trust
        </Label>
        <SegmentedButton
          aria-labelledby="add-catalog-trust-label"
          data-add-catalog-trust
          disallowEmptySelection
          selectedKeys={[trust]}
          onSelectionChange={(keys) => setTrust(CATALOG_TRUSTS.find((one) => keys.has(one)) ?? trust)}
        >
          {CATALOG_TRUSTS.map((one) => (
            <Segment key={one} id={one} classNames={{ icon: 'hidden' }} className="flex-1 capitalize">
              {one}
            </Segment>
          ))}
        </SegmentedButton>
      </div>
      <div>
        <CutPress
          data-add-catalog-press
          pending={add.isPending}
          isDisabled={source.trim() === ''}
          onPress={() => add.mutate({ source: source.trim(), trust })}
        >
          {add.isPending ? 'Adding…' : 'Add'}
        </CutPress>
      </div>
      {add.isError && <Refusal error={add.error} not="Not added" />}
      {namesOneSkill(add.error) && (
        <Body size="medium" component="p" className="m-0" data-add-catalog-skill>
          <TextLink to="/library" search={{ add: 'skill', from: add.variables?.source }}>
            Add to Library
          </TextLink>
        </Body>
      )}
    </section>
  );
}

/**
 * The catalogs the store reads for items, each a card (name, repository, trust label, what it holds, Update and Remove) linking to its
 * page, and the form that adds one. A card that arrives fades in, one removed fades out and the cards after it close the gap, the empty
 * form drawn once the last has gone; the first draw is still. The focus goes to the list once a catalog is removed. Narrow, the cards
 * stack in one column and the trust choice fills the row.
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
            No catalogs.
          </Body>
        ) : (
          <ul className="grid gap-5 @3xl/page:grid-cols-2 @5xl/page:grid-cols-3">
            <MovingGroup onExited={onExited}>
              {data.map((catalog) => (
                <Moving as="li" moved="card" key={catalog.metadata.name} className="min-w-0">
                  <CatalogCard catalog={catalog} onRemoved={() => requestAnimationFrame(() => list.current?.focus())} />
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
