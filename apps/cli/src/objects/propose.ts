/**
 * `nemia propose -f <file|->`: a change of a factory's definitions asked, not made. The file is read as `nemia apply -f` reads one
 * (`objectsOf`, `readOf`), each object stamped with the `resourceVersion` served now where the file says none (absent where none is
 * served: the object is made), and sent to the api as one `ProposalCreate`, which names the proposal, reads who proposes from the
 * request's token and judges it. `nemia propose --undo <proposal>` asks the api to propose the objects back
 * (`proposals.undo`). Each prints the proposal's name and phase, whether it widens access, and, while it waits, the line that approves it.
 *
 * The client judges nothing: a proposal the caller may not make or approve is the api's refusal (`Forbidden`, `Unauthorized`), said in
 * its words and exited with as every refusal (`src/objects.ts`).
 */
import { Result, Schema } from 'effect';
import {
  APPLY_AT,
  type ApplyObject,
  type APIResource,
  type ApplyAt,
  type Args,
  CHANGE_VERBS,
  type ChangeVerb,
  DEFAULT_NAMESPACE,
  DefinitionEdit,
  DRY_RUN_ALL,
  PROPOSABLE_KINDS,
  PROPOSE_WORDS,
  type Proposal,
  type ProposalCreate,
  type ProposedChange,
} from 'objects';
import { asked, discovered, MINIMAL } from '../objects.ts';
import { textArg } from '../commands/requests.ts';
import { typedOf } from './typed.ts';
import { proposalLines } from './proposal-lines.ts';
import { Refused } from '../refused.ts';
import { objectsOf, readOf, servedOf, textOf } from './apply.ts';
import { isObject } from 'effect/Predicate';

/** What `args` ask of propose. */
type Asked = {
  file?: string;
  inline?: string;
  undo?: string;
  namespace?: string;
  at?: ApplyAt;
  title?: string;
  body?: string;
};

/** Whether `word` is one of `words`. */
const oneOf = <W extends string>(words: readonly W[], word: unknown): word is W => (words as readonly unknown[]).includes(word);

/** What the arguments parsed by `PROPOSE_WORDS` ask of propose: a file or an undo, the factory, when it applies, its title and its body. */
function askedOf(args: Args) {
  const at = textArg(args, 'applyAt');
  if (at !== undefined && !oneOf(APPLY_AT, at))
    throw new Refused(`nemia propose: --at takes ${APPLY_AT.join(' or ')}; see \`nemia propose --help\``);
  const asked: Asked = {};
  const texts = { file: 'file', inline: 'objects', undo: 'undo', namespace: 'namespace', title: 'title', body: 'body' } as const;
  for (const key of ['file', 'inline', 'undo', 'namespace', 'title', 'body'] as const) {
    const value = textArg(args, texts[key]);
    if (value !== undefined) asked[key] = value;
  }
  if (at !== undefined) asked.at = at;
  if ([asked.file, asked.inline, asked.undo].filter((said) => said !== undefined).length !== 1)
    throw new Refused(
      "nemia propose: name one of the file to propose, `nemia propose -f <file> --title '<one line>'` (`-f -` for stdin), the objects themselves, `nemia propose --objects '<json>' --title '<one line>'`, or the proposal to undo, `nemia propose --undo <proposal>`",
    );
  if (asked.undo !== undefined && asked.at !== undefined)
    throw new Refused('nemia propose: an undo applies once approved, and takes no --at: drop it, `nemia propose --undo <proposal>`');
  return asked;
}

/** The metadata of a proposed object: its name, its namespace where its kind has one, and the version it is at where it is served. */
const metadataOf = (namespaced: boolean, name: string, namespace: string, version: string | undefined) => ({
  name,
  ...(namespaced ? { namespace } : {}),
  ...(version !== undefined ? { resourceVersion: version } : {}),
});

/** The kind of `read` as a proposal takes it; refused, naming apply, where the kind is not one a proposal changes. */
function proposable(read: ApplyObject) {
  const kind = read.resource.kind;
  if (oneOf(PROPOSABLE_KINDS, kind)) return kind;
  throw new Refused(
    `nemia propose: a ${kind} is not proposed — a proposal changes ${PROPOSABLE_KINDS.join(', ')}: write ${read.resource.name}/${read.name} with \`nemia apply -f <file>\``,
  );
}

/** The edits `object` carries in place of a spec, none where it says none; refused where they do not read as edits. */
const editsOf = (object: unknown, named: string) => {
  if (!isObject(object) || !('edits' in object)) return {};
  const read = Schema.decodeUnknownResult(Schema.Array(DefinitionEdit), { onExcessProperty: 'error' })(object.edits);
  if (Result.isSuccess(read)) return { edits: read.success };
  throw new Refused(
    `nemia propose: ${named} says edits that do not read: give each as { step or file, old, new }, neither step nor file for its page; see \`nemia propose --help\``,
  );
};

