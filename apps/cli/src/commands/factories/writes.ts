/**
 * The runners of a factory's own writes: `nemia factory add` (its volumes sent as `volumeSent` says) and `trust`. Each asks
 * its endpoint and
 * prints what the answer says it wrote.
 */
import type { Args } from 'objects';
import { asked } from '../../objects.ts';
import { listArg, said, switchArg } from '../requests.ts';
import { textOf, trustedLines, volumeSent, worksOnLine } from './lines.ts';

/**
 * `nemia factory add`: the factory filed with its volumes, none or several, then the trust asked for each writable one unless
 * `--no-trust`.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryAdd(args: Args) {
  const name = textOf(args, 'name');
  const volumes = listArg(args, 'volumes').map((v) => volumeSent(v));
  const filed = await asked('factory add', (c) =>
    c.factories.create({ payload: { name, volumes, ...(switchArg(args, 'noTrust') ? { noTrust: true } : {}) } }),
  );
  said([`${filed.name}  ${worksOnLine(filed.volumes)}`, `filed: ${filed.file}`, ...trustedLines(filed.name, filed.trusts)]);
  return 0;
}

/**
 * `nemia factory trust`: the trust of each of a factory's places asked again, and what was done of it.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryTrust(args: Args) {
  const factory = textOf(args, 'factory');
  const { name, trusts } = await asked('factory trust', (c) => c.factories.trust({ params: { name: factory } }));
  const lines = trustedLines(name, trusts);
  said(lines.length ? lines : [`${name}  every place is trusted already: nothing was written`]);
  return 0;
}
