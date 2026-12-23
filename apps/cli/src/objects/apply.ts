/**
 * `nemia apply -f <file|->`, as `kubectl apply` reads a file: YAML or JSON, one object, a stream of documents, or a `List` (what `nemia
 * get -o yaml` prints of a page). What is done with each object is `objects`' one rule, which the MCP port follows too: the object is read
 * (`applyReadOf`, its kind's resource found among those discovery lists), read where it is served, and planned (`applyPlanOf`), and a write
 * planned is sent through the typed client (`writes.ts`). This file holds what is the shell's: the file, the lines printed and the words
 * of each refusal. Each object prints `<plural>/<name> created|configured|unchanged`. Under `--dry-run` each write is sent as a dry run
 * (`dryRun=All`): the api runs every check the write would and writes nothing, and each line ends `(dry run)`, or is the refusal the
 * write gets.
 *
 * Each refusal is exit 2 and names the command to type next (`unread`, `unplanned`). A refusal of one object does not stop the next: the
 * command exits 2 once every object was tried.
 */
import fs from 'node:fs';
import { parseAllDocuments } from 'yaml';
import {
  API_VERSION,
  type APIResource,
  APPLY_WORDS,
  type ApplyObject,
  applyPlanOf,
  applyReadOf,
  type ApplyUnplanned,
  type ApplyUnread,
  DEFAULT_NAMESPACE,
  DRY_RUN_ALL,
} from 'objects';
import { asked, discovered, MINIMAL } from '../objects.ts';
import { Refused } from '../refused.ts';
import { typedOf } from './typed.ts';
import { KIND_CALLS, orNone } from './kinds.ts';
import { sendOf } from './writes.ts';
import { isObject } from 'effect/Predicate';

/**
 * The objects of `text`, each document's, a `List`'s items in its place; refused where a document does not parse, naming the verb that
 * read it (`apply`, `propose`).
 * @param text The file's text: YAML or JSON, one document or several.
 * @param file The file's name as typed, named in the refusal.
 * @param verb The verb that read it, named in the refusal: `apply` where it is left out.
 */
export function objectsOf(text: string, file: string, verb = 'apply') {
  const objects: unknown[] = [];
  for (const doc of parseAllDocuments(text)) {
    if (!('errors' in doc)) continue;
    const [error] = doc.errors;
    if (error !== undefined)
      throw new Refused(
        `nemia ${verb}: ${file} is not YAML or JSON (${error.message}): fix it, and type \`nemia ${verb} -f ${file}\` again`,
      );
    const value: unknown = doc.toJS();
    if (value === null || value === undefined) continue;
    if (isObject(value) && typeof value.kind === 'string' && value.kind.endsWith('List') && Array.isArray(value.items))
      objects.push(...value.items);
    else objects.push(value);
  }
  return objects;
}

/**
 * The proposal a write was recorded as, where its answer says one (`status.savedAs`: a factory's workflow, saved as an applied proposal).
 * @param answered What the write answered.
 */
const savedAs = (answered: unknown) => {
  const status = typeof answered === 'object' && answered !== null && 'status' in answered ? answered.status : undefined;
  const filed = typeof status === 'object' && status !== null && 'savedAs' in status ? status.savedAs : undefined;
  return typeof filed === 'string' ? filed : undefined;
};

/** The kinds' own resources of `resources`, by their kinds: what a refusal names. */
const kindsOf = (resources: readonly APIResource[]) =>
  resources
    .filter((r) => !r.name.includes('/'))
    .map((r) => r.kind)
    .join(', ');

/** Why `verb` reads no object to write, as `why` says, naming what to type. */
function unread(why: ApplyUnread, resources: readonly APIResource[], verb: string) {
  switch (why.reason) {
    case 'no-object':
      return new Refused(`nemia ${verb}: a document is no object: each holds apiVersion, kind, metadata and spec`);
    case 'version':
      return new Refused(
        `nemia ${verb}: apiVersion ${why.said} is not served: set \`apiVersion: ${API_VERSION}\`, the one version \`nemia explain <resource>\` says`,
      );
    case 'kind':
      return new Refused(
        `nemia ${verb}: the api serves no kind ${why.said}. It serves ${kindsOf(resources)}: see one with \`nemia explain <resource>\``,
      );
    case 'name':
      return new Refused(
        `nemia ${verb}: a ${why.resource.kind} names itself by metadata.name: set it; see \`nemia explain ${why.resource.singularName}.metadata\``,
      );
    case 'namespace':
      return new Refused(
        `nemia ${verb}: ${why.resource.name}/${why.name} is in namespace ${why.filed} in the file, and -n says ${why.asked}: drop -n, or type \`nemia ${verb} -f <file> -n ${why.filed}\``,
      );
  }
}

/**
 * `object` read against `resources` and `-n`'s `namespace` (`applyReadOf`); refused, naming what to type, where it is not one the verb
 * (`apply`, `propose`) writes.
 * @param object One object of the file, as parsed.
 * @param resources The resources discovery lists, its kind's resolved among them.
 * @param namespace The namespace `-n` names, undefined where it names none.
 * @param verb The verb that reads it, named in a refusal: `apply` where it is left out.
 */
export function readOf(object: unknown, resources: readonly APIResource[], namespace: string | undefined, verb = 'apply') {
  const read = applyReadOf(object, resources, namespace);
  if (read.kind === 'refused') throw unread(read, resources, verb);
  return read.read;
}

