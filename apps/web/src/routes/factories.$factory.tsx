import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, defaultStringifySearch, redirect } from '@tanstack/react-router';
import { routeLink } from '@/components/nav/routeLink';
import { placeHref } from '@/components/nav/nav';
import { Button, Card, CardContent, Title } from '@/components/ui/ds';
import { factoryPlacesQuery } from '@/lib/api/factories';
import { storeQuery } from '@/lib/api/store';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

export const Route = createFileRoute('/factories/$factory')({
  /**
   * A factory's address opens its Runs: waits for the factories as places (`factoryPlacesQuery`, the list alone, no factory's lines) and,
   * where the name is one of them, redirects to the factory's Runs in place of its history entry, the address's search kept whole. A name
   * no factory has is left to the page, which says so.
   */
  loader: async ({ context, params, location }) => {
    const factories = await context.queryClient.ensureQueryData(factoryPlacesQuery);
    if (factories.some((f) => f.name === params.factory))
      throw redirect({ href: `${placeHref('runs', params.factory)}${defaultStringifySearch(location.search)}`, replace: true });
  },
  staticData: { frame: 'bleed' },
  component: FactoryPage,
  errorComponent: ({ error }) => <ReadTrouble what="the factories" error={error} className="p-4" />,
});

/**
 * A name the api lists no factory by says so, how to make it, and leads back to the Factories: no route of the api is asked about it.
 * A listed name never draws: its loader redirects to its Runs.
 */
function FactoryPage() {
  const { factory: name } = Route.useParams();
  useSuspenseQuery(factoryPlacesQuery);
  return <NoSuchFactory name={name} />;
}

/** A button to a route, as the router draws its links (`routeLink`). */
const RouterLinkButton = routeLink(Button);

/** A name no factory has: say so, how to make it (`fileFactory`, as the api answers it), and lead back to the Factories. */
function NoSuchFactory({ name }: { name: string }) {
  const { data: store } = useQuery(storeQuery);
  return (
    <div className="flex h-[calc(100svh-var(--frame-top)-var(--frame-lines)-var(--frame-foot))] items-center justify-center p-6">
      <Card variant="outlined" className="w-full max-w-sm" classNames={{ content: 'gap-4' }} data-no-factory={name}>
        <CardContent
          headline={
            <Title size="medium" component="h2">
              No factory named {name}
            </Title>
          }
          supportingText={
            <>
              The factories are listed on the Factories page. Make one named {name} from the command line
              {store ? (
                <>
                  {' '}
                  with <code>{store.fileFactory}</code>
                </>
              ) : null}
              .
            </>
          }
          actions={
            <RouterLinkButton to="/" variant="outlined" size="xsmall">
              Go to Factories
            </RouterLinkButton>
          }
          classNames={{ header: 'mb-0', actions: 'mt-0 justify-start' }}
        />
      </Card>
    </div>
  );
}
