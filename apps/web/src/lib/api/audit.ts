/**
 * The record of writes (`GET /api/auditevents`, the package's `audit`), read through the objects' client as `objects` says it
 * (`AuditEventList`): a page at a time, newest first, by who made the writes and since when, the edits made outside Nemia among them.
 */
import { infiniteQueryOptions, keepPreviousData } from '@tanstack/react-query';
import { AuditEventList } from 'objects';
import { call, read } from './objects.ts';

export type { AuditEntry, AuditEvent, OutsideEdit } from 'objects';

/** How far back the page looks: each choice, its words and its length in milliseconds. */
export const AUDIT_WINDOWS = [
  { id: '1h', label: 'Last hour', ms: 3_600_000 },
  { id: '24h', label: 'Last 24 hours', ms: 86_400_000 },
  { id: '7d', label: 'Last 7 days', ms: 7 * 86_400_000 },
  { id: '30d', label: 'Last 30 days', ms: 30 * 86_400_000 },
] as const;

/** One of `AUDIT_WINDOWS`' ids. */
export type AuditWindow = (typeof AUDIT_WINDOWS)[number]['id'];

/** What the page asks: one user's writes (blank: everyone's) in a window back from now. */
type AuditAsked = { readonly user: string; readonly window: AuditWindow };

/** The most entries a page of the record holds. */
const PAGE = '50';

/**
 * The record, a page after another: read on each visit and never polled, what was asked before kept while another ask is read. A caller
 * that is not the owner is refused it (403), which the page says.
 * @param asked The user and the window asked.
 */
export const auditQuery = (asked: AuditAsked) =>
  infiniteQueryOptions({
    queryKey: ['audit', asked],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const ms = AUDIT_WINDOWS.find((w) => w.id === asked.window)?.ms ?? 0;
      const since = new Date(Date.now() - ms).toISOString();
      const user = asked.user.trim();
      return call(
        (c) =>
          c.audit.list({
            query: { limit: PAGE, since, ...(user === '' ? {} : { user }), ...(pageParam === undefined ? {} : { continue: pageParam }) },
          }),
        read(AuditEventList),
      );
    },
    getNextPageParam: (last) => last.metadata.continue,
    placeholderData: keepPreviousData,
    retry: false,
  });
