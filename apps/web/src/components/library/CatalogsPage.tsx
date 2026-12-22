import { useState } from 'react';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { CATALOG_SHAPE_WORDS, CATALOG_TRUSTS, type Catalog, type CatalogTrust } from 'objects';
import { CutFrame, CutPress, CutTextField, Glyph, Moving, MovingGroup, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Body, Label, Segment, SegmentedButton, Title } from '@/components/ui/ds';
import { catalogCounts } from '@/lib/catalogCounts';
import { WriteRefusal } from '@/lib/api/read';
import { addCatalog, CATALOGS_KEY, catalogsQuery } from '@/lib/api/catalogs';
import { Instant } from '@/components/time/Instant';
import { TrustTag } from './TrustTag';

/** The words of each kind of item on a card, singular and plural. */
const KIND_WORDS = {
  plugin: ['plugin', 'plugins'],
  template: ['template', 'templates'],
  'add-on': ['add-on', 'add-ons'],
  workflow: ['workflow', 'workflows'],
  agent: ['agent', 'agents'],
  skill: ['skill', 'skills'],
} as const;

/** What a catalog holds, in words: `2 add-ons · 1 agent`, or `No items`. */
const countsLine = (catalog: Catalog) => {
  const rows = catalogCounts(catalog.status.items.map((item) => item.kind));
  return rows.length === 0 ? 'No items' : rows.map(({ kind, count }) => `${count}\xa0${KIND_WORDS[kind][count === 1 ? 0 : 1]}`).join(' · ');
};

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
          isDisabled={source.trim() === '' || add.isPending}
          onPress={() => add.mutate({ source: source.trim(), trust })}
        >
          {add.isPending ? 'Adding…' : 'Add'}
        </CutPress>
      </div>
      {add.isError && <Refusal error={add.error} not="Not added" />}
      {namesOneSkill(add.error) && (
        <Body size="medium" component="p" className="m-0" data-add-catalog-skill>
          <TextLink to="/library" search={{ add: 'skill', link: add.variables?.source }}>
            Add this skill to the Library
          </TextLink>
        </Body>
      )}
    </section>
  );
}

/** One catalog as a card: its name (a link), trust label, repository, shape, what it holds and when it was read. */
function CatalogCard({ catalog }: { catalog: Catalog }) {
  return (
    <CutFrame className="h-full">
      <article data-catalog={catalog.metadata.name} className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center border border-outline-variant bg-background">
            <Glyph name="library" size={24} />
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <Body size="large" component="span" className="font-mono break-all">
              <TextLink to="/catalogs/$catalog" params={{ catalog: catalog.metadata.name }}>
                {catalog.metadata.name}
              </TextLink>
            </Body>
            <TrustTag trust={catalog.spec.trust} />
          </div>
        </div>
        <Body size="small" component="p" className="font-mono break-all text-on-surface-variant" data-catalog-repository>
          {catalog.status.url}
        </Body>
        <Body size="small" component="p" className="text-on-surface-variant">
          {CATALOG_SHAPE_WORDS[catalog.status.shape]}
        </Body>
        <Body size="medium" component="p" data-catalog-counts>
          {countsLine(catalog)}
        </Body>
        <Body size="small" component="p" className="mt-auto border-t border-outline-variant pt-3 text-on-surface-variant">
          Read <Instant at={catalog.status.readAt} about="Read" />
        </Body>
      </article>
    </CutFrame>
  );
}

/**
 * The catalogs the store reads for items, each a card (name, repository, trust label, what it holds) linking to its page, and the form
 * that adds one. A card that arrives fades in and the cards after it close the gap; the first draw is still. Updating or removing a
 * catalog is for the command line. Narrow, the cards stack in one column and the trust choice fills the row.
 */
export function CatalogsPage() {
  const { data } = useSuspenseQuery(catalogsQuery);
  return (
    <article className="flex flex-col gap-8" data-catalogs-page>
      {data.length === 0 ? (
        <Body size="medium" component="p" data-catalogs-none className="text-on-surface-variant">
          No catalogs.
        </Body>
      ) : (
        <ul className="grid gap-5 @3xl/page:grid-cols-2 @5xl/page:grid-cols-3">
          <MovingGroup>
            {data.map((catalog) => (
              <Moving as="li" moved="card" key={catalog.metadata.name} className="min-w-0">
                <CatalogCard catalog={catalog} />
              </Moving>
            ))}
          </MovingGroup>
        </ul>
      )}
      <AddCatalog />
    </article>
  );
}
