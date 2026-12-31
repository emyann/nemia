import { CutSelect, CutTextField } from '@/components/look';
import { Body } from 'ui/ds';
import { Moving, MovingGroup, useNow } from 'ui/parts';
import { endsAt, type Ends } from '@/lib/ends';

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
 * that has passed is said so; the form that holds it reads the end as it is sent (`endsAt`).
 * @param props.ends What is asked so far.
 * @param props.onEnds Given what is asked at each change.
 */
export function EndsField({ ends, onEnds }: { ends: Ends; onEnds: (ends: Ends) => void }) {
  const now = useNow(30_000);
  const passed = ends.when === 'at' && ends.at !== '' && endsAt(ends, now) === undefined;
  return (
    <div data-ends={ends.when} className="flex min-w-0 flex-col gap-4">
      <CutSelect
        label="Ends"
        choices={WAYS}
        value={ends.when}
        onChange={(id) => onEnds({ ...ends, when: WAYS.find((way) => way.id === id)?.id ?? 'never' })}
      />
      <MovingGroup>
        {ends.when === 'after' && (
          <Moving key="after" as="div" moved="row">
            <CutSelect label="Length" choices={LENGTHS} value={ends.after} onChange={(after) => onEnds({ ...ends, after })} />
          </Moving>
        )}
        {ends.when === 'at' && (
          <Moving key="at" as="div" moved="row">
            <CutTextField
              label="Time"
              type="datetime-local"
              className="[&_input]:pr-3.5"
              value={ends.at}
              onChange={(at) => onEnds({ ...ends, at })}
            />
            {passed && (
              <Body size="small" component="p" role="status" className="m-0 mt-2 text-failure">
                That time has passed
              </Body>
            )}
          </Moving>
        )}
      </MovingGroup>
    </div>
  );
}
