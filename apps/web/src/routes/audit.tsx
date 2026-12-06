import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Body, Title } from '@/components/ui/ds';
import { Refusal } from '@/components/gate/Ask';
import { AuditReading, AuditTable } from '@/components/audit/AuditTable';
import { CutSelect, CutTextField } from '@/components/look';
import { AUDIT_WINDOWS, auditQuery, type AuditWindow } from '@/lib/api/audit';

/** Settings' Audit log, at /audit: every write the api took, newest first, by who made it and since when. */
export const Route = createFileRoute('/audit')({
  staticData: { frame: 'reading' },
  component: AuditPage,
});

/**
 * The writes the api recorded (`GET /api/auditevents`): who made each, what it was, what it was aimed at, how it was answered and how to
 * take it back, with a Who filter and a window back from now. A caller that is not the owner is refused the record (403), said as the
 * board says a refusal.
 */
function AuditPage() {
  const [user, setUser] = useState('');
  const [window, setWindow] = useState<AuditWindow>('24h');
  const read = useInfiniteQuery(auditQuery({ user, window }));
  const events = read.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <article data-audit-page={read.isError ? 'refused' : read.data ? 'loaded' : 'reading'} className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Title size="large" component="h1">
          Audit log
        </Title>
        <Body size="medium" component="p" colorRole="on-surface-variant">
          Every write made to this store, by anyone, newest first. Reads are not recorded. Entries are kept 30 days.
        </Body>
      </header>
      <div className="flex flex-wrap items-end gap-4">
        <CutTextField label="Who" value={user} onChange={setUser} placeholder="owner" className="max-w-xs" />
        <CutSelect
          label="Since"
          choices={AUDIT_WINDOWS.map((w) => ({ id: w.id, label: w.label }))}
          value={window}
          onChange={(id) => setWindow(AUDIT_WINDOWS.find((w) => w.id === id)?.id ?? '24h')}
          className="max-w-xs"
        />
      </div>
      {read.isError ? (
        <Refusal error={read.error} not="Not listed" />
      ) : !read.data ? (
        <AuditReading />
      ) : events.length === 0 ? (
        <Body size="medium" component="p" colorRole="on-surface-variant" data-audit-none>
          No writes in this time.
        </Body>
      ) : (
        <AuditTable
          events={events}
          pending={read.isFetchingNextPage}
          {...(read.hasNextPage ? { more: () => void read.fetchNextPage() } : {})}
        />
      )}
    </article>
  );
}
