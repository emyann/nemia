/**
 * The add-ons Nemia builds in (`GET /api/addons`), each `objects`' `AddOn` as the api serves it: what it inserts and extends, what it
 * brings and the template it goes into. Read by the Library's Add-ons and an add-on's page. Not polled: they change with Nemia's version.
 */
import { queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import { AddOn, AddOnList } from 'objects';
import { call, listed, read } from './objects.ts';
import { everyPage } from './read.ts';

/** The add-ons Nemia builds in, in the order the api lists them (`GET /api/addons`, every page). */
export const addOnsQuery = queryOptions({
  queryKey: ['addons'],
  queryFn: async () =>
    (await everyPage((asked) => call((c) => c.addOns.listAll({ query: asked }).pipe(Effect.flatMap(listed)), read(AddOnList)))).items,
});

/**
 * The add-on `name` Nemia builds in.
 * @param name The add-on's name.
 */
export const addOnQuery = (name: string) =>
  queryOptions({ queryKey: ['addons', name], queryFn: () => call((c) => c.addOns.get({ params: { name } }), read(AddOn)) });

/**
 * Where an add-on's own picture is read from, or null where it names none, or one that is refused.
 * @param addOn The add-on.
 */
export const iconOf = (addOn: AddOn) =>
  addOn.status.icon === undefined ? null : `/api/addons/${encodeURIComponent(addOn.metadata.name)}/icon`;
