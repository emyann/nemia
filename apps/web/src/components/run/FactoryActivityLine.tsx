import { useQuery } from '@tanstack/react-query';
import { DEFAULT_NAMESPACE } from 'objects';
import { Body } from 'ui/ds';
import { factoryActivityQuery } from '@/lib/api/stats';
import { durationWords } from '@/lib/duration';
import { IDLE_WORDS } from '@/lib/stats';

/** What the line says of an activity, and what it means on its hover where that is not obvious. */
function said(now: { state: keyof typeof IDLE_WORDS | 'busy'; since: string } | null, readAt: number) {
  if (now === null) return { words: 'Not seen lately', means: 'Nemia has not looked at this factory for two minutes.' };
  if (now.state === 'busy') return { words: 'At work', means: undefined };
  const { word, means } = IDLE_WORDS[now.state];
  return { words: `Idle ${durationWords(readAt - Date.parse(now.since), 'minute')} · ${word}`, means };
}

/**
 * Whether a factory is at work now or idle, for how long and why, on one line that wraps where it is narrow. Blank at its own height until
 * it is read, or where the read failed, so nothing under it shifts; its minutes are those of the read, and move only with the next. The
 * default factory is measured only while it has a run or a card, so with none it stays blank rather than say it was not seen.
 */
export function FactoryActivityLine({ factory }: { factory: string }) {
  const { data, dataUpdatedAt } = useQuery(factoryActivityQuery(factory));
  const unmeasured = data === undefined || (data === null && factory === DEFAULT_NAMESPACE);
  const line = unmeasured ? undefined : said(data, dataUpdatedAt);
  return (
    <Body
      size="small"
      data-factory-activity={data === undefined ? undefined : (data?.state ?? 'unseen')}
      title={line?.means}
      className="m-0 mb-3 min-h-lh text-on-surface-variant"
    >
      {line?.words}
    </Body>
  );
}
