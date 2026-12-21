import { useState } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { LayoutGrid, List } from 'lucide-react';
import type { AddOn } from 'objects';
import { CutFrame, Glyph, TextLink } from '@/components/look';
import { Body, Segment, SegmentedButton } from '@/components/ui/ds';
import { addOnsQuery } from '@/lib/api/addOns';
import { factoriesQuery } from '@/lib/api/factories';
import { broughtOf, fitOf, havingAddOn, placesOf, type Place } from '@/lib/packages';
import { readStored, store } from '@/lib/stored';
import { BroughtLine, CatalogLine, OfficialTag, PackageProblems } from './PackageParts';

/** How the page lays the add-ons out. */
type Layout = 'grid' | 'list';

/** The key the browser keeps the layout under: Grid until a person picks List. */
const LAYOUT_KEY = 'nemia.addons.layout';

/** The layout kept in this browser: Grid the first time. */
const keptLayout = () => readStored<Layout>(LAYOUT_KEY, (raw) => (raw === 'list' ? 'list' : raw === 'grid' ? 'grid' : undefined), 'grid');

/** The segments' look: the kit's check hidden, the icon beside the word, each segment at its content's width. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/** A step an add-on inserts, said where it goes: `security-review before review, in build and quick`. */
const placeWords = (place: Place) => `${place.node} ${place.side} ${place.step}, in ${place.workflows.join(' and ')}`;

/** What an add-on works with: the template it goes into, a link to its page, with the versions; any factory where it names none. */
function WorksWith({ addOn }: { addOn: AddOn }) {
  const fit = fitOf(addOn);
  if (fit === null) return <span>Any factory</span>;
  return (
    <span>
      <TextLink to="/templates/$template" params={{ template: fit.name }} className="font-mono">
        {fit.name}
      </TextLink>
      {fit.version !== undefined && <span className="ml-2 font-mono text-on-surface-variant">{fit.version}</span>}
    </span>
  );
}

/** The factories that have an add-on, or None; `…` while they are read. */
function Having({ names }: { names: readonly string[] | undefined }) {
  return (
    <Body size="medium" component="span" className="inline-flex items-center gap-1.5" data-add-on-factories>
      <Glyph name="factory" size={18} className="text-on-surface-variant" />
      <span className={names?.length ? undefined : 'text-on-surface-variant'}>
        {names === undefined ? '…' : names.join(', ') || 'None'}
      </span>
    </Body>
  );
}

/** The name of an add-on, a link to its page, beside its version and origin. */
function NameLine({ addOn }: { addOn: AddOn }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <Body size="large" component="span" className="font-mono break-all">
        <TextLink to="/add-ons/$addOn" params={{ addOn: addOn.metadata.name }}>
          {addOn.metadata.name}
        </TextLink>
      </Body>
      {addOn.spec.version !== undefined && (
        <Body size="small" component="span" className="font-mono text-on-surface-variant">
          {addOn.spec.version}
        </Body>
      )}
      <OfficialTag />
    </div>
  );
}

/** One add-on as a card: its name, what it is, where its steps go, what it brings, what it works with and the factories that have it. */
function AddOnCard({ addOn, having }: { addOn: AddOn; having: readonly string[] | undefined }) {
  return (
    <CutFrame className="h-full">
      <article data-add-on={addOn.metadata.name} className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center border border-outline-variant bg-background">
            <Glyph name="step" size={24} />
          </span>
          <NameLine addOn={addOn} />
        </div>
        {addOn.spec.description !== undefined && (
          <Body size="medium" component="p">
            {addOn.spec.description}
          </Body>
        )}
        {placesOf(addOn).map((place) => (
          <Body key={place.node} size="small" component="p" className="text-on-surface-variant" data-add-on-place={place.node}>
            {placeWords(place)}
          </Body>
        ))}
        <BroughtLine brought={broughtOf(addOn.status)} none="Brings no block of its own" />
        <PackageProblems problems={addOn.status.problems} />
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-outline-variant pt-3">
          <Body size="medium" component="span">
            <span className="text-on-surface-variant">Works with </span>
            <WorksWith addOn={addOn} />
          </Body>
          <Having names={having} />
        </div>
      </article>
    </CutFrame>
  );
}

