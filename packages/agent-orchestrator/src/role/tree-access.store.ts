/** The access a factory's tree carries: its Roles, RoleBindings and ClusterRoleBindings, read off their files. */
import path from 'node:path';
import { Result, Schema } from 'effect';
import { ClusterRoleBindingSpec, RoleBindingSpec, RoleSpec } from 'objects';
import { fileReads } from '../file-reads/file-reads.store.ts';
import type { AccessKind } from '../../contracts/access-applied.contract.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import type { AccessDocument } from './applied.ts';

/** What reading YAML gives: why it does not parse, or its data. */
type YamlRead = { why: string; data?: undefined } | { why?: undefined; data: unknown };

/**
 * The YAML in `text` as plain data, or why it does not parse: how the tree of a factory's access is read.
 * @param text The file's text.
 */
function yamlDataOf(text: string) {
  try {
    return { data: frontmatterValues(text) } satisfies YamlRead as YamlRead;
  } catch (err) {
    return { why: err instanceof Error ? err.message : String(err) } satisfies YamlRead as YamlRead;
  }
}

/** Where each kind of access sits in a factory's tree, and the Schema of its spec. */
const ACCESS_FILES = [
  { kind: 'Role', holder: 'roles', leaf: 'role.yaml' },
  { kind: 'RoleBinding', holder: 'rolebindings', leaf: 'rolebinding.yaml' },
  { kind: 'ClusterRoleBinding', holder: 'clusterrolebindings', leaf: 'clusterrolebinding.yaml' },
] as const;

/** What reading one access document gives: why it does not read, or its spec. */
type SpecRead = { why: string; spec?: undefined } | { why?: undefined; spec: unknown };

/** The spec of the document `written` as `kind`'s Schema decodes it, or why it does not read. */
function accessSpecOf(written: string, kind: AccessKind) {
  const text = yamlDataOf(written);
  if (text.why !== undefined) return { why: text.why } satisfies SpecRead as SpecRead;
  const doc = text.data as { spec?: unknown } | null;
  const decoded = Schema.decodeUnknownResult(ACCESS_SPECS[kind])(doc?.spec);
  return (Result.isFailure(decoded)
    ? { why: `its spec is not what a ${kind} holds` }
    : { spec: decoded.success }) satisfies SpecRead as SpecRead;
}

/**
 * The documents of access a factory's tree `tree` holds (`roles/<name>/role.yaml`, `rolebindings/<name>/rolebinding.yaml`,
 * `clusterrolebindings/<name>/clusterrolebinding.yaml`), each spec decoded by objects' Schema for its kind; or the first file that does
 * not read, and why.
 * @param tree The factory's tree folder.
 */
export function accessIn(tree: string) {
  const documents: AccessDocument[] = [];
  for (const { kind, holder, leaf } of ACCESS_FILES) {
    const dir = path.join(tree, holder);
    const names = fileReads.existsSync(dir) ? fileReads.readdirSync(dir).sort() : [];
    for (const name of names.filter((n) => fileReads.existsSync(path.join(dir, n, leaf)))) {
      const file = `${holder}/${name}/${leaf}`;
      const read = accessSpecOf(fileReads.readFileSync(path.join(tree, file), 'utf8'), kind);
      if (read.why !== undefined) return { unread: file, why: read.why };
      documents.push({ kind, name, spec: read.spec });
    }
  }
  return { documents };
}

/**
 * The Roles among the files `entries` of a factory's tree that no folder holds yet, as an upgrade composes it, each spec decoded as
 * `accessIn` decodes it. A file that does not read gives none.
 * @param entries The tree's files, each by its path in it, with its bytes.
 */
export const rolesAmong = (entries: readonly { readonly path: string; readonly bytes: Uint8Array }[]) =>
  entries.flatMap(({ path: file, bytes }) => {
    if (!/^roles\/[^/]+\/role\.yaml$/.test(file)) return [];
    const read = accessSpecOf(Buffer.from(bytes).toString('utf8'), 'Role');
    return read.why === undefined ? [read.spec as RoleSpec] : [];
  });

/** The Schema of the spec each kind of access document holds: objects' own, which the Role door decodes a write by. */
export const ACCESS_SPECS = { Role: RoleSpec, RoleBinding: RoleBindingSpec, ClusterRoleBinding: ClusterRoleBindingSpec } as const;
