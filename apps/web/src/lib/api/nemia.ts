/**
 * Nemia, the store's own agent (`GET /api/nemia`, `GET /api/nemia/memory`, one fact with `?fact=`), read through the objects' client as
 * `objects` says it (`NemiaStatus`, `NemiaMemory`): where she is, her session, each binding that names her, and the facts she keeps,
 * read and never written. What turns her on is a RoleBinding like any agent's (`bindNemia`).
 */
import { queryOptions } from '@tanstack/react-query';
import { NemiaStatus as NemiaStatusAnswer, NemiaMemory as NemiaMemoryAnswer } from 'objects';
import type { TurnOnBinding } from '../../../contracts/nemia-turn-on.contract.ts';
import { pace } from '../feed.ts';
import { retryUnlessGone } from './gone.ts';
import { call, read, roleBindings } from './objects.ts';

/** Where Nemia is: her session, what she cost and each binding that names her (`objects`' `NemiaStatus`). */
export type NemiaStatus = typeof NemiaStatusAnswer.Type;

/** The facts she keeps, and the words of the one asked (`objects`' `NemiaMemory`). */
export type NemiaMemory = typeof NemiaMemoryAnswer.Type;

/** What her ended sessions cost: dollars, and how many were measured and not. */
export type Spend = NonNullable<NemiaStatus['spend']>;

/** A binding that names her: the factory it is in (null for a ClusterRoleBinding), its name and the role it gives her. */
export type NemiaBinding = NemiaStatus['bindings'][number];

/** Where Nemia is: polled at `pace`, the keeper's beat, since the feed says nothing of her session. */
export const nemiaQuery = queryOptions({
  queryKey: ['nemia', 'status'],
  queryFn: () => call((c) => c.nemia.status(), read(NemiaStatusAnswer)),
  refetchInterval: () => pace(5_000),
});

/** The facts she keeps, by name: polled slowly, since only her session writes them. */
export const nemiaMemoryQuery = queryOptions({
  queryKey: ['nemia', 'memory'],
  queryFn: () => call((c) => c.nemia.memory({ query: {} }), read(NemiaMemoryAnswer)),
  refetchInterval: () => pace(30_000),
});

/**
 * One fact's words, read when a person opens it, never polled: a fact she no longer keeps is said at once (`retryUnlessGone`).
 * @param name The fact's name.
 */
export const nemiaFactQuery = (name: string) =>
  queryOptions({
    queryKey: ['nemia', 'memory', name],
    queryFn: () => call((c) => c.nemia.memory({ query: { fact: name } }), read(NemiaMemoryAnswer)),
    retry: retryUnlessGone,
  });

/**
 * Writes the RoleBinding `nemia` in each factory of `bindings`, naming the agent `nemia` and the built-in ClusterRole the binding says,
 * one after another: a refusal stops at the factory it came from and rejects with the api's words, the earlier ones written.
 * @param bindings What a press of Turn on writes (`nemiaTurnOn`): a factory and a role each.
 */
export const bindNemia = async (bindings: readonly TurnOnBinding[]) => {
  for (const { factory, role } of bindings)
    await roleBindings.put(factory, 'nemia', {
      roleRef: { kind: 'ClusterRole', name: role },
      subjects: [{ kind: 'Agent', name: 'nemia' }],
    });
};

/**
 * Takes back a RoleBinding that names her in `factory`: she is left alone there once none does.
 * @param factory The factory the binding is in.
 * @param binding The binding's name.
 */
export const unbindNemia = (factory: string, binding: string) => roleBindings.remove(factory, binding);
