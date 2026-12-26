/**
 * A refused upgrade asked again with what a person pressed of its fixes laid over it: what a press changes, read off what it picked
 * (`changeOf`), and the whole ask with that change (`upgradeAgain`, proved by contracts/upgrade-again.contract.ts).
 */
import type { FactoryUpgradeWrite, TemplateGiven } from 'objects';
import type { UpgradeAgain, UpgradeChange } from '../../contracts/upgrade-again.contract.ts';
import { listPicked, type Picked, pickOf, type Remake } from './refusal.ts';

/** The keys of a refused upgrade a press may change, by the command's words. */
const UPGRADE_KEYS = ['to', 'addOns', 'blocks', 'detach', 'sets', 'downgrade'] as const;

/** The add-on `source` names, as the api takes it: a path of its machine where it starts with `/`, else a name. */
const givenBy = (source: string) => {
  const given: TemplateGiven = source.startsWith('/') ? { path: source } : { name: source };
  return given;
};

/**
 * What a press changes of the upgrade `ask`, read off what it picked: a block is attached as an add-on is, and the settings are those asked
 * with the ones picked laid over them.
 * @param ask What the refused upgrade asked.
 * @param picked What the press changes, by the command's keys.
 */
const changeOf = (ask: FactoryUpgradeWrite, picked: readonly Picked[]) => {
  const under = (...keys: readonly string[]) => picked.flatMap(({ key, value }) => (keys.includes(key) ? [String(value)] : []));
  return {
    to: pickOf(picked, 'to') ?? null,
    addOns: under('addOns', 'blocks'),
    detach: under('detach'),
    sets: under('sets').length === 0 ? null : listPicked(ask.sets ?? [], picked, 'sets'),
    downgrade: picked.some(({ key, value }) => key === 'downgrade' && value === true),
  } satisfies UpgradeChange;
};

/**
 * A field of an upgrade `upgradeAgain` does not name: none, and one added to the ask is refused by the types until it is carried or left
 * out.
 */
type Uncarried = Exclude<
  keyof FactoryUpgradeWrite,
  'to' | 'template' | 'addOns' | 'detach' | 'sets' | 'renames' | 'accept' | 'decline' | 'downgrade' | 'plan'
>;

/**
 * The upgrade `ask` with `change` laid over it, the digest of a plan left out, since what is asked has changed.
 * @param ask What the refused upgrade asked.
 * @param change What the press changes of it.
 * @public Read by tsverify, which proves it.
 */
export const upgradeAgain: UpgradeAgain = (ask, change) => {
  const to = change.to ?? ask.to;
  const sets = change.sets ?? ask.sets;
  return {
    ...(to === undefined ? {} : { to }),
    ...(ask.template === undefined ? {} : { template: ask.template }),
    ...(ask.addOns === undefined && change.addOns.length === 0 ? {} : { addOns: [...(ask.addOns ?? []), ...change.addOns.map(givenBy)] }),
    ...(ask.detach === undefined && change.detach.length === 0 ? {} : { detach: [...(ask.detach ?? []), ...change.detach] }),
    ...(sets === undefined ? {} : { sets }),
    ...(ask.renames === undefined ? {} : { renames: ask.renames }),
    ...(ask.accept === undefined ? {} : { accept: ask.accept }),
    ...(ask.decline === undefined ? {} : { decline: ask.decline }),
    ...(change.downgrade || ask.downgrade === true ? { downgrade: true } : {}),
  } satisfies FactoryUpgradeWrite & Record<Uncarried, unknown>;
};

/**
 * The refused upgrade `ask` with what a press changes of it.
 * @param ask What the refused upgrade asked.
 * @param picked What the press changes, by the command's keys.
 */
export const upgradePicked = (ask: FactoryUpgradeWrite, picked: readonly Picked[]) => upgradeAgain(ask, changeOf(ask, picked));

/**
 * How a page previews a refused upgrade again. The factory and that it is a preview are the page's own, whatever a fix says of them.
 * @param make Previews the refused upgrade with what a press changes of it (`upgradePicked`).
 * @param out Whether that preview is still out.
 */
export const upgradeRemade = (make: (picked: readonly Picked[]) => void, out: boolean) =>
  ({ command: 'factory upgrade', keys: UPGRADE_KEYS, holds: ['factory', 'dryRun'], make, out }) satisfies Remake;