/**
 * The object `read` names as it is served, or null where none is: in its namespace, else across all where the kind is read so.
 * @param read The object read: its resource, its name and the namespace it names.
 * @param verb The verb that asks, named in a refusal: `apply` where it is left out.
 */
export async function servedOf(read: ApplyObject, verb = 'apply') {
  const { resource, name, where } = read;
  const calls = KIND_CALLS[resource.kind];
  const call =
    !resource.namespaced || (where === undefined && calls.get.all !== undefined)
      ? calls.get.all?.(name)
      : calls.get.in?.(where ?? DEFAULT_NAMESPACE, name);
  if (call === undefined) throw new Refused(`nemia ${verb}: ${resource.name} are not read by name; see \`nemia explain ${resource.name}\``);
  return asked(verb, orNone(call));
}

/** Why apply does not write `read`, as its plan says, naming the command that does or that says what the kind takes. */
function unplanned({ resource, name }: ApplyObject, why: ApplyUnplanned) {
  const at = `${resource.name}/${name}`;
  switch (why.reason) {
    case 'partial':
      return new Refused(
        `nemia apply: ${at} lacks ${why.lacks.join(', ')}, which a list leaves out: read it whole with \`nemia get ${resource.name} ${name} -o yaml\`, then apply that. Where the content is meant to be gone, leave \`status\` out of the file`,
      );
    case 'spec':
      return new Refused(
        `nemia apply: the spec of ${at} is not a ${resource.kind}'s (${why.message}): see its fields, \`nemia explain ${resource.singularName}.spec\``,
      );
    case 'step-file':
      return new Refused(
        `nemia apply: a workflow is not made in a factory's namespace, and a step sent as its file is no step of a new one: propose it, nemia propose -f <file> -n ${why.namespace} --title '<one line>'`,
      );
    case 'no-update':
      return new Refused(
        why.madeBy !== undefined
          ? `nemia apply: ${at} differs from what is served, and a ${resource.kind} is not written by apply: make another with \`nemia ${why.madeBy.command} ${why.madeBy.words}\``
          : `nemia apply: ${at} differs from what is served, and the api writes no ${resource.kind}: see what it takes, \`nemia explain ${resource.name}\``,
      );
    case 'no-create':
      return new Refused(
        why.madeBy !== undefined
          ? `nemia apply: ${at} is not served, and a ${resource.kind} is not made by apply: make it with \`nemia ${why.madeBy.command} ${why.madeBy.words}\`, then apply its file`
          : `nemia apply: ${at} is not served, and the api makes no ${resource.kind}: see what it takes, \`nemia explain ${resource.name}\``,
      );
  }
}

/** `object` applied, among `resources`, with `-n`'s `namespace`: what happened to it, or a `Refused` naming what to type. */
async function applied(
  object: unknown,
  resources: readonly APIResource[],
  namespace: string | undefined,
  options: { readonly noTrust: boolean; readonly dryRun: boolean },
) {
  const read = readOf(object, resources, namespace);
  const plan = applyPlanOf(read, await servedOf(read), options);
  if (plan.kind === 'refused') throw unplanned(read, plan);
  const filed = plan.kind === 'write' ? savedAs(await asked('apply', sendOf(plan.write), undefined, undefined, MINIMAL)) : undefined;
  const line = `${read.resource.name}/${read.name} ${plan.kind === 'write' ? plan.done : 'unchanged'}`;
  return `${line}${filed === undefined ? '' : ` (proposal ${filed})`}${options.dryRun ? ' (dry run)' : ''}`;
}

/**
 * The text of `file`, stdin's for `-`; refused, naming the file and the verb that read it, where it does not read.
 * @param file The file's name as typed, `-` for stdin.
 * @param verb The verb that reads it, named in the refusal: `apply` where it is left out.
 */
export function textOf(file: string, verb = 'apply') {
  try {
    return fs.readFileSync(file === '-' ? 0 : file, 'utf8');
  } catch (err) {
    throw new Refused(
      `nemia ${verb}: ${file} does not read (${err instanceof Error ? err.message : String(err)}): name a file that is there, \`nemia ${verb} -f <file>\``,
    );
  }
}

/**
 * `nemia apply -f <file|->`, on the words after `apply`: each object of the file applied, and the exit code, the highest of its refusals'
 * (`Refused`): 2 for a usage refusal, 1 for a stale version (`Conflict`), 2 for a name taken (`AlreadyExists`), 0 where none was refused.
 * @param args The words typed after `apply`: `-f` and `-n` with their values, `--no-trust`, `--dry-run`, or `--help`.
 */
export async function apply(args: readonly string[]) {
  const words = typedOf(APPLY_WORDS, args);
  if (words === undefined) return 0;
  const file = typeof words.file === 'string' ? words.file : undefined;
  if (file === undefined) throw new Refused('nemia apply: name the file to write, `nemia apply -f <file>`, or `-f -` for stdin');
  const namespace = typeof words.namespace === 'string' ? words.namespace : undefined;
  const options = { noTrust: words.noTrust === true, dryRun: words.dryRun === DRY_RUN_ALL };
  const objects = objectsOf(textOf(file), file);
  if (objects.length === 0) throw new Refused(`nemia apply: ${file} holds no object: write one, then \`nemia apply -f ${file}\``);
  const resources = await discovered('apply');
  let code = 0;
  for (const object of objects) {
    try {
      process.stdout.write(`${await applied(object, resources, namespace, options)}\n`);
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      process.stderr.write(`${err.message}\n`);
      code = Math.max(code, err.code);
    }
  }
  return code;
}
