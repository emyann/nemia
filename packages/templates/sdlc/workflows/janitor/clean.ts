/**
 * `node clean.ts <the groom check's files folder>` — the janitor's cleaning of the inbox, run once a person approved Argus's verdicts at
 * his gate (`WF_PARENT_ARTIFACTS`, the folder the groom check wrote `groom.md`, `groom/<card>.json` and `groom/plan.json` in).
 *
 * For each action of the plan it reads the card, just before acting on it, as `nemia get cards/<card> -n <the plan's factory> -o json`
 * serves it, and asks
 * `cleaningOf` (proved by `contracts/clean.contract.ts`) what to do: `nemia delete cards/<card>` for a card judged done or replaced,
 * `nemia apply -f <its amended file>` for a stale one, or nothing, naming why: the card is gone, started since, already amended, or
 * written since the groom check read it. Where `nemia apply` is refused because the card moved between the read and the write, the card
 * is skipped as written. Nothing a skip names fails the node. It prints a line per card and writes `clean.md` under `WF_ARTIFACTS`.
 * It carries nothing between runs: run again on the same plan, the cards removed are gone and the ones amended read as amended, so it
 * changes nothing more.
 *
 * Exits 1, naming the fix on stderr, when the folder is not given (`WF_PARENT_ARTIFACTS` empty), `groom/plan.json` is missing or is not a
 * plan, `WF_ARTIFACTS` is unset, or `nemia` fails on a card other than by a card that moved; a retry of the node is safe.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Cleaning, CleaningOf, Planned, Served } from '../../../contracts/clean.contract.ts';

/** One action of the groom check's plan. */
type Action = Planned & { card: string; file: string | null };

/** A card as `nemia get` serves it, the fields read here. */
type Card = { metadata: { name: string; resourceVersion?: string }; spec: { body?: string }; status?: { inPlay?: boolean } };

/** A reason the node stops: said on stderr, exit 1. */
class Refusal extends Error {}

/** Whether the card is removed, amended, or skipped, and why, as the contract proves. */
export const cleaningOf: CleaningOf = (planned, served) => {
  if (!served.there) return 'gone';
  if (!served.inPlay) return 'out-of-play';
  if (planned.verdict === 'stale' && served.body === planned.body) return 'amended';
  if (served.resourceVersion !== planned.resourceVersion) return 'written';
  return planned.verdict === 'stale' ? 'amend' : 'remove';
};

/** Why a card was skipped, in the report's words. */
const WHY: Record<Exclude<Cleaning, 'remove' | 'amend'>, string> = {
  gone: 'the card is gone',
  'out-of-play': 'the card was started since the verdicts',
  amended: 'the card already reads as amended',
  written: 'the card was written since the groom check read it',
};

/** Where `nemia` runs: the run's workspace. */
const workspace = () => process.env.WF_WORKSPACE || process.cwd();

/** `nemia <args>`: its exit, stdout and stderr. */
function nemia(args: readonly string[]) {
  const ran = spawnSync('nemia', args, { cwd: workspace(), encoding: 'utf8', timeout: 60_000, maxBuffer: 64 << 20 });
  return { code: ran.status, out: (ran.stdout ?? '').trim(), err: `${ran.stderr ?? ''}${ran.error?.message ?? ''}`.trim() };
}

/** `nemia get <args>` parsed as JSON; refuses where `nemia` fails or does not print JSON. */
function read(args: readonly string[]) {
  const ran = nemia(['get', ...args, '-o', 'json']);
  if (ran.code !== 0) throw new Refusal(`nemia get ${args.join(' ')} failed: ${ran.err}; run the node again once it answers`);
  try {
    return JSON.parse(ran.out);
  } catch {
    throw new Refusal(`nemia get ${args.join(' ')} did not print JSON: run the node again once it does`);
  }
}

/**
 * The card `name` as the api serves it now, read just before it is acted on; undefined where it is gone. A failed read of one card is
 * told from a card gone by the factory's listing, which holds no such name.
 */
