import { useState } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { AddOn } from 'objects';
import { CutFrame, TextLink } from '@/components/look';
import { Glyph } from 'ui/parts';
import { Body } from 'ui/ds';
import { addOnsQuery } from '@/lib/api/addOns';
import { factoriesQuery } from '@/lib/api/factories';
import { broughtOf, fitOf, havingAddOn, placesOf, type Place } from '@/lib/packages';
import { store } from '@/lib/stored';
import { AddOnMark } from './AddOnMark';
import { LayoutChoice, keptLayout } from './LayoutChoice';
import { BroughtLine, CatalogLine, OfficialTag, PackageProblems, ReadBeside, type BesideRead } from './PackageParts';

/** The key the browser keeps the layout under: Grid until a person picks List. */
const LAYOUT_KEY = 'nemia.addons.layout';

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

/** The factories that have an add-on, or None, once they are read. */
function Having({ names }: { names: BesideRead<readonly string[]> }) {
  return (
    <Body size="medium" component="div" className="inline-flex items-center gap-1.5" data-add-on-factories>
      <Glyph name="factory" size={18} className="text-on-surface-variant" />
      <ReadBeside read={names} label="Reading factories…">
        {(read) => <span className={read.length ? undefined : 'text-on-surface-variant'}>{read.join(', ') || 'None'}</span>}
      </ReadBeside>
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

/**
 * One add-on as a card: its mark and name, what it is, where its steps go, what it brings, what it works with and the factories that have
 * it.
 */
function AddOnCard({ addOn, having }: { addOn: AddOn; having: BesideRead<readonly string[]> }) {
  return (
    <CutFrame className="h-full">
      <article data-add-on={addOn.metadata.name} className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-center gap-3">
          <AddOnMark addOn={addOn} />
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

/** One add-on as a row of the list: its mark, name and line, what it adds, what it works with and the factories that have it. */
function AddOnRow({ addOn, having }: { addOn: AddOn; having: BesideRead<readonly string[]> }) {
  return (
    <div
      role="row"
      data-add-on={addOn.metadata.name}
      className="grid items-start gap-x-6 gap-y-2 border-t border-outline-variant py-4 @3xl/page:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div role="cell" className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <AddOnMark addOn={addOn} />
          <NameLine addOn={addOn} />
        </div>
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

/**
 * The Library's Add-ons: each add-on Nemia builds in, in a grid of cards or a list of rows, as this browser last chose, each opening its
 * page. An add-on is attached from the command line for now, as its page says.
 */
export function AddOnsPage() {
  const { data } = useSuspenseQuery(addOnsQuery);
  const factories = useQuery(factoriesQuery);
  const [layout, setLayout] = useState(() => keptLayout(LAYOUT_KEY));
  const having = (addOn: AddOn) => ({
    isError: factories.isError,
    error: factories.error,
    data: factories.data && havingAddOn(addOn.metadata.name, factories.data),
  });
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
