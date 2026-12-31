/**
 * What one act of binding a user to a role, or of taking it back, writes (objects, src/role-bind.ts, `roleBindOf`): `nemia bind <role>
 * <user>` and its `--off`, and the board's press at a gate that names a role. The act keeps one RoleBinding a role, named as the role is,
 * and writes it whole through the api as any binding is written; who may write it is the api's to judge, never this function's.
 *
 * The binding of the role's name as it stands is read first, null where there is none. Bound, the user joins its subjects, held until
 * the end asked, or until taken back where none is; a user it names with another end is named with the one asked in its place. Taken back,
 * the user leaves them, and the binding stays, naming nobody where it named the user alone. Whoever else it names is left as they were,
 * their own ends with them. Nothing is written where the binding already says it, the end too (`held`), where it does not name the user,
 * whom another binding may still hold (`unheld`), or where the binding of that name grants another role (`another`). Whether an end has
 * passed is no part of it (`holdStands`, hold-end.contract.ts). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RoleRef, RoleSubject } from '../src/role.ts';

/** A subject of a binding, where a user's hold may end: at `expiresAt`, an ISO 8601 time, absent where it lasts until taken back. */
export type EndingSubject =
  | Exclude<RoleSubject, { readonly kind: 'User' }>
  | { readonly kind: 'User'; readonly name: string; readonly expiresAt?: string };

/** What a RoleBinding says, its subjects' ends with it. */
export type EndingBinding = { readonly roleRef: RoleRef; readonly subjects: readonly EndingSubject[] };

/** What the act asks: the user bound (`on`), or taken back (`off`). */
export type BindWay = 'on' | 'off';

/**
 * What the act does: writes the binding of the role's name as `spec`; or writes nothing, since it names the user already, until the end
 * asked (`held`), does not name them (`unheld`), or grants another role (`another`).
 */
export type RoleBind =
  | { readonly kind: 'write'; readonly spec: EndingBinding }
  | { readonly kind: 'held' }
  | { readonly kind: 'unheld' }
  | { readonly kind: 'another' };

/** Whether `subject` is the user `user`. */
const isUser = (subject: EndingSubject, user: string) => subject.kind === 'User' && subject.name === user;

/** Whether `standing` names the user `user`. */
const names = (standing: EndingBinding | null, user: string) =>
  standing !== null && standing.subjects.some((subject) => isUser(subject, user));

/** When `subject`'s hold ends, null where it lasts until taken back: a user's alone may end. */
const endOf = (subject: EndingSubject) => (subject.kind === 'User' && subject.expiresAt !== undefined ? subject.expiresAt : null);

/** Whether each place `standing` names the user `user` in holds until `end`. */
const holdsUntil = (standing: EndingBinding | null, user: string, end: string | null) =>
  standing === null || standing.subjects.every((subject) => !isUser(subject, user) || endOf(subject) === end);

/** The factory `subject` names, null where it names none. */
const placeOf = (subject: EndingSubject) =>
  subject.kind === 'User' || subject.kind === 'Group' || subject.namespace === undefined ? null : subject.namespace;

/** Whether `one` and `other` are the same subject, held until the same end. */
const same = (one: EndingSubject, other: EndingSubject) =>
  one.kind === other.kind &&
  one.name === other.name &&
  placeOf(one) === placeOf(other) &&
  endOf(one) === endOf(other) &&
  (one.kind !== 'Step' || other.kind !== 'Step' || one.workflow === other.workflow);

/** Whether the binding of the role's name grants another role. */
const elsewhere = (standing: EndingBinding | null, role: string) => standing !== null && standing.roleRef.name !== role;

const roleBindOfSpec = spec<
  (
    way: BindWay,
    role: string,
    kind: RoleRef['kind'],
    user: string,
    standing: EndingBinding | null,
    expiresAt: string | null,
  ) => RoleBind
