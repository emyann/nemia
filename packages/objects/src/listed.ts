/**
 * What a list never carries: a file's content. Each kind says here, by path, the fields of its object that are a file's text — an
 * agent's instructions and source, a skill's body and source, a workflow's body and its steps' notes, a template's instruction and rules, a
 * proposal's objects' specs, a card's idea — and its `<Kind>List` serves its items without them (each kind's `<Kind>Listed`, beside its
 * object). A read of one object answers it whole, and each file is reached by a path of its own. Typed over every kind, as `READS` is, so a
 * kind the api gains does not compile until it says what it leaves out. A path is dotted from the object's root, `[]` standing for each
 * item of an array (`spec.nodes[].body`).
 */
import { KINDS, type Kind } from './words.ts';

/** The paths of each kind's object that a list's item leaves out, its files' content; none for a kind that carries no file. */
export const LISTED_WITHOUT: { readonly [K in Kind]: readonly string[] } = {
  Run: [],
  Card: ['spec.body', 'status.source'],
  Factory: [],
  McpServer: [],
  Schedule: [],
  Trigger: [],
  Hire: [],
  LibraryAdd: [],
  SkillUse: [],
  Volume: [],
  Secret: [],
  Workflow: [
    'spec.body',
    'spec.nodes[].body',
    'spec.files[].text',
    'status.steps[].body',
    'status.steps[].own.body',
    'status.steps[].layers',
    'status.steps[].output',
    'status.sources[].text',
  ],
  Agent: ['spec.instructions', 'spec.output.text', 'spec.view.text', 'spec.gateView.text', 'status.source'],
  Skill: ['spec.body', 'spec.files[].text', 'status.source'],
  Template: ['spec.instruction', 'spec.rules'],
  AddOn: [],
  Place: [],
  Program: [],
  Product: [],
  UngrantedCall: [],
  User: [],
  Subscription: [],
  Event: [],
  Proposal: ['spec.objects[].spec', 'status.before[].spec'],
  Role: [],
  ClusterRole: [],
  RoleBinding: [],
  ClusterRoleBinding: [],
  Catalog: [],
};

/** Whether `value` is an object a key can be read off: no array, no null. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether the path's `segments` are missing at `value`: a key absent from an object that holds the key's parent. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const missingAt = (value: unknown, segments: readonly string[]): boolean => {
  const [segment, ...rest] = segments;
  if (segment === undefined) return false;
  const many = segment.endsWith('[]');
  const key = many ? segment.slice(0, -2) : segment;
  if (!isRecord(value)) return false;
  if (!(key in value)) return rest.length === 0;
  const inner = value[key];
  if (!many) return missingAt(inner, rest);
  return Array.isArray(inner) && inner.some((item) => missingAt(item, rest));
};

/**
 * Each of `paths` that `object` lacks where it holds the path's parent: a field a list left out. A parent that is null or absent says
 * nothing is missing beneath it (an agent with no `output:`). Pure.
 * @param paths The paths to look for, as `LISTED_WITHOUT` writes them.
 * @param object The object they are looked for in, as a file or an answer holds it.
 */
export const filesLeftOut = (paths: readonly string[], object: unknown) => paths.filter((path) => missingAt(object, path.split('.')));

/** Whether the path's `segments` are held at `value`: the key there, and for a path through an array, held by some item of it. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const heldAt = (value: unknown, segments: readonly string[]): boolean => {
  const [segment, ...rest] = segments;
  if (segment === undefined) return true;
  const many = segment.endsWith('[]');
  const key = many ? segment.slice(0, -2) : segment;
  if (!isRecord(value) || !(key in value)) return false;
  const inner = value[key];
  if (!many) return heldAt(inner, rest);
  return Array.isArray(inner) && inner.some((item) => heldAt(item, rest));
};

/**
 * Each of `paths` that `object` holds: a field of a file's content it carries, which no list's item does. An object a list served holds
 * none of them; one written by hand, or read alone, holds those it has. Pure.
 * @param paths The paths to look for, as `LISTED_WITHOUT` writes them.
 * @param object The object they are looked for in, as a file or an answer holds it.
 */
export const filesHeld = (paths: readonly string[], object: unknown) => paths.filter((path) => heldAt(object, path.split('.')));

/**
 * The preference a client asks a write's answer without its files' content by, in RFC 7240's `Prefer` header, and the api says it applied
 * in `Preference-Applied`: every write that answers an object of a kind then answers it as a list serves it (`asListed`).
 */
export const RETURN_MINIMAL = 'return=minimal';

/**
 * Whether the `Prefer` header's value `prefer` asks `return=minimal` (RFC 7240: preferences separated by commas, each with its
 * parameters after a semicolon, its name and value matched without case). Pure.
 * @param prefer The header's value, null or undefined where the request carries none.
 */
export const prefersMinimal = (prefer: string | null | undefined) =>
  (prefer ?? '').split(',').some((one) => (one.split(';')[0] ?? '').replace(/\s+/g, '').toLowerCase() === RETURN_MINIMAL);

/** `value` without the path `segments`, as `LISTED_WITHOUT` writes it: each object along it copied, nothing changed in place. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const withoutAt = (value: unknown, segments: readonly string[]): unknown => {
  const [segment, ...rest] = segments;
  if (segment === undefined || !isRecord(value)) return value;
  const many = segment.endsWith('[]');
  const key = many ? segment.slice(0, -2) : segment;
  if (!(key in value)) return value;
  if (rest.length === 0) return Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));
  const inner = value[key];
  const next = !many ? withoutAt(inner, rest) : Array.isArray(inner) ? inner.map((item) => withoutAt(item, rest)) : inner;
  return { ...value, [key]: next };
};

/** Whether `kind` is a kind of the api's, which `LISTED_WITHOUT` holds. */
const isKind = (kind: unknown): kind is Kind => typeof kind === 'string' && (KINDS as readonly string[]).includes(kind);

/**
 * `object` as a list serves it: an object of a kind (its `kind`) without each path its kind's `LISTED_WITHOUT` names, every other key
 * kept; anything that is no object of a kind, as it is. What a write answers where it is asked `Prefer: return=minimal`. Pure.
 * @param object The answer, as its JSON reads.
 */
export const asListed = (object: unknown) =>
  isRecord(object) && isKind(object.kind)
    ? LISTED_WITHOUT[object.kind].reduce<unknown>((at, path) => withoutAt(at, path.split('.')), object)
    : object;
