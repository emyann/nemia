/**
 * The preview of an upgrade and the press that files it. A Preview press asks the api's dry run (nothing is written, nothing kept across
 * visits); the plan it answers is drawn whole, and its digest is what the Upgrade press files. The press is offered only where every
 * workflow would still load. Where the factory's add-ons must move too, the api's answer names them, and one press previews the same
 * upgrade with them. The add-ons to move and the plan each rise in once from the press that asked, and fade as they go; under reduced
 * motion each is drawn at once.
 */
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AddOnToMove, FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, Moving, MovingGroup, PendingButton } from '@/components/look';
import { WallFixes } from '@/components/setup/WallRow';
import { Body, Title } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { AddOnsToMove, fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import { upgradeOffer } from '@/lib/upgradeOffer';

/** One section of the plan: its heading and its lines, marked by its name for the tests. */
function Part({ name, title, tone, children }: { name: string; title: string; tone?: 'yours' | 'failure'; children: ReactNode }) {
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
function Lines({ lines, mono = false }: { lines: readonly string[]; mono?: boolean }) {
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
  ['steps', 'Steps'],
  ['reads', 'Agents reading new text'],
  ['settings', 'New settings'],
] as const;

/** The words of an add-on's move: attached at a version, detached from one, or moved between two. */
const addOnLine = (m: NonNullable<FactoryUpgradePlan['addOns']>[number]) =>
  m.from === undefined
    ? `Attach ${m.name} ${m.to ?? ''}`
    : m.to === undefined
      ? `Detach ${m.name} ${m.from}`
      : `Move ${m.name} ${m.from} → ${m.to}`;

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
 * An upgrade plan drawn whole: the wall this machine lacks where the version counts on one, the add-ons it moves, what it would break,
 * what it installs, the settings it drops, its conflicts and the files that merge cleanly. Each section is marked `data-plan-section`; a
 * section with nothing to say is not drawn.
 * @param props.plan What the api's dry run answered.
 * @param props.versions Holds the line of its versions, for the caller that gives it the focus; none where nobody does.
 */
export function UpgradePlanView({ plan, versions }: { plan: FactoryUpgradePlan; versions?: Ref<HTMLDivElement> }) {
  const installs = plan.installs;
  const rows = installs === undefined ? [] : INSTALLS.filter(([key]) => installs[key].length > 0);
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
          <Lines lines={plan.addOns.map(addOnLine)} />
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
      {rows.length > 0 && installs !== undefined && (
        <Part name="installs" title="Installs">
          {rows.map(([key, title]) => (
            <div key={key} className="flex min-w-0 flex-col gap-1" data-plan-installs={key}>
              <Body size="small" component="p" className="text-on-surface-variant">
                {title}
              </Body>
              <Lines lines={installs[key]} mono={key !== 'reads'} />
            </div>
          ))}
        </Part>
      )}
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

/**
 * The offer under a plan: the words that say what the press does, or why there is none, and the press. The offer is the one
 * `upgradeOffer` decides.
 * @param props.plan The plan the offer is under.
 * @param props.press Files the upgrade.
 * @param props.pending Whether the filing is still out.
 * @param props.label The press's words.
 */
export function PlanOffer({
  plan,
  press,
  pending,
  label,
}: {
  plan: FactoryUpgradePlan;
  press: () => void;
  pending: boolean;
  label: string;
}) {
  const offer = upgradeOffer({ breaks: plan.breaks?.length ?? 0, conflicts: plan.merge.conflicts.length });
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
    <div className="flex flex-col gap-2">
      <Body size="medium" component="p" className={offer.kind === 'conflicts' ? 'text-yours' : undefined} data-upgrade-offer={offer.kind}>
        {offer.kind === 'conflicts'
          ? `${offer.conflicts} ${offer.conflicts === 1 ? 'conflict waits' : 'conflicts wait'} for your choice once filed.`
          : 'Merged on the next pass.'}
      </Body>
      <div>
        <CutPress data-upgrade-press pending={pending} onPress={press}>
          {label}
        </CutPress>
      </div>
    </div>
  );
}

/**
 * The add-ons an upgrade must also move, each from the version the factory has to the one it would take, and the press that previews the
 * upgrade with them. Nothing is moved by it: it asks for a plan.
 */
function AddOnsOffer({ addOns, press, pending }: { addOns: readonly AddOnToMove[]; press: () => void; pending: boolean }) {
  return (
    <CutFrame>
      <div className="flex min-w-0 flex-col gap-3 px-4 py-4" data-upgrade-moves>
        <Title size="small" component="h3">
          Add-ons to move
        </Title>
        <ul className="flex min-w-0 flex-col gap-1">
          {addOns.map((one) => (
            <Body size="medium" component="li" key={one.name} className="break-words" data-upgrade-move={one.name}>
              {one.name} <span className="font-mono">{one.from}</span> → <span className="font-mono">{one.to}</span>
            </Body>
          ))}
        </ul>
        <div>
          <CutPress data-upgrade-moves-press pending={pending} onPress={press}>
            Preview with {addOns.length === 1 ? 'it' : 'them'}
          </CutPress>
        </div>
      </div>
    </CutFrame>
  );
}

/** What a preview asks, and whether it was asked from the add-ons to move, whose press goes with them. */
type Asked = { ask: FactoryUpgradeWrite; moving: boolean };

/** What the last preview answered: a plan, or the add-ons that must move too, each kept with the ask it answers. */
type Answer = { ask: FactoryUpgradeWrite } & ({ plan: FactoryUpgradePlan } | { addOns: readonly AddOnToMove[] });

/**
 * A Preview press for the upgrade `ask` of `factory`, and under it what it answers: the plan with the press that files exactly what was
 * previewed, or the add-ons that must move too with the press that previews it with them. Any other refusal shows the api's words; a
 * refused filing drops the plan, so the person previews again. What takes the place of a press that went takes its focus.
 * @param props.factory The factory's name.
 * @param props.ask What the upgrade asks: a version, or add-ons to attach, move or detach.
 */
export function UpgradePreview({ factory, ask }: { factory: string; ask: FactoryUpgradeWrite }) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [arrived, setArrived] = useState(0);
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arrived > 0) line.current?.focus();
  }, [arrived]);
  const preview = useMutation({
    mutationFn: (asked: Asked) => previewUpgrade(factory, asked.ask),
    onSuccess: (plan, asked) => setAnswer({ ask: asked.ask, plan }),
    onError: (error, asked) => setAnswer(error instanceof AddOnsToMove ? { ask: asked.ask, addOns: error.addOns } : null),
    onSettled: (_plan, _error, asked) => {
      if (asked.moving) setArrived((n) => n + 1);
    },
  });
  const filed = useMutation({
    mutationFn: (write: FactoryUpgradeWrite) => fileUpgrade(factory, write),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
      setAnswer(null);
    },
    onError: () => setAnswer(null),
  });
  const plan = answer !== null && 'plan' in answer ? answer.plan : null;
  const addOns = answer !== null && 'addOns' in answer ? answer.addOns : null;
  const moving = preview.isPending && preview.variables.moving;
  return (
    <div className="flex min-w-0 flex-col gap-3" data-upgrade-preview>
      <div>
        <PendingButton
          variant="outlined"
          data-upgrade-preview-press
          pending={preview.isPending && !moving}
          isDisabled={moving}
          onPress={() => {
            filed.reset();
            preview.mutate({ ask, moving: false });
          }}
        >
          Preview
        </PendingButton>
      </div>
      {preview.isError && !(preview.error instanceof AddOnsToMove) && (
        <div ref={line} tabIndex={-1} className={focusRing()}>
          <Refusal error={preview.error} not="Not previewed" />
        </div>
      )}
      {filed.isError && <Refusal error={filed.error} not="Not upgraded" />}
      <MovingGroup>
        {answer !== null && addOns !== null && (
          <Moving key="moves" moved="card" className="min-w-0">
            <AddOnsOffer
              addOns={addOns}
              pending={moving}
              press={() =>
                preview.mutate({
                  ask: { ...answer.ask, addOns: [...(answer.ask.addOns ?? []), ...addOns.map((one) => one.given)] },
                  moving: true,
                })
              }
            />
          </Moving>
        )}
        {answer !== null && plan !== null && (
          <Moving key="plan" moved="card" className="flex min-w-0 flex-col gap-3">
            <UpgradePlanView plan={plan} versions={line} />
            <PlanOffer
              plan={plan}
              press={() => filed.mutate({ ...answer.ask, plan: plan.next.digest })}
              pending={filed.isPending}
              label="Upgrade"
            />
          </Moving>
        )}
      </MovingGroup>
    </div>
  );
}
