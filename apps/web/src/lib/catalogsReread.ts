import { QueryObserver, type QueryClient, type QueryObserverResult } from '@tanstack/react-query';
import { CATALOGS_KEY } from './api/catalogSource.ts';
import { factoriesQuery, type Factory } from './api/factories.ts';

/**
 * The factory `name` of a read of the factories, undefined while it is not listed or the list could not be read again: what was filed to
 * it is then still waited for.
 * @param read The factories' read as it stands.
 * @param name The factory's name.
 */
export const factoryIn = (read: Pick<QueryObserverResult<readonly Factory[]>, 'data' | 'isError'>, name: string) =>
  read.isError ? undefined : read.data?.find((one) => one.name === name);

/**
 * Reads the catalogs again after an add was filed to `factory`: at once, and once more when the factory has applied it or held it. It
 * watches the factories itself, so a person who closes the sheet meanwhile leaves no page with the counts from before.
 * @param client The board's query client, whose factories were read again after the filing.
 * @param factory The factory the add was filed to.
 */
export function rereadCatalogs(client: QueryClient, factory: string) {
  const reread = () => void client.invalidateQueries({ queryKey: CATALOGS_KEY });
  reread();
  const observer = new QueryObserver(client, factoriesQuery);
  const waits = () => (factoryIn(observer.getCurrentResult(), factory)?.apply ?? 'applying') === 'applying';
  if (!waits()) return;
  const leave = observer.subscribe(() => {
    if (waits()) return;
    leave();
    reread();
  });
}
