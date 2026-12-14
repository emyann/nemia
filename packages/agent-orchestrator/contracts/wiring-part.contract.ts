/**
 * The served object a refusal of a change of a factory's wiring names (agent-orchestrator, `wiringPart` in
 * `src/factory/factory.store.ts`), as its `details.kind` and `details.name` (`packages/agent-orchestrator/CLAUDE.md`, *Refusals*): the
 * part the change writes, as the api serves it. An attach or a detach changes the factory's own list of workflows, so it names the
 * `Factory`; a hire or a fire names the `Hire` of its step, `<workflow>.<step>`; a schedule or an unschedule the `Schedule` of its
 * workflow; a trigger or an untrigger the `Trigger` of its name. The refusal itself, and its words, are `wiringRefusal`'s.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Kind } from 'objects';
import type { WiringChange } from './wiring.contract.ts';

/** The kinds a change of wiring writes: the factory's own list of workflows, or one of its parts the api serves. */
export type WiringPartKind = Extract<Kind, 'Factory' | 'Hire' | 'Schedule' | 'Trigger'>;

/** The served object a change of wiring writes, by its kind and its name. */
export type WiringPart = { readonly kind: WiringPartKind; readonly name: string };

/**
 * The name of the Hire of a step written `<workflow>/<step>`, as the api serves it: `<workflow>.<step>`, the first slash a dot
 * (`hireNamed`, `src/factory/hire/hire.ts`). A key with no slash is its own name.
 */
const hireNameOf = (step: string) => {
  const at = step.indexOf('/');
  return at < 0 ? step : `${step.slice(0, at)}.${step.slice(at + 1)}`;
};

const wiringPartSpec = spec<(factory: string, change: WiringChange) => WiringPart>({
  ensures: {
    workflowsAreTheFactorys: {
      description: "An attach or a detach changes the factory's own list of workflows, so its refusal names the Factory",
      condition: ({ input: [factory, change], output }) =>
        (change.verb !== 'attach' && change.verb !== 'detach') || (output.kind === 'Factory' && output.name === factory),
    },
    hireNamesItsStep: {
      description: 'A hire or a fire names the Hire of its step, <workflow>.<step>',
      condition: ({ input: [, change], output }) =>
        (change.verb !== 'hire' && change.verb !== 'fire') || (output.kind === 'Hire' && output.name === hireNameOf(change.step)),
    },
    scheduleNamesItsWorkflow: {
      description: 'A schedule or an unschedule names the Schedule of its workflow',
      condition: ({ input: [, change], output }) =>
        (change.verb !== 'schedule' && change.verb !== 'unschedule') ||
        (output.kind === 'Schedule' && output.name === change.workflow),
    },
    triggerNamesItself: {
      description: 'A trigger or an untrigger names the Trigger of its name',
      condition: ({ input: [, change], output }) =>
        (change.verb !== 'trigger' && change.verb !== 'untrigger') || (output.kind === 'Trigger' && output.name === change.name),
    },
  },
});

/** `wiringPart`'s type, which the function in `src/factory/factory.store.ts` takes. */
export type WiringPartOf = Implementation<typeof wiringPartSpec>;
