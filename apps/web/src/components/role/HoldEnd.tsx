import { Instant, useNow } from 'ui/parts';

/**
 * When a hold of a role ends, in a word and its time: `until 6:00 PM`, `ended 6:00 PM` once past, and nothing for one with no end.
 * @param props.at When it ends, an ISO 8601 time, or undefined where it lasts until taken back.
 */
export function HoldEnd({ at }: { at: string | undefined }) {
  const now = useNow(30_000);
  if (at === undefined) return null;
  return (
    <span data-hold-end className="text-on-surface-variant">
      {Date.parse(at) > now ? 'until' : 'ended'} <Instant at={at} about="Ends" />
    </span>
  );
}
