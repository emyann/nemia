/**
 * Why a view an author wrote is no view (`viewRefusals`): known from the view and the step's declared fields alone, before any closeout.
 * Proved by `contracts/view-refusals.contract.ts`; `viewChecked` (view.ts) reads a view's file into the list it takes and adds what the
 * catalog says of each part's props.
 */
import type { DeclaredField, NodeRefusals, RootRefusals, WrittenNode, WrittenView } from '../../contracts/view-refusals.contract.ts';

/** Every part the catalog names, as objects' `VIEW_PARTS` lists them (view.ts holds the catalog, and a test holds the two equal). */
const PARTS = [
  'Stack',
  'Group',
  'Prose',
  'Tag',
  'Figure',
  'YesNo',
  'List',
  'Count',
  'First',
  'Items',
  'Table',
  'Rows',
  'Link',
  'CopyId',
  'Parts',
  'Changes',
  'Questions',
  'Budgets',
  'Asks',
  'Files',
  'Json',
];

/** The parts whose node Nemia makes from what the machinery read of a shaped field. */
const SHAPED = ['Parts', 'Changes', 'Questions', 'Budgets', 'Asks'];

/** The parts that hold other nodes. */
const HOLDERS = ['Stack', 'Group'];

/** The parts that show only some of the list they read. */
const PARTIAL = ['Count', 'First'];

/** The part that draws no field: the files the step handed on, which its output does not hold. */
const FIELDLESS = 'Files';

/** The fix of an agent's view that reads what the agent does not declare. */
const STEPS_OWN = "An agent's view reads its agent's own fields: a view of a field a step adds is written on that step.";

/** The key of the node that draws a field. */
const keyOf = (name: string) => 'field:' + name;

/** Whether `key` draws a field. */
const drawsField = (key: string) => key.startsWith('field:');

/** Whether `key` draws a declared field. */
const declaredKey = (fields: readonly DeclaredField[], key: string) => fields.some((field) => keyOf(field.name) === key);

/** Whether a `$state` path reads a declared field, or a value under one. */
const declaredPath = (fields: readonly DeclaredField[], path: string) =>
  fields.some((field) => path === '/output/' + field.name || path.startsWith('/output/' + field.name + '/'));

/** Whether a `$state` path is `field`'s, or a value's under it. */
const underField = (field: DeclaredField, path: string) =>
  path === '/output/' + field.name || path.startsWith('/output/' + field.name + '/');

/** Whether `node` reads `field`: it is keyed to draw it, places it by name, or binds a prop to it or to a value under it. */
const reads = (node: WrittenNode, field: DeclaredField) =>
  node.key === keyOf(field.name) || node.children.includes(keyOf(field.name)) || node.bound.some((path) => underField(field, path));

/** Whether `node` reads a field the gate draws in a section of its own. */
const readsSection = (fields: readonly DeclaredField[], node: WrittenNode) =>
  fields.some((field) => field.section !== null && reads(node, field));

/** Whether the view has a node keyed `key`. */
const hasNode = (view: WrittenView, key: string) => view.nodes.some((node) => node.key === key);

/**
 * The refusals a node earns by the list it counts or cuts, by a part that shows its field in part or not at all, and by what the view is
 * drawn for.
 */
const listRefusals = (view: WrittenView, fields: readonly DeclaredField[], node: WrittenNode) => [
  ...(node.listed.every((path) => !fields.some((field) => !field.list && path === '/output/' + field.name))
    ? []
    : [
        {
          key: node.key,
          reason: 'ListUnknown' as const,
          message: `node \`${node.key}\` counts or cuts a field that holds no list: bind \`items\` to a field whose schema is an \`array\`, or place the field by name (a child \`field:<name>\`).`,
        },
      ]),
  ...(view.use !== 'closeout' || !drawsField(node.key) || !PARTIAL.includes(node.type)
    ? []
    : [
        {
          key: node.key,
          reason: 'PartPartial' as const,
          message: `node \`${node.key}\` draws its field by a \`${node.type}\`, which shows only some of it, and a closeout's view shows each field whole: give the node a key of its own, and the field is drawn beside it.`,
        },
      ]),
  ...(!drawsField(node.key) || node.type !== FIELDLESS
    ? []
    : [
        {
          key: node.key,
          reason: 'PartFieldless' as const,
          message: `node \`${node.key}\` draws its field by \`${FIELDLESS}\`, which shows the files the step handed on and nothing of a field: give the node a key of its own, and place the field by name (a child \`${node.key}\`).`,
        },
      ]),
  ...(view.use !== 'gate' || !readsSection(fields, node)
    ? []
    : [
        {
          key: node.key,
          reason: 'SectionDrawn' as const,
          message: `node \`${node.key}\` reads ${fields
            .filter((field) => field.section !== null && reads(node, field))
            .map((field) => `\`${field.name}\`, which the gate draws under "${field.section}"`)
            .join(', and ')}: take it out of the gate's view.`,
        },
      ]),
];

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
          message: `node \`${node.key}\` lists ${node.children
            .filter((child) => !(hasNode(view, child) || declaredKey(fields, child)))
            .map((child) => `\`${child}\``)
            .join(
              ', ',
            )}, no node of the view and no declared field: name a node of the view or \`field:<name>\` of a declared field. ${STEPS_OWN}`,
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
          message: `node \`${node.key}\` draws a field that is not declared: rename the node, or declare the field in the \`output:\` beside the view. ${STEPS_OWN}`,
        },
      ]),
  ...(node.bound.every((path) => declaredPath(fields, path))
    ? []
    : [
        {
          key: node.key,
          reason: 'StateUnknown' as const,
          message: `node \`${node.key}\` binds ${node.bound
            .filter((path) => !declaredPath(fields, path))
            .map((path) => `\`${path}\``)
            .join(', ')}, a \`$state\` path under no declared field: a path is \`/output/<field>\` of a declared field. ${STEPS_OWN}`,
        },
      ]),
  ...listRefusals(view, fields, node),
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
      message: `the view's root \`${view.root}\` is no \`Stack\` or \`Group\`, or draws a field: make it a \`Stack\` with a key of its own, holding the rest.`,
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
