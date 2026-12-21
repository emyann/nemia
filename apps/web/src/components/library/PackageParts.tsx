import type { ReactNode } from 'react';
import { Glyph, TEXT_LINK, type GlyphName } from '@/components/look';
import { ExternalLink } from 'lucide-react';
import { Body, Title, Label } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { DOCS_PAGES } from '@/lib/docs';
import { TrustTag } from './TrustTag';
import { countWords, type Brought } from '@/lib/packages';

/** The glyph of each kind of block a package brings. */
const KIND_GLYPHS: Record<Brought['kind'], GlyphName> = { workflows: 'workflows', agents: 'agents', skills: 'skills', programs: 'program' };

/** The mark of a package that comes with Nemia: the trust word `official`, drawn as a catalog's is, with its own meaning on hover. */
export function OfficialTag() {
  return <TrustTag trust="official" meaning="Comes with Nemia." />;
}

/** One line on a tab of Nemia's packages: they are the official ones, and the docs page that lists them. */
export function CatalogLine() {
  return (
    <Body size="small" component="p" className="m-0 text-on-surface-variant" data-catalog-line>
      Nemia's official packages, in every release.{' '}
      <a
        href={DOCS_PAGES.catalog}
        target="_blank"
        rel="noreferrer noopener"
        className={cn(TEXT_LINK, 'inline-flex items-center gap-1 underline')}
      >
        The catalog
        <ExternalLink aria-hidden className="size-3.5" />
      </a>
    </Body>
  );
}

/** What a package brings, each kind with its glyph and its count, or `none` where it brings nothing. */
export function BroughtLine({ brought, none = 'Brings no block' }: { brought: readonly Brought[]; none?: string }) {
  if (brought.length === 0)
    return (
      <Body size="medium" component="span" className="text-on-surface-variant">
        {none}
      </Body>
    );
  return (
    <span data-package-brings className="flex flex-wrap gap-x-4 gap-y-1">
      {brought.map((one) => (
        <Body key={one.kind} size="medium" component="span" className="inline-flex items-center gap-1.5" data-brings={one.kind}>
          <Glyph name={KIND_GLYPHS[one.kind]} size={18} className="text-on-surface-variant" />
          {countWords(one.count, one.kind)}
        </Body>
      ))}
    </span>
  );
}

/** A package's head on its own page: the way back to its tab, its name, version and origin, what it is, and its one action. */
export function PackageHead({
  back,
  name,
  version,
  line,
  action,
}: {
  back: ReactNode;
  name: string;
  version: string | undefined;
  line: string | undefined;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2">
        <Body size="small" component="div">
          {back}
        </Body>
        <div className="flex flex-wrap items-center gap-3">
          <Title size="large" component="h1" className="break-all">
            {name}
          </Title>
          {version !== undefined && (
            <Body size="medium" component="span" className="font-mono text-on-surface-variant">
              {version}
            </Body>
          )}
          <OfficialTag />
        </div>
        {line !== undefined && (
          <Body size="large" component="p" className="max-w-3xl">
            {line}
          </Body>
        )}
      </div>
      {action}
    </header>
  );
}

/** A titled section of a package's page, its heading in the look's small caps. */
export function PackageSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col">
      <Label size="large" component="h2" className="mb-2 text-on-surface-variant uppercase">
        {title}
      </Label>
      {children}
    </section>
  );
}

/** A row of a package's section, under a hairline. */
export function PackageRow({ children, ...rest }: { children: ReactNode; [data: `data-${string}`]: string }) {
  return (
    <div {...rest} className="flex min-w-0 flex-col gap-1 border-t border-outline-variant py-3">
      {children}
    </div>
  );
}

/** Each problem that stops a package being read or applied, in the failure's ink. */
export function PackageProblems({ problems }: { problems: readonly string[] | undefined }) {
  if (problems === undefined || problems.length === 0) return null;
  return (
    <ul data-package-problems className="flex flex-col gap-1">
      {problems.map((problem) => (
        <Body key={problem} size="small" component="li" className="text-error">
          {problem}
        </Body>
      ))}
    </ul>
  );
}
