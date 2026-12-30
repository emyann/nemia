/**
 * The Library's packages as the api serves them, for the stories of its Templates and Add-ons pages and of each one's page
 * (`Pages/TemplatesPage`, `Pages/TemplatePage`, `Pages/AddOnsPage`, `Pages/AddOnPage`): two add-ons of the invented template `mill`
 * (`applied.ts`), one that inserts a step and adds to another, one that names no template and only brings blocks, typed by `objects`'
 * own `AddOn`, so a key the api renames fails the typecheck here; and a factory made from `mill` that has the first
 * (`packagesSeeded`, each read under its query's key). `PICTURED` and `WIDE` name a picture of their own, invented, which `iconHandler`
 * serves as the api does.
 */
import { http, HttpResponse } from 'msw';
import type { AddOn, Template } from 'objects';
import { addOnQuery, addOnsQuery } from '../../src/lib/api/addOns';
import { factoriesQuery } from '../../src/lib/api/factories';
import { templateAgentsQuery, templateQuery, templateWorkflowsQuery, templatesQuery } from '../../src/lib/api/templates';
import { AGENTS, MILL, WORKFLOWS, millFactory } from './applied';
import { seeded } from './proposals';
import { MILL_LISTED, MILL_SOURCE } from './templates';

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

/** An invented picture, square, whose ink follows the ground it is drawn on. */
const SQUARE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>.ink{fill:#1d1d2b}@media (prefers-color-scheme:dark){.ink{fill:#f4f1ff}}</style><circle cx="16" cy="16" r="15" fill="#2f9e8f"/><path class="ink" d="M9 17l5 5 10-12-3-2-7 9-3-3z"/></svg>';

/** An invented picture four times as wide as it is tall. */
const BROAD =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 24"><rect width="96" height="24" rx="4" fill="#d9622b"/><circle cx="16" cy="12" r="6" fill="#fff3d6"/><path d="M32 8h52v3H32zm0 6h36v3H32z" fill="#fff3d6"/></svg>';

/** `addOn` with a picture of its own, `picture`. */
const picturedAs = (addOn: AddOn, picture: string) =>
  ({
    ...addOn,
    spec: { ...addOn.spec, icon: { path: 'icon.svg' } },
    status: { ...addOn.status, icon: { mediaType: 'image/svg+xml', size: picture.length } },
  }) satisfies AddOn;

/** `inspect` with a square picture. */
export const PICTURED = picturedAs(INSPECT, SQUARE);

/** An add-on named at length with a wide picture. */
export const WIDE = picturedAs({ ...LEDGER, metadata: { ...LEDGER.metadata, name: 'kiln-temperature-ledger' } }, BROAD);

/** Serves the picture of `PICTURED` and of `WIDE`, and a 404 for any other add-on's. */
export const iconHandler = http.get('/api/addons/:name/icon', ({ params }) => {
  const picture = new Map([
    [PICTURED.metadata.name, SQUARE],
    [WIDE.metadata.name, BROAD],
  ]).get(String(params.name));
  return picture === undefined
    ? new HttpResponse(null, { status: 404 })
    : new HttpResponse(picture, { headers: { 'content-type': 'image/svg+xml' } });
});

/**
 * The marks drawn in `canvas` once each picture among them has loaded, as their kind and the size of their box.
 * @param canvas Where the story is drawn.
 */
export const marksIn = async (canvas: HTMLElement) => {
  await Promise.all([...canvas.querySelectorAll<HTMLImageElement>('[data-add-on-mark] img')].map((picture) => picture.decode()));
  return [...canvas.querySelectorAll('[data-add-on-mark]')].map((mark) => {
    const { width, height } = mark.getBoundingClientRect();
    return [mark.getAttribute('data-add-on-mark'), width, height];
  });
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
  spec: { ...MILL.spec, version: '1.0.0', description: 'An empty factory.', settings: {} },
  status: { ...MILL.status, workflows: [], agents: [], skills: [], programs: [], mcpServers: [] },
};

/** `mill` of alice-packages with a default for its every setting: the api reads the workflows and agents of no other. */
const MILL_FILLED: Template = {
  ...MILL_LISTED,
  spec: { ...MILL_LISTED.spec, settings: { ...MILL_LISTED.spec.settings, region: { type: 'string', description: 'Where the mill stands.', default: 'eu' } } },
};

/** The workflow and the agent of `mill` of alice-packages. */
const GRIND = WORKFLOWS.slice(0, 1).map((one) => ({ ...one, metadata: { ...one.metadata, name: 'grind' } }));
const MILLER = AGENTS.slice(0, 1).map((one) => ({ ...one, metadata: { ...one.metadata, name: 'miller' } }));

/**
 * Every read of the Library's packages, under its query's key: the add-ons `addOns`, `mill`, its workflows and agents, `blank` read by
 * its name alone, a catalog's `mill` with its own, the factories.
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
    [templateQuery(MILL_SOURCE).queryKey, MILL_FILLED],
    [templateWorkflowsQuery(MILL_SOURCE).queryKey, GRIND],
    [templateAgentsQuery(MILL_SOURCE).queryKey, MILLER],
    [addOnsQuery.queryKey, addOns],
    ...addOns.map((addOn) => [addOnQuery(addOn.metadata.name).queryKey, addOn] as [readonly unknown[], unknown]),
    [factoriesQuery.queryKey, factories],
  ]);
