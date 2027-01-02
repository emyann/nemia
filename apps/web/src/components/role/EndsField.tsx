import { SelectField, FormField } from '@/components/look';
import { Moving, MovingGroup, useNow } from 'ui/parts';
import { type Ends, timeRefused } from '@/lib/ends';

/** The ways a hold ends, as Ends offers them. */
const WAYS = [
  { id: 'never', label: 'Never' },
  { id: 'after', label: 'After' },
  { id: 'at', label: 'At' },
] as const satisfies readonly { id: Ends['when']; label: string }[];

/** The lengths After offers, as `expiresAtOf` reads them. */
const LENGTHS = [
  { id: '1h', label: '1 hour' },
  { id: '4h', label: '4 hours' },
  { id: '8h', label: '8 hours' },
  { id: '24h', label: '24 hours' },
  { id: '7d', label: '7 days' },
];

/**
 * When a role handed on ends: never, until taken back, after a length, or at a time, each asked in a field that comes under it as it is
 * picked. The time is the browser's own typed field, in the page's flow: no surface opens over the grown plate that holds the form. One
 * that has passed, or that does not read, is said so; the form that holds it reads the end as it is sent (`endsAt`).
 * @param props.ends What is asked so far.
 * @param props.onEnds Given what is asked at each change.
 */
export function EndsField({ ends, onEnds }: { ends: Ends; onEnds: (ends: Ends) => void }) {
  const now = useNow(30_000);
  const refused = timeRefused(ends, now);
  return (
    <div data-ends={ends.when} className="flex min-w-0 flex-col gap-4">
      <SelectField
        label="Ends"
        choices={WAYS}
        value={ends.when}
        onChange={(id) => onEnds({ ...ends, when: WAYS.find((way) => way.id === id)?.id ?? 'never' })}
      />
      <MovingGroup>
        {ends.when === 'after' && (
          <Moving key="after" as="div" moved="row">
            <SelectField label="Length" choices={LENGTHS} value={ends.after} onChange={(after) => onEnds({ ...ends, after })} />
          </Moving>
        )}
        {ends.when === 'at' && (
          <Moving key="at" as="div" moved="row">
            <FormField
              label="Time"
              type="datetime-local"
              value={ends.at}
              onChange={(at) => onEnds({ ...ends, at })}
              isInvalid={refused !== null}
              errorMessage={refused ?? ''}
            />
          </Moving>
        )}
      </MovingGroup>
    </div>
  );
}
