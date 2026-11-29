/**
 * The handlers of a person's labels on a run or a card, edited as `kubectl label` spells it: no entry of the command table, since the
 * general `label` verb reaches the Run's `labels` action and the Card's `labels` verb (`objects`' Api), whose handlers call these by
 * their exported names; the body a `LabelEdit`, `labels` the edits and `overwrite`.
 */
import { Effect, Schema } from 'effect';
import { checked, type Handled } from '../command/entry.verb.ts';
import { LabelEdit, type Labelled } from 'objects';
import { labelCard, labelRun } from './labels.verb.ts';

/** The refusal of an edit that names none: what an edit says, and the verb that takes it. */
const NO_EDITS =
  'An edit of labels names at least one: key=value to set a key, key- to remove one (nemia label <resource>/<name> team=core).';

/** What `nemia label runs/<run>` takes: the run, and the edit as the api is sent it (`objects`' `LabelEdit`: `labels`, `overwrite`). */
export const LabelRunInput = Schema.Struct({ runId: Schema.String, ...LabelEdit.fields });
export type LabelRunInput = typeof LabelRunInput.Type;

/**
 * `nemia label runs/<run>`: a run's person labels edited — in flight, waiting or finished — and written beside its record. The feed's lines
 * written after it carry the new labels; those before keep theirs.
 */
export const LABEL_RUN: Handled<Labelled, LabelRunInput> = {
  input: LabelRunInput,
  handler: (input) =>
    Effect.andThen(checked(input.labels.length ? null : NO_EDITS), () =>
      labelRun(input.runId, [...input.labels], input.overwrite === true),
    ),
};

/** What `nemia label cards/<name>`'s handler takes: the card's name, and `objects`' `LabelEdit` — the edits, and `overwrite`. */
export const LabelCardInput = Schema.Struct({ name: Schema.String, ...LabelEdit.fields });
export type LabelCardInput = typeof LabelCardInput.Type;

/** `nemia label cards/<name>`: a card's `labels:` edited, every other key and its body kept; the run it starts is created with them. */
export const LABEL_CARD: Handled<Labelled, LabelCardInput> = {
  input: LabelCardInput,
  handler: ({ name, labels, overwrite }) => Effect.suspend(() => labelCard(name, [...labels], overwrite === true)),
};
