import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { AddOn, Template } from 'objects';
import { CutFrame, Glyph, TextLink, type GlyphName } from '@/components/look';
import { Body, Label } from '@/components/ui/ds';
import { addOnsQuery } from '@/lib/api/addOns';
import { factoriesQuery } from '@/lib/api/factories';
import { templatesQuery } from '@/lib/api/templates';
import { addOnsFor, countWords, madeFrom, offeredTemplates } from '@/lib/packages';
import { CatalogLine, OfficialTag, PackageProblems } from './PackageParts';

/** One fact of a template's card: its glyph, its heading and what it says. */
function Fact({ glyph, title, children }: { glyph: GlyphName; title: string; children: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1" data-template-fact={title}>
      <span className="flex items-center gap-2 text-on-surface-variant">
        <Glyph name={glyph} size={16} />
        <Label size="large" component="span" className="uppercase">
          {title}
        </Label>
      </span>
      <Body size="medium" component="span">
        {children}
      </Body>
    </div>
  );
}

/**
 * One template, as a card: its name (a link to its page), version and origin, what it is, and what it brings, the add-ons for it and
 * the factories made from it; each problem that stops it being applied.
 */
function TemplateCard({ template, addOns, factories }: { template: Template; addOns: readonly AddOn[]; factories: number | undefined }) {
  const { name } = template.metadata;
  const { status } = template;
  return (
    <CutFrame>
      <article data-template={name} className="flex flex-col gap-5 px-6 pt-5 pb-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <Body size="large" component="span" className="font-mono">
              <TextLink to="/templates/$template" params={{ template: name }}>
                {name}
              </TextLink>
            </Body>
            {template.spec.version !== undefined && (
              <Body size="medium" component="span" className="font-mono text-on-surface-variant">
                {template.spec.version}
              </Body>
            )}
            <OfficialTag />
          </div>
          {template.spec.description !== undefined && (
            <Body size="large" component="p" className="max-w-3xl">
              {template.spec.description}
            </Body>
          )}
          <PackageProblems problems={status.problems} />
        </div>
        <div className="grid gap-x-7 gap-y-4 border-t border-outline-variant pt-4 @lg/page:grid-cols-2 @3xl/page:grid-cols-4">
          <Fact glyph="workflows" title="Workflows">
            {status.workflows.join(', ') || 'None'}
          </Fact>
          <Fact glyph="agents" title="Agents">
            {`${countWords(status.agents.length, 'agents')}, ${countWords(status.skills.length, 'skills')}`}
          </Fact>
          <Fact glyph="step" title="Add-ons">
            {addOns.length === 0 ? 'None' : addOns.map((one) => one.metadata.name).join(', ')}
          </Fact>
          <Fact glyph="factory" title="Factories">
            {factories === undefined ? '…' : factories === 0 ? 'None' : countWords(factories, 'factories')}
          </Fact>
        </div>
      </article>
    </CutFrame>
  );
}

/**
 * The Library's Templates: each template Nemia builds in that a factory can be made from, as a card that opens its page, and the way to
 * make a factory from one. The add-ons and factories are read beside it, and their facts wait on them.
 */
export function TemplatesPage() {
  const { data } = useSuspenseQuery(templatesQuery);
  const addOns = useQuery(addOnsQuery).data ?? [];
  const factories = useQuery(factoriesQuery).data;
  return (
    <article className="flex flex-col gap-6" data-templates-page>
      <CatalogLine />
      {offeredTemplates(data).map((template) => (
        <TemplateCard
          key={template.metadata.name}
          template={template}
          addOns={addOnsFor(template.metadata.name, addOns)}
          factories={factories && madeFrom(template.metadata.name, factories).length}
        />
      ))}
      <Body size="medium" component="p" className="text-on-surface-variant">
        A factory is made from one template or from none: <TextLink to="/welcome/factory">Create a factory</TextLink>.
      </Body>
    </article>
  );
}