>({
  ensures: {
    anotherRoleIsLeft: {
      description: 'A binding of that name that grants another role is left as it is, and nothing else is refused so',
      condition: ({ input: [, role, , , standing], output }) => (output.kind === 'another') === elsewhere(standing, role),
    },
    alreadyBoundIsHeld: {
      description: 'Binding a user the binding already names until the end asked writes nothing, and says so then alone',
      condition: ({ input: [way, role, , user, standing, expiresAt], output }) =>
        (output.kind === 'held') ===
        (way === 'on' && !elsewhere(standing, role) && names(standing, user) && holdsUntil(standing, user, expiresAt)),
    },
    notBoundIsUnheld: {
      description: 'Taking back from a user the binding does not name writes nothing, and says so then alone',
      condition: ({ input: [way, role, , user, standing], output }) =>
        (output.kind === 'unheld') === (way === 'off' && !elsewhere(standing, role) && !names(standing, user)),
    },
    boundIsNamed: {
      description: 'What is written to bind a user names them: in each place the binding did, or last where it named them in none',
      condition: ({ input: [way, , , user, standing], output }) => {
        if (way !== 'on' || output.kind !== 'write') return true;
        const { subjects } = output.spec;
        const last = subjects[subjects.length - 1];
        if (standing === null || !names(standing, user)) return last !== undefined && isUser(last, user);
        return standing.subjects.every((subject, at) => {
          const kept = subjects[at];
          return !isUser(subject, user) || (kept !== undefined && isUser(kept, user));
        });
      },
    },
    boundHoldsUntilTheEndAsked: {
      description: 'What is written to bind a user holds them until the end asked and no other, or until taken back where none is asked',
      condition: ({ input: [way, , , user, , expiresAt], output }) =>
        way !== 'on' || output.kind !== 'write' || holdsUntil(output.spec, user, expiresAt),
    },
    takenBackIsNotNamed: {
      description: 'What is written to take the role back from a user names them no more',
      condition: ({ input: [way, , , user], output }) => way !== 'off' || output.kind !== 'write' || !names(output.spec, user),
    },
    boundJoinsTheOthers: {
      description:
        'Whoever else the binding named when a user is bound is still named, in the same place, held until the same end',
      condition: ({ input: [way, , , user, standing], output }) =>
        way !== 'on' ||
        output.kind !== 'write' ||
        standing === null ||
        (output.spec.subjects.length === standing.subjects.length + (names(standing, user) ? 0 : 1) &&
          standing.subjects.every((subject, at) => {
            const kept = output.spec.subjects[at];
            return kept !== undefined && (isUser(subject, user) || same(subject, kept));
          })),
    },
    takenBackLeavesTheOthers: {
      description: 'Whoever else the binding named when a user is taken back is still named, held until the same end',
      condition: ({ input: [way, , , user, standing], output }) =>
        way !== 'off' ||
        output.kind !== 'write' ||
        standing === null ||
        standing.subjects.every((subject) => isUser(subject, user) || output.spec.subjects.some((kept) => same(subject, kept))),
    },
    nobodyElseJoins: {
      description: 'What is written names nobody but the user and whoever the binding named, none of them held until another end',
      condition: ({ input: [, , , user, standing], output }) =>
        output.kind !== 'write' ||
        output.spec.subjects.every(
          (subject) => isUser(subject, user) || (standing !== null && standing.subjects.some((was) => same(subject, was))),
        ),
    },
    sameRoleIsGranted: {
      description: 'What is written grants the role asked, of the kind the binding had, or of the kind given where there was no binding',
      condition: ({ input: [, role, kind, , standing], output }) =>
        output.kind !== 'write' ||
        (output.spec.roleRef.name === role && output.spec.roleRef.kind === (standing === null ? kind : standing.roleRef.kind)),
    },
  },
});

/**
 * `roleBindOf`'s type: what `way` of the role `role` for the user `user` does, from the binding named `role` as it stands (null: none).
 * `kind` is what a first binding names, a Role of the factory or a ClusterRole; one that stands keeps its own. `expiresAt` is when the hold
 * asked ends, as an ISO 8601 time (null: until taken back), which `off` reads nothing of.
 */
export type RoleBindOf = Implementation<typeof roleBindOfSpec>;
