/**
 * The Library's packages as the api serves them, for the stories of its Templates and Add-ons pages and of each one's page
 * (`Pages/TemplatesPage`, `Pages/TemplatePage`, `Pages/AddOnsPage`, `Pages/AddOnPage`): two add-ons of the invented template `mill`
 * (`applied.ts`), one that inserts a step and adds to another, one that names no template and only brings blocks, typed by `objects`'
 * own `AddOn`, so a key the api renames fails the typecheck here; and a factory made from `mill` that has the first
 * (`packagesSeeded`, each read under its query's key).
 */
import type { AddOn, Template } from 'objects';
import { addOnQuery, addOnsQuery } from '../../src/lib/api/addOns';
import { factoriesQuery } from '../../src/lib/api/factories';
import { templateAgentsQuery, templateQuery, templateWorkflowsQuery, templatesQuery } from '../../src/lib/api/templates';
import { AGENTS, MILL, WORKFLOWS, millFactory } from './applied';
import { seeded } from './proposals';

/** When the fixtures were made. */
const AT = '2026-12-20T10:00:00.000Z';

/** An add-on for `mill`: a step inserted before its packing, and what it adds to the pouring. */
export const INSPECT: AddOn = {
  apiVersion: 'nemia/v1',
  kind: 'AddOn',
  metadata: { name: 'inspect', creationTimestamp: AT, resourceVersion: '1' },
  spec: {
    version: '1.2.0',
    description: 'An inspector looks at every cast before it is packed, and sends back what is cracked.',
    needs: { nemia: '>=1.88', template: { name: 'mill', version: '>=2.0.0' } },
    settings: { strict: { type: 'boolean', description: 'Whether a hairline crack sends the cast back.', default: false } },
    hires: { 'cast/inspect': 'inspector' },
    insert: [{ workflow: ['cast'], node: 'inspect', before: 'pack' }],
    extend: { 'cast/pour': { checks: [{ name: 'temperature' }], skills: ['weigh'] } },
  },
  status: { source: 'inspect', digest: 'sha256:2', workflows: [], agents: ['inspector'], skills: ['spot-a-crack'], programs: [] },
};

/** An add-on for any factory: it inserts nothing and brings a workflow and its agent. */
export const LEDGER: AddOn = {
  apiVersion: 'nemia/v1',
  kind: 'AddOn',
  metadata: { name: 'ledger', creationTimestamp: AT, resourceVersion: '1' },
  spec: { version: '0.3.0', description: 'Keeps a ledger of what every run spent, a line a run.', blocks: { workflows: ['ledger'] } },
  status: { source: 'ledger', digest: 'sha256:3', workflows: ['ledger'], agents: ['clerk'], skills: [], programs: [] },
};

/** The factory made from `mill`, with `inspect` attached. */
export const MILL_FACTORY = (() => {
  const factory = millFactory();
  return { ...factory, template: { ...factory.template, source: 'mill', addOns: [{ name: 'inspect', version: '1.2.0' }] } } as typeof factory;
})();

/** A factory made from `mill` with no add-on. */
export const FORGE_FACTORY = (() => {
  const factory = millFactory({ name: 'forge' });
  return { ...factory, template: { ...factory.template, source: 'mill' } } as typeof factory;
})();

/** A factory made by hand: it has no template. */
export const BENCH_FACTORY = { ...millFactory({ name: 'bench' }), template: null } as ReturnType<typeof millFactory>;

/** The empty template a factory made from none stands on: it reads with no problem and brings nothing. */
const BLANK: Template = {
  ...MILL,
  metadata: { ...MILL.metadata, name: 'blank' },
  spec: { ...MILL.spec, version: '1.0.0', description: 'An empty factory.', parameters: {} },
  status: { ...MILL.status, workflows: [], agents: [], skills: [], programs: [], mcpServers: [] },
};

/**
 * Every read of the Library's packages, under its query's key: the add-ons `addOns`, `mill`, its workflows and agents, `blank` read by
 * its name alone, the factories.
 * @param addOns The add-ons the Library lists.
 * @param factories The factories the board lists.
 */
export const packagesSeeded = (
  addOns: readonly AddOn[] = [INSPECT, LEDGER],
  factories: readonly ReturnType<typeof millFactory>[] = [MILL_FACTORY],
) =>
  seeded([
    [templatesQuery.queryKey, [MILL]],
    [templateQuery('mill').queryKey, MILL],
    [templateWorkflowsQuery('mill').queryKey, WORKFLOWS],
    [templateAgentsQuery('mill').queryKey, AGENTS],
    [templateQuery('blank').queryKey, BLANK],
    [templateWorkflowsQuery('blank').queryKey, []],
    [templateAgentsQuery('blank').queryKey, []],
    [addOnsQuery.queryKey, addOns],
    ...addOns.map((addOn) => [addOnQuery(addOn.metadata.name).queryKey, addOn] as [readonly unknown[], unknown]),
    [factoriesQuery.queryKey, factories],
  ]);
