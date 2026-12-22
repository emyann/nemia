import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { CutButton, GraphMark, TextLink } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { addOnsQuery } from '@/lib/api/addOns';
import { factoriesQuery } from '@/lib/api/factories';
import { templateAgentsQuery, templateQuery, templateWorkflowsQuery } from '@/lib/api/templates';
import { addOnsFor, madeFrom, offeredTemplates } from '@/lib/packages';
import { gatesOf } from '@/lib/stepTags';
import { PackageHead, PackageProblems, PackageRow, PackageSection } from './PackageParts';

/** Each workflow of the template: its name, what it is for, and its shape. Read once the page is drawn. */
function Workflows({ name }: { name: string }) {
  const read = useQuery(templateWorkflowsQuery(name));
  if (read.data === undefined)
    return (
      <Body size="medium" component="p" className="text-on-surface-variant">
        {read.isError ? 'Its workflows could not be read.' : 'Reading its workflows…'}
      </Body>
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
      <div className="max-w-full overflow-x-auto pt-2">
        <GraphMark
          size="s"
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
  const agents = useQuery(templateAgentsQuery(name)).data ?? [];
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

/**
 * A template's page in the Library: what it is, the way to make a factory from it where the form offers it, its workflows with their
 * shapes and its agents; beside them, the factories made from it, the add-ons for it, and what else it holds. Each problem that stops it
 * being applied is said under its head.
 * @param props.name The template's name.
 */
export function TemplatePage({ name }: { name: string }) {
  const { data: template } = useSuspenseQuery(templateQuery(name));
  const addOnsRead = useQuery(addOnsQuery).data;
  const factoriesRead = useQuery(factoriesQuery).data;
  const addOns = addOnsFor(name, addOnsRead ?? []);
  const factories = madeFrom(name, factoriesRead ?? []);
  const { status } = template;
  const creates = offeredTemplates([template]).length > 0 && (status.problems ?? []).length === 0;
  return (
    <article className="flex flex-col gap-8" data-template-page={name}>
      <PackageHead
        back={<TextLink to="/templates">Templates</TextLink>}
        name={name}
        version={template.spec.version}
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
            {factories.length === 0 ? (
              <Listed items={[]} none={factoriesRead === undefined ? '…' : 'No factory is made from it.'} />
            ) : (
              factories.map((factory) => (
                <Body key={factory.name} size="medium" component="p" className="flex gap-3" data-made-from={factory.name}>
                  <TextLink to="/factories/$factory/settings" params={{ factory: factory.name }} className="grow">
                    {factory.name}
                  </TextLink>
                  <span className="font-mono text-on-surface-variant">{factory.version}</span>
                </Body>
              ))
            )}
          </PackageSection>
          <PackageSection title="Add-ons for it">
            {addOns.length === 0 ? (
              <Listed items={[]} none={addOnsRead === undefined ? '…' : 'None yet.'} />
            ) : (
              addOns.map((addOn) => (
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
              ))
            )}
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
