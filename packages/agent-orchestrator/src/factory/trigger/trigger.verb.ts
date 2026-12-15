/**
 * A factory's own card triggers, written by `nemia apply -f trigger.yaml -n <factory>` and taken back by `untrigger`: entries
 * of the command table the api
 * serves as a Trigger's writes, `/api/namespaces/:namespace/triggers/:name`, each judged by the wiring (`wiringRefusal`) through `wire`.
 * The trigger of the time kind is the factory's schedule, written by `nemia apply -f schedule.yaml -n <factory>`.
 */
import { Effect, Schema } from 'effect';
import { type Handled } from '../../command/entry.verb.ts';
import { wire } from '../wiring/wire.verb.ts';
import { triggerSelectorRefusal, untriggeredRefusal, type CardTrigger } from '../factory.ts';
import { Invalid, NotFound } from '../../refusal/refusal.ts';
import { selectorsRefusal } from '../../watch/selector.ts';

/**
 * What `nemia apply -f trigger.yaml -n <factory>` takes: the factory, the trigger's name, its labelSelector, and the workflow a
 * card naming none goes to.
 */
export const TriggerInput = Schema.Struct({
  factory: Schema.String,
  name: Schema.String,
  labelSelector: Schema.String,
  to: Schema.String,
});
export type TriggerInput = typeof TriggerInput.Type;

/** What `nemia delete triggers/<name> -n <factory>` takes: the factory, and the name of its own trigger taken back. */
export const UntriggerInput = Schema.Struct({ factory: Schema.String, name: Schema.String });
export type UntriggerInput = typeof UntriggerInput.Type;

/** What `nemia apply -f trigger.yaml -n <factory>` answers: the file written, the trigger, and the one it replaced, or null. */
type Triggered = { file: string; trigger: CardTrigger; replaced: CardTrigger | null };

/** `nemia apply -f trigger.yaml -n <factory>`: a card trigger, which queues each card of the factory its selector selects. */
export const FACTORY_TRIGGER: Handled<Triggered, TriggerInput> = {
  input: TriggerInput,
  handler: ({ factory, name, labelSelector, to }) =>
    Effect.gen(function* () {
      const bad = selectorsRefusal([labelSelector]);
      if (bad !== undefined)
        return yield* Effect.fail(
          new Invalid({
            message: triggerSelectorRefusal(bad),
            details: { kind: 'Trigger', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.labelSelector' }] },
          }),
        );
      const trigger: CardTrigger = {
        selector: labelSelector.trim(),
        target: { kind: 'Workflow', name: to },
        since: new Date().toISOString(),
      };
      const { was, file } = yield* wire(factory, { verb: 'trigger', name, trigger });
      return { file, trigger, replaced: was.triggers?.[name] ?? null } satisfies Triggered;
    }),
};

/** `nemia delete triggers/<name> -n <factory>`: a factory's own card trigger taken back. */
export const FACTORY_UNTRIGGER: Handled<{ file: string; cleared: CardTrigger }, UntriggerInput> = {
  input: UntriggerInput,
  handler: ({ factory, name }) =>
    Effect.gen(function* () {
      const { was, file } = yield* wire(factory, { verb: 'untrigger', name });
      const cleared = was.triggers?.[name];
      if (cleared === undefined)
        return yield* Effect.fail(
          new NotFound({
            message: untriggeredRefusal(factory, name, Object.keys(was.triggers ?? {})),
            details: { kind: 'Trigger', name },
          }),
        );
      return { file, cleared };
    }),
};
