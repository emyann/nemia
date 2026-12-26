/**
 * Where a recorded write leads on the board (`writtenHref`): the page of what it wrote, where the board has one. Pure.
 */
import { DEFAULT_NAMESPACE, type AuditObjectRef } from 'objects';
import { namespaceOf } from './factories.ts';

/** A page of the board, as the router's link takes it. */
type WrittenLink =
  | { readonly to: '/runs/$runId'; readonly params: { readonly runId: string } }
  | { readonly to: '/runs/$runId/steps/$step'; readonly params: { readonly runId: string; readonly step: string } }
  | { readonly to: '/runs/$runId/steps/$step/session'; readonly params: { readonly runId: string; readonly step: string } }
  | { readonly to: '/inbox/$name'; readonly params: { readonly name: string } }
  | { readonly to: '/factories/$factory/inbox/$name'; readonly params: { readonly factory: string; readonly name: string } }
  | { readonly to: '/factories/$factory/proposals/$name'; readonly params: { readonly factory: string; readonly name: string } }
  | { readonly to: '/factories/$factory/roles'; readonly params: { readonly factory: string } }
  | { readonly to: '/factories/$factory/agents/$agent'; readonly params: { readonly factory: string; readonly agent: string } }
  | { readonly to: '/factories/$factory/settings'; readonly params: { readonly factory: string } }
  | { readonly to: '/tokens'; readonly params?: undefined }
  | { readonly to: '/roles'; readonly params?: undefined };

/** What a write names: its factory, its object, and the step and the part of it, each undefined where it names none. */
type Named = {
  readonly factory: string;
  readonly name: string;
  readonly step: string | undefined;
  readonly subresource: string | undefined;
};

/**
 * The page of each kind of object that has one of its own: a run, a run's step, or its session for words said to it; a card, in the default
 * factory's inbox or its own's.
 */
const PAGE_OF: Readonly<Record<string, (named: Named) => WrittenLink>> = {
  runs: ({ name, step, subresource }) =>
    step === undefined
      ? { to: '/runs/$runId', params: { runId: name } }
      : { to: subresource === 'say' ? '/runs/$runId/steps/$step/session' : '/runs/$runId/steps/$step', params: { runId: name, step } },
  cards: ({ factory, name }) =>
    factory === DEFAULT_NAMESPACE
      ? { to: '/inbox/$name', params: { name } }
      : { to: '/factories/$factory/inbox/$name', params: { factory, name } },
  proposals: ({ factory, name }) => ({ to: '/factories/$factory/proposals/$name', params: { factory, name } }),
  factories: ({ name }) => ({ to: '/factories/$factory/settings', params: { factory: name } }),
};

/** The page that lists each kind of object with none of its own, by the factory it is in. */
const LIST_OF: Readonly<Record<string, (factory: string) => WrittenLink>> = {
  tokens: () => ({ to: '/tokens' }),
  roles: (factory) => ({ to: '/factories/$factory/roles', params: { factory } }),
  rolebindings: (factory) => ({ to: '/factories/$factory/roles', params: { factory } }),
  clusterroles: () => ({ to: '/roles' }),
  clusterrolebindings: () => ({ to: '/roles' }),
};

/**
 * The page of what a write was aimed at (`PAGE_OF`), else the page that lists it (`LIST_OF`), or none where the board has neither or the
 * write deleted it whole. An agent has a page in the factory it was written in, and none is led to for the library's.
 * @param ref What the write was aimed at.
 * @param verb The write's verb: a delete leaves nothing to open, but one of a part (`subresource`: a run's hold) leaves its whole.
 */
export function writtenHref(ref: AuditObjectRef | undefined, verb: string) {
  if (ref === undefined || (verb === 'delete' && ref.subresource === undefined)) return null;
  const { resource, name, step, namespace } = ref;
  const factory = namespaceOf(namespace);
  if (resource === 'agents' && name !== undefined && namespace !== undefined)
    return { to: '/factories/$factory/agents/$agent', params: { factory, agent: name } } satisfies WrittenLink;
  if (name !== undefined && PAGE_OF[resource] !== undefined)
    return PAGE_OF[resource]({ factory, name, step, subresource: ref.subresource });
  return LIST_OF[resource]?.(factory) ?? null;
}
