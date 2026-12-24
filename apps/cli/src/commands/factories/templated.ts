/**
 * The runners of a factory put onto a template: `nemia factory adopt` takes one over and `upgrade` files an upgrade, each by the plan's
 * digest its `--dry-run` printed (which previews it and writes nothing), and `resolve` gives a conflict of an upgrade its choice, a
 * `--file` read here and sent as its text; `nemia factory add --template` (`writes.ts`) sends its template as `templateOf` says. A
 * `--template`, and each `--add-on`, is sent as `templateSent` says: a builtin's name, or one a catalog lists, as it is; under this
 * machine's context, a folder or an archive by its whole path, which the factory made from it reads again on every pass, as the old path
 * read it; under a remote one, an archive's bytes, or a folder packed by this machine's `nemia template pack`, in base64, since the
 * daemon's machine has neither.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DRY_RUN_ALL, type Args, type FactoryUpgraded, type FactoryUpgradeWrite } from 'objects';
import { chosenOf } from '../../context.ts';
import { captured } from '../../local.ts';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { textOf as fileText } from '../files.ts';
import { listArg, said, switchArg, textArg } from '../requests.ts';
import { textOf } from './lines.ts';
import { addOnLines, adoptLines, approveLine, firstLine, planLines, resolveLine, suggestLines, UNKNOWN, unwalledLines } from './plan.ts';

/** A builtin template's name: lowercase words joined by dashes. */
const TEMPLATE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A package a catalog lists, `<name>@<catalog>`, or a block, `<kind>/<name>@<catalog>`, which the daemon's store reads from the catalog's
 * repository.
 */
const FROM_CATALOG = /^(?:(?:workflow|agent|skill)\/)?[a-z0-9][a-z0-9-]*@[a-z0-9][a-z0-9._-]*$/;

