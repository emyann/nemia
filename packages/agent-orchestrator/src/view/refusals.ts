/**
 * Why a view an author wrote is no view (`viewRefusals`): known from the view and the step's declared fields alone, before any closeout.
 * Proved by `contracts/view-refusals.contract.ts`; `viewChecked` (view.ts) reads a view's file into the list it takes and adds what the
 * catalog says of each part's props.
 */
import type {
  DeclaredField,
  NodeRefusals,
  RootRefusals,
  ViewRefusalReason,
  WrittenNode,
  WrittenView,
} from '../../contracts/view-refusals.contract.ts';
import type { OutputOwner } from '../step/step.ts';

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
  'ChangedFiles',
  'Json',
];

/** The parts whose node Nemia makes from what the machinery read of a shaped field, which the catalog says no view writes out. */
export const SHAPED = ['Parts', 'Changes', 'Questions', 'Budgets', 'Asks'];

/** The parts that hold other nodes. */
const HOLDERS = ['Stack', 'Group'];

/** The parts that show only some of the list they read. */
const PARTIAL = ['Count', 'First'];

/** The part of the files a gate asks a yes for. */
const GATES = 'ChangedFiles';

/** The parts that draw no field: the files the step handed on and those its gate asks a yes for, which its output does not hold. */
const FIELDLESS = ['Files', GATES];

/** The refusals of a name the output does not declare, whose fix turns on whose output it is. */
const UNDECLARED: readonly ViewRefusalReason[] = ['ChildUnknown', 'FieldUnknown', 'StateUnknown'];

/** The fix of a name the output does not declare, by whose view is judged. */
const DECLARE = {
  step: "Correct the name, or declare the field in the step's `output:`.",
  agent:
    "Correct the name, or declare the field in the agent's `output:`. An agent's view reads its agent's own fields: a view of a field a step adds is written on that step.",
} satisfies Record<OutputOwner['by'], string>;

/** The key of the node that draws a field. */
const keyOf = (name: string) => 'field:' + name;

/** Whether `key` draws a field. */
const drawsField = (key: string) => key.startsWith('field:');

/** Whether `key` draws a declared field. */
const declaredKey = (fields: readonly DeclaredField[], key: string) => drawsField(key) && fields.some((field) => keyOf(field.name) === key);

/** Whether a `$state` path reads a declared field, or a value under one. */
const declaredPath = (fields: readonly DeclaredField[], path: string) =>
  fields.some((field) => path === '/output/' + field.name || path.startsWith('/output/' + field.name + '/'));

/** Whether `key` draws a declared field that a person answers at a gate. */
const answeredKey = (fields: readonly DeclaredField[], key: string) => fields.some((field) => field.answered && keyOf(field.name) === key);

/** Whether the view has a node keyed `key`. */
const hasNode = (view: WrittenView, key: string) => view.nodes.some((node) => node.key === key);

/**
 * The refusals a node earns by the list it counts or cuts, and by a part that shows its field in part or not at all.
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
  ...(!drawsField(node.key) || !FIELDLESS.includes(node.type)
    ? []
    : [
        {
          key: node.key,
          reason: 'PartFieldless' as const,
          message: `node \`${node.key}\` draws its field by \`${node.type}\`, which shows files and nothing of a field: give the node a key of its own, and place the field by name (a child \`${node.key}\`).`,
        },
      ]),
];

/** The refusals a node earns by what a gate alone asks: a field a person answers there, written out, and the files it asks a yes for. */
const gateRefusals = (view: WrittenView, fields: readonly DeclaredField[], node: WrittenNode) => [
  ...(answeredKey(fields, node.key)
    ? [
        {
          key: node.key,
          reason: 'FieldAnswered' as const,
          message: `node \`${node.key}\` writes out a field a person answers at a gate, which Nemia draws itself: delete the node, and keep the field placed by name (a child \`${node.key}\`).`,
        },
      ]
    : []),
  ...(view.use === 'closeout' && node.type === GATES
    ? [
        {
          key: node.key,
          reason: 'GateAlone' as const,
          message: `node \`${node.key}\` is a \`${GATES}\`, the files a gate asks a yes for, and this view is of the closeout: move the node to the view \`gateView:\` names, or delete it.`,
        },
      ]
    : []),
];

/**
 * The refusals one node earns. One of a name the output does not declare says what is wrong alone: `viewRefusals` adds its fix.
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
            )}, no node of the view and no declared field: a child is a node of the view or \`field:<name>\` of a declared field.`,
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
          message: `node \`${node.key}\` draws a field that is not declared.`,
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
            .join(', ')}, a \`$state\` path under no declared field: a path is \`/output/<field>\` of a declared field.`,
        },
      ]),
  ...listRefusals(view, fields, node),
  ...gateRefusals(view, fields, node),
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
 * Why `view` is no view of an output that declares `fields`: the root's refusals, then each node's, one of a name not declared ending with
 * the fix its `owner` can make.
 * @param view The view as its author wrote it, read from its file.
 * @param fields The fields of the step's joined output, in the schema's order.
 * @param owner Whose output the view is judged with: a step's, or an agent's alone.
 */
export const viewRefusals = (view: WrittenView, fields: readonly DeclaredField[], owner: OutputOwner['by']) => [
  ...rootRefusals(view),
  ...view.nodes
    .flatMap((node) => nodeRefusals(view, fields, node))
    .map((refusal) => (UNDECLARED.includes(refusal.reason) ? { ...refusal, message: `${refusal.message} ${DECLARE[owner]}` } : refusal)),
];
