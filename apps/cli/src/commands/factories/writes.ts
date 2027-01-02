/**
 * The runners of a factory's own writes: `nemia factory add` (its volumes sent as `volumeSent` says, its template as `templateOf` says)
 * and `trust`. Each asks
 * its endpoint and
 * prints what the answer says it wrote.
 */
import { DRY_RUN_ALL, type Args } from 'objects';
import { asked } from '../../objects.ts';
import { listArg, said, switchArg } from '../requests.ts';
import { askedLines, startedLines, textOf, trustedLines, volumeSent, worksOnLine } from './lines.ts';
import { addPlanLines } from './plan.ts';
import { setsOf, templateOf } from './templated.ts';

/** Where a factory's template was read, as the line says it: a catalog's by its repository and commit, a builtin by its folder. */
const madeFrom = (template: { source: string; from?: { repository: string; commit: string } | undefined }, place: string | undefined) =>
  template.from !== undefined
    ? `${template.source} (${template.from.repository}@${template.from.commit.slice(0, 7)})`
    : place === template.source
      ? template.source
      : `the builtin template ${template.source} (${place ?? template.source})`;

/**
 * `nemia factory add`: the factory filed with its volumes, none or several, made from its template where `--template` names one, then the
 * trust asked for each writable one unless `--no-trust`; under `--dry-run`, the preview of it, nothing filed.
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
    ...(typeof args.plan === 'string' ? { plan: args.plan } : {}),
  };
  const filed = await asked('factory add', (c) =>
    c.factories.create({ query: args.dryRun === DRY_RUN_ALL ? { dryRun: DRY_RUN_ALL } : {}, payload }),
  );
  if ('kind' in filed) {
    said(addPlanLines(filed));
    return 0;
  }
  const { template, place, tree } = filed;
  said([
    `${filed.name}  ${worksOnLine(filed.volumes)}`,
    `filed: ${filed.file}`,
    ...(template === undefined
      ? []
      : [
          `made from ${madeFrom(template, place)} at ${template.version}; the daemon renders its tree into ${tree ?? ''} on its next pass (nemia up)`,
        ]),
    ...startedLines(template?.addOns),
    ...askedLines(filed.asked, `change it: nemia factory upgrade ${filed.name} --dry-run`),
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
