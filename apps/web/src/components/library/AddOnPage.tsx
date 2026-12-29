import { useState } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { AddOn } from 'objects';
import { Pending } from 'ui/parts';
import { TextLink } from '@/components/look';
import { Body, Button } from 'ui/ds';
import { addOnQuery } from '@/lib/api/addOns';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { addOnOffer } from '@/lib/addOnOffer';
import { broughtOf, extendsOf, fitOf, placesOf } from '@/lib/packages';
import type { AddOnOfferOf } from '../../../contracts/add-on-offer.contract';
import { AddOnMark } from './AddOnMark';
import { AddOnSheet } from './AddOnSheet';
import { BroughtLine, PackageHead, PackageProblems, PackageRow, PackageSection } from './PackageParts';

/** The blocks an add-on brings, by kind, each with its names. */
function Brings({
  status,
}: {
  status: { workflows: readonly string[]; agents: readonly string[]; skills: readonly string[]; programs: readonly string[] };
}) {
  const kinds = (['workflows', 'agents', 'skills', 'programs'] as const).filter((kind) => status[kind].length > 0);
  if (kinds.length === 0)
    return (
      <Body size="medium" component="p" className="text-on-surface-variant">
        No block of its own.
      </Body>
    );
  return kinds.map((kind) => (
    <PackageRow key={kind} data-add-on-brings={kind}>
      <Body size="medium" component="span" className="capitalize text-on-surface-variant">
        {kind}
      </Body>
      <Body size="medium" component="span" className="font-mono">
        {status[kind].join(', ')}
      </Body>
    </PackageRow>
  ));
}

/** The sheet an Add or Remove press opened: the factory and what it was offered. */
type Opened = { readonly factory: string; readonly offer: ReturnType<AddOnOfferOf> };

/**
 * One factory's row: the press it is offered, Add, or Remove with the version it holds, or, while a change filed to it is being applied,
 * that wait in their place.
 * @param props.addOn The add-on's name.
 * @param props.factory The factory.
 * @param props.onOpen Opens the sheet on what the row offers.
 */
function FactoryRow({ addOn, factory, onOpen }: { addOn: string; factory: Factory; onOpen: (opened: Opened) => void }) {
  const offer = addOnOffer(addOn, factory);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1" data-add-on-factory={factory.name} data-offer={offer.kind}>
      <TextLink to="/factories/$factory/settings" params={{ factory: factory.name }} className="min-w-0 truncate">
        {factory.name}
      </TextLink>
      {factory.apply === 'applying' ? (
        <div role="status" data-applying className="ml-auto flex min-h-10 items-center gap-2">
          <Pending />
          <Body size="medium" component="span">
            Applying…
          </Body>
        </div>
      ) : (
        <>
          {offer.kind === 'remove' && (
            <Body size="small" component="span" className="font-mono text-on-surface-variant">
              {offer.version}
            </Body>
          )}
          <Button variant="outlined" size="small" className="ml-auto" onPress={() => onOpen({ factory: factory.name, offer })}>
            {offer.kind === 'remove' ? 'Remove' : 'Add'}
          </Button>
        </>
      )}
    </div>
  );
}

/**
 * Beside an add-on's sections: what it works with, and each factory with what it is offered (`FactoryRow`). A press opens the sheet
 * that previews and files it.
 * @param props.addOn The add-on.
 * @param props.factories Every factory.
 */
