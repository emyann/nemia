import { useState } from 'react';
import { useInfiniteQuery, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query';
import type { AuditEventList } from 'objects';
import { createFileRoute } from '@tanstack/react-router';
import { Body, Title } from '@/components/ui/ds';
import { Refusal } from '@/components/gate/Ask';
import { AuditReading, AuditFeed } from '@/components/audit/AuditFeed';
import { CutSelect, CutTextField, Rereading } from '@/components/look';
import { AUDIT_WINDOWS, auditQuery, type AuditWindow } from '@/lib/api/audit';
import { readShown } from '@/lib/readShown';
import { useSettled } from '@/lib/useSettled';

/**
 * Settings' Audit log, at /audit: every write the api took and every edit made outside Nemia, newest first, by who made it and since when.
 */
export const Route = createFileRoute('/audit')({
  staticData: { frame: 'wide' },
  component: AuditPage,
});

/**
 * The writes the api recorded (`GET /api/auditevents`): a timeline that says who did what, the words they gave with it, whether it was
 * refused and how to undo it, and which files of a factory were changed outside Nemia, by nobody it can name; with a Who filter, read once
 * the person stops typing, and a window back from now; the writes of the filter before stay, marked, while the next are read. A caller that
 * is not the owner is refused the record (403), said as the board says a refusal.
 */
function AuditPage() {
  const [user, setUser] = useState('');
  const [window, setWindow] = useState<AuditWindow>('24h');
  const asked = useSettled(user);
  const read = useInfiniteQuery(auditQuery({ user: asked, window }));
  return (
    <article data-audit-page={read.isError ? 'refused' : read.data ? 'loaded' : 'reading'} className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Title size="large" component="h1" title="Writes, and edits made outside Nemia. Kept 30 days.">
          Audit log
        </Title>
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
      <Writes read={read} settled={asked === user} />
    </article>
  );
}

/**
 * The writes read, by where their read stands (`readShown`): those of the filter before stay, marked, while the next are read, and that
 * there is none is said only of what is asked now, which it is not until what is typed has `settled`.
 */
function Writes({ read, settled }: { read: UseInfiniteQueryResult<InfiniteData<AuditEventList>>; settled: boolean }) {
  const events = read.data?.pages.flatMap((page) => page.items) ?? [];
  const current = settled && !read.isPlaceholderData;
  const answer = read.data ? { content: events.length > 0, current } : null;
  const shown = readShown({ asked: true, failed: read.isError, answer });
  if (shown === 'trouble') return read.error && <Refusal error={read.error} not="Not listed" />;
  if (shown === 'reading') return <AuditReading />;
  if (shown === 'nothing')
    return (
      <Body size="medium" component="p" colorRole="on-surface-variant" data-audit-none>
        No writes
      </Body>
    );
  return (
    <Rereading rereading={shown === 'rereading'} label="Reading audit log…">
      <AuditFeed
        events={events}
        pending={read.isFetchingNextPage}
        {...(read.hasNextPage && current ? { more: () => void read.fetchNextPage() } : {})}
      />
    </Rereading>
  );
}