/** One object of the file, as the proposal carries it: at the version the file says, else the one served now, else none (it is made). */
async function proposedOf(object: unknown, resources: readonly APIResource[], namespace: string) {
  const read = readOf(object, resources, namespace, 'propose');
  const kind = proposable(read);
  const said = isObject(object) ? object.verb : undefined;
  if (said !== undefined && !oneOf(CHANGE_VERBS, said))
    throw new Refused(
      `nemia propose: ${read.resource.name}/${read.name} says verb ${JSON.stringify(said)}: set ${CHANGE_VERBS.join(', ')}, or leave it out`,
    );
  const verb: ChangeVerb | undefined = said;
  const filed = typeof read.meta.resourceVersion === 'string' ? read.meta.resourceVersion : undefined;
  const version = filed ?? (verb === 'create' ? undefined : (await servedOf(read, 'propose'))?.metadata.resourceVersion);
  return {
    apiVersion: 'nemia/v1',
    kind,
    metadata: metadataOf(read.resource.namespaced, read.name, namespace, version),
    ...(verb !== 'delete' && read.spec !== undefined ? { spec: read.spec } : {}),
    ...editsOf(object, `${read.resource.name}/${read.name}`),
    ...(verb !== undefined ? { verb } : {}),
  } satisfies ProposedChange;
}

/** The namespace a file proposes in: `-n`'s, else the one its objects name, else `default`; refused where they name two. */
function namespaceOf(objects: readonly unknown[], namespace: string | undefined) {
  if (namespace !== undefined) return namespace;
  const named = new Set(
    objects.flatMap((o) => (isObject(o) && isObject(o.metadata) && typeof o.metadata.namespace === 'string' ? [o.metadata.namespace] : [])),
  );
  if (named.size > 1)
    throw new Refused(
      `nemia propose: the file names namespaces ${[...named].join(', ')}: a proposal is of one factory; propose each apart, \`nemia propose -f <file> -n <factory> --title '<one line>'\``,
    );
  return [...named][0] ?? DEFAULT_NAMESPACE;
}

/**
 * The objects of `text`, read from the file `file` names or given on the line (`--objects`, where `file` says so), as the proposal
 * carries them, in `namespace`.
 */
async function fromText(text: string, file: string, namespace: string | undefined) {
  const objects = objectsOf(text, file, 'propose');
  if (objects.length === 0)
    throw new Refused(`nemia propose: ${file} holds no object: name one, then \`nemia propose -f <file> --title '<one line>'\``);
  const where = namespaceOf(objects, namespace);
  const resources = await discovered('propose');
  const proposed: ProposedChange[] = [];
  for (const object of objects) proposed.push(await proposedOf(object, resources, where));
  return { namespace: where, objects: proposed };
}

/**
 * `nemia propose`, on the words after `propose`: the objects of a file, of `--objects` or an undo of a proposal, made into a
 * proposal and printed; answers the exit code, or throws its refusal.
 * @param args The words typed after `propose`, as `--help` lists them.
 */
export async function propose(args: readonly string[]) {
  const typed = typedOf(PROPOSE_WORDS, args);
  if (typed === undefined) return 0;
  const said = askedOf(typed);
  if (said.undo !== undefined) {
    const namespace = said.namespace ?? DEFAULT_NAMESPACE;
    const params = { namespace, name: said.undo };
    const payload = { ...(said.title !== undefined ? { title: said.title } : {}), ...(said.body !== undefined ? { body: said.body } : {}) };
    return printed(await asked('propose', (c) => c.proposals.undo({ params, payload }), undefined, undefined, MINIMAL), namespace);
  }
  const title = said.title;
  if (title === undefined)
    throw new Refused(
      "nemia propose: a proposal needs a title: add --title '<one line that says what it changes>'; see `nemia propose --help`",
    );
  const file = said.file ?? '--objects';
  const text = said.inline ?? textOf(file, 'propose');
  const { namespace, objects } = await fromText(text, file, said.namespace);
  const payload = {
    objects,
    ...(said.at !== undefined ? { applyAt: said.at } : {}),
    title,
    ...(said.body !== undefined ? { body: said.body } : {}),
  };
  return proposalMade('propose', namespace, payload, typed.dryRun === DRY_RUN_ALL);
}

/**
 * A proposal the api answered, printed as `proposalLines` says it.
 * @param made The proposal as the api answers it.
 * @param namespace The factory it was asked in.
 * @param dryRun Whether it was asked as a dry run, which filed nothing: its first line alone, there being no page and nothing to approve.
 */
function printed(made: Pick<Proposal, 'metadata' | 'status'>, namespace: string, dryRun = false) {
  const lines = proposalLines(made, namespace);
  process.stdout.write(dryRun ? `${lines.split('\n')[0]} (dry run)\n` : lines);
  return 0;
}

/**
 * The proposal `payload` asks, made in the factory `namespace` for the command `verb` names, and printed (`proposalLines`): the call a
 * file's or `--objects`' proposal is made by.
 * @param verb The verb the person typed, named in a refusal.
 * @param namespace The factory the proposal is made in.
 * @param payload The proposal asked: its objects, and when it applies its title and its body.
 * @param dryRun Whether it is asked as a dry run (`dryRun=All`): checked as filing it would be, and filed nowhere.
 */
async function proposalMade(verb: string, namespace: string, payload: ProposalCreate, dryRun: boolean) {
  return printed(
    await asked(
      verb,
      (c) => c.proposals.create({ params: { namespace }, query: dryRun ? { dryRun: DRY_RUN_ALL } : {}, payload }),
      undefined,
      undefined,
      MINIMAL,
    ),
    namespace,
    dryRun,
  );
}
