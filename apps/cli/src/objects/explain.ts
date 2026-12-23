/**
 * `nemia explain <resource>[.<field>]...`, as `kubectl explain` answers: the resource resolved among those discovery lists (`GET /api`),
 * its kind, version, scope and verbs; its fields read off the package's own OpenAPI document (`objects`' `fieldRowsOf`, so this client
 * explains the shape it decodes and sends with), and the field asked for and the fields under it picked by `explained`
 * (`contracts/explain.contract.ts`). A path the kind has no field at is refused, exit 2, naming the fields there are.
 */
import { API_VERSION, EXPLAIN_WORDS, fieldRowsOf } from 'objects';
import type { ExplainedOf, FieldRow } from '../../contracts/explain.contract.ts';
import { discovered, resourceFor } from '../objects.ts';
import { Refused } from '../refused.ts';
import { typedOf } from './typed.ts';

/**
 * The field at `path` and the fields directly under it, or a refusal where the kind has none there (`contracts/explain.contract.ts`).
 * @param rows The kind's fields as rows, each with its path and its parent's.
 * @param path The field's path asked for, dot-separated; empty for the object itself.
 * @public
 */
export const explained: ExplainedOf = (rows, path) => {
  const field = rows.find((r) => r.path === path);
  if (path !== '' && field === undefined) return { refused: 'no-field' };
  return { field: path === '' ? null : (field ?? null), fields: rows.filter((r) => r.parent === path) };
};

/** A description, indented under its heading. */
const indented = (text: string, by: string) => text.split('\n').map((line) => `${by}${line}`.trimEnd());

/** A field's own name: the last word of its path. */
const leaf = (row: FieldRow) => row.path.split('.').at(-1) ?? row.path;

/** One field as FIELDS lists it: its name, its type, whether it is required, and its description under it. */
const fieldLines = (row: FieldRow) => [
  `  ${leaf(row)}\t<${row.type}>${row.required ? ' -required-' : ''}`,
  ...(row.description === null ? [] : indented(row.description, '    ')),
];

/**
 * `nemia explain <resource>[.<field>]...`, on the words after `explain`: the resource, and its field asked for, printed; answers
 * the exit code, or throws its refusal.
 * @param args The words typed after `explain`: the resource and its fields' path, or `--help`.
 */
export async function explain(args: readonly string[]) {
  const typed = typedOf(EXPLAIN_WORDS, args);
  if (typed === undefined) return 0;
  const [word = '', ...fields] = String(typed.resource).split('.');
  const resource = resourceFor('explain', await discovered('explain'), word);
  const rows = fieldRowsOf(resource.kind);
  const path = fields.join('.');
  const answer = explained(rows, path);
  if ('refused' in answer) {
    const known = fields.slice(0, -1).join('.');
    const at = rows.some((r) => r.path === known) ? known : '';
    const names = rows.filter((r) => r.parent === at).map(leaf);
    throw new Refused(
      `nemia explain: a ${resource.kind} has no field ${path}. The fields there are ${names.join(', ') || 'none'}: see them with \`nemia explain ${[resource.singularName, ...(at === '' ? [] : [at])].join('.')}\``,
    );
  }
  const scope = resource.namespaced ? 'namespaced' : 'cluster';
  const field = answer.field;
  const lines = [
    `KIND:       ${resource.kind}`,
    `VERSION:    ${API_VERSION}`,
    `RESOURCE:   ${resource.name} (${scope}; verbs: ${resource.verbs.join(', ')})`,
    '',
    ...(field === null
      ? []
      : [`FIELD:      ${leaf(field)} <${field.type}>`, '', 'DESCRIPTION:', ...indented(field.description ?? '<empty>', '    '), '']),
    ...(answer.fields.length ? ['FIELDS:', ...answer.fields.flatMap(fieldLines)] : []),
  ];
  for (const line of lines) process.stdout.write(`${line}\n`);
  return 0 satisfies number;
}
