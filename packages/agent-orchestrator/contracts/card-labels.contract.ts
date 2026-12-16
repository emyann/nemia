/**
 * Whether the labels of a card the stats review proposes fit its factory's own label settings
 * (`packages/agent-orchestrator/workflows/stats-review/cards.ts`, read by its `cards` check): `cardLabelsVerdict`, the card's labels,
 * each already read as a key and a value, held to the factory's `requiredLabels` and `labelValues` (`FactorySpec`), served by
 * `nemia get factories/<factory> -o json`.
 *
 * So a card the review files is one its factory takes as it stands: every key the factory requires is there, a key whose values the
 * factory names has one of them, and no key the factory names nowhere is added. A factory that names none gets cards with no labels.
 * A label not spelled `<key>=<value>` is refused before this, by `cards.ts`, and never reaches it.
 *
 * The words of a refusal are `cards.ts`'s, never these laws': only which refusal is due, and at which label.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One label of a card, read: its key and its value. */
export type CardLabel = { readonly key: string; readonly value: string };

/** The values the factory names for one label key (one entry of `labelValues`). */
export type KeyValues = { readonly key: string; readonly values: readonly string[] };

/**
 * The factory's label settings, as `FactorySpec` serves them: `required`, its `requiredLabels`, empty where it names none; `values`, its
 * `labelValues` as one entry a key, empty where it names none.
 */
export type FactoryLabels = { readonly required: readonly string[]; readonly values: readonly KeyValues[] };

/**
 * Why a card's labels are not filed: `twice` (the label's key is given by an earlier label), `unnamed` (the factory names its key
 * nowhere), `value` (the factory names values for its key, and this is none of them), `missing` (a key the factory requires is on no
 * label).
 */
export type CardLabelRefusal = 'twice' | 'unnamed' | 'value' | 'missing';

/** The card's labels fit, or refused and why, with the index of the label refused: -1 for `missing`, which is no one label's. */
export type CardLabelsVerdict =
  | { readonly kind: 'labelled' }
  | { readonly kind: 'refused'; readonly reason: CardLabelRefusal; readonly label: number };

const at = (labels: readonly CardLabel[], i: number) => labels.find((_, j) => j === i);
const repeats = (labels: readonly CardLabel[], i: number) => labels.slice(0, i).some((l) => l.key === at(labels, i)?.key);
const valuesOf = (rules: FactoryLabels, key: string) => rules.values.find((v) => v.key === key);
const named = (rules: FactoryLabels, key: string) => rules.required.includes(key) || valuesOf(rules, key) !== undefined;
const badValue = (rules: FactoryLabels, label: CardLabel) => {
  const values = valuesOf(rules, label.key);
  return values !== undefined && !values.values.includes(label.value);
};
const sound = (labels: readonly CardLabel[], rules: FactoryLabels, i: number) => {
  const label = at(labels, i);
  return label !== undefined && !repeats(labels, i) && named(rules, label.key) && !badValue(rules, label);
};
const allSound = (labels: readonly CardLabel[], rules: FactoryLabels) => labels.every((_, i) => sound(labels, rules, i));
const missing = (labels: readonly CardLabel[], rules: FactoryLabels) => rules.required.some((k) => !labels.some((l) => l.key === k));
const inRange = (labels: readonly CardLabel[], i: number) => Number.isInteger(i) && i >= 0 && i < labels.length;
const refusedAs = (v: CardLabelsVerdict, reason: CardLabelRefusal) => v.kind === 'refused' && v.reason === reason;

const cardLabelsSpec = spec<(labels: readonly CardLabel[], rules: FactoryLabels) => CardLabelsVerdict>({
  requires: ({ input: [, rules] }) => rules.values.every((v, i) => !rules.values.slice(0, i).some((w) => w.key === v.key)),
  ensures: {
    labelledExactly: {
      description:
        "A card's labels are filed exactly when no key is given twice, every key is one the factory names, every value is one the factory names for its key where it names any, and every key the factory requires is given",
      condition: ({ input: [labels, rules], output }) =>
        (output.kind === 'labelled') === (allSound(labels, rules) && !missing(labels, rules)),
    },
    nothingNamedNoLabels: {
      description: 'In a factory that names no label key, a card is filed only with no labels',
      condition: ({ input: [labels, rules], output }) =>
        rules.required.length > 0 || rules.values.length > 0 || (output.kind === 'labelled') === (labels.length === 0),
    },
    missingOnlyOverSoundLabels: {
      description: 'A missing required key is the refusal only where every label given is sound, and it names no label',
      condition: ({ input: [labels, rules], output }) =>
        !refusedAs(output, 'missing') ||
        (output.kind === 'refused' && output.label === -1 && allSound(labels, rules) && missing(labels, rules)),
    },
    firstFaultIsRefused: {
      description: 'A refusal at a label is the first label that is not sound: every label before it is',
      condition: ({ input: [labels, rules], output }) =>
        output.kind === 'labelled' || output.label < 0 || labels.slice(0, output.label).every((_, i) => sound(labels, rules, i)),
    },
  },
});

/**
 * The laws of `cardLabelsVerdict` that name the label of a refusal, held by a test (test/stats-review-cards.test.ts) and not by the
 * verifier: tsverify 0.10.3 leaves each `bounded` (out of work, 20 to 40 s), the label read back by its index, its key's values and its
 * repeats. No function takes an `Implementation` of it; the test runs it on the real function.
 */
export const cardLabelsTestedSpec = spec<(labels: readonly CardLabel[], rules: FactoryLabels) => CardLabelsVerdict>({
  requires: ({ input: [, rules] }) => rules.values.every((v, i) => !rules.values.slice(0, i).some((w) => w.key === v.key)),
  ensures: {
    twiceNamesARepeat: {
      description: 'A refusal for a key given twice names a label whose key an earlier label gave',
      condition: ({ input: [labels], output }) =>
        !refusedAs(output, 'twice') || (output.kind === 'refused' && inRange(labels, output.label) && repeats(labels, output.label)),
    },
    unnamedNamesAnUnnamedKey: {
      description: 'A refusal for an unnamed key names a label, not a repeat, whose key the factory names nowhere',
      condition: ({ input: [labels, rules], output }) =>
        !refusedAs(output, 'unnamed') ||
        (output.kind === 'refused' &&
          inRange(labels, output.label) &&
          !repeats(labels, output.label) &&
          !named(rules, at(labels, output.label)?.key ?? '')),
    },
    valueNamesAValueOutsideItsKey: {
      description: "A refusal for a value names a label, not a repeat, whose key's values the factory names and which is none of them",
      condition: ({ input: [labels, rules], output }) => {
        if (!refusedAs(output, 'value') || output.kind !== 'refused') return true;
        const label = at(labels, output.label);
        return inRange(labels, output.label) && label !== undefined && !repeats(labels, output.label) && badValue(rules, label);
      },
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type CardLabelsVerdictOf = Implementation<typeof cardLabelsSpec>;
