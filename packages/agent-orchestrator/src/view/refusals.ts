/**
 * Why a view an author wrote is no view (`viewRefusals`): known from the view and the step's declared fields alone, before any closeout.
 * Proved by `contracts/view-refusals.contract.ts`; `viewChecked` (view.ts) reads a view's file into the list it takes and adds what the
 * catalog says of each part's props.
 */
import type { DeclaredField, NodeRefusals, RootRefusals, WrittenView } from '../../contracts/view-refusals.contract.ts';

/** Every part the catalog names, as objects' `VIEW_PARTS` lists them (view.ts holds the catalog, and a test holds the two equal). */
const PARTS = [
  'Stack',
  'Group',
  'Prose',
  'Tag',
  'Figure',
  'YesNo',
  'List',
  'Table',
  'Rows',
  'Link',
  'CopyId',
  'Parts',
  'Changes',
  'Questions',
  'Budgets',
  'Asks',
  'Json',
];

/** The parts whose node Nemia makes from what the machinery read of a shaped field. */
const SHAPED = ['Parts', 'Changes', 'Questions', 'Budgets', 'Asks'];

/** The parts that hold other nodes. */
const HOLDERS = ['Stack', 'Group'];

/** The key of the node that draws a field. */
const keyOf = (name: string) => 'field:' + name;

/** Whether `key` draws a field. */
const drawsField = (key: string) => key.startsWith('field:');

/** Whether `key` draws a declared field. */
const declaredKey = (fields: readonly DeclaredField[], key: string) => fields.some((field) => keyOf(field.name) === key);

/** Whether a `$state` path reads a declared field, or a value under one. */
const declaredPath = (fields: readonly DeclaredField[], path: string) =>
  fields.some((field) => path === '/output/' + field.name || path.startsWith('/output/' + field.name + '/'));

/** Whether the view has a node keyed `key`. */
const hasNode = (view: WrittenView, key: string) => view.nodes.some((node) => node.key === key);

/**
 * The refusals one node earns.
 * @param view The view the node is of.
 * @param fields The fields of the step's joined output, in the schema's order.
 * @param node The node.
 */
export const nodeRefusals: NodeRefusals = (view, fields, node) => [
  ...(node.children.every((child) => hasNode(view, child) || declaredKey(fields, child))
    ? []
    : [
        {
          key: node.key,
          reason: 'ChildUnknown' as const,
          message: `node \`${node.key}\` lists a child that is no node of the view and no field the step declares: name a node of the view or \`field:<name>\` of a declared field.`,
        },
      ]),
  ...(PARTS.includes(node.type)
    ? []
    : [
        {
          key: node.key,
          reason: 'PartUnknown' as const,
          message: `node \`${node.key}\` is of part \`${node.type}\`, which the catalog does not name: use one of ${PARTS.map((part) => `\`${part}\``).join(', ')}.`,
        },
      ]),
  ...(SHAPED.includes(node.type)
    ? [
        {
          key: node.key,
          reason: 'PartShaped' as const,
          message: `node \`${node.key}\` writes out a \`${node.type}\`, which Nemia draws itself from what the step's machinery read: place the field by name (a child \`field:<name>\`) and delete the node.`,
        },
      ]
    : []),
  ...(node.children.length === 0 || HOLDERS.includes(node.type)
    ? []
    : [
        {
          key: node.key,
          reason: 'Childless' as const,
          message: `node \`${node.key}\` is a \`${node.type}\` and holds no other node: move its children into a \`Stack\` or a \`Group\`.`,
        },
      ]),
  ...(node.acts
    ? [
        {
          key: node.key,
          reason: 'Acts' as const,
          message: `node \`${node.key}\` acts or watches (\`on\`, \`watch\`): a view is read-only, so delete them.`,
        },
      ]
    : []),
  ...(!drawsField(node.key) || declaredKey(fields, node.key)
    ? []
    : [
        {
          key: node.key,
          reason: 'FieldUnknown' as const,
          message: `node \`${node.key}\` draws a field the step does not declare: rename the node, or declare the field in the step's \`output:\`.`,
        },
      ]),
  ...(node.bound.every((path) => declaredPath(fields, path))
    ? []
    : [
        {
          key: node.key,
          reason: 'StateUnknown' as const,
          message: `node \`${node.key}\` binds a \`$state\` path under no declared field: a path is \`/output/<field>\` of a field the step declares.`,
        },
      ]),
];

/**
 * The refusals of the view as a whole: no root, or a root that holds no fields.
 * @param view The view as its author wrote it.
 */
export const rootRefusals: RootRefusals = (view) => [
  ...(hasNode(view, view.root)
    ? []
    : [
        {
          key: null,
          reason: 'RootMissing' as const,
          message: `the view's root \`${view.root}\` names no node: set \`root\` to the key of a node of \`elements\`.`,
        },
      ]),
  ...view.nodes
    .filter((node) => node.key === view.root && !(HOLDERS.includes(node.type) && !drawsField(node.key)))
    .map(() => ({
      key: null,
      reason: 'RootNotHolder' as const,
      message: `the view's root \`${view.root}\` is no \`Stack\` or \`Group\`: make it a \`Stack\` holding the rest, since the fields you do not place are added under it.`,
    })),
];

/**
 * Why `view` is no view for a step that declares `fields`: the root's refusals, then each node's.
 * @param view The view as its author wrote it, read from its file.
 * @param fields The fields of the step's joined output, in the schema's order.
 */
export const viewRefusals = (view: WrittenView, fields: readonly DeclaredField[]) => [
  ...rootRefusals(view),
  ...view.nodes.flatMap((node) => nodeRefusals(view, fields, node)),
];
