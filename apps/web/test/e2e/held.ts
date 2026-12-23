import type { Page, Route } from 'playwright';

/**
 * Holds every GET of `pathname` the page makes from now on, so a visit reads what the page says while it waits; the function returned lets
 * those held go on to the api, and every one after them.
 * @param page The page whose reads are held.
 * @param pathname The path of the api the reads ask, whatever their query.
 * @param asked Called with the address of each read as it is asked.
 */
export async function heldRead(page: Page, pathname: string, asked: (url: URL) => void = () => undefined) {
  let resolve = () => {};
  const promise = new Promise<void>((done) => (resolve = done));
  const hold = async (route: Route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    asked(new URL(route.request().url()));
    await promise;
    return route.continue();
  };
  await page.route((url) => url.pathname === pathname, hold);
  return () => resolve();
}