function current(namespace: string, name: string) {
  const ran = nemia(['get', `cards/${name}`, '-n', namespace, '-o', 'json']);
  if (ran.code === 0) {
    try {
      return JSON.parse(ran.out) as Card;
    } catch {
      throw new Refusal(`nemia get cards/${name} did not print JSON: run the node again once it does`);
    }
  }
  const page = read(['cards', '-n', namespace]) as { items?: Card[] };
  if ((page.items ?? []).some((card) => card.metadata.name === name))
    throw new Refusal(`nemia get cards/${name} failed: ${ran.err}; run the node again once it answers`);
  return undefined;
}

/** `card` as the contract reads it, or as gone where it is not served. */
const servedOf = (card: Card | undefined) =>
  ({
    there: card !== undefined,
    inPlay: card?.status?.inPlay === true,
    resourceVersion: card?.metadata.resourceVersion ?? '',
    body: card?.spec.body ?? '',
  }) satisfies Served;

/** The plan under `folder`; refuses one that is missing or is not a plan. */
function planOf(folder: string | undefined) {
  if (!folder)
    throw new Refusal(
      "WF_PARENT_ARTIFACTS is empty, so the groom check's plan is not known: run this node in a run, after the groom check",
    );
  const file = path.join(folder, 'groom', 'plan.json');
  let plan: { namespace?: unknown; actions?: unknown };
  try {
    plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Refusal(`${file} does not read as JSON (${(err as Error).message}): the groom check writes it, so run it again`, {
      cause: err,
    });
  }
  const actions = plan.actions;
  const ok = (a: unknown) => {
    const o = a as Record<string, unknown> | null;
    return (
      !!o &&
      typeof o.card === 'string' &&
      ['done', 'replaced', 'stale'].includes(o.verdict as string) &&
      typeof o.resourceVersion === 'string' &&
      typeof o.body === 'string' &&
      (o.verdict === 'stale' ? typeof o.file === 'string' && o.file !== '' : o.file === null)
    );
  };
  if (typeof plan.namespace !== 'string' || !Array.isArray(actions) || !actions.every(ok))
    throw new Refusal(`${file} is not a plan (a namespace and its actions): the groom check writes it, so run it again`);
  return { namespace: plan.namespace, actions: actions as Action[] };
}

/** Acts on `a` as `cleaningOf` says, `verb`; answers what was done, or the skip when `nemia apply` finds the card moved. */
function act(a: Action, verb: Cleaning, folder: string, namespace: string) {
  if (verb === 'remove') {
    const ran = nemia(['delete', `cards/${a.card}`]);
    if (ran.code !== 0) throw new Refusal(`nemia delete cards/${a.card} failed: ${ran.err}; run the node again, it is safe to`);
    return verb;
  }
  if (verb === 'amend' && a.file) {
    const ran = nemia(['apply', '-f', path.join(folder, 'groom', a.file)]);
    if (ran.code === 0) return verb;
    const now = servedOf(current(namespace, a.card));
    if (cleaningOf(a, now) === 'written') return 'written';
    throw new Refusal(`nemia apply -f ${a.file} failed for ${a.card}: ${ran.err}; run the node again, it is safe to`);
  }
  return verb;
}

/** Applies the plan and writes the report. */
function main() {
  const folder = process.argv[2] || undefined;
  const { namespace, actions } = planOf(folder);
  const artifacts = process.env.WF_ARTIFACTS;
  if (!artifacts) throw new Refusal('WF_ARTIFACTS is not set, so there is nowhere to write the report: run this node in a run');
  const lines: string[] = [];
  for (const a of actions) {
    const verb = cleaningOf(a, servedOf(current(namespace, a.card)));
    const done = act(a, verb, folder as string, namespace);
    const line =
      done === 'remove'
        ? `${a.card} is removed (${a.verdict})`
        : done === 'amend'
          ? `${a.card} is amended`
          : `${a.card} is skipped: ${WHY[done]}`;
    lines.push(line);
    console.log(`nemia clean: ${line}`);
  }
  fs.mkdirSync(artifacts, { recursive: true });
  fs.writeFileSync(
    path.join(artifacts, 'clean.md'),
    ['# The inbox cleaned', '', ...(lines.length ? lines.map((l) => `- ${l}`) : ['Nothing to do.']), ''].join('\n'),
  );
}

if (import.meta.main) {
  try {
    main();
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    console.error(`nemia clean: ${err.message}`);
    process.exitCode = 1;
  }
}
