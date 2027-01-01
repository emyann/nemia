/**
 * The preview of an upgrade and the press that files it. A Preview press asks the api's dry run (nothing is written, nothing kept across
 * visits); the plan it answers is drawn whole, and its digest is what the Upgrade press files. The press is offered only where every
 * workflow would still load. A refused preview shows the api's ways out, each a press that previews the same upgrade with what it
 * changes. The refusal opens and the plan rises once from the press that asked, and each goes as it is answered; under reduced motion each
 * is drawn at once.
 */
import type { ReactNode, Ref, RefObject } from 'react';
import type { FactoryAddPlan, FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { CutPress, PendingButton } from '@/components/look';
import { Moving, MovingGroup } from 'ui/parts';
import { RefusalBox } from '@/components/remedy/RefusalBox';
import { WallFixes } from '@/components/setup/WallRow';
import { Body, Button, Title } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';
import { upgradeOffer } from '@/lib/upgradeOffer';
import { usePreviewed } from './usePreviewed';

/** One section of a plan: its heading and its lines, marked by its name for the tests. */
export function Part({ name, title, tone, children }: { name: string; title: string; tone?: 'yours' | 'failure'; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-1" data-plan-section={name}>
      <Title size="small" component="h3" className={tone === 'yours' ? 'text-yours' : tone === 'failure' ? 'text-failure' : undefined}>
        {title}
      </Title>
      {children}
    </section>
  );
}

/** A list of lines, each broken wherever it must so none runs past the column. */
export function Lines({ lines, mono = false }: { lines: readonly string[]; mono?: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line) => (
        <Body size="medium" component="li" key={line} className={mono ? 'font-mono break-all' : 'break-words'}>
          {line}
        </Body>
      ))}
    </ul>
  );
}

/** The installs groups in the order they are said, each with the words that head it. */
const INSTALLS = [
  ['runs', 'Runs on your machine'],
  ['roles', 'Can do in Nemia'],
  ['servers', 'Connects to'],
  ['secrets', 'Given secrets'],
  ['steps', 'Steps'],
  ['reads', 'Agents reading new text'],
  ['settings', 'New settings'],
] as const;

/**
 * The words of an add-on's move: attached at a version, detached from one, renamed, or moved between two.
 * @param m The move, as the plan says it.
 */
export const addOnLine = (m: NonNullable<FactoryUpgradePlan['addOns']>[number]) => {
  if (m.from === undefined) return `Attach ${m.name} ${m.to ?? ''}`;
  if (m.to === undefined) return `Detach ${m.name} ${m.from}`;
  return m.was === undefined ? `Move ${m.name} ${m.from} → ${m.to}` : `Rename ${m.was} ${m.from} → ${m.name} ${m.to}`;
};

/** The words of each program an add-on's move renames. */
const programLines = (m: NonNullable<FactoryUpgradePlan['addOns']>[number]) =>
  (m.programs ?? []).map((one) => `Rename program ${one.from} → ${one.to}`);

/** The words of each setting an add-on's move replaces with another: the value it carries, and what the add-on says of it. */
const settingLines = (m: NonNullable<FactoryUpgradePlan['addOns']>[number]) =>
  (m.settings ?? []).flatMap(({ from, to, value, says }) => [
    `Setting ${from} → ${to}${value === undefined || value === '' ? '' : `: ${String(value)}`}`,
    ...(says === undefined ? [] : [says]),
  ]);

/** What the factory has or lacks of what the plan relies on, as each reads. */
const reliedLine = (r: NonNullable<FactoryUpgradePlan['relies']>[number]) =>
  `${r.name} (${r.workflows.join(', ')}): ${r.has === undefined ? 'checked once it is in' : r.has ? 'has' : 'lacks'}`;

/** The files that merge cleanly, counted, and each with the side it came from. */
function Merged({ merge }: { merge: FactoryUpgradePlan['merge'] }) {
  const sides = ['template', 'factory', 'both'] as const;
  return (
    <Part name="merged" title="Merges cleanly">
      <Body size="medium" component="p" data-plan-merged={merge.merged.length}>
        {merge.merged.length} {merge.merged.length === 1 ? 'file' : 'files'}
      </Body>
      {merge.merged.length > 0 && (
        <details>
          <summary className="cursor-pointer text-on-surface-variant">Each file and the side it came from</summary>
          <ul className="mt-1 flex flex-col gap-1">
            {sides.flatMap((side) =>
              merge.merged
                .filter((m) => m.from === side)
                .map((m) => (
                  <Body size="small" component="li" key={m.at} className="flex flex-wrap gap-x-2" data-plan-file={m.from}>
                    <span className="font-mono break-all">{m.at}</span>
                    <span className="text-on-surface-variant">{m.from === 'factory' ? 'yours' : m.from}</span>
                  </Body>
                )),
            )}
          </ul>
        </details>
      )}
    </Part>
  );
}

/**
 * What a plan installs, each kind under its words; nothing where it installs none.
 * @param props.installs What the api's dry run says it installs; absent where it says none.
 */
