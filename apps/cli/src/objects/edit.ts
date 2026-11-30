/**
 * `nemia edit <resource>/<name> [-n <namespace>]`: one object read as the api serves it (`nemia get -o yaml`), opened in `$VISUAL`, else
 * `$EDITOR`, else `vi`, and what the editor leaves applied (`nemia apply`) at the version it was read at, so a change made by another
 * in the meantime is refused as a stale write. The file is left as it was: nothing is written, and it says so. It is this client's own
 * verb, with no endpoint of the api behind it and no tool of an agent's.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_NAMESPACE } from 'objects';
import { stringify } from 'yaml';
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';
import { apply } from './apply.ts';
import { namespaceOf, oneNamed } from './one.ts';

const EDIT_HELP = `nemia edit <resource>/<name> [-n <namespace>]

Open one object, as \`nemia get <resource>/<name> -o yaml\` prints it, in your editor ($VISUAL, else $EDITOR, else vi), and apply what you
leave in it at the version you read, as \`nemia apply -f\` does: a change another made in the meantime is refused, and a file left as it was
writes nothing. \`nemia explain <resource>\` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
`;

/** The editor to open: the one `env` names, `$VISUAL` before `$EDITOR`, else `vi`. */
const editorOf = (env: NodeJS.ProcessEnv) => env.VISUAL || env.EDITOR || 'vi';

/**
 * `nemia edit`, on the words after `edit`: answers the exit code, or throws its refusal.
 * @param args The words typed after `edit`: the resource and the object's name, and `-n`.
 */
export async function edit(args: readonly string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(EDIT_HELP);
    return 0;
  }
  const one = await oneNamed('edit', args);
  if (one.rest.length) throw new Refused(`nemia edit: ${one.rest[0]} is a second word: \`nemia edit <resource>/<name>\`, once per object`);
  const { resource, calls, name } = one;
  const namespace = await namespaceOf('edit', one);
  const read = resource.namespaced ? calls.get.in?.(namespace, name) : calls.get.all?.(name);
  if (read === undefined) throw new Refused(`nemia edit: ${resource.name} are not read by name: see \`nemia explain ${resource.name}\``);
  if (calls.writes === undefined || (!calls.writes.update && !calls.writes.create))
    throw new Refused(`nemia edit: ${resource.name} are not written by apply: see \`nemia explain ${resource.name}\``);
  const served = await asked('edit', read);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-edit-'));
  try {
    const file = path.join(dir, `${resource.name}-${name}.yaml`);
    const text = stringify(served);
    fs.writeFileSync(file, text);
    const ran = spawnSync(`${editorOf(process.env)} "${file}"`, { shell: true, stdio: 'inherit' });
    if (ran.status !== 0) throw new Refused(`nemia edit: the editor ended with ${ran.status ?? ran.signal}: nothing was written`, 1);
    if (fs.readFileSync(file, 'utf8') === text) {
      process.stdout.write(`${resource.name}/${name} unchanged: nothing was written\n`);
      return 0;
    }
    return await apply([
      '-f',
      file,
      ...(one.namespace === undefined && served.metadata.namespace === undefined
        ? []
        : ['-n', served.metadata.namespace ?? one.namespace ?? DEFAULT_NAMESPACE]),
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
