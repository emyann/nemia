import { linkOptions, useRouter } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { stepLink } from '@/lib/factoryAddress';
import { cn } from '@/lib/utils';
import { Breadcrumb, Breadcrumbs } from '../ui/ds';

/** Where a level of a trail leads, as `linkOptions` gives a link: a route, its params, its search and its hash. */
type TrailTo = {
  readonly to: string;
  readonly params?: Readonly<Record<string, string>>;
  readonly search?: Readonly<Record<string, unknown>>;
  readonly hash?: string;
};

/** One level of a page's trail: its name, and where it leads; the last level is the page itself, which leads nowhere. */
type TrailLevel = { readonly name: string; readonly to?: TrailTo };

/** The kit's own chevron between two levels, as a mask: drawn before the level it leads to, so a line that wraps never ends in one. */
const CHEVRON = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
)}")`;

/** A level after the first, led to by the chevron. */
const LED =
  'not-first:before:size-4.5 not-first:before:shrink-0 not-first:before:bg-on-surface-variant not-first:before:content-[""] not-first:before:[mask:var(--chevron)_center/contain_no-repeat] rtl:before:-scale-x-100';

/**
 * Where a deep page is, in its head: the kit's `Breadcrumbs`, a level a link to its page, from the factory down to the page itself, which
 * is the last and no link. Each level's address is built by the router from its route (`buildLocation`), and the root's `RouterProvider`
 * navigates it, for a click and for Enter alike. A long name, a run's whole brief when it has no title, is cut to one line, whole on
 * hover; where the page is narrow the trail wraps between its levels. Its `levels` run from the factory's first to the page's own last.
 */
export function Trail({ levels }: { levels: readonly TrailLevel[] }) {
  const router = useRouter();
  return (
    <nav aria-label="Where you are" data-trail style={{ '--chevron': CHEVRON } as CSSProperties}>
      <Breadcrumbs>
        {levels.map((level, at) => (
          <Breadcrumb
            key={at}
            id={at}
            className={cn('min-w-0', LED)}
            classNames={{ link: 'min-w-0 @max-lg/page:min-h-8', separator: 'hidden' }}
            href={level.to && router.buildLocation(level.to).href}
          >
            <span className="block max-w-[32ch] truncate" title={level.name}>
              {level.name}
            </span>
          </Breadcrumb>
        ))}
      </Breadcrumbs>
    </nav>
  );
}

/**
 * The first level of a page under a factory's path: the factory, leading to its Runs; none at the store's level.
 *
 * @param factory the factory the page sits in, none at the store's level
 */
export const factoryLevel = (factory: string | undefined) =>
  (factory === undefined
    ? []
    : [{ name: factory, to: linkOptions({ to: '/factories/$factory', params: { factory } }) }]) satisfies TrailLevel[] as TrailLevel[];

/**
 * The Runs level: the factory's runs under its path, else every factory's.
 *
 * @param factory the factory the page sits in, none at the store's level
 */
export const runsLevel = (factory: string | undefined) => ({
  name: 'Runs',
  to: factory === undefined ? linkOptions({ to: '/runs' }) : linkOptions({ to: '/factories/$factory/runs', params: { factory } }),
});

/**
 * The level of one run, by its name, leading to its page: under the factory's path, else at the store's level.
 *
 * @param factory the factory the page sits in, none at the store's level
 * @param runId the run's id
 * @param name what the run is called, its id while it is still read
 */
export const runLevel = (factory: string | undefined, runId: string, name: string) => ({
  name,
  to:
    factory === undefined
      ? linkOptions({ to: '/runs/$runId', params: { runId } })
      : linkOptions({ to: '/factories/$factory/runs/$runId', params: { factory, runId } }),
});

/**
 * The level of a run's step, by its name, leading to its page (`stepLink`).
 *
 * @param factory the factory the page sits in, none at the store's level
 * @param runId the run's id
 * @param step the step's name
 * @param tries the try each step shows, as the address names it, kept in the link; none where it names none
 */
export const stepLevel = (factory: string | undefined, runId: string, step: string, tries: string | undefined) => ({
  name: step,
  to: stepLink(factory, runId, step, tries),
});

/**
 * The Inbox level: the factory's inbox under its path, else every factory's.
 *
 * @param factory the factory the page sits in, none at the store's level
 */
export const inboxLevel = (factory: string | undefined) => ({
  name: 'Inbox',
  to: factory === undefined ? linkOptions({ to: '/inbox' }) : linkOptions({ to: '/factories/$factory/inbox', params: { factory } }),
});
