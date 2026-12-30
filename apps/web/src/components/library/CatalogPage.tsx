import { useState } from 'react';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CATALOG_SHAPE_WORDS, CATALOG_TRUSTS, type CatalogItem, type CatalogShape } from 'objects';
import { CutSelect, TextLink, TrustTag } from '@/components/look';
import { Refusal, Instant, SideScroll } from 'ui/parts';
import { Body, Button, Cell, Column, Row, Table, TableBody, TableHeader, Title } from 'ui/ds';
import { catalogQuery, setCatalogTrust } from '@/lib/api/catalogs';
import { CATALOGS_KEY, templateSource } from '@/lib/api/catalogSource';
import { catalogAddAsk } from '@/lib/catalogAdd';
import { CatalogAddSheet } from './CatalogAddSheet';
import { CatalogActions } from './CatalogCard';

/** A catalog's shape as the head of a sentence. */
const shapeHeading = (shape: CatalogShape) => {
  const word = CATALOG_SHAPE_WORDS[shape];
  return word.charAt(0).toUpperCase() + word.slice(1);
};

/** The trust choices the select offers. */
const CHOICES = CATALOG_TRUSTS.map((trust) => ({ id: trust, label: trust }));

/** The trust label a word names, or none where it names none. */
const trustOf = (word: string) => CATALOG_TRUSTS.find((trust) => trust === word);

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/**
 * The catalog's items: what each is for, whether it is installed, how many factories use it, and its Add, or a template's Create. A
 * template's name opens its page.
 */
function ItemsTable({
  items,
  offered,
  makes,
  onAdd,
}: {
  items: readonly CatalogItem[];
  offered: (item: CatalogItem) => boolean;
  /** The template a factory is made from by the item, as the New factory page's address names it; none for what is no template. */
  makes: (item: CatalogItem) => string | undefined;
  onAdd: (item: CatalogItem) => void;
}) {
  return (
    <SideScroll label="Items" data-items-box>
      <Table aria-label="Items" density="dense" className="min-w-160 table-fixed">
        <TableHeader>
          <Column id="name" isRowHeader className={HEAD}>
            Name
          </Column>
          <Column id="kind" className={`${HEAD} w-24`}>
            Kind
          </Column>
          <Column id="description" className={HEAD}>
            Description
          </Column>
          <Column id="installed" className={`${HEAD} w-28`}>
            Installed
          </Column>
          <Column id="used" className={`${HEAD} w-24`}>
            Used by
          </Column>
          <Column id="add" className={`${HEAD} w-24`}>
            Add
          </Column>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <Row key={`${item.kind}:${item.name}`} id={`${item.kind}:${item.name}`} data-item={item.name}>
              <Cell className="break-all">
                <Body size="medium" component="span" className="font-mono">
                  {makes(item) === undefined ? (
                    item.name
                  ) : (
                    <TextLink to="/templates/$template" params={{ template: makes(item)! }}>
                      {item.name}
                    </TextLink>
                  )}
                </Body>
              </Cell>
              <Cell>{item.kind}</Cell>
              <Cell className="break-words">{item.description ?? ''}</Cell>
              <Cell>{item.installed ? 'yes' : 'no'}</Cell>
              <Cell>{item.factories === undefined ? '' : item.factories.length}</Cell>
              <Cell>
                {offered(item) && (
                  <Button variant="outlined" aria-label={`Add ${item.name}`} onPress={() => onAdd(item)}>
                    Add
                  </Button>
                )}
                {makes(item) !== undefined && (
                  <TextLink to="/new-factory" search={{ template: makes(item) }} aria-label={`Create a factory from ${item.name}`}>
                    Create
                  </TextLink>
                )}
              </Cell>
            </Row>
          ))}
        </TableBody>
      </Table>
    </SideScroll>
  );
}

/**
 * One catalog, under the way back to the Library's Catalogs: where it is read from, the commit it was read at and when, its trust label,
 * which the person sets here, Update and Remove, and its items, each with what it says it is for and whether it is installed, a template
 * with a link to its page and one to the New factory form with it chosen. A removal goes back to Catalogs. A write the api refuses is
 * said in its words.
 * @param props.name The catalog's name.
 */
export function CatalogPage({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: catalog } = useSuspenseQuery(catalogQuery(name));
  const [adding, setAdding] = useState<CatalogItem | null>(null);
  const offered = (item: CatalogItem) => catalogAddAsk(catalog.status.shape, name, item, { name: item.name, accepted: [] }) !== null;
  const makes = (item: CatalogItem) =>
    catalog.status.shape === 'packages' && item.kind === 'template' ? templateSource(item.name, name) : undefined;
  const set = useMutation({
    mutationFn: setCatalogTrust,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CATALOGS_KEY }),
  });
  return (
    <article className="flex flex-col gap-6" data-catalog-page={name}>
      <header className="flex flex-col gap-1">
        <Body size="small" component="div" data-catalog-back>
          <TextLink to="/catalogs">Catalogs</TextLink>
        </Body>
        <div className="flex flex-wrap items-center gap-2">
          <Title size="large" component="h1">
            <Body size="large" component="span" className="font-mono">
              {name}
            </Body>
          </Title>
          <TrustTag trust={catalog.spec.trust} />
        </div>
        <Body size="small" component="p" className="font-mono break-all text-on-surface-variant">
          {catalog.spec.source}
        </Body>
        <Body size="small" component="p" className="text-on-surface-variant">
          {shapeHeading(catalog.status.shape)} at {catalog.status.ref}@{catalog.status.commit.slice(0, 7)}, read{' '}
          <Instant at={catalog.status.readAt} about="Read" />
        </Body>
      </header>
      <CatalogActions catalog={catalog} grows="down" onRemoved={() => navigate({ to: '/catalogs' })} />
      <div className="flex max-w-xs flex-col gap-2">
        <CutSelect
          label="Trust"
          choices={CHOICES}
          value={catalog.spec.trust}
          pending={set.isPending}
          onChange={(word) => {
            const trust = trustOf(word);
            if (trust !== undefined && trust !== catalog.spec.trust) set.mutate({ name, trust });
          }}
        />
        {set.isError && <Refusal error={set.error} not="Not set" />}
      </div>
      <ItemsTable items={catalog.status.items} offered={offered} makes={makes} onAdd={setAdding} />
      {adding !== null && <CatalogAddSheet shape={catalog.status.shape} catalog={name} item={adding} onClose={() => setAdding(null)} />}
    </article>
  );
}
