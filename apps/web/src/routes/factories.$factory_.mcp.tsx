import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { FactoryServers } from '@/components/factory/FactoryServers';
import { ServersFromYourLibrary } from '@/components/factory/ServersFromYourLibrary';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body } from '@/components/ui/ds';
import { factoriesQuery, factoryServersQuery } from '@/lib/api/factories';

/**
 * A factory's MCP servers, at /factories/$factory/mcp: `$factory_` draws it on its own, as its settings are. It waits for the factories,
 * then prefetches the servers' states of a factory a person made; the default factory and a name no factory has ask for none. The servers
 * are prefetched because that read spawns a harness session, which the loader makes once per visit rather than on each render. The query
 * never goes stale (`factoryServersQuery`), so the loader reads it as stale on entering the page (`OPENED`) and the section's mount reads
 * nothing again; a preload, on a link's hover, reads none, since the page it would read for is not open.
 */
export const Route = createFileRoute('/factories/$factory_/mcp')({
  staticData: { frame: 'reading' },
  loader: async ({ context, params, cause }) => {
    const factories = await context.queryClient.ensureQueryData(factoriesQuery);
    if (factories.some((f) => f.name === params.factory && !f.default) && cause !== 'preload')
      await context.queryClient.prefetchQuery({ ...factoryServersQuery(params.factory), staleTime: OPENED[cause] });
  },
  component: FactoryMcp,
  errorComponent: ({ error }) => <ReadTrouble what="the factories" error={error} className="p-4" />,
});

/**
 * How old the servers' states may be for the loader to keep them: none on entering the page, which reads them once, and any while the
 * page stays open (a search or a reload of the route's own), which leaves the read to Check again.
 */
const OPENED = { enter: 0, stay: Infinity } as const;

/**
 * The factory's MCP page: its own servers, then the servers it uses from your library; or the line that says there is no such factory,
 * or that the default one keeps no servers.
 */
function FactoryMcp() {
  const { factory: name } = Route.useParams();
  const { data: factories } = useSuspenseQuery(factoriesQuery);
  const factory = factories.find((f) => f.name === name);
  if (factory === undefined)
    return (
      <Body size="medium" data-no-factory={name} colorRole="on-surface-variant">
        No factory is named {name}: every factory is listed on Home.
      </Body>
    );
  if (factory.default)
    return (
      <Body size="medium" data-default-factory colorRole="on-surface-variant">
        The default factory has no file, so it keeps no MCP servers: they are kept by the factories a person makes.
      </Body>
    );
  return (
    <div className="flex flex-col gap-8">
      <FactoryServers name={name} />
      <ServersFromYourLibrary factory={name} />
    </div>
  );
}