export function InstallsPart({ installs }: { installs: FactoryAddPlan['installs'] | undefined }) {
  const rows = installs === undefined ? [] : INSTALLS.map(([key, title]) => ({ key, title, lines: installs[key] }));
  const held = rows.filter(({ lines }) => lines.length > 0);
  if (held.length === 0) return null;
  return (
    <Part name="installs" title="Installs">
      {held.map(({ key, title, lines }) => (
        <div key={key} className="flex min-w-0 flex-col gap-1" data-plan-installs={key}>
          <Body size="small" component="p" className="text-on-surface-variant">
            {title}
          </Body>
          <Lines lines={lines} mono={key !== 'reads'} />
        </div>
      ))}
    </Part>
  );
}

/** Says of a plan the api marks `personOnly` that only a person may approve it, and why. */
export function PersonOnly() {
  return (
    <Body size="medium" component="p" data-person-only>
      A person approves this: it runs code from a catalog nobody vouched for, or gives a role that sets Secrets.
    </Body>
  );
}

/**
 * An upgrade plan drawn whole: the wall this machine lacks where the version counts on one, the add-ons it moves or renames and the files
 * that follow, what it would break, what it installs, the settings it drops, its conflicts and the files that merge cleanly. Each section
 * is marked `data-plan-section`; a section with nothing to say is not drawn.
 * @param props.plan What the api's dry run answered.
 * @param props.versions Holds the line of its versions, for the caller that gives it the focus; none where nobody does.
 */
export function UpgradePlanView({ plan, versions }: { plan: FactoryUpgradePlan; versions?: Ref<HTMLDivElement> }) {
  const relies = plan.relies ?? [];
  return (
    <div className="flex min-w-0 flex-col gap-4" data-upgrade-plan>
      <div ref={versions} tabIndex={-1} className={focusRing()} data-plan-versions>
        <Body size="medium" component="p">
          {plan.name}: <span className="font-mono">{plan.first === true ? 'no template' : (plan.from ?? 'unknown')}</span> →{' '}
          <span className="font-mono">{plan.to}</span>
        </Body>
      </div>
      {plan.first === true && (
        <Part name="first" title="Template">
          <Body size="medium" component="p">
            It goes onto the blank template, keeping its workflows.
          </Body>
        </Part>
      )}
      {plan.unwalled !== undefined && (
        <Part name="unwalled" title="No wall" tone="yours">
          <Body size="medium" component="p" className="break-words">
            This version counts on a wall. {plan.unwalled.message}
          </Body>
          <WallFixes fixes={plan.unwalled.fixes} />
        </Part>
      )}
      {plan.addOns !== undefined && plan.addOns.length > 0 && (
        <Part name="addons" title="Add-ons">
          <Lines lines={plan.addOns.flatMap((m) => [addOnLine(m), ...programLines(m), ...settingLines(m)])} />
        </Part>
      )}
      {plan.rewrites !== undefined && plan.rewrites.length > 0 && (
        <Part name="rewrites" title="Renamed in">
          <Lines lines={plan.rewrites} mono />
        </Part>
      )}
      {plan.breaks !== undefined && plan.breaks.length > 0 && (
        <Part name="breaks" title="Would break" tone="failure">
          <Lines lines={plan.breaks} />
        </Part>
      )}
      {relies.length > 0 && (
        <Part name="needs" title="Needs">
          <Lines lines={relies.map(reliedLine)} />
        </Part>
      )}
      <InstallsPart installs={plan.installs} />
      {plan.next.dropped.length > 0 && (
        <Part name="dropped" title="Settings dropped">
          <Lines lines={plan.next.dropped} mono />
        </Part>
      )}
      {plan.merge.conflicts.length > 0 && (
        <Part name="conflicts" title="Conflicts" tone="yours">
          <ul className="flex flex-col gap-1">
            {plan.merge.conflicts.map((c) => (
              <Body size="medium" component="li" key={c.at} className="flex flex-col" data-plan-conflict={c.at}>
                <span className="font-mono break-all">{c.at}</span>
                {c.message !== undefined && <span className="text-on-surface-variant break-words">{c.message}</span>}
              </Body>
            ))}
          </ul>
        </Part>
      )}
      <Merged merge={plan.merge} />
    </div>
  );
}

/** What a plan offers, as `upgradeOffer` decides it. */
const offerOf = (plan: FactoryUpgradePlan) => upgradeOffer({ breaks: plan.breaks?.length ?? 0, conflicts: plan.merge.conflicts.length });

