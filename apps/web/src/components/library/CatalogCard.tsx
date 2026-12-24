import { useId, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CATALOG_SHAPE_WORDS, type Catalog } from 'objects';
import { CutFrame, Glyph, PendingButton, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Body, Button, Popover, PopoverTrigger, Title } from '@/components/ui/ds';
import { catalogQuery, CATALOGS_KEY, catalogsQuery, removeCatalog, updateCatalog } from '@/lib/api/catalogs';
import { countsLine, staysLine } from '@/lib/catalogWords';
import { cn } from '@/lib/utils';
import { Instant } from '@/components/time/Instant';
import { TrustTag } from './TrustTag';

/** Which way the question grows out of Remove, whose edge it keeps: up from a card's foot, down from a page's head. */
const GROWS = { up: 'top end', down: 'bottom start' } as const;

/** The height of Remove (the kit's `xsmall`), which the question is laid back over, so it opens where the button stands. */
const OVER_BUTTON = -32;

/**
 * Remove, which grows where it stands into its question: the kit's popover laid over the button, unrolled from its edge, with no scrim. It
 * says what stays installed; Cancel, Escape or a press outside folds it back and returns the focus to the button. While the removal is
 * out it stays, and a refusal is said in it. While it is open the page behind it is inert and takes no focus, so once the catalog is
 * removed its close is drawn at once (`flushSync`), before `onRemoved`, which may then put the focus where it goes.
 */
function RemoveCatalog({
  catalog,
  grows,
  isDisabled,
  onRemoved,
}: {
  catalog: Catalog;
  grows: keyof typeof GROWS;
  isDisabled: boolean;
  onRemoved?: () => Promise<void> | void;
}) {
  const { name } = catalog.metadata;
  const queryClient = useQueryClient();
  const heading = useId();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeCatalog(name),
    onSuccess: async () => {
      flushSync(() => setAsking(false));
      queryClient.setQueryData(catalogsQuery.queryKey, (held) => held?.filter((one) => one.metadata.name !== name));
      await onRemoved?.();
      queryClient.removeQueries({ queryKey: catalogQuery(name).queryKey });
      await queryClient.invalidateQueries({ queryKey: CATALOGS_KEY });
    },
  });
  return (
    <PopoverTrigger
      isOpen={asking}
      onOpenChange={(open) => {
        if (remove.isPending) return;
        remove.reset();
        setAsking(open);
      }}
    >
      <Button variant="outlined" size="xsmall" aria-label={`Remove ${name}`} isDisabled={isDisabled} data-catalog-remove>
        Remove
      </Button>
      <Popover
        aria-labelledby={heading}
        placement={GROWS[grows]}
        offset={OVER_BUTTON}
        className="flex max-h-[inherit] w-[min(24rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto"
      >
        <Title size="medium" component="h2" id={heading} className="break-words">
          Remove {name}?
        </Title>
        <Body size="small" component="p" className="text-on-surface-variant" data-catalog-stays>
          {staysLine(catalog.status.items)} Add the catalog again to get it back.
        </Body>
        {remove.isError && <Refusal error={remove.error} not="Not removed" />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outlined" size="xsmall" isDisabled={remove.isPending} slot="close">
            Cancel
          </Button>
          <PendingButton variant="outlined" color="error" size="xsmall" pending={remove.isPending} onPress={() => remove.mutate()}>
            Remove
          </PendingButton>
        </div>
      </Popover>
    </PopoverTrigger>
  );
}

/**
 * What a person does to a catalog: Update, which reads its repository again and waits until the page holds the new read, and Remove
 * (`RemoveCatalog`). `children` stand at the row's start, the presses at its end; a refused update is said under them in the api's words.
 */
export function CatalogActions({
  catalog,
  grows,
  onRemoved,
  className,
  children,
}: {
  catalog: Catalog;
  grows: keyof typeof GROWS;
  onRemoved?: () => Promise<void> | void;
  className?: string;
  children?: ReactNode;
}) {
  const { name } = catalog.metadata;
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: () => updateCatalog(name),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CATALOGS_KEY }),
  });
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {children}
        <div className={cn('flex gap-2', children !== undefined && 'ml-auto')}>
          <PendingButton
            variant="outlined"
            size="xsmall"
            aria-label={`Update ${name}`}
            pending={update.isPending}
            onPress={() => update.mutate()}
            data-catalog-update
          >
            Update
          </PendingButton>
          <RemoveCatalog catalog={catalog} grows={grows} isDisabled={update.isPending} onRemoved={onRemoved} />
        </div>
      </div>
      {update.isError && <Refusal error={update.error} not="Not updated" />}
    </div>
  );
}

/**
 * One catalog as a card: its name (a link), trust label, repository, shape, what it holds and when it was read, with Update and Remove
 * at its foot, which wrap under the time where the card is narrow. `onRemoved` is told once the catalog is removed and the question has
 * closed, so it may move the focus.
 */
export function CatalogCard({ catalog, onRemoved }: { catalog: Catalog; onRemoved?: () => void }) {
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
          {countsLine(catalog.status.items)}
        </Body>
        <CatalogActions catalog={catalog} grows="up" onRemoved={onRemoved} className="mt-auto border-t border-outline-variant pt-3">
          <Body size="small" component="p" className="text-on-surface-variant" data-catalog-read>
            Read <Instant at={catalog.status.readAt} about="Read" />
          </Body>
        </CatalogActions>
      </article>
    </CutFrame>
  );
}
