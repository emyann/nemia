/**
 * A hand-made factory taken over in place by a template, as the command line asks it: `nemia factory adopt <name> --template … --dry-run`
 * previews the takeover and writes nothing (`adoptPreview`), printing the plan's digest; `nemia factory adopt <name> --template … --plan
 * <digest>` writes it (`FACTORY_ADOPT`), refused where the digest is not the plan's now.
 * The takeover stages the render as the factory's base and tree, then gives its file the template: its name, repositories, schedules,
 * instruction, cards, runs and stats stay, and a run in flight keeps the workflow frozen on its record. The daemon writes its status on its
 * next pass. Judged by `adopt.ts`, read and staged by `adopt.store.ts`.
 */
import { Effect } from 'effect';
import { EngineService, tried } from '../runtime-client.ts';
import { informerMemo } from '../rest/informer.verb.ts';
import { runsSummarized } from '../summary/summary.verb.ts';
import { runInFactory, kindOf } from '../run-state/run-state.ts';
import { DRY_RUN_ALL, FACTORY_ADOPT_WORDS, type CauseCode } from 'objects';
import { shellArg, type Args } from '../command/command.ts';
import type { Served } from '../command/entry.verb.ts';
import {
  adoptCall,
  leftoverFixes,
  otherTemplateFixes,
  previewFixes,
  settingFixes,
  strandedFixes,
  templatedFixes,
  templateFixes,
  type RefusedCall,
} from '../fixes/index.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import { FactoryDoor, filedFactory, refuseName } from '../factory/door/factories.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { nemiaWrites } from '../audit/ledger.store.ts';
import { workedOn, type Factory, type FactoryTemplate } from '../factory/factory.ts';
import { homeJudged, renderedAt } from '../factory/applied/rendered.verb.ts';
import { problemsSaid, type Unrendered } from '../factory/applied/index.ts';
import { builtinSettings } from '../factory/settings/declared.verb.ts';
import { treeDir, type Entry } from '../factory/applied/applied.store.ts';
import { filedByAPerson } from '../factory/upgrade/filer.verb.ts';
import { instructionTaken } from '../factory/upgrade/instruction-asked.ts';
import { keptJudged } from '../role/kept.verb.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { takeoverSaid } from '../factory/upgrade/plan-said.verb.ts';
import { sourceGiven } from '../template/door/templates.ts';
import {
  adopted,
  adoptPlan,
  adoptRefusal,
  strandedCards,
  strandedSchedules,
  templatedAdoptRefusal,
  type Adoption,
  type AdoptPlan,
} from './adopt.ts';
import type { AdoptRefusal } from '../../contracts/adopt.contract.ts';
import { adoptionAt, planDigest, stageAdoption } from './adopt.store.ts';

/** The cause each kind of `adoptRefusal`'s answer is refused as: what the takeover would strand is told from what it would leave behind. */
const ADOPT_CAUSES = {
  Templated: 'Templated',
  Stranded: 'Stranded',
  Leftover: 'LeftBehind',
} as const satisfies Record<Exclude<ReturnType<AdoptRefusal>, null>['kind'], CauseCode>;

/** The words under `key`, or none. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return (typeof value === 'string' ? value : undefined) satisfies string | undefined;
};

/** The words given under the flag `key` that takes many, in order. */
const manyOf = (args: Args, key: string) => {
  const value = args[key];
  return Array.isArray(value) ? value.map(String) : [];
};

/** The line that takes `name` over by the template at `source` with `sets`, carrying the plan's `digest`. */
const adoptLine = (name: string, source: string, sets: readonly string[], digest: string) =>
  `nemia factory adopt ${[name, '--template', source, ...sets.flatMap((s) => ['--set', s]), '--plan', digest].map(shellArg).join(' ')}`;

/** The ways out of a takeover of `factory` refused as `kind`, `call` its preview, made again once what stands in its way is settled. */
const takeoverFixes = (kind: keyof typeof ADOPT_CAUSES, factory: Factory, { cards, wiring }: Adoption, call: RefusedCall) => {
  if (kind === 'Templated') return templatedFixes(factory.name);
  if (kind === 'Leftover') return leftoverFixes();
  const names = strandedCards(cards, wiring.workflows).map((card) => card.name);
  return strandedFixes({ factory: factory.name, call }, names, strandedSchedules(factory.schedules, wiring.workflows));
};

