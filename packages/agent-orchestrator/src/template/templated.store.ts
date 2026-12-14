/**
 * The keys of a step that a factory's template writes by one of its settings (`templatedKeys`), read from the template's own copy of the
 * step: the factory's tree holds the step rendered, so only the template says which line a setting wrote.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { builtinPlace } from './door/templates.ts';
import { BuiltinTemplates } from './door/templates.store.ts';
import { templatedKeysOf } from './templated.ts';

/**
 * The keys the step `step` of the workflow `workflow` has written by a setting in the template at `source` (a builtin's name, or a folder):
 * none where the template has no such step, or cannot be read.
 * @param source The template's source, as the factory records it.
 * @param workflow The workflow's name.
 * @param step The step's name.
 */
export const templatedKeys = Effect.fn('templatedKeys')(function* (source: string, workflow: string, step: string) {
  const place = builtinPlace(source, yield* BuiltinTemplates);
  try {
    return templatedKeysOf(fs.readFileSync(path.join(place, 'workflows', workflow, `${step}.md`), 'utf8'));
  } catch {
    return [] as string[];
  }
});