/** The words of an offer: what its press does, or why there is none. */
function OfferWords({ offer }: { offer: ReturnType<typeof offerOf> }) {
  if (offer.kind === 'held')
    return (
      <div className="flex flex-col gap-1 text-failure" data-upgrade-held>
        <Body size="medium" component="p">
          Held: {offer.breaks} {offer.breaks === 1 ? 'workflow' : 'workflows'} would not load.
        </Body>
        <Body size="medium" component="p">
          Fix what is listed above, then preview again.
        </Body>
      </div>
    );
  return (
    <Body size="medium" component="p" className={offer.kind === 'conflicts' ? 'text-yours' : undefined} data-upgrade-offer={offer.kind}>
      {offer.kind === 'conflicts'
        ? `${offer.conflicts} ${offer.conflicts === 1 ? 'conflict waits' : 'conflicts wait'} for your choice once filed.`
        : 'Merged on the next pass.'}
    </Body>
  );
}

/**
 * The foot of a side sheet that files a plan, laid out as a form's in a floating surface (`DESIGN.md`, *How a form is laid out*): the
 * offer's words at the left, or over the buttons where one line does not hold both, then Cancel and the press last, at the right. Cancel
 * keeps its place as the plan comes and goes, so it keeps the focus.
 * @param props.plan The plan it files; null while there is none to file, which leaves Cancel alone.
 * @param props.press Files the upgrade.
 * @param props.pending Whether the filing is still out.
 * @param props.label The press's words.
 * @param props.onCancel Closes the sheet.
 */
export function SheetOffer({
  plan,
  press,
  pending,
  label,
  onCancel,
}: {
  plan: FactoryUpgradePlan | null;
  press: () => void;
  pending: boolean;
  label: string;
  onCancel: () => void;
}) {
  const offer = plan && offerOf(plan);
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {offer && (
        <div className="mr-auto min-w-0">
          <OfferWords offer={offer} />
        </div>
      )}
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
        <Button variant="outlined" onPress={onCancel}>
          Cancel
        </Button>
        {offer && offer.kind !== 'held' && (
          <CutPress data-upgrade-press pending={pending} onPress={press}>
            {label}
          </CutPress>
        )}
      </div>
    </div>
  );
}

/**
 * The offer under a plan in a page: the words that say what the press does, or why there is none, and the press.
 * @param props.plan The plan the offer is under.
 * @param props.press Files the upgrade.
 * @param props.pending Whether the filing is still out.
 * @param props.label The press's words.
 */
function PlanOffer({ plan, press, pending, label }: { plan: FactoryUpgradePlan; press: () => void; pending: boolean; label: string }) {
  const offer = offerOf(plan);
  if (offer.kind === 'held') return <OfferWords offer={offer} />;
  return (
    <div className="flex flex-col gap-2">
      <OfferWords offer={offer} />
      <div>
        <CutPress data-upgrade-press pending={pending} onPress={press}>
          {label}
        </CutPress>
      </div>
    </div>
  );
}

/**
 * The refusal of an upgrade's preview or its filing, with its ways out to press. It takes the focus of a press that is refused again.
 * @param props.factory The factory's name.
 * @param props.refused What was refused; null for nothing.
 * @param props.line What takes the focus of the press that went, while a refusal is drawn.
 * @param props.notFiled What a refused filing is said as.
 */
export function UpgradeRefused({
  factory,
  refused,
  line,
  notFiled,
}: {
  factory: string;
  refused: ReturnType<typeof usePreviewed>['refused'];
  line: RefObject<HTMLDivElement | null>;
  notFiled: string;
}) {
  return (
    <div {...(refused === null ? {} : { ref: line })} tabIndex={-1} className={focusRing({ className: 'min-w-0 empty:hidden' })}>
      <RefusalBox
        refusal={refused?.refusal ?? null}
        not={refused?.of === 'filing' ? notFiled : 'Not previewed'}
        of="upgrade"
        namespace={factory}
        onDone={() => undefined}
      />
    </div>
  );
}

/**
 * A Preview press for the upgrade `ask` of `factory`, and under it what it answers: the plan with the press that files exactly what was
 * previewed, or the api's refusal with its ways out, each of which previews the same upgrade again with what it changes. A refused filing
 * drops the plan, so the person previews again. What takes the place of a press that went takes its focus.
 * @param props.factory The factory's name.
 * @param props.ask What the upgrade asks: a version, or add-ons to attach, move or detach.
 */
export function UpgradePreview({ factory, ask }: { factory: string; ask: FactoryUpgradeWrite }) {
  const { line, preview, reading, pressing, refused, plan, file, filing } = usePreviewed(factory);
  return (
    <div className="flex min-w-0 flex-col gap-3" data-upgrade-preview>
      <div>
        <PendingButton
          variant="outlined"
          data-upgrade-preview-press
          pending={reading}
          isDisabled={pressing}
          onPress={() => preview({ ask, pressed: false })}
        >
          Preview
        </PendingButton>
      </div>
      <UpgradeRefused factory={factory} refused={refused} line={line} notFiled="Not upgraded" />
      <MovingGroup>
        {plan !== null && (
          <Moving key="plan" moved="card" className="flex min-w-0 flex-col gap-3">
            <UpgradePlanView plan={plan} versions={line} />
            <PlanOffer plan={plan} press={file} pending={filing} label="Upgrade" />
          </Moving>
        )}
      </MovingGroup>
    </div>
  );
}
