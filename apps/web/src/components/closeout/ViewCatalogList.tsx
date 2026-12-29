import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ViewCatalog } from 'objects';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from 'ui/ds';
import { Reading, ReadingLines } from 'ui/parts';
import { ReadTrouble } from '@/components/look';
import { viewCatalogQuery } from '@/lib/api/views';
import { fieldTypeWord } from '@/lib/schemaFields';

/** Which half of the catalog a list draws. */
type Listed = 'parts' | 'shapes';

/** What each list is called. */
const TITLES = { parts: 'Parts', shapes: 'Shapes' } as const satisfies Record<Listed, string>;

/**
 * What a view or a schema may be written with, beside the box it is written in: the catalog's parts, or its shapes, folded at first and
 * read from the api once opened.
 */
export function ViewCatalogList({ list }: { list: Listed }) {
  const [open, setOpen] = useState(false);
  const catalog = useQuery({ ...viewCatalogQuery, enabled: open });
  return (
    <Disclosure isExpanded={open} onExpandedChange={setOpen} data-view-catalog={list}>
      <DisclosureTrigger>{TITLES[list]}</DisclosureTrigger>
      <DisclosurePanel>
        {catalog.data ? (
          list === 'parts' ? (
            <Parts parts={catalog.data.parts} />
          ) : (
            <Shapes shapes={catalog.data.shapes} />
          )
        ) : catalog.error ? (
          <ReadTrouble what={`the ${list}`} error={catalog.error} size="small" />
        ) : (
          <Reading label={`Reading the ${list}…`}>
            <ReadingLines widths={['w-1/2', 'w-2/3', 'w-1/3']} className="gap-2" />
          </Reading>
        )}
      </DisclosurePanel>
    </Disclosure>
  );
}

/** One entry of the catalog: its name, what it is for, and what goes with it, one under the other where narrow. */
function Entry({ name, said, children }: { name: string; said: string; children?: ReactNode }) {
  return (
    <li className="grid min-w-0 gap-x-4 gap-y-0.5 @md/catalog:grid-cols-[8rem_minmax(0,1fr)]">
      <Body component="span" size="small" colorRole="on-surface" className="font-mono wrap-anywhere">
        {name}
      </Body>
      <div className="min-w-0">
        <Body component="p" size="small" className="m-0">
          {said}
        </Body>
        {children}
      </div>
    </li>
  );
}

/** Entries of the catalog in a column, laid out by the room they have. */
function Entries({ children }: { children: ReactNode }) {
  return (
    <div className="@container/catalog">
      <ul className="m-0 flex list-none flex-col gap-3 p-0">{children}</ul>
    </div>
  );
}

/** The names of a part's props. */
const propsOf = ({ props }: ViewCatalog['parts'][number]) => {
  const { properties } = props;
  return typeof properties === 'object' && properties !== null ? Object.keys(properties) : [];
};

/** The parts a view writes, each with its props and their types; then those Nemia alone draws, each placed by a field's name. */
function Parts({ parts }: { parts: ViewCatalog['parts'] }) {
  return (
    <div className="flex flex-col gap-4">
      <Entries>
        {parts
          .filter((part) => part.written)
          .map((part) => (
            <Entry key={part.part} name={part.part} said={part.said}>
              {propsOf(part).map((prop) => (
                <Body component="p" size="small" key={prop} className="m-0 font-mono wrap-anywhere">
                  {prop}: {fieldTypeWord(part.props, prop, undefined)}
                </Body>
              ))}
            </Entry>
          ))}
      </Entries>
      <section aria-label="By name" className="flex flex-col gap-2">
        <Label size="medium" className="uppercase">
          By name
        </Label>
        <Body component="p" size="small" className="m-0">
          Place these with <code className="font-mono">{'field:<name>'}</code>.
        </Body>
        <Entries>
          {parts
            .filter((part) => !part.written)
            .map((part) => (
              <Entry key={part.part} name={part.part} said={part.said} />
            ))}
        </Entries>
      </section>
    </div>
  );
}

/** The shapes a schema's field may name by `x-shape`, each with the part that draws it. */
function Shapes({ shapes }: { shapes: ViewCatalog['shapes'] }) {
  return (
    <Entries>
      {shapes.map(({ shape, said, part }) => (
        <Entry key={shape} name={shape} said={said}>
          <Body component="p" size="small" className="m-0 font-mono wrap-anywhere">
            {part}
          </Body>
        </Entry>
      ))}
    </Entries>
  );
}