/** The archive `nemia template pack` writes of `folder` on this machine, read and removed; refused where it does not pack. */
async function packed(folder: string, command: string, env: NodeJS.ProcessEnv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-template-'));
  try {
    const out = path.join(dir, 'template.tgz');
    const { code } = await captured(['template', 'pack', folder, '--out', out], env);
    if (code !== 0)
      throw new Refused(
        `nemia ${command} cannot send ${folder}, since nemia template pack ${folder} refused it: fix what it says, and try again.`,
        code,
      );
    return fs.readFileSync(out);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The template `given` as the request sends it: a builtin's name, or `<name>@<catalog>`, as it is; under this machine's context, its whole
 * path; under a remote one, a file's bytes or a folder packed, in base64. Refused, under a remote context, where `given` is neither a file
 * nor a folder.
 * @param given The template as typed: a builtin's name, a template's folder or an archive.
 * @param command The command's name, said in a refusal.
 * @param env The environment whose chosen context says whether the daemon is this machine's; this process's by default.
 */
async function templateSent(given: string, command: string, env: NodeJS.ProcessEnv = process.env) {
  if (TEMPLATE_NAME.test(given) || FROM_CATALOG.test(given)) return { name: given };
  if (chosenOf(env).kind !== 'remote') return { path: path.resolve(given) };
  const at = fs.statSync(given, { throwIfNoEntry: false });
  if (at?.isFile()) return { archive: fs.readFileSync(given).toString('base64') };
  if (at?.isDirectory()) return { archive: (await packed(given, command, env)).toString('base64') };
  throw new Refused(
    `nemia ${command} sends the template ${path.resolve(given)} to the daemon, and there is no folder or archive there: name a builtin template, a template's folder or an archive nemia template pack wrote.`,
  );
}

/**
 * The template `--template` names, sent; none where it is not given, for the api to refuse in its words.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 * @param command The command's name, which a refusal names.
 */
export const templateOf = async (args: Args, command: string) => {
  const given = textArg(args, 'template');
  return given === undefined ? {} : { template: await templateSent(given, command) };
};

/**
 * The `--set` words, where any were given.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const setsOf = (args: Args) => {
  const sets = listArg(args, 'sets');
  return (sets.length ? { sets } : {}) satisfies { sets?: readonly string[] } as { sets?: readonly string[] };
};

/**
 * `nemia factory adopt`: a hand-made factory taken over by a template, by the plan's digest its preview printed.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryAdopt(args: Args) {
  const factory = textOf(args, 'factory');
  const plan = textArg(args, 'plan');
  const payload = { ...(await templateOf(args, 'factory adopt')), ...setsOf(args), ...(plan === undefined ? {} : { plan }) };
  if (args.dryRun === DRY_RUN_ALL) {
    const planned = await asked('factory adopt', (c) =>
      c.factories.adopt({ params: { factory }, query: { dryRun: DRY_RUN_ALL }, payload }),
    );
    if (!('kind' in planned))
      throw new Refused('nemia factory adopt --dry-run was answered with a takeover, not a plan: nothing more to print.');
    said(adoptLines(planned));
    return 0;
  }
  const taken = await asked('factory adopt', (c) => c.factories.adopt({ params: { factory }, query: {}, payload }));
  if ('kind' in taken)
    throw new Refused('nemia factory adopt was answered with a plan, not a takeover: ask again with --dry-run to preview it.');
  const { name, file, template, tree } = taken;
  said([
    `${name}: taken over by ${template.source} at ${template.version}`,
    `filed: ${file}`,
    `runs from ${tree}; the daemon writes its status on its next pass (nemia up)`,
  ]);
  return 0;
}

/**
 * The add-ons `--add-on` names and the blocks `--block` names, each sent as a template is, and those `--detach` names; neither key where
 * none is given.
 */
async function addOnsOf(args: Args) {
  const addOns = await Promise.all(
    [...listArg(args, 'addOns'), ...listArg(args, 'blocks')].map((given) => templateSent(given, 'factory upgrade')),
  );
  const [detach, accept, decline] = [listArg(args, 'detach'), listArg(args, 'accept'), listArg(args, 'decline')];
  const renames = listArg(args, 'renames').map((word) => {
    const at = word.indexOf('=');
    if (at < 1 || at === word.length - 1)
      throw new Refused(
        `--rename takes a workflow block and the name it takes: --rename workflow/<name>@<catalog>=<new name>, not ${word}.`,
      );
    return { block: word.slice(0, at), name: word.slice(at + 1) };
  });
  return {
    ...(addOns.length ? { addOns } : {}),
    ...(detach.length ? { detach } : {}),
    ...(renames.length ? { renames } : {}),
    ...(accept.length ? { accept } : {}),
    ...(decline.length ? { decline } : {}),
  };
}

/** What an upgrade filed says: the version or the add-ons it moves, its record, the settings dropped, and what merges it. */
function filedLines(filed: FactoryUpgraded) {
  const { name, from, file, dropped, removed, conflicts, addOns, first, suggests } = filed;
  return [
    first
      ? firstLine(name)
      : from === filed.to
        ? `${name}: its ${addOns === undefined ? 'parameters' : 'add-ons'} at ${filed.to}`
        : `${name}: ${from ?? UNKNOWN} → ${filed.to}`,
    ...addOnLines(addOns),
    `filed: ${file}`,
    ...(removed === undefined ? [] : [`removed: ${removed.join(', ')}`]),
    ...(dropped.length ? [`dropped: ${dropped.join(', ')}`] : []),
    conflicts
      ? `${conflicts} conflict${conflicts === 1 ? '' : 's'} wait for a choice: nemia factory upgrade ${name} --to ${filed.to} --dry-run shows each, and nemia factory resolve its line; the daemon merges once each has one`
      : first
        ? 'it runs with them from now on'
        : 'the daemon merges it on its next pass (nemia up)',
    ...suggestLines(name, suggests),
  ] satisfies string[];
}

/**
 * What the upgrade `payload` of `factory` warns of a machine with no wall, read off its dry run, so it is said before the upgrade is
 * filed. None where the api refuses the dry run for what was asked: it refuses the filing too, in its own words. Any other failure of the
 * dry run (no answer in time, one that does not read, the api's own error) says nothing of the filing, so it is thrown and nothing is
 * filed.
 */
async function warnedOf(factory: string, payload: FactoryUpgradeWrite) {
  try {
    const planned = await asked('factory upgrade', (c) =>
      c.factories.upgrade({ params: { factory }, query: { dryRun: DRY_RUN_ALL }, payload }),
    );
    return 'kind' in planned ? unwalledLines(planned) : [];
  } catch (err) {
    if (err instanceof Refused && err.status !== undefined && err.status.code < 500) return [];
    throw err;
  }
}

/**
 * `nemia factory upgrade`: an upgrade filed, by the plan's digest where its preview printed one; what it warns of a machine with no
 * wall is printed first.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryUpgrade(args: Args) {
  const factory = textOf(args, 'factory');
  const [to, plan] = [textArg(args, 'to'), textArg(args, 'plan')];
  const payload = {
    ...(to === undefined ? {} : { to }),
    ...(await templateOf(args, 'factory upgrade')),
    ...(await addOnsOf(args)),
    ...setsOf(args),
    ...(plan === undefined ? {} : { plan }),
    ...(switchArg(args, 'downgrade') ? { downgrade: true } : {}),
  };
  if (args.dryRun === DRY_RUN_ALL) {
    const planned = await asked('factory upgrade', (c) =>
      c.factories.upgrade({ params: { factory }, query: { dryRun: DRY_RUN_ALL }, payload }),
    );
    if (!('kind' in planned))
      throw new Refused('nemia factory upgrade --dry-run was answered with an upgrade, not a plan: nothing more to print.');
    said(planLines(planned));
    return 0;
  }
  const warned = await warnedOf(factory, payload);
  if (warned.length) said(warned);
  const filed = await asked('factory upgrade', (c) => c.factories.upgrade({ params: { factory }, query: {}, payload }));
  if ('kind' in filed)
    throw new Refused('nemia factory upgrade was answered with a plan, not an upgrade: ask again with --dry-run to preview it.');
  said(filedLines(filed));
  return 0;
}

/** The choice the resolve's arguments give: ours, theirs, or the text of `--file`, read here. */
const choiceOf = (args: Args) =>
  (switchArg(args, 'ours')
    ? { ours: true }
    : switchArg(args, 'theirs')
      ? { theirs: true }
      : { text: fileText(textOf(args, 'file'), 'factory resolve') }) satisfies { ours: true } | { theirs: true } | { text: string };

/**
 * `nemia factory resolve`: one conflict of the upgrade under way given its choice, and what still waits.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryResolve(args: Args) {
  const factory = textOf(args, 'factory');
  const conflict = textOf(args, 'conflict');
  const payload = { conflict, ...choiceOf(args) };
  const { name, at, to, file, left, proposed, waits } = await asked('factory resolve', (c) =>
    c.factories.resolve({ params: { factory }, payload }),
  );
  said([
    `${name}: ${at} resolved for the upgrade to ${to} — ${file}`,
    ...(proposed === undefined
      ? []
      : [
          `the ${proposed.kind} ${proposed.name} is proposed as your choices compose it, ${proposed.proposal}: ${approveLine(name, proposed.proposal)}`,
        ]),
    left.length
      ? `${left.length} conflict${left.length === 1 ? '' : 's'} still wait for a choice: ${left.map((c) => resolveLine(name, c)).join('; ')}`
      : waits.length
        ? `every conflict has a choice: the daemon merges once ${waits.join(', ')} applied (${waits.map((p) => approveLine(name, p)).join('; ')})`
        : 'every conflict has a choice: the daemon merges on its next pass (nemia up)',
  ]);
  return 0;
}
