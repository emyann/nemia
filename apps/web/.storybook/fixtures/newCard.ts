/** What a new card's form reads, for its stories: a store that holds the factory `nemia`, two labels in use and no card. */
import { factoriesQuery } from '@/lib/api/factories';
import { inboxPageQuery } from '@/lib/api/inbox';
import { FACTORY, factoryView, seeded } from './proposals';

/** A client that has read that store. */
export const newCardClient = () =>
  seeded([
    [factoriesQuery.queryKey, [factoryView(FACTORY)]],
    [
      inboxPageQuery({ limit: 1 }).queryKey,
      {
        entries: [],
        counts: { notStarted: 0, blocked: 0, waiting: 0, working: 0, done: 0, failed: 0, cancelled: 0 },
        labels: [
          { key: 'area', value: 'board', cards: 4 },
          { key: 'work', value: 'feature', cards: 2 },
        ],
        next: null,
        remaining: 0,
      },
    ],
  ]);
