import { useState } from 'react';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { CATALOG_TRUSTS, type CatalogTrust } from 'objects';
import { CutPress, CutSelect, CutTextField, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Body, Title } from '@/components/ui/ds';
import { addCatalog, CATALOGS_KEY, catalogsQuery } from '@/lib/api/catalogs';
import { Instant } from '@/components/time/Instant';
import { TrustTag } from './TrustTag';

/** The trust choices the add form offers. */
const CHOICES = CATALOG_TRUSTS.map((trust) => ({ id: trust, label: trust }));

/** The trust label a word names, unreviewed where it names none. */
const trustOf = (word: string) => CATALOG_TRUSTS.find((trust) => trust === word) ?? 'unreviewed';

/** The form that adds a catalog from its source, with the label to give it (unreviewed first). A refusal is said in the api's words. */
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
      <CutSelect label="Trust" choices={CHOICES} value={trust} onChange={(word) => setTrust(trustOf(word))} className="max-w-xs" />
      <div>
        <CutPress
          data-add-catalog-press
          pending={add.isPending}
          isDisabled={source.trim() === '' || add.isPending}
          onPress={() => add.mutate({ source: source.trim(), trust })}
        >
          {add.isPending ? 'Adding…' : 'Add'}
        </CutPress>
      </div>
      {add.isError && <Refusal error={add.error} not="Not added" />}
    </section>
  );
}

/**
 * The catalogs the store reads for items, each with its trust label, its kind of repository and how many items it lists, a link to its
 * page, and the form that adds one. Updating or removing a catalog is for the command line.
 */
export function CatalogsPage() {
  const { data } = useSuspenseQuery(catalogsQuery);
  return (
    <article className="flex flex-col gap-8" data-catalogs-page>
      <Body size="medium" component="p" className="text-on-surface-variant">
        Repositories Nemia reads for skills and plugins: a plugin marketplace, or a repository of skills. The label is your word on how far
        you trust one.
      </Body>
      {data.length === 0 ? (
        <Body size="medium" component="p" data-catalogs-none className="text-on-surface-variant">
          No catalog added yet.
        </Body>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((catalog) => (
            <li key={catalog.metadata.name} data-catalog={catalog.metadata.name} className="flex flex-col gap-0.5">
              <Body size="medium" component="div" className="flex flex-wrap items-center gap-2">
                <TextLink to="/catalogs/$catalog" params={{ catalog: catalog.metadata.name }} className="font-mono">
                  {catalog.metadata.name}
                </TextLink>
                <TrustTag trust={catalog.spec.trust} />
                <Body size="small" component="span" className="text-on-surface-variant">
                  {catalog.status.shape === 'marketplace' ? 'plugin marketplace' : 'skill repository'}, {catalog.status.items.length}{' '}
                  {catalog.status.items.length === 1 ? 'item' : 'items'}, read <Instant at={catalog.status.readAt} about="Read" />
                </Body>
              </Body>
              <Body size="small" component="p" className="font-mono break-all text-on-surface-variant">
                {catalog.spec.source}
              </Body>
            </li>
          ))}
        </ul>
      )}
      <AddCatalog />
    </article>
  );
}
