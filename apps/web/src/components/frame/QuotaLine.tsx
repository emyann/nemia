import { TriangleAlert } from 'lucide-react';
import type { Quota } from '@/lib/api/quota';
import { lastWords, quotaTitle, readingAge, type WindowWords, windowWords } from '@/lib/quota';
import { useNow } from '@/lib/useNow';
import { troubleOf } from '@/lib/api/read';

/**
 * The subscription's quota over a factory's page, led by `Quota on this machine:`, since it is the machine's and not the factory's: each
 * window Claude Code answered with, as a percentage used with its reset in the person's own time, and how old the answer is — on a
 * machine signed in by a token, the windows its sessions' own turns were told, and how long ago a turn was told them — or, when
 * there is nothing to show as now, the api's sentence saying why and what to do, with the last good reading under it, dimmed and dated, so
 * that nobody takes it for now. A window used past the api's mark is marked. A row of its own under the counts, since it never fits beside
 * them. A reading the api says is old is said so before its age. Nothing until it is read; why, when it
 * cannot be. The age moves between reads: the api is read again every minute, and answers from an ask up to ten minutes old — or hours,
 * for the last good reading.
 */
export function QuotaLine({ quota, error }: { quota: Quota | undefined; error: Error | null }) {
  const now = new Date(useNow(30_000));
  if (error) {
    return (
      <p data-quota="error" className="max-w-md basis-full truncate text-body-small text-failure" title={troubleOf(error).words}>
        The quota could not be read: {troubleOf(error).words}
      </p>
    );
  }
  if (!quota) return null;
  const title = quotaTitle(quota, now);
  if (quota.state !== 'fresh') {
    const last = lastWords(quota, now);
    return (
      <div data-quota={quota.state} title={title} className="max-w-2xl basis-full text-body-small text-on-surface-variant">
        <p>
          <Lead /> {quota.said}
        </p>
        {last && (
          <p
            data-quota-last
            className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-on-surface opacity-70 [&_[data-marked]]:text-on-surface"
          >
            {last.windows.map((w) => (
              <Window key={w.key} words={w} markAt={quota.markAt} data={{ 'data-quota-last-window': w.key }} />
            ))}
            <span data-quota-last-age>
              {quota.stale && 'old, '}
              {last.asOf}
            </span>
          </p>
        )}
      </div>
    );
  }
  const age = readingAge(quota, now);
  return (
    <p
      data-quota="fresh"
      title={title}
      className="flex basis-full flex-wrap items-baseline gap-x-3 gap-y-1 text-body-medium text-on-surface-variant"
    >
      <Lead />
      {quota.windows.map((w) => (
        <Window key={w.key} words={windowWords(w, now)} markAt={quota.markAt} data={{ 'data-quota-window': w.key }} emphasis />
      ))}
      {age && (
        <span data-quota-age data-quota-heard={quota.heard ? '' : undefined} className="text-body-small">
          {quota.stale && 'old, '}
          {age}
        </span>
      )}
    </p>
  );
}

/**
 * One window's words: its label, the percentage — in the text's own colour when `emphasis` is off, as for the last reading — and its reset.
 */
function Window({
  words,
  markAt,
  data,
  emphasis = false,
}: {
  words: WindowWords;
  markAt: number;
  data: Record<string, string>;
  emphasis?: boolean;
}) {
  return (
    <span {...data} data-marked={words.marked || undefined} className={words.marked ? 'font-semibold text-on-surface' : undefined}>
      {words.marked && <TriangleAlert aria-label={`${markAt}% or more used`} className="mr-1 inline size-3.5 -translate-y-px" />}
      {words.label}{' '}
      <span
        className={
          words.marked ? 'font-semibold tabular-nums' : emphasis ? 'font-medium text-on-surface tabular-nums' : 'font-medium tabular-nums'
        }
      >
        {words.used}
      </span>
      {words.resets && <span className="text-body-small"> · {words.resets}</span>}
    </span>
  );
}

/** What the quota is, before it: the machine's, whichever factory's page shows it. */
function Lead() {
  return <span data-quota-machine>Quota on this machine:</span>;
}
