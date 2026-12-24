/**
 * What a catalog holds, in words: its card's count of each kind (`countsLine`), and what stays once it is removed (`staysLine`). Pure.
 */
import type { CatalogItem, CatalogItemKind } from 'objects';
import { catalogCounts } from './catalogCounts.ts';

/** The words of each kind of item, singular and plural. */
const KIND_WORDS = {
  plugin: ['plugin', 'plugins'],
  template: ['template', 'templates'],
  'add-on': ['add-on', 'add-ons'],
  workflow: ['workflow', 'workflows'],
  agent: ['agent', 'agents'],
  skill: ['skill', 'skills'],
} as const satisfies Record<CatalogItemKind, readonly [string, string]>;

/** What is read of an item here: its kind, and who holds it. */
type Held = Pick<CatalogItem, 'kind' | 'installed' | 'factories'>;

/** The word of `count` items of `kind`. */
const wordOf = (kind: CatalogItemKind, count: number) => KIND_WORDS[kind][count === 1 ? 0 : 1];

/**
 * What a catalog holds, in words: `2 add-ons · 1 agent`, or `No items`.
 * @param items The catalog's items.
 */
export const countsLine = (items: readonly Held[]) => {
  const rows = catalogCounts(items.map((item) => item.kind));
  return rows.length === 0 ? 'No items' : rows.map(({ kind, count }) => `${count}\xa0${wordOf(kind, count)}`).join(' · ');
};

/** `words` as a sentence lists them: `a`, `a and b`, `a, b and c`. */
const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

/**
 * What stays once the catalog is removed: its items the library or a factory holds, named by kind (`Its plugin stays installed, with no
 * catalog.`), and counted where the catalog holds others that nobody took.
 * @param items The catalog's items.
 */
export const staysLine = (items: readonly Held[]) => {
  const taken = items.filter((item) => item.installed || (item.factories ?? []).length > 0);
  if (taken.length === 0) return 'Nothing from it is installed.';
  const whole = taken.length === items.length;
  const kinds = catalogCounts(taken.map((item) => item.kind)).map(({ kind, count }) => (whole ? '' : `${count} `) + wordOf(kind, count));
  return `${whole ? 'Its ' : ''}${listed(kinds)} ${taken.length === 1 ? 'stays' : 'stay'} installed, with no catalog.`;
};
