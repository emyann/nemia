/**
 * `nemia copy <resource>/<name>`: a builtin item copied into the person's library through its kind's own copy (`KIND_CALLS`), the
 * builtin's digest recorded so a later change is flagged: a skill today.
 */
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';
import { oneNamed } from './one.ts';

const COPY_HELP = `nemia copy <resource>/<name>

Copy a builtin item into your library, by its name, recording the builtin's digest so a later change is flagged: \`nemia copy skills/<name>\`.
\`nemia explain <resource>\` says what a resource takes.
`;

/**
 * `nemia copy`, on the words after `copy`: answers the exit code, or throws its refusal.
 * @param args The words typed after `copy`: the resource and the item's name.
 */
export async function copy(args: readonly string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(COPY_HELP);
    return 0;
  }
  const one = await oneNamed('copy', args);
  if (one.rest.length) throw new Refused(`nemia copy: ${one.rest[0]} is a second word: \`nemia copy <resource>/<name>\`, once per item`);
  const call = one.calls.copy?.all?.(one.name);
  if (call === undefined) throw new Refused(`nemia copy: ${one.resource.name} are not copied: see \`nemia explain ${one.resource.name}\``);
  await asked('copy', call);
  process.stdout.write(`${one.resource.name}/${one.name} copied into your library\n`);
  return 0;
}
