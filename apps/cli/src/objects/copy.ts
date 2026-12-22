/**
 * `nemia copy <resource>/<name>`: an item copied into the person's library through its kind's own copy (`KIND_CALLS`): a builtin skill,
 * its digest recorded so a later change is flagged, or an agent from a file on the daemon's machine (`--file <path>`, with `--keep <file>`
 * for each file kept as it is), taking the name typed.
 */
import { COPY_WORDS } from 'objects';
import { asked } from '../objects.ts';
import { listArg, pathSent, textArg } from '../commands/requests.ts';
import { Refused } from '../refused.ts';
import { oneNamed } from './one.ts';
import { typedOf } from './typed.ts';

/**
 * `nemia copy`, on the words after `copy`: answers the exit code, or throws its refusal.
 * @param args The words typed after `copy`: the resource and the item's name, and `--file` and `--keep`.
 */
export async function copy(args: readonly string[]) {
  const typed = typedOf(COPY_WORDS, args);
  if (typed === undefined) return 0;
  const one = await oneNamed('copy', typed);
  if (one.rest.length) throw new Refused(`nemia copy: ${one.rest[0]} is a second word: \`nemia copy <resource>/<name>\`, once per item`);
  const file = textArg(typed, 'file');
  const call = one.calls.copy?.all(one.name, { file: file === undefined ? undefined : pathSent(file), keep: [...listArg(typed, 'keep')] });
  if (call === undefined) throw new Refused(`nemia copy: ${one.resource.name} are not copied: see \`nemia explain ${one.resource.name}\``);
  await asked('copy', call);
  process.stdout.write(`${one.resource.name}/${one.name} copied into your library\n`);
  return 0;
}
