/**
 * The runners of a factory's own writes: `nemia factory add` (its volumes sent as `volumeSent` says, its template as `templateOf` says)
 * and `trust`. Each asks
 * its endpoint and
 * prints what the answer says it wrote.
 */
import type { Args } from 'objects';
import { asked } from '../../objects.ts';
import { listArg, said, switchArg } from '../requests.ts';
import { startedLines, textOf, trustedLines, volumeSent, worksOnLine } from './lines.ts';
import { setsOf, templateOf } from './templated.ts';

/**
 * `nemia factory add`: the factory filed with its volumes, none or several, made from its template where `--template` names one, then the
 * trust asked for each writable one unless `--no-trust`.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryAdd(args: Args) {
  const name = textOf(args, 'name');
  const volumes = listArg(args, 'volumes').map((v) => volumeSent(v));
  const payload = {
    name,
    volumes,
    ...(await templateOf(args, 'factory add')),
    ...setsOf(args),
    ...(switchArg(args, 'noTrust') ? { noTrust: true } : {}),
  };
  const filed = await asked('factory add', (c) => c.factories.create({ payload }));
  const { template, place, tree } = filed;
  said([
    `${filed.name}  ${worksOnLine(filed.volumes)}`,
    `filed: ${filed.file}`,
    ...(template === undefined
      ? []
      : [
          `made from ${place === template.source ? template.source : `the builtin template ${template.source} (${place ?? template.source})`} at ${template.version}; the daemon renders its tree into ${tree ?? ''} on its next pass (nemia up)`,
        ]),
    ...startedLines(template?.addOns),
    ...trustedLines(filed.name, filed.trusts),
  ]);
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
