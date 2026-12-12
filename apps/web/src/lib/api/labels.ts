/** A run's and a card's labels: the two writes that edit them (apps/api's label routes), and what the label page reads. */
import { queryOptions } from '@tanstack/react-query';
import { decoded } from './read.ts';
import { selectorKey } from './selector.ts';
import { StatsHeadlineView } from 'objects';
import { call, cards, read, runs } from './objects.ts';
import { namespaceOf } from './namespace.ts';

/** A label map: a key, its value. */
export type Labels = Record<string, string>;

/** The keys the store sets on every run, shown and never edited (`CLOSED_LABEL_KEYS` in the orchestrator). */
export const CLOSED_LABEL_KEYS: readonly string[] = ['factory', 'workflow'];

/**
 * Edits `id`'s labels by `edits` (`key=value`, `key-`), as the CLI's label verb for a run does: the Run's `labels` action, in the run's
 * namespace (`namespaceOf`). A changed value needs `overwrite`.
 * @param namespace The run's namespace: its factory's, `default` for a run of none.
 * @param id The run's id.
 * @param edits Each edit: `key=value` sets a label, `key-` takes one off.
 * @param overwrite Whether a label the run has may take another value; false refuses it.
 */
export const labelRun = (namespace: string, id: string, edits: readonly string[], overwrite = false) =>
  runs.labels(namespace, id, { labels: edits, overwrite }, 'The labels may be set: read the run again before sending it again.');

/**
 * Edits `card`'s labels by `edits`, as the CLI's label verb for a card does: the Card's `labels` verb, in the card's namespace.
 * @param card The card: its name and its factory, null for the default factory.
 * @param edits Each edit: `key=value` sets a label, `key-` takes one off.
 * @param overwrite Whether a label the card has may take another value; false refuses it.
 */
export const labelCard = (card: { name: string; factory: string | null }, edits: readonly string[], overwrite = false) =>
  cards.labels(namespaceOf(card.factory), card.name, { labels: edits, overwrite });

/** What the label page reads of `GET /api/stats`: the headline view, whose `total.spentUsd` sums every try of the selector's runs. */
export type LabelStats = typeof StatsHeadlineView.Type;

/**
 * The stats of the runs `selector` takes.
 * @param selector A label selector; blank for every run.
 */
export const labelStatsQuery = (selector: string) =>
  queryOptions({
    queryKey: ['stats', ...selectorKey(selector)],
    queryFn: () =>
      call(
        (c) => c.server.stats({ query: { view: 'headline' } }),
        read(StatsHeadlineView, selector.trim() === '' ? undefined : { selector: selector.trim() }),
      ).then((stats) => decoded('GET /api/stats', StatsHeadlineView, stats)),
  });

/**
 * The address' label filter, `?l=<selector>`, kept where it says something.
 * @param search The address' search, as the router parsed it.
 */
export const labelSearch = (search: Record<string, unknown>) =>
  (typeof search.l === 'string' && search.l.trim() !== '' ? { l: search.l } : {}) satisfies { l?: string } as { l?: string };
