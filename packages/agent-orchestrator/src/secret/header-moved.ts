/**
 * What the upgrade makes of a header's value a release before this one kept in a record (`headerMove`), the Secret and the keys it may be
 * given (`movedName`, `movedKeys`), and the one it takes (`movedKey`). Pure: the values are read by `keyspace/headers-moved.store.ts` and
 * written by `secret.store.ts`.
 */
import type { HeaderMoveOf, MovedKeyOf } from '../../contracts/header-moved.contract.ts';

/**
 * What a read served in the place of a header's value before a header could name a Secret. A definition, a proposal or an export written
 * then may still carry it: it stands for no value, so it is refused with what to write instead, never kept.
 */
export const FORMER_HEADER_MASK = '********';

/**
 * Whether a header's value goes to a Secret, is named by a key alone, its value kept nowhere, or is left as it is.
 * @param met The header as a record holds it, and whether a session may still be started from the record.
 */
export const headerMove: HeaderMoveOf = (met) => {
  if (met.value !== 'Text') return 'leave';
  return met.inUse ? 'move' : 'name';
};

/**
 * The key a value is given: the first of those offered that no factory holds another value under, or null where each is taken.
 * @param candidates The keys offered, in order.
 * @param held Each key of the Secret, in each factory the value is for, with its value.
 * @param value The value moved.
 */
export const movedKey: MovedKeyOf = (candidates, held, value) =>
  candidates.find((key) => held.every((one) => one.key !== key || one.value === value)) ?? null;

/** `text` as a name a Secret or a key can have: each character neither takes replaced by `-`, no dot first, cut to `length`. */
const nameOf = (text: string, length: number) =>
  text
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/^\./, '-')
    .slice(0, length) || 'header';

/** How long a name may be, its last characters left to the number of a key that is taken. */
const NAMED_LENGTH = 120;

/** How many keys are offered for one header: more values of one header than this in one Secret is no store a person wrote. */
const OFFERED = 10_000;

/**
 * The Secret a server's headers are moved to: the server's own name.
 * @param server The server's name.
 */
export const movedName = (server: string) => nameOf(server, NAMED_LENGTH);

/**
 * The keys a header's value may be given, in order: the header's name, then the same with `-2`, `-3` for each other value of it.
 * @param header The header's name.
 */
export const movedKeys = (header: string) => {
  const name = nameOf(header, NAMED_LENGTH);
  return Array.from({ length: OFFERED }, (_, n) => (n === 0 ? name : `${name}-${n + 1}`));
};
