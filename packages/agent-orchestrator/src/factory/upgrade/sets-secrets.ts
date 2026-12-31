/**
 * The roles and bindings a template or an add-on brings that let whoever they bind set the values of a factory's Secrets: read off the
 * files of the tree before and after, so a person sees each (`installedBy`) and files it, never an agent's session
 * (`movesPersonOnly`). Pure.
 */
import { frontmatterValues } from '../../frontmatter/frontmatter.ts';
import { builtinClusterRoles } from '../../role/builtin.ts';

/** A file of access in a tree: the folder it is in, then its name. */
const ACCESS_FILE = /^(roles|rolebindings|clusterrolebindings)\/([^/]+)\/[^/]+\.yaml$/;

/** The verbs that only read. */
const READS: readonly unknown[] = ['get', 'list', 'watch'];

/** What a rule names of a Secret: the Secret itself, or its keys. */
const SECRETS: readonly unknown[] = ['secrets', 'secrets/keys'];

/** `value` as a record, empty where it is none. */
const recordOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Readonly<Record<string, unknown>>) : {};

/** `value` as a list, empty where it is none. */
const listOf = (value: unknown) => (Array.isArray(value) ? (value as readonly unknown[]) : []);

/** The spec of the document `bytes` holds, empty where it does not read. */
const specOf = (bytes: Uint8Array | undefined) => {
  if (bytes === undefined) return undefined;
  try {
    return recordOf(recordOf(frontmatterValues(Buffer.from(bytes).toString('utf8'))).spec);
  } catch {
    return {};
  }
};

/** Whether a rule of `rules` lets its holder write a Secret or a key of one. */
const rulesSet = (rules: unknown) =>
  listOf(rules)
    .map(recordOf)
    .some((rule) => listOf(rule.resources).some((r) => SECRETS.includes(r)) && listOf(rule.verbs).some((verb) => !READS.includes(verb)));

/** Whether the role `ref` names lets its holder write a Secret: one of the tree, or a built-in one; one neither holds is taken to. */
const refSets = (files: ReadonlyMap<string, Uint8Array>, ref: Readonly<Record<string, unknown>>) => {
  const name = String(ref.name);
  if (ref.kind === 'Role') {
    const spec = specOf(files.get(`roles/${name}/role.yaml`));
    return spec === undefined || rulesSet(spec.rules);
  }
  const builtin = builtinClusterRoles(new Date(0).toISOString()).find((role) => role.metadata.name === name);
  return builtin === undefined || rulesSet(builtin.spec.rules);
};

/**
 * Whether the file at `path` is a role that lets its holder set a Secret, or a binding of one.
 * @param path The file's path in the tree.
 * @param files The tree's files, by path, where a binding's role is found.
 */
export const setsSecret = (path: string, files: ReadonlyMap<string, Uint8Array>) => {
  const spec = specOf(files.get(path)) ?? {};
  const folder = ACCESS_FILE.exec(path)?.[1];
  if (folder === undefined) return false;
  return folder === 'roles' ? rulesSet(spec.rules) : refSets(files, recordOf(spec.roleRef));
};

/** What ends the line of a role or a binding that lets its holder set a Secret. */
export const SETS_SECRETS = ': sets Secrets';
