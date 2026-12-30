/**
 * A stats read of the board with what its figures are of. While another range is read the figures of the one before stay, so the words
 * beside them (a range's name, its days) are taken from the days the answer holds, never from the range just asked. A link to another
 * page keeps the range asked, which is the person's choice.
 */
import { useQuery } from '@tanstack/react-query';
import { idleQuery, statsFactoriesQuery, statsViewQuery } from './api/stats';
import { rangeOfDays, utcDayOf, type StatsRange, type StatsTab, type StatsTabProps } from './stats';

/** The days a range holds, as the api writes them. */
type Span = StatsTabProps['span'];

/** The range asked, or the one the figures held are of, with its days. */
type Asked = { range: StatsRange; span: Span };

/** The whole UTC day a YYYY-MM-DD names. */
const dayOf = (day: string) => utcDayOf(Date.parse(day));

/** The range and days the figures held are of: the answer's own, or what was asked where it has no day or is of no range of the page. */
function heldOf(answer: { from: string | null; to: string | null } | undefined, asked: Asked) {
  if (!answer || answer.from === null || answer.to === null) return asked;
  const range = rangeOfDays({ from: dayOf(answer.from), to: dayOf(answer.to) });
  return range === null ? asked : { range, span: { from: answer.from, to: answer.to } };
}

/**
 * One tab's view of a factory's stats, its earlier figures kept while another range of the same factory, and the same agent, is read.
 * @param view The tab whose view is read.
 * @param factory The factory the stats are of.
 * @param asked The range the address holds and its days.
 * @param agent The one agent the read is kept to, or undefined for every one.
 */
export function useStatsView<V extends StatsTab>(view: V, factory: string, asked: Asked, agent?: string) {
  const { data, error, isError, isPlaceholderData } = useQuery({
    ...statsViewQuery(view, factory, asked.span, agent === undefined ? {} : { agent }),
    placeholderData: (previous, query) => (query?.queryKey[2] === factory && query.queryKey[6] === agent ? previous : undefined),
  });
  return { data, error, isError, rereading: isPlaceholderData, held: heldOf(data, asked) };
}

/**
 * Every factory's stats beside the machine's, the earlier figures kept while another range is read.
 * @param asked The range the address holds and its days.
 */
export function useStatsAcross(asked: Asked) {
  const { data, error, isError, isPlaceholderData } = useQuery({
    ...statsFactoriesQuery(asked.span),
    placeholderData: (previous) => previous,
  });
  return { data, error, isError, rereading: isPlaceholderData, held: heldOf(data, asked) };
}

/**
 * The idle time of a factory, or of every one, the earlier figures of the same kept while another range is read.
 * @param factory The one factory read, or undefined for every one.
 * @param asked The range the address holds and its days.
 */
export function useIdle(factory: string | undefined, asked: Asked) {
  const kept = factory ?? null;
  const { data, error, isError } = useQuery({
    ...idleQuery(factory, asked.span),
    placeholderData: (previous, query) => (query?.queryKey[2] === kept ? previous : undefined),
  });
  return { data, error, isError, held: heldOf(data, asked) };
}