function AddOnAside({ addOn, factories }: { addOn: AddOn; factories: readonly Factory[] }) {
  const fit = fitOf(addOn);
  const name = addOn.metadata.name;
  const [opened, open] = useState<Opened | null>(null);
  return (
    <aside className="flex min-w-0 flex-col gap-6">
      <PackageSection title="Works with">
        <Body size="medium" component="p">
          {fit === null ? (
            'Any factory'
          ) : (
            <>
              <TextLink to="/templates/$template" params={{ template: fit.name }} className="font-mono">
                {fit.name}
              </TextLink>
              {fit.version !== undefined && <span className="ml-2 font-mono text-on-surface-variant">{fit.version}</span>}
            </>
          )}
        </Body>
        {addOn.spec.needs?.nemia !== undefined && (
          <Body size="small" component="p" className="text-on-surface-variant">
            Nemia <span className="font-mono">{addOn.spec.needs.nemia}</span>
          </Body>
        )}
      </PackageSection>
      <PackageSection title="Factories">
        {factories.length === 0 ? (
          <Body size="medium" component="p" className="text-on-surface-variant">
            No factory yet.
          </Body>
        ) : (
          factories.map((factory) => <FactoryRow key={factory.name} addOn={name} factory={factory} onOpen={open} />)
        )}
      </PackageSection>
      {opened !== null && <AddOnSheet addOn={name} factory={opened.factory} offer={opened.offer} onClose={() => open(null)} />}
    </aside>
  );
}

/**
 * An add-on's page in the Library: what it is; each step it inserts and where; what it adds to each step of the template; the blocks it
 * brings and the settings it declares. Beside them, what it works with and the factories that have it. Each problem that stops it
 * being read is said under its head.
 * @param props.name The add-on's name.
 */
export function AddOnPage({ name }: { name: string }) {
  const { data: addOn } = useSuspenseQuery(addOnQuery(name));
  const factories = useQuery(factoriesQuery).data ?? [];
  const places = placesOf(addOn);
  const extensions = extendsOf(addOn);
  const settings = Object.entries(addOn.spec.settings ?? {});
  return (
    <article className="flex flex-col gap-8" data-add-on-page={name}>
      <PackageHead
        back={<TextLink to="/add-ons">Add-ons</TextLink>}
        mark={<AddOnMark addOn={addOn} />}
        name={name}
        version={addOn.spec.version}
        line={addOn.spec.description}
      />
      <PackageProblems problems={addOn.status.problems} />
      <div className="grid items-start gap-9 @5xl/page:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-8">
          {places.length > 0 && (
            <PackageSection title="Inserts">
              {places.map((place) => (
                <PackageRow key={place.node} data-add-on-place={place.node}>
                  <Body size="large" component="span" className="font-mono">
                    {place.node}
                  </Body>
                  <Body size="medium" component="span" className="text-on-surface-variant">
                    {place.side === 'after' ? 'After' : 'Before'} <span className="font-mono">{place.step}</span>, in{' '}
                    {place.workflows.join(' and ')}
                  </Body>
                </PackageRow>
              ))}
            </PackageSection>
          )}
          {extensions.length > 0 && (
            <PackageSection title="Adds to">
              {extensions.map((extension) => (
                <PackageRow key={extension.step} data-add-on-extends={extension.step}>
                  <Body size="large" component="span" className="font-mono">
                    {extension.step}
                  </Body>
                  <Body size="medium" component="span" className="text-on-surface-variant">
                    {extension.adds.join(', ')}
                  </Body>
                </PackageRow>
              ))}
            </PackageSection>
          )}
          <PackageSection title="Brings">
            <BroughtLine brought={broughtOf(addOn.status)} none="" />
            <Brings status={addOn.status} />
          </PackageSection>
          {settings.length > 0 && (
            <PackageSection title="Settings">
              {settings.map(([key, setting]) => (
                <PackageRow key={key} data-add-on-setting={key}>
                  <Body size="medium" component="span" className="font-mono">
                    {key}
                    {setting.default !== undefined && <span className="ml-3 text-on-surface-variant">= {String(setting.default)}</span>}
                  </Body>
                  <Body size="small" component="p" className="max-w-3xl text-on-surface-variant">
                    {setting.description}
                  </Body>
                </PackageRow>
              ))}
            </PackageSection>
          )}
        </div>
        <AddOnAside addOn={addOn} factories={factories} />
      </div>
    </article>
  );
}
