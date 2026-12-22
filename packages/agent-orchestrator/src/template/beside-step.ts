/** The files a template's step carries beside it, its closeout schema and its views: whether each named is its workflow's. Pure. */
import type { ReadFolder, Refusal } from './layout.ts';

/** The step keys that name a file beside the step: what each file is, and the name it is given. */
const BESIDE_STEP = [
  { key: 'output', what: 'schema', ext: '.schema.json' },
  { key: 'view', what: 'view', ext: '.view.json' },
  { key: 'gateView', what: 'gate view', ext: '.gate-view.json' },
] as const;

/**
 * What a step's own closeout schema (`output:`) or view (`view:`, `gateView:`) names that is no file of its workflow's folder: a path
 * leaving it, a step's or the workflow's own `.md` or `.yaml`, as the loader holds it (`outputOf`, `viewsNamed`), or a file the template
 * lacks.
 * @param folder The template's folder, read down to its files.
 * @param step The step: its file, its name and the keys its file writes.
 * @param workflow The workflow the step is of.
 */
export function besideRefusals(
  folder: Pick<ReadFolder, 'files'>,
  step: { file: string; name: string; keys: Readonly<Record<string, string | undefined>> },
  workflow: string,
) {
  const dir = `workflows/${workflow}/`;
  return BESIDE_STEP.flatMap(({ key, what, ext }) => {
    const named = step.keys[key];
    if (named === undefined) return [];
    const inside = !named.startsWith('/') && !named.split('/').includes('..') && named !== '' && !/\.(md|yaml)$/.test(named);
    if (inside && folder.files.includes(`${dir}${named}`)) return [];
    return [
      {
        file: step.file,
        at: [key],
        message: `${key} is ${named}, no ${what} of ${dir}: carry the step's ${what} beside it, as ${dir}${step.name}${ext}, and name that, relative to the folder.`,
      },
    ] satisfies Refusal[];
  });
}
