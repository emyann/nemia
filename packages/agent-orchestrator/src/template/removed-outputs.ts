/**
 * The closeout fields a template version removes, listed under `spec.upgrade.removedOutputs`, each `<workflow>/<step>.<field>`: read
 * (`removedOutputOf`), refused where the version still declares one (`removedOutputRefusals`), and looked for in a tree, whose files may
 * still name one (`removedOutputLines`). What a file names is read as words of its text: a field's name written whole, never as part of
 * a longer one.
 */
import { Option, Schema } from 'effect';
import { splitFrontmatter } from '../step/step.ts';
import { isMap } from './layout.ts';

/** A file's text by its path from the root of a template or a tree, or none where it holds no such file. */
type TextAt = (file: string) => string | undefined;

/** What an entry of `removedOutputs` names: the workflow and the step that declared the field, and the field. */
type RemovedOutput = { workflow: string; step: string; field: string };

/** An entry's form: a workflow's folder, a step of it and a field of the step's closeout. */
const FORM = /^([\w-]+)\/([\w-]+)\.([\w-]+)$/;

/**
 * What `entry` names, or undefined where it is not written `<workflow>/<step>.<field>`.
 * @param entry An entry of `spec.upgrade.removedOutputs`.
 */
export function removedOutputOf(entry: string) {
  const [, workflow, step, field] = FORM.exec(entry) ?? [];
  return workflow === undefined || step === undefined || field === undefined
    ? undefined
    : ({ workflow, step, field } satisfies RemovedOutput);
}

/** A JSON Schema's text, read for the fields it declares. */
const schemaIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ properties: Schema.Record(Schema.String, Schema.Unknown) })),
);

/** The fields the JSON Schema `text` declares; none where it does not parse, which the load of its workflow refuses. */
const fieldsOf = (text: string) =>
  Option.match(schemaIn(text), { onNone: () => [] as string[], onSome: ({ properties }) => Object.keys(properties) });

/** Whether the step `removed` names still declares the field, in the schema its `output:` line names; false where there is no such step. */
function declares({ workflow, step, field }: RemovedOutput, textAt: TextAt) {
  const text = textAt(`workflows/${workflow}/${step}.md`);
  if (text === undefined) return false;
  const [, output] = /^output:[ \t]*["']?([^\s"']+)/m.exec(splitFrontmatter(step, text).block ?? '') ?? [];
  const schema = output === undefined ? undefined : textAt(`workflows/${workflow}/${output}`);
  return schema !== undefined && fieldsOf(schema).includes(field);
}

/**
 * What refuses each entry of a template's `spec.upgrade.removedOutputs`: one that is not written `<workflow>/<step>.<field>`, and one
 * whose step still declares the field, since a field is declared or removed, not both.
 * @param manifest The template's manifest, its `spec` as read.
 * @param textAt The template's files, by path.
 */
export function removedOutputRefusals(manifest: Record<string, unknown>, textAt: TextAt) {
  const upgrade = isMap(manifest.upgrade) ? manifest.upgrade : {};
  const entries: readonly unknown[] = Array.isArray(upgrade.removedOutputs) ? upgrade.removedOutputs : [];
  return entries.flatMap((entry, i) => {
    if (typeof entry !== 'string') return [];
    const at = { file: 'nemia.yaml', at: ['spec', 'upgrade', 'removedOutputs', i] };
    const removed = removedOutputOf(entry);
    if (removed === undefined) return [{ ...at, message: `${entry} names no closeout field: write it as <workflow>/<step>.<field>.` }];
    if (!declares(removed, textAt)) return [];
    const message = `${entry} is listed as removed and its step still declares ${removed.field}: take the field out of the step's schema, or the entry out of removedOutputs.`;
    return [{ ...at, message }];
  });
}

/**
 * Each file of a workflow in the tree `files` that still names a closeout field its step no longer declares, a line each, naming the
 * file, the field and the fix: a page, a step or a schema of the workflow's folder, its scripts not read.
 * @param files The files of the tree.
 * @param entries The `spec.upgrade.removedOutputs` of the template version it is to hold.
 */
export function removedOutputLines(files: readonly { path: string; bytes: Uint8Array }[], entries: readonly string[]) {
  const bytes = new Map(files.map((file) => [file.path, file.bytes]));
  const textAt = (file: string) => {
    const found = bytes.get(file);
    return found === undefined ? undefined : Buffer.from(found).toString('utf8');
  };
  return entries.flatMap((entry) => {
    const removed = removedOutputOf(entry);
    if (removed === undefined || declares(removed, textAt)) return [];
    const named = new RegExp(`(?<![\\w-])${removed.field}(?![\\w-])`);
    return [...bytes.keys()]
      .filter((file) => file.startsWith(`workflows/${removed.workflow}/`) && /\.(md|json)$/.test(file) && named.test(textAt(file) ?? ''))
      .sort()
      .map(
        (file) => `${file}: it names ${removed.field}, which the step ${removed.step} no longer declares: take the name out of the file.`,
      );
  });
}
