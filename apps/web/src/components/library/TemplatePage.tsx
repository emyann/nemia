import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { CutButton, GraphMark, TextLink, ReadTrouble } from '@/components/look';
import { Reading } from 'ui/parts';
import { Body, Skeleton } from 'ui/ds';
import { addOnsQuery } from '@/lib/api/addOns';
import { factoriesQuery } from '@/lib/api/factories';
import { templateAgentsQuery, templateQuery, templateWorkflowsQuery } from '@/lib/api/templates';
import { sourceParts } from '@/lib/api/catalogSource';
import { addOnsFor, madeFrom, offeredTemplates } from '@/lib/packages';
import { gatesOf } from '@/lib/stepTags';
import { PackageHead, PackageProblems, PackageRow, PackageSection, ReadBeside } from './PackageParts';

/** Each workflow of the template: its name, what it is for, and its shape. Read once the page is drawn. */
function Workflows({ name }: { name: string }) {
  const read = useQuery(templateWorkflowsQuery(name));
  if (read.data === undefined)
    return read.isError ? (
      <ReadTrouble what="its workflows" error={read.error} />
    ) : (
      <Reading label="Reading workflows…" className="flex flex-col gap-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </Reading>
    );
  return read.data.map((workflow) => (
    <PackageRow key={workflow.metadata.name} data-template-workflow={workflow.metadata.name}>
      <Body size="large" component="span" className="font-mono">
        {workflow.metadata.name}
      </Body>
      {workflow.spec.description && (
        <Body size="medium" component="p" className="text-on-surface-variant">
          {workflow.spec.description}
        </Body>
      )}
      <div className="pt-2">
        <GraphMark
          size="s"
          arrows
          workflow={{
            graph: workflow.status.graph,
            gates: gatesOf(workflow.status.steps.map((step) => ({ name: step.name, spec: { gate: step.spec.gate ?? null } }))),
          }}
        />
      </div>
    </PackageRow>
  ));
}

/** Each agent of the template, with its role. */
function Agents({ name }: { name: string }) {
  const { data: agents, error } = useQuery(templateAgentsQuery(name));
  if (agents === undefined)
    return error ? (
      <ReadTrouble what="its agents" error={error} />
    ) : (
      <Reading label="Reading agents…" className="grid gap-x-6 gap-y-3 @3xl/page:grid-cols-2">
        {[0, 1, 2, 3].map((at) => (
          <Skeleton key={at} className="h-8" />
        ))}
      </Reading>
    );
  return (
    <div className="grid gap-x-6 @3xl/page:grid-cols-2">
      {agents.map((agent) => (
        <PackageRow key={agent.metadata.name} data-template-agent={agent.metadata.name}>
          <Body size="medium" component="span" className="font-medium">
            {agent.metadata.name}
            {agent.spec.role && <span className="ml-3 font-normal text-on-surface-variant">{agent.spec.role}</span>}
          </Body>
        </PackageRow>
      ))}
    </div>
  );
}

/** A line of the aside's lists, or the word for none. */
function Listed({ items, none }: { items: readonly string[]; none: string }) {
  return (
    <Body size="medium" component="p" className={items.length === 0 ? 'text-on-surface-variant' : undefined}>
      {items.length === 0 ? none : items.join(', ')}
    </Body>
  );
}

/** The factories made from the template, each with its version, or that none is. */
function MadeFrom({ factories }: { factories: ReturnType<typeof madeFrom> }) {
  if (factories.length === 0) return <Listed items={[]} none="No factory is made from it." />;
  return factories.map((factory) => (
    <Body key={factory.name} size="medium" component="p" className="flex gap-3" data-made-from={factory.name}>
      <TextLink to="/factories/$factory/settings" params={{ factory: factory.name }} className="grow">
        {factory.name}
      </TextLink>
      <span className="font-mono text-on-surface-variant">{factory.version}</span>
    </Body>
  ));
}

/** The add-ons that go into the template, each with what it is, or that there is none. */
function AddOnsFor({ addOns }: { addOns: ReturnType<typeof addOnsFor> }) {
  if (addOns.length === 0) return <Listed items={[]} none="None yet." />;
  return addOns.map((addOn) => (
    <div key={addOn.metadata.name} className="flex flex-col pb-2" data-template-add-on={addOn.metadata.name}>
      <TextLink to="/add-ons/$addOn" params={{ addOn: addOn.metadata.name }} className="font-mono">
        {addOn.metadata.name}
      </TextLink>
      {addOn.spec.description && (
        <Body size="small" component="span" className="text-on-surface-variant">
          {addOn.spec.description}
        </Body>
      )}
    </div>
  ));
}

/**
 * A template's page in the Library: what it is, the way to make a factory from it where the form offers it, its workflows with their
 * shapes and its agents; beside them, the factories made from it, the add-ons for it, and what else it holds. Each problem that stops it
 * being applied is said under its head. One a catalog lists is marked with its catalog's trust label, and leads back to its catalog.
 * @param props.name The template's name, a catalog's as `<name>@<catalog>`.
 */
export function TemplatePage({ name }: { name: string }) {
  const { data: template } = useSuspenseQuery(templateQuery(name));
  const addOns = useQuery(addOnsQuery);
  const factories = useQuery(factoriesQuery);
  const { status } = template;
  const { name: own, catalog } = sourceParts(name);
  const creates = offeredTemplates([template]).length > 0 && (status.problems ?? []).length === 0;
  return (
    <article className="flex flex-col gap-8" data-template-page={name}>
      <PackageHead
        back={
          catalog === undefined ? (
            <TextLink to="/templates">Templates</TextLink>
          ) : (
            <TextLink to="/catalogs/$catalog" params={{ catalog }}>
              {catalog}
            </TextLink>
          )
        }
        name={own}
        version={template.spec.version}
        trust={status.catalog?.trust}
        line={template.spec.description}
        action={
          creates && (
            <CutButton to="/new-factory" search={{ template: name }}>
              Create a factory
            </CutButton>
          )
        }
      />
      <PackageProblems problems={status.problems} />
      <div className="grid items-start gap-9 @5xl/page:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <PackageSection title="Workflows">
            <Workflows name={name} />
          </PackageSection>
          <PackageSection title="Agents">
            <Agents name={name} />
          </PackageSection>
        </div>
        <aside className="flex min-w-0 flex-col gap-6">
          <PackageSection title="Factories">
            <ReadBeside read={factories} label="Reading factories…" what="the factories">
              {(read) => <MadeFrom factories={madeFrom(name, read)} />}
            </ReadBeside>
          </PackageSection>
          <PackageSection title="Add-ons for it">
            <ReadBeside read={addOns} label="Reading add-ons…" what="the add-ons">
              {(read) => <AddOnsFor addOns={addOnsFor(own, read)} />}
            </ReadBeside>
          </PackageSection>
          <PackageSection title="Skills">
            <Listed items={status.skills} none="None." />
          </PackageSection>
          <PackageSection title="Programs">
            <Listed items={status.programs} none="None." />
          </PackageSection>
          <PackageSection title="MCP servers">
            <Listed items={status.mcpServers} none="None." />
          </PackageSection>
        </aside>
      </div>
    </article>
  );
}
