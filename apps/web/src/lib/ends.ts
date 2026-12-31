/**
 * When a role handed on ends, as a form asks it (`EndsField`): never, after a length, or at a time, read into the time the binding
 * carries as the form is sent (`endsAt`). Pure.
 */
import { expiresAtOf } from 'objects';

/** What a form's Ends holds: which way it ends, and what each way asks, kept while another is picked; `at` empty until it is whole. */
export type Ends = { readonly when: 'never' | 'after' | 'at'; readonly after: string; readonly at: string };

/** What a form starts with: no end, eight hours where a length is picked. */
export const NO_END: Ends = { when: 'never', after: '8h', at: '' };

/**
 * When the hold asked ends, an ISO 8601 time; null where it never does; undefined where no whole time is given yet, or it has passed.
 * @param ends What the form holds.
 * @param now The moment it is read, which a length counts from, in milliseconds.
 */
export const endsAt = (ends: Ends, now: number) => {
  if (ends.when === 'never') return null;
  const at = expiresAtOf(ends[ends.when], new Date(now));
  return typeof at === 'string' && Date.parse(at) > now ? at : undefined;
};

/**
 * Why the time typed cannot be a hold's end, in words; null where it can, none is typed yet, or no time is asked.
 * @param ends What the form holds.
 * @param now The moment it is read, in milliseconds.
 */
export const timeRefused = (ends: Ends, now: number) => {
  if (ends.when !== 'at' || ends.at === '' || endsAt(ends, now) !== undefined) return null;
  return expiresAtOf(ends.at, new Date(now)) === undefined ? 'Give a year of four digits' : 'That time has passed';
};
