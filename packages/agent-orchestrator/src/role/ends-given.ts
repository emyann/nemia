/**
 * Until when a write of a binding gives its role (`endsGivenOf`, proved by `contracts/ends-given.contract.ts`), read off the binding as it
 * stands and as it would be (`endsWritten`): the instants the rule against escalation is judged at. Pure.
 */
import { holdEndOf, type RoleBindingSpec, type RoleSubject } from 'objects';
import type { EndsGivenOf, SubjectEnd } from '../../contracts/ends-given.contract.ts';

/**
 * The end of each hold a write gives, or gives for longer: none for whoever the binding named for as long already.
 * @param was Who the binding names as it stands, each with the end of its hold.
 * @param next Who it would name.
 */
export const endsGivenOf: EndsGivenOf = (was, next) =>
  next
    .filter((one) => !was.some((held) => held.who === one.who && (held.end === null || (one.end !== null && held.end >= one.end))))
    .map((one) => one.end);

/** A subject by a key of its own, no two alike, with the end of its hold. */
const subjectEnd = (subject: RoleSubject) =>
  ({
    who: JSON.stringify([
      subject.kind,
      subject.kind === 'User' || subject.kind === 'Group' ? null : (subject.namespace ?? null),
      subject.kind === 'Step' ? subject.workflow : null,
      subject.name,
    ]),
    end: holdEndOf(subject),
  }) satisfies SubjectEnd;

/** What of a binding's spec says who holds what. */
type Bound = Pick<RoleBindingSpec, 'roleRef' | 'subjects'>;

/**
 * The ends a write of a binding gives, null for a hold with none: over one that grants another role, each of its subjects'.
 * @param was The binding as it stands, undefined where there is none.
 * @param next The binding as it would be written.
 */
export const endsWritten = (was: Bound | undefined, next: Bound) =>
  endsGivenOf(
    was !== undefined && was.roleRef.kind === next.roleRef.kind && was.roleRef.name === next.roleRef.name
      ? was.subjects.map(subjectEnd)
      : [],
    next.subjects.map(subjectEnd),
  );
