/** The runs of the factory that are not finished, read from the api page by page. */
import type { Nemia } from '@nemia/sdk';
import type { ServedRun } from './served.ts';

/** A page of a list, as the api serves one. */
type Page = { readonly items: readonly ServedRun[]; readonly metadata?: { readonly continue?: string } };

/**
 * What reads the runs of a factory that are not finished, as the api serves them now.
 * @param call Whose runs, and the calls of Nemia they are read by.
 */
export const unfinishedOf =
  ({ factory, nemia }: { readonly factory: string; readonly nemia: Nemia }) =>
  async () => {
    const items: ServedRun[] = [];
    for (let next: string | undefined = ''; next !== undefined;) {
      const asked = new URLSearchParams({ fieldSelector: 'status.state!=finished', ...(next === '' ? {} : { continue: next }) });
      const page = (await nemia.request('GET', `/api/namespaces/${encodeURIComponent(factory)}/runs?${asked.toString()}`)) as Page;
      items.push(...page.items);
      next = page.metadata?.continue || undefined;
    }
    return items;
  };
