/**
 * A kind's fields, as `explain` says them at a shell and on the MCP port: read off the package's own OpenAPI document
 * (`OpenApi.fromApi(Api)`), the kind's component flattened into rows, each `$ref` resolved. Pure.
 */
import { OpenApi } from 'effect/http-api';
import { Api } from './api.ts';
import type { ServedField } from './discovery.ts';
import type { Kind } from './words.ts';

/** One field of a kind, with the path of the field it is directly under, empty for one of the object's own. */
export type FieldRow = ServedField & { readonly parent: string };

/** A part of the OpenAPI document, as this walk reads it. */
type Node = { readonly [key: string]: unknown };

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The document's components, each a kind's or a part's Schema by its name. */
const schemasOf = () => {
  const components: unknown = OpenApi.fromApi(Api).components;
  return isNode(components) && isNode(components.schemas) ? components.schemas : {};
};

/** `node` with its `$ref` followed into `schemas`, as many times as it takes. */
function resolved(node: Node, schemas: Node, seen: ReadonlySet<string> = new Set()) {
  const ref = node.$ref;
  if (typeof ref !== 'string') return node;
  const name = ref.split('/').at(-1) ?? '';
  const target = schemas[name];
  if (seen.has(name) || !isNode(target)) return {};
  return resolved(target, schemas, new Set([...seen, name]));
}

/** The members of a union `node` is, where it is one. */
const membersOf = (node: Node) =>
  Array.isArray(node.anyOf) ? node.anyOf.filter(isNode) : Array.isArray(node.oneOf) ? node.oneOf.filter(isNode) : undefined;

/** The type `node` says, as `kubectl explain` writes one: `string`, `[]string`, `map[string]string`, `Object`, `a | b`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function typeOf(raw: Node, schemas: Node): string {
  const node = resolved(raw, schemas);
  const union = membersOf(node);
  if (union !== undefined) return [...new Set(union.map((n) => typeOf(n, schemas)))].join(' | ');
  if (node.type === 'array') return `[]${isNode(node.items) ? typeOf(node.items, schemas) : 'Object'}`;
  if (node.type === 'object' || isNode(node.properties)) {
    if (!isNode(node.properties) && isNode(node.additionalProperties)) return `map[string]${typeOf(node.additionalProperties, schemas)}`;
    return 'Object';
  }
  if (Array.isArray(node.type)) return node.type.filter((t) => typeof t === 'string').join(' | ');
  return typeof node.type === 'string' ? node.type : 'Object';
}

/** The object `node` holds, past an array's items and a union of one object, where its fields are. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function fieldsNode(raw: Node, schemas: Node): Node | undefined {
  const node = resolved(raw, schemas);
  if (isNode(node.properties)) return node;
  if (node.type === 'array' && isNode(node.items)) return fieldsNode(node.items, schemas);
  const objects = (membersOf(node) ?? []).map((n) => fieldsNode(n, schemas)).filter((n): n is Node => n !== undefined);
  return objects.length === 1 ? objects[0] : undefined;
}

/** Every field of `node`, under `parent`, and every field under each, as rows, to `depth` levels at most. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function rowsUnder(node: Node, parent: string, schemas: Node, depth: number): FieldRow[] {
  const object = fieldsNode(node, schemas);
  if (object === undefined || depth === 0 || !isNode(object.properties)) return [];
  const required = Array.isArray(object.required) ? object.required : [];
  return Object.entries(object.properties).flatMap(([key, raw]) => {
    if (!isNode(raw)) return [];
    const path = parent === '' ? key : `${parent}.${key}`;
    const said = typeof raw.description === 'string' ? raw.description : resolved(raw, schemas).description;
    const row: FieldRow = {
      path,
      parent,
      type: typeOf(raw, schemas),
      description: typeof said === 'string' ? said : null,
      required: required.includes(key),
    };
    return [row, ...rowsUnder(raw, path, schemas, depth - 1)];
  });
}

/**
 * The fields of `kind`'s object as rows, flattened from its component in the package's own OpenAPI document.
 * @param kind The kind whose component is read.
 */
export function fieldRowsOf(kind: Kind) {
  const schemas = schemasOf();
  const component = schemas[kind];
  return isNode(component) ? rowsUnder(component, '', schemas, 12) : [];
}
