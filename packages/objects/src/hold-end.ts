/**
 * When a hold of a role ends, and whether it stands at an instant: a binding may name a user until `expiresAt`, and from then on grants
 * them nothing, though it still names them. Read by the orchestrator, for every judgement of access, and by the board, by its own clock
 * between two reads. Pure.
 */
import type { HoldStands } from '../contracts/hold-end.contract.ts';
import type { RoleSubject } from './role.ts';

/**
 * Whether a hold stands at an instant.
 * @param end When it ends, in milliseconds, or null where it lasts until taken back.
 * @param now The instant, in milliseconds.
 */
export const holdStands: HoldStands = (end, now) => end === null || now < end;

/**
 * When the hold a binding gives `subject` ends, in milliseconds; null where it lasts until taken back, as any but a user's does.
 * @param subject The binding's subject.
 */
export const holdEndOf = (subject: RoleSubject) =>
  subject.kind === 'User' && subject.expiresAt !== undefined ? Date.parse(subject.expiresAt) : null;

/**
 * Those of `subjects` whose hold stands at an instant.
 * @param subjects A binding's subjects, or those of several.
 * @param now The instant, in milliseconds.
 */
export const standingSubjects = (subjects: readonly RoleSubject[], now: number) =>
  subjects.filter((subject) => holdStands(holdEndOf(subject), now));
