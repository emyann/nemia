/**
 * Nemia's own packages on a page, read at build. A fence `catalog` holds nothing; the plugin replaces it by one section for each
 * template of packages/templates that brings a workflow and each add-on of packages/templates/add-ons: its name and version, what it
 * does, what it needs and the command that takes it. A fence with a body, a manifest with no name or version and a manifest of
 * another kind than its folder's fail the page's build, naming the page or the file and the fix.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { fromMarkdown } from 'mdast-util-from-markdown';
import type { Root } from 'mdast';

type Manifest = {
  metadata?: { name?: string; description?: string };
  spec?: { version?: string; needs?: { template?: { name?: string; version?: string }; nemia?: string } };
};

/** A manifest of `kind` read from `dir`, or null where the folder holds none. */
const read = (root: string, dir: string, kind: string) => {
  const file = path.join(dir, 'nemia.yaml');
  if (!fs.existsSync(path.join(root, file))) return null;
  const manifest = (parse(fs.readFileSync(path.join(root, file), 'utf8')) ?? {}) as Manifest & { kind?: string };
  if (manifest.kind !== kind)
    throw new Error(`${file}: its kind is ${String(manifest.kind)}, and a folder here holds ${kind}: move it, or write kind: ${kind}`);
  const { name, description } = manifest.metadata ?? {};
  const version = manifest.spec?.version;
  if (!name || !version) throw new Error(`${file}: it needs metadata.name and spec.version: write both`);
  return { name, description: description ?? '', version, needs: manifest.spec?.needs };
};

/** The needs a template's workflows declare, each by its name and message, once. */
const machineNeeds = (root: string, dir: string) => {
  const found = new Map<string, string>();
  const workflows = path.join(root, dir, 'workflows');
  if (!fs.existsSync(workflows)) return null;
  for (const entry of fs.readdirSync(workflows)) {
    const file = path.join(workflows, entry, 'WORKFLOW.md');
    if (!fs.existsSync(file)) continue;
    const head = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, 'utf8'));
    const needs = (head ? (parse(head[1] ?? '') as { needs?: { name?: string; message?: string }[] } | null)?.needs : undefined) ?? [];
    for (const need of needs) if (need.name && !found.has(need.name)) found.set(need.name, need.message ?? '');
  }
  return found;
};

const folders = (root: string, dir: string) =>
  fs.existsSync(path.join(root, dir))
    ? fs
        .readdirSync(path.join(root, dir), { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => path.join(dir, d.name))
        .sort()
    : [];

/** One section of markdown for each package Nemia ships under `root`. */
const sections = (root: string) => {
  const out: string[] = [];
  for (const dir of folders(root, 'packages/templates').filter((d) => path.basename(d) !== 'add-ons')) {
    const template = read(root, dir, 'FactoryTemplate');
    const needs = machineNeeds(root, dir);
    if (!template || !needs) continue;
    const list = [...needs].map(([name, message]) => `- \`${name}\`: ${message}`).join('\n');
    out.push(
      `### ${template.name}\n\nVersion ${template.version}. ${template.description}\n\n${list ? `Needs on the machine:\n\n${list}` : 'Needs nothing on the machine.'}\n\n\`\`\`bash\nnemia factory add myapp --template ${template.name}\n\`\`\``,
    );
  }
  for (const dir of folders(root, 'packages/templates/add-ons')) {
    const addOn = read(root, dir, 'AddOn');
    if (!addOn) continue;
    const needs = [
      addOn.needs?.template ? `- Template \`${addOn.needs.template.name}\`, version \`${addOn.needs.template.version}\`` : '',
      addOn.needs?.nemia ? `- Nemia \`${addOn.needs.nemia}\`` : '',
    ].filter(Boolean);
    out.push(
      `### ${addOn.name}\n\nAdd-on, version ${addOn.version}. ${addOn.description}\n\n${needs.length ? `Needs:\n\n${needs.join('\n')}` : 'Needs nothing.'}\n\n\`\`\`bash\nnemia factory upgrade myapp --add-on ${addOn.name} --dry-run\n\`\`\``,
    );
  }
  return out;
};

/**
 * Replaces each `catalog` fence by the packages Nemia ships, read under `root`.
 * @param options The repository's root, where packages/templates is read from.
 */
export const remarkCatalog = (options: { root: string }) => (tree: Root, file: { path?: string }) => {
  const { root } = options;
  const page = path.relative(root, file.path ?? 'a page');
  tree.children = tree.children.flatMap((node) => {
    if (node.type !== 'code' || node.lang !== 'catalog') return [node];
    if (node.value.trim() !== '') throw new Error(`${page}: a catalog fence holds nothing; empty it`);
    return fromMarkdown(sections(root).join('\n\n')).children;
  });
};
