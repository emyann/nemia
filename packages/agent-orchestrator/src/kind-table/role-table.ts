/**
 * A page of roles or of role bindings as a table (`roleTable`, `roleBindingTable`), Kubernetes' server-side printing of a list (objects'
 * `Table`), as `wiring-table.ts` gives the wiring's: the columns `nemia get roles` prints, a row per item of the page in its order. Pure.
 */
import type { ObjectMeta, RoleBindingSpec, RoleSpec, Table, TableColumnDefinition, UngrantedCallStatus } from 'objects';
import { column, tableOf } from './table-of.ts';

/** A page of one kind of object, as a list answers it. */
type Page<Item> = { readonly metadata: { readonly continue?: string; readonly resourceVersion?: string }; readonly items: readonly Item[] };

/** The columns of a role's row, in the order its cells are. */
const ROLE_COLUMNS: readonly TableColumnDefinition[] = [
  column('Name', "The role's name.", 0),
  column('Rules', 'How many rules it holds.', 0, 'integer'),
  column('Verbs', 'The verbs its rules grant.', 0),
  column('Resources', 'The resources its rules cover.', 1),
];

/** The words of `lists`, each once, in the order first met, comma-joined. */
const unionOf = (lists: readonly (readonly string[])[]) => [...new Set(lists.flat())].join(', ');

/**
 * `list` as a table: `ROLE_COLUMNS`, and a row per role of the page.
 * @param list The page of roles or cluster roles, as the list answers it.
 */
export const roleTable = <Item extends { readonly metadata: ObjectMeta; readonly spec: RoleSpec }>(list: Page<Item>) =>
  tableOf(list, ROLE_COLUMNS, ({ metadata, spec }: Item) => [
    metadata.name,
    spec.rules.length,
    unionOf(spec.rules.map((rule) => rule.verbs)),
    unionOf(spec.rules.map((rule) => rule.resources)),
  ]) satisfies Table;

/** The columns of a binding's row, in the order its cells are. */
const BINDING_COLUMNS: readonly TableColumnDefinition[] = [
  column('Name', "The binding's name.", 0),
  column('Role', 'The role it grants, as kind/name.', 0),
  column('Subjects', 'Who it grants to, as kind/name, and until when.', 0),
];

/**
 * `list` as a table: `BINDING_COLUMNS`, and a row per binding of the page.
 * @param list The page of role bindings or cluster role bindings, as the list answers it.
 */
export const roleBindingTable = <
  Item extends { readonly metadata: ObjectMeta; readonly spec: Pick<RoleBindingSpec, 'roleRef' | 'subjects'> },
>(
  list: Page<Item>,
) =>
  tableOf(list, BINDING_COLUMNS, ({ metadata, spec }: Item) => [
    metadata.name,
    `${spec.roleRef.kind}/${spec.roleRef.name}`,
    spec.subjects
      .map(
        (subject) =>
          `${subject.kind}/${subject.name}${subject.kind === 'User' && subject.expiresAt !== undefined ? ` until ${subject.expiresAt}` : ''}`,
      )
      .join(', '),
  ]) satisfies Table;

/** The columns of an ungranted call's row, in the order its cells are. */
const UNGRANTED_COLUMNS: readonly TableColumnDefinition[] = [
  column('Name', "The call's name, which `nemia get ungrantedcalls <name>` reads it by.", 1),
  column('Caller', 'Who made it, as kind/name.', 0),
  column('Step', 'The workflow and step of the run the caller was in; empty outside a run.', 0),
  column('Verb', 'The verb the request asked.', 0),
  column('Resource', 'The resource the request reached, with its sub-resource.', 0),
  column('Factory', 'The factory the request reached; empty where it reached none.', 0),
  column('Count', 'How many distinct calls of it were recorded.', 0, 'integer'),
  column('Last', 'When it was last made.', 0),
  column('Command', "The command the endpoint serves, in the person's words.", 1),
];

/**
 * `list` as a table: `UNGRANTED_COLUMNS`, and a row per call no role granted of the page.
 * @param list The page of ungranted calls, as the list answers it.
 */
export const ungrantedCallTable = <Item extends { readonly metadata: ObjectMeta; readonly status: UngrantedCallStatus }>(
  list: Page<Item>,
) =>
  tableOf(list, UNGRANTED_COLUMNS, ({ metadata, status }: Item) => [
    metadata.name,
    `${status.subject.kind}/${status.subject.name}`,
    status.workflow === null ? '' : `${status.workflow}/${status.step ?? ''}`,
    status.request.verb,
    status.request.subresource === null ? status.request.resource : `${status.request.resource}/${status.request.subresource}`,
    status.request.factory ?? '',
    status.count,
    status.lastAt,
    status.request.command ?? '',
  ]) satisfies Table;
