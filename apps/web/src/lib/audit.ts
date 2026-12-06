/**
 * Where a recorded write leads on the board (`writtenHref`): the page of what it wrote, where the board has one. Pure.
 */
import { DEFAULT_NAMESPACE, type AuditObjectRef } from 'objects';
import { namespaceOf } from './factories.ts';

/** A page of the board, as the router's link takes it. */
type WrittenLink =
  | { readonly to: '/runs/$runId'; readonly params: { readonly runId: string } }
  | { readonly to: '/runs/$runId/steps/$step'; readonly params: { readonly runId: string; readonly step: string } }
  | { readonly to: '/inbox/$name'; readonly params: { readonly name: string } }
  | { readonly to: '/factories/$factory/inbox/$name'; readonly params: { readonly factory: string; readonly name: string } }
  | { readonly to: '/factories/$factory/proposals/$name'; readonly params: { readonly factory: string; readonly name: string } }
  | { readonly to: '/factories/$factory/roles'; readonly params: { readonly factory: string } }
  | { readonly to: '/tokens'; readonly params?: undefined }
  | { readonly to: '/roles'; readonly params?: undefined };

/**
 * The page of what a write was aimed at, or none where the board has no page for it or the write deleted it: a run, or a run's step; a
 * card, in the default factory's inbox or its own factory's; a proposal; the Tokens page; a factory's roles and their bindings, or the
 * store-wide Roles.
 * @param ref What the write was aimed at.
 * @param verb The write's verb: a delete leaves nothing to open.
 */
export function writtenHref(ref: AuditObjectRef | undefined, verb: string) {
  if (ref === undefined || verb === 'delete') return null;
  const { resource, name, step } = ref;
  const factory = namespaceOf(ref.namespace);
  if (resource === 'runs' && name !== undefined)
    return (
      step === undefined
        ? { to: '/runs/$runId', params: { runId: name } }
        : { to: '/runs/$runId/steps/$step', params: { runId: name, step } }
    ) satisfies WrittenLink;
  if (resource === 'cards' && name !== undefined)
    return (
      factory === DEFAULT_NAMESPACE
        ? { to: '/inbox/$name', params: { name } }
        : { to: '/factories/$factory/inbox/$name', params: { factory, name } }
    ) satisfies WrittenLink;
  if (resource === 'proposals' && name !== undefined)
    return { to: '/factories/$factory/proposals/$name', params: { factory, name } } satisfies WrittenLink;
  if (resource === 'tokens') return { to: '/tokens' } satisfies WrittenLink;
  if (resource === 'roles' || resource === 'rolebindings')
    return { to: '/factories/$factory/roles', params: { factory } } satisfies WrittenLink;
  if (resource === 'clusterroles' || resource === 'clusterrolebindings') return { to: '/roles' } satisfies WrittenLink;
  return null;
}