/** What a takeover is asked of: the factory as it is, the template's source and `--set` words, its render, and its preview's call. */
type Asked = {
  factory: Factory;
  source: string;
  sets: string[];
  render: Extract<Effect.Success<ReturnType<typeof renderedAt>>, { entries: unknown }>;
  call: RefusedCall;
};

/**
 * The takeover `args` ask, as `verb` reads it, refused in order before anything is written: the name (`refuseName`, the default
 * factory a `Conflict`); no `--template` (`Invalid`); the factory (`NotFound`, naming those there are); one made from a template already
 * (`Conflict`, its way out the upgrade); a name no builtin template has (`NotFound`, `templatePlace`); and a template that does not render
 * with the `--set` words given over the settings the factory holds (`Invalid`, every problem), those that neither the template nor a
 * workflow the factory will offer declares dropped (`overlaid`). A bare `--template` word is a builtin name, anything else a path
 * (`sourceGiven`).
 */
const takeoverAsked = Effect.fn('takeoverAsked')(function* (args: Args, verb: string, notDone: string) {
  const name = textOf(args, 'factory') ?? '';
  yield* tried(() => refuseName(name, 'adopt'));
  const given = textOf(args, 'template');
  const call = adoptCall(name, given);
  if (given === undefined)
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: 'Factory',
          name,
          causes: [{ reason: 'FieldValueRequired', field: 'payload.template' }],
          remedies: templateFixes(call),
        },
        message: `${verb}: no template is named to take ${name} over. ${notDone}`,
      }),
    );
  const factory = yield* filedFactory(name, 'adopt');
  if (factory.template !== undefined)
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Factory', name, causes: [{ reason: 'Templated' }], remedies: templatedFixes(name) },
        message: `${verb}: ${templatedAdoptRefusal(name)} ${notDone}`,
      }),
    );
  const source = sourceGiven(given);
  const sets = manyOf(args, 'sets');
  const render = homeJudged(yield* renderedAt({ source }, { sets, held: factory.settings ?? {}, offered: builtinSettings() }), []);
  if ('problems' in render) {
    const problems = problemsSaid(render);
    const { settingsRefused }: Unrendered = render;
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: 'Factory',
          name,
          causes: problems.map((message) => ({ reason: 'FieldValueInvalid', message })),
          remedies: settingsRefused === undefined ? otherTemplateFixes(call) : settingFixes({ factory: name, call }, sets, settingsRefused),
        },
        message: `${verb}: ${source} cannot take ${name} over, with ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.join('\n')}\n${notDone}`,
      }),
    );
  }
  return { factory, source, sets, render, call } satisfies Asked;
});

/**
 * What `nemia factory adopt --dry-run` previews of a hand-made factory: the plan, what the template installs, whether only a person takes
 * it over, the plan's digest, and the line that takes it over.
 */
export type AdoptPreview = { kind: 'adopt'; plan: AdoptPlan; digest: string; line: string } & ReturnType<typeof takeoverSaid>;

/**
 * `nemia factory adopt <name> --template <name|folder|archive> [--set …] --dry-run` on a factory made from no template: what taking it
 * over would change (`adoptPlan`) — its runs those the run list counts waiting or in flight (`kindOf`) — what the template installs, with
 * whether only a person takes it over (`takeoverSaid`), its digest, and the adopt line; nothing written, and no `--plan` asked. Run with
 * the store's root given (`StoreRoot`). Refused as `takeoverAsked` refuses.
 */
const adoptPreview = Effect.fn('adoptPreview')(function* (args: Args) {
  const home = yield* StoreRoot;
  const verb = 'nemia factory adopt --dry-run';
  const notDone = 'Nothing was written.';
  const { factory, source, sets, render, call } = yield* takeoverAsked(args, verb, notDone);
  const read = yield* adoptionAt(home, factory, render, notDone, call);
  const digest = yield* tried(() => planDigest(factory, render, source));
  const summaries = yield* runsSummarized(yield* EngineService, {
    home,
    memo: informerMemo(),
    verify: false,
  });
  const open = summaries.filter((r) => runInFactory(factory.name)(r) && kindOf(r) !== 'finished').map((r) => r.id);
  const plan = adoptPlan(factory, read.adoption, open, read.rules, render.dropped);
  const said = yield* tried(() => takeoverSaid(factory, render));
  const line = adoptLine(factory.name, source, sets, digest);
  return { kind: 'adopt', plan, ...said, digest, line } satisfies AdoptPreview;
});