/** One add-on as a row of the list: its name and line, what it adds, what it works with and the factories that have it. */
function AddOnRow({ addOn, having }: { addOn: AddOn; having: readonly string[] | undefined }) {
  return (
    <div
      role="row"
      data-add-on={addOn.metadata.name}
      className="grid items-start gap-x-6 gap-y-2 border-t border-outline-variant py-4 @3xl/page:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div role="cell" className="flex min-w-0 flex-col gap-1">
        <NameLine addOn={addOn} />
        {addOn.spec.description !== undefined && (
          <Body size="small" component="span" className="text-on-surface-variant">
            {addOn.spec.description}
          </Body>
        )}
      </div>
      <div role="cell" className="flex min-w-0 flex-col gap-1">
        {placesOf(addOn).map((place) => (
          <Body key={place.node} size="small" component="span">
            {placeWords(place)}
          </Body>
        ))}
        <BroughtLine brought={broughtOf(addOn.status)} none="" />
      </div>
      <Body role="cell" size="medium" component="span">
        <WorksWith addOn={addOn} />
      </Body>
      <span role="cell">
        <Having names={having} />
      </span>
    </div>
  );
}

/** The choice of layout, Grid or List, kept by this browser. */
function LayoutChoice({ layout, onLayout }: { layout: Layout; onLayout: (layout: Layout) => void }) {
  return (
    <SegmentedButton
      aria-label="Layout"
      className="w-auto shrink-0"
      disallowEmptySelection
      selectedKeys={[layout]}
      onSelectionChange={(keys) => onLayout(keys.has('list') ? 'list' : 'grid')}
    >
      <Segment id="grid" classNames={SEGMENT} className="flex-none basis-auto">
        <LayoutGrid aria-hidden="true" size={16} />
        Grid
      </Segment>
      <Segment id="list" classNames={SEGMENT} className="flex-none basis-auto">
        <List aria-hidden="true" size={16} />
        List
      </Segment>
    </SegmentedButton>
  );
}

/**
 * The Library's Add-ons: each add-on Nemia builds in, in a grid of cards or a list of rows, as this browser last chose, each opening its
 * page. An add-on is attached from the command line for now, as its page says.
 */
export function AddOnsPage() {
  const { data } = useSuspenseQuery(addOnsQuery);
  const factories = useQuery(factoriesQuery).data;
  const [layout, setLayout] = useState(keptLayout);
  const having = (addOn: AddOn) => factories && havingAddOn(addOn.metadata.name, factories);
  return (
    <article className="flex flex-col gap-6" data-add-ons-page data-layout={layout}>
      <div className="flex flex-wrap items-center gap-4">
        <CatalogLine />
        <span className="grow" />
        <LayoutChoice
          layout={layout}
          onLayout={(next) => {
            setLayout(next);
            store(LAYOUT_KEY, next);
          }}
        />
      </div>
      {data.length === 0 && (
        <Body size="medium" component="p" className="text-on-surface-variant" data-add-ons-none>
          Nemia builds in no add-on.
        </Body>
      )}
      {layout === 'grid' ? (
        <div className="grid gap-5 @3xl/page:grid-cols-2 @5xl/page:grid-cols-3">
          {data.map((addOn) => (
            <AddOnCard key={addOn.metadata.name} addOn={addOn} having={having(addOn)} />
          ))}
        </div>
      ) : (
        <div role="table" aria-label="Add-ons" className="flex flex-col">
          {data.map((addOn) => (
            <AddOnRow key={addOn.metadata.name} addOn={addOn} having={having(addOn)} />
          ))}
        </div>
      )}
    </article>
  );
}
