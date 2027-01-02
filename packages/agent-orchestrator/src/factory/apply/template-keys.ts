/**
 * The keys of a Factory's spec its template writes: a factory made from one keeps them in its tree's wiring, rendered from the manifest's
 * keys of the same names, so a write of the factory saves none of them. Which settings write each (`settingsWriting`) is read off the
 * manifest, and is what a refusal of such a write names. Pure; it imports nothing of the contract that reads its type.
 */
import type { FactorySpec as ManifestSpec } from '../../template/index.ts';
import { expressionsIn } from '../../setting/setting.ts';

/** The keys a template's manifest writes into the wiring of a factory made from it, in the order a refusal names them. */
export const TEMPLATE_KEYS = ['labelValues', 'requiredLabels', 'firstWorkflow'] as const;

/** A key of a Factory's spec its template writes. */
type TemplateKey = (typeof TEMPLATE_KEYS)[number];

/** The settings that write each such key, by the key; none for a key the manifest writes whole or not at all. */
export type KeySettings = { readonly [K in TemplateKey]?: readonly string[] };

/**
 * The settings that write each key of `TEMPLATE_KEYS` in a factory made from a template, by the key.
 * @param manifest The manifest's spec as the template writes it, its expressions not filled.
 */
export const settingsWriting = (manifest: Pick<ManifestSpec, TemplateKey>) =>
  Object.fromEntries(
    TEMPLATE_KEYS.flatMap((key) => {
      const written = manifest[key];
      const names = typeof written === 'string' ? [...new Set(expressionsIn(written).map(({ name }) => name))] : [];
      return names.length > 0 ? [[key, names] as const] : [];
    }),
  ) satisfies KeySettings as KeySettings;
