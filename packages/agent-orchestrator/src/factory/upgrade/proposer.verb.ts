/**
 * Where `nemia factory resolve` proposes an owner's resolution: a service its handler yields (`ResolutionProposer`), given the factory,
 * the objects its conflicts' choices compose (an owner's spec, none for a removal, and the hires an agent's removal fires),
 * which proposes them at the version
 * each is at now, by the caller the session's token names, and answers the proposal's name. A service rather than an import: the
 * proposals' programs read the Factory object, which reads the command table that holds resolve, so resolve reaching them by an import
 * would close a cycle; the command line gives it where it runs a command (`withResolutionProposer`, `proposed.verb.ts`, in `cli/main.ts`).
 * Its default refuses, naming the command line, for a program composed without it.
 */
import { Context, Effect } from 'effect';
import type { ResolutionKind } from '../../../contracts/resolution.contract.ts';
import { Invalid, type Refusal } from '../../refusal/refusal.ts';
import type { EngineService } from '../../runtime-client.ts';
import type { PlaceService } from '../../place/place.store.ts';
import type { StoreRoot } from '../../config/root.store.ts';
import type { StoreConfig } from '../../config/config.store.ts';

/**
 * An owner's resolution proposed: each of `objects`, of the factory `factory`, written as its `spec` or removed where it is none, in one
 * proposal with the one-line `title` and the Markdown `body` it says of itself; the proposal's name.
 */
export type ResolutionProposed = (
  factory: string,
  objects: readonly { readonly kind: ResolutionKind; readonly name: string; readonly spec: unknown }[],
  title: string,
  body: string,
) => Effect.Effect<string, Refusal, EngineService | PlaceService | StoreRoot | StoreConfig>;

/** The proposer `nemia factory resolve` hands an owner's resolution to: refused where the program was composed without one. */
export const ResolutionProposer = Context.Reference<ResolutionProposed>('agent-orchestrator/ResolutionProposer', {
  defaultValue: () => (factory) =>
    Effect.fail(
      new Invalid({
        message:
          'nemia factory resolve proposes a resolution only from the command line, where a template is a folder on the machine: type nemia factory resolve <name> <conflict> --ours|--theirs|--file <path>.',
        details: { kind: 'Factory', name: factory },
      }),
    ),
});