/** What `nemia factory adopt` wrote: the factory, its file, the template it is now made from, and the tree it runs from. */
type Adopted = { name: string; file: string; template: FactoryTemplate; tree: string };

/**
 * Refuses the takeover of `factory` by the render `entries` where it leaves it another instruction than it reads now and the caller does
 * not hold `factory-instruction` there.
 */
const instructionJudged = Effect.fn('instructionJudged')(function* (factory: Factory, entries: readonly Entry[], notDone: string) {
  const kept = factory.instruction !== undefined || workedOn(factory).length > 0;
  const now = kept ? yield* (yield* FactoryDoor).instruction.read(FactoryName.read(factory.name)) : { words: null, error: null };
  if (now.error === null && !instructionTaken(now.words, entries)) return;
  yield* keptJudged('factory-instruction', factory.name, {
    object: { kind: 'Factory', name: factory.name },
    field: 'spec.instruction',
    does: "a takeover that changes the factory's instruction",
    notDone,
  });
});

/**
 * The takeover `args` ask, written: refused as `takeoverAsked` refuses; then an agent's session where only a person takes it over
 * (`filedByAPerson`); then no `--plan` (`Invalid`) and a `--plan` that is not the
 * digest of the plan now (`Conflict`), the way out of each its preview; then what `adoptRefusal` refuses (`Conflict`), and a change of its
 * instruction by who may not make it (`instructionJudged`). Then the render
 * staged as the base and the tree, and the factory's file given the template (`adopted`), through the Factory door.
 */
const adoptedNow = Effect.fn('adoptedNow')(function* (args: Args) {
  const home = yield* StoreRoot;
  const verb = 'nemia factory adopt';
  const notDone = 'Nothing was taken over.';
  const { factory, source, render, call } = yield* takeoverAsked(args, verb, notDone);
  const said = yield* tried(() => takeoverSaid(factory, render));
  yield* filedByAPerson(said.personOnly === true, factory.name, factory.name, notDone);
  const remedies = previewFixes({ factory: factory.name, call });
  const plan = textOf(args, 'plan');
  if (plan === undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'FieldValueRequired', field: 'payload.plan' }], remedies },
        message: `${verb} takes over only by a plan a person previewed. ${notDone}`,
      }),
    );
  const digest = yield* tried(() => planDigest(factory, render, source));
  if (plan !== digest)
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.plan' }], remedies },
        message: `${verb}: --plan ${plan} is not the plan of ${factory.name}'s takeover now — the factory's file, the template, its version, its settings or its render changed since it was previewed. ${notDone}`,
      }),
    );
  const read = yield* adoptionAt(home, factory, render, notDone, call);
  const refused = adoptRefusal(factory, read.adoption);
  if (refused !== null)
    return yield* Effect.fail(
      new Conflict({
        details: {
          kind: 'Factory',
          name: factory.name,
          causes: [{ reason: ADOPT_CAUSES[refused.kind] }],
          remedies: takeoverFixes(refused.kind, factory, read.adoption, call),
        },
        message: `${verb}: ${refused.message} ${notDone}`,
      }),
    );
  yield* instructionJudged(factory, render.entries, notDone);
  yield* nemiaWrites(
    home,
    factory.name,
    tried(() => stageAdoption(home, factory.name, render.entries)),
  );
  const template: FactoryTemplate = { source, version: render.version };
  const tree = treeDir(home, factory.name);
  const file = yield* (yield* FactoryDoor).factories.rewrite(adopted(factory, read.adoption.wiring, template, tree, render.params));
  return { name: factory.name, file, template, tree } satisfies Adopted;
});

/**
 * `nemia factory adopt`: a hand-made factory taken over in place by the template whose takeover `--dry-run` previewed; with `--dry-run`,
 * that preview (`adoptPreview`), nothing written.
 */
export const FACTORY_ADOPT: Served<Adopted | AdoptPreview> = {
  ...FACTORY_ADOPT_WORDS,
  handler: (args) => (args.dryRun === DRY_RUN_ALL ? adoptPreview(args) : adoptedNow(args)),
};
