/**
 * `nemia copy <resource>/<name>`: an item copied into the person's library through its kind's own copy (`KIND_CALLS`): a builtin skill,
 * its digest recorded so a later change is flagged, or an agent from a file on the daemon's machine (`--file <path>`, with `--keep <file>`
 * for each file kept as it is), taking the name typed.
 */
import { asked } from '../objects.ts';
import { pathSent } from '../commands/requests.ts';
import { Refused } from '../refused.ts';
import { oneNamed } from './one.ts';

const COPY_HELP = `nemia copy <resource>/<name> [--file <path> [--keep <file>...]]

Copy an item into your library, by the name it takes there: \`nemia copy skills/<name>\` copies a builtin skill, recording its digest so a
later change is flagged; \`nemia copy agents/<name> --file <path>\` copies an agent from a file on the daemon's machine (\`nemia agents sources\`
lists them), keeping each \`--keep <file>\` as it is. \`nemia explain <resource>\` says what a resource takes.
`;

const SWITCHES = ['--file', '--keep'];

/** The words after the verb's own options: the file and the files kept, each option's value taken from `rest`. */
function optionsOf(rest: readonly string[]) {
  let file: string | undefined;
  const keep: string[] = [];
  for (let at = 0; at < rest.length; at++) {
    const option = rest[at];
    const value = rest[at + 1];
    if (option !== '--file' && option !== '--keep')
      throw new Refused(`nemia copy: ${option} is a second word: \`nemia copy <resource>/<name>\`, once per item`);
    if (value === undefined) throw new Refused(`nemia copy: ${option} takes a value: \`nemia copy agents/<name> --file <path>\``);
    if (option === '--file') file = pathSent(value);
    else keep.push(value);
    at++;
  }
  return { file, keep };
}

/**
 * `nemia copy`, on the words after `copy`: answers the exit code, or throws its refusal.
 * @param args The words typed after `copy`: the resource and the item's name, and `--file` and `--keep`.
 */
export async function copy(args: readonly string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(COPY_HELP);
    return 0;
  }
  const one = await oneNamed('copy', args, SWITCHES);
  const call = one.calls.copy?.all(one.name, optionsOf(one.rest));
  if (call === undefined) throw new Refused(`nemia copy: ${one.resource.name} are not copied: see \`nemia explain ${one.resource.name}\``);
  await asked('copy', call);
  process.stdout.write(`${one.resource.name}/${one.name} copied into your library\n`);
  return 0;
}
