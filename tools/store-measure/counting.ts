/**
 * The api's process with its reads counted, for the page measure (`page.ts`): loaded before the api's own entry (`node --import
 * tools/store-measure/counting.ts`), it installs the fence over the folder `STORE_MEASURE_ROOT` names, armed for a read, and answers each
 * message of its parent with what the fence has counted and refused so far. The channel holds the process open no longer than the api does.
 */
import { installFence, type Refusal } from './fence.ts';

/** What the counted process answers a message with: the fence's counters, as entries, and its refusals. */
export type CountsSaid = Record<'reads' | 'looks' | 'tables', [string, number][]> & { refusals: Refusal[] };

const root = process.env.STORE_MEASURE_ROOT;
if (root === undefined || process.send === undefined)
  throw new Error('store-measure counting: this file is loaded by page.ts, which names the copy in STORE_MEASURE_ROOT and keeps a channel');

const fence = installFence([root]);
fence.arm('read');
process.on('message', () => {
  process.send?.({
    reads: [...fence.reads],
    looks: [...fence.looks],
    tables: [...fence.tables],
    refusals: fence.refusals,
  } satisfies CountsSaid);
});
process.channel?.unref();
