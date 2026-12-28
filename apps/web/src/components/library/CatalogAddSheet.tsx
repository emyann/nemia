import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CatalogItem, CatalogShape, FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { CutSelect, CutTextField, PendingLine } from '@/components/look';
import { Moving, MovingGroup, Pending } from 'ui/parts';
import { Body, Button, Checkbox, SideSheet, Tag, Title, snackbar } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';
import { APPLY_EVERY_MS, factoriesQuery, factoryNamesQuery, fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import { factoryIn, rereadCatalogs } from '@/lib/catalogsReread';
import { cronWords } from '@/lib/triggers';
import { catalogAddAsk } from '@/lib/catalogAdd';
import { type Picked, refusalOf } from '@/lib/refusal';
import { upgradePicked, upgradeRemade } from '@/lib/upgradeAgain';
import { addOnLine, PlanOffer, UpgradeRefused } from '../factory/template/UpgradePreview';
import type { Refused } from '../factory/template/usePreviewed';

/** The sheet stands at the window's right, as the frame's: the kit's 360 pixel floor is lifted so a phone's width holds it. */
const AT_THE_RIGHT = 'ml-auto min-w-0';

/** One section of the sheet: its heading and its lines, marked by its name for the tests. */
function Section({ name, title, tone, children }: { name: string; title: string; tone?: 'failure'; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-1" data-add-section={name}>
      <Title size="small" component="h3" className={tone === 'failure' ? 'text-failure' : undefined}>
        {title}
      </Title>
      {children}
    </section>
  );
}

/** A list of lines, each wrapped at its words, and inside a word only where it is longer than the column. */
function Lines({ lines, mono = false }: { lines: readonly string[]; mono?: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line) => (
        <Body size="medium" component="li" key={line} className={mono ? 'font-mono wrap-anywhere' : 'break-words'}>
          {line}
        </Body>
      ))}
    </ul>
  );
}

/** What a plan brings, as lines: the add-ons it attaches, those it moves with their versions, and what they install beyond them. */
const bringsOf = (plan: FactoryUpgradePlan) => [
  ...(plan.addOns ?? []).map((move) => (move.from === undefined ? `Attach ${move.name}` : addOnLine(move))),
  ...(plan.installs?.steps ?? []),
  ...(plan.installs?.reads ?? []),
  ...(plan.installs?.servers ?? []),
  ...(plan.installs?.roles ?? []),
];

/** Whether what a plan relies on is there: ready, missing, or checked once it is added. */
const standing = (has: boolean | undefined) => (has === undefined ? 'later' : has ? 'ready' : 'missing');

/** The words of each standing. */
const STANDING_WORDS = { ready: 'Ready', missing: 'Missing', later: 'Checked once added' } as const;

/** A start the plan suggests. */
type Suggested = NonNullable<FactoryUpgradePlan['suggests']>[number];

/** A suggested start said in words: its cron read out, or the cards it starts on. */
const startWords = (spec: Suggested['spec']) =>
  spec.when.kind === 'time' ? cronWords(spec.when.cron, spec.when.tz) : `on each card matching ${spec.when.labelSelector}`;

/**
 * What a ticked start is held by, which a rename of the workflow does not move: what starts it, and the workflow it targets unless the
 * item is that workflow (`own`), whose name, the start's own following it, a rename changes.
 */
const startKey = (start: Suggested, own: boolean) => JSON.stringify([own ? '' : start.spec.target.name, start.spec.when]);

/** What the plan relies on, each with its standing. */
function Relies({ plan }: { plan: FactoryUpgradePlan }) {
  return (
    <ul className="flex flex-col gap-2">
      {(plan.relies ?? []).map((one) => {
        const state = standing(one.has);
        return (
          <Body
            size="medium"
            component="li"
            key={`${one.kind}:${one.name}`}
            className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
            data-relied={one.name}
            data-has={state}
          >
            <span className="font-mono break-all">{one.name}</span>
            <Tag variant="outlined" className={state === 'missing' ? 'text-failure' : undefined}>
              {STANDING_WORDS[state]}
            </Tag>
            <span className="min-w-0 break-words text-on-surface-variant">{one.workflows.join(', ')}</span>
          </Body>
        );
      })}
    </ul>
  );
}

/**
 * The ways out pressed for the factory picked: what each changes, in order, how many presses that is, and, of the last, the name the add
 * had and the refusal it was pressed on, drawn until the press is answered.
 */
type Presses = {
  readonly count: number;
  readonly picks: readonly (readonly Picked[])[];
  readonly given: string;
  readonly refused: Refused | null;
};

/** No way out pressed: what a factory just picked is asked with. */
const NO_PRESSES: Presses = { count: 0, picks: [], given: '', refused: null };

/** The upgrade `ask` with what each press changes laid over it, in the order pressed. */
const askPressed = (ask: FactoryUpgradeWrite, { picks }: Presses) => picks.reduce(upgradePicked, ask);

/**
 * The dry run of `ask` on `factory` with what was pressed laid over it, read each time it is asked; none until a factory is picked.
 * While a new ask is out, the last plan asked after the same presses stays. The window left and come back to asks nothing again: a
 * refused read asked again loses its refusal, and the ways out would go and come back; the api holds a filing to its plan's digest.
 */
const planQuery = (factory: string, ask: FactoryUpgradeWrite | null, presses: Presses) => ({
  queryKey: ['upgrade-plan', factory, presses.count, presses.picks, ask] as const,
  queryFn: () => previewUpgrade(factory, askPressed(ask ?? {}, presses)),
  enabled: factory !== '' && ask !== null,
  retry: false,
  gcTime: 0,
  staleTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
});

/**
 * What the person chose, and the dry run of it: the factory (none until one is picked), the name, the starts ticked and the plan the api
 * answers for them. A start ticked stays ticked across a rename: the starts accepted are the ticked ones the dry run of the name given,
 * accepting none, offers, so a rename first asks with none, then with the renamed start once that dry run names it. A way out pressed
 * stays pressed through a rename or a tick, and for that factory alone.
 */
function useAddFlow(shape: CatalogShape, catalog: string, item: Pick<CatalogItem, 'kind' | 'name'>) {
  const names = useQuery(factoryNamesQuery).data;
  const [factory, setFactory] = useState('');
  const [presses, setPresses] = useState(NO_PRESSES);
  const [draft, setDraft] = useState(item.name);
  const [given, setGiven] = useState(item.name);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const ownWorkflow = item.kind === 'workflow';
  const keyOf = (start: Suggested) => startKey(start, ownWorkflow);
  const bare = catalogAddAsk(shape, catalog, item, { name: given, accepted: [] });
  const offered = useQuery(planQuery(factory, bare, presses)).data;
  const accepted = (offered?.suggests ?? []).filter((start) => ticked.includes(keyOf(start))).map((start) => start.name);
  const ask = catalogAddAsk(shape, catalog, item, { name: given, accepted });
  const preview = useQuery({
    ...planQuery(factory, ask, presses),
    placeholderData: (last: FactoryUpgradePlan | undefined, asked) => (asked?.queryKey[2] === presses.count ? last : undefined),
  });
  const pressing = presses.count > 0 && presses.given === given && preview.isPending;
  const asked = ask === null ? {} : askPressed(ask, presses);
  const read = preview.error && ({ ask: asked, of: 'preview', error: preview.error } satisfies Refused);
  const tick = (start: Suggested, checked: boolean) => {
    const key = keyOf(start);
    setTicked(checked ? [...ticked, key] : ticked.filter((one) => one !== key));
  };
  return {
    names,
    factory,
    setPicked: (name: string) => {
      setFactory(name);
      setPresses(NO_PRESSES);
    },
    draft,
    setDraft,
    commit: () => {
      if (draft.trim() === given) return;
      setGiven(draft.trim());
    },
    edited: draft.trim() !== given,
    isTicked: (start: Suggested) => ticked.includes(keyOf(start)),
    tick,
    ask: asked,
    preview,
    pressing,
    refused: pressing ? presses.refused : read,
    press: (picked: readonly Picked[], refused: Refused) =>
      setPresses({ count: presses.count + 1, picks: [...presses.picks, picked], given, refused }),
  };
}

/** The plan's sections, each drawn only where the plan has something to say. */
function PlanSections({
  plan,
  isTicked,
  tick,
}: {
  plan: FactoryUpgradePlan;
  isTicked: (start: Suggested) => boolean;
  tick: (start: Suggested, checked: boolean) => void;
}) {
  const brings = bringsOf(plan);
  const runs = plan.installs?.runs ?? [];
  return (
    <>
      {plan.suggests !== undefined && plan.suggests.length > 0 && (
        <Section name="starts" title="Starts">
          <ul className="flex flex-col gap-1">
            {plan.suggests.map((start) => (
              <li key={start.name} className="min-w-0">
                <Checkbox isSelected={isTicked(start)} onChange={(checked) => tick(start, checked)}>
                  <Body size="small" component="span" className="min-w-0 break-words">
                    <span className="font-mono">{start.name}</span>
                    <span className="text-on-surface-variant"> {startWords(start.spec)}</span>
                  </Body>
                </Checkbox>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {brings.length > 0 && (
        <Section name="brings" title="Brings">
          <Lines lines={brings} mono />
        </Section>
      )}
      {(plan.relies ?? []).length > 0 && (
        <Section name="relies" title="Relies on">
          <Relies plan={plan} />
        </Section>
      )}
      {runs.length > 0 && (
        <Section name="runs" title="Runs on your machine">
          <Lines lines={runs} mono />
        </Section>
      )}
      {plan.breaks !== undefined && plan.breaks.length > 0 && (
        <Section name="breaks" title="Would break" tone="failure">
          <Lines lines={plan.breaks} />
        </Section>
      )}
      {plan.personOnly === true && (
        <Body size="medium" component="p" data-person-only>
          A person approves this: it runs code from a catalog nobody vouched for.
        </Body>
      )}
    </>
  );
}

/**
 * The focus of a press that goes once what it asked has come: `line` holds what takes it, and `pressed` says the press was made.
 * @param pending Whether what the press asked is still out.
 */
function useFocusAfter(pending: boolean) {
  const line = useRef<HTMLDivElement>(null);
  const awaited = useRef(false);
  useEffect(() => {
    if (pending || !awaited.current) return;
    awaited.current = false;
    line.current?.focus();
  }, [pending]);
  return {
    line,
    pressed: () => {
      awaited.current = true;
    },
  };
}

/** What the sheet adds: one item of a catalog of a shape. */
type Added = { shape: CatalogShape; catalog: string; item: Pick<CatalogItem, 'kind' | 'name'> };

/** What a filing sends: the factory, the ask previewed and its plan's digest. */
type Filing = { readonly factory: string; readonly ask: FactoryUpgradeWrite; readonly plan: string };

/**
 * The filing of the plan shown, and its refusal while what it sent is still what is asked: another factory, name or start drops it.
 * @param factory The factory picked.
 * @param ask What the add asks of it now.
 * @param onFiled Told the factory the add was filed to, once the factories are read again.
 */
function useFiling(factory: string, ask: FactoryUpgradeWrite, onFiled: (factory: string) => void) {
  const queryClient = useQueryClient();
  const { mutate, reset, error, variables, isPending } = useMutation({
    mutationFn: (sent: Filing) => fileUpgrade(sent.factory, { ...sent.ask, plan: sent.plan }),
    onSuccess: async (_done, sent) => {
      await queryClient.invalidateQueries({ queryKey: ['factories'], refetchType: 'all' });
      rereadCatalogs(queryClient, sent.factory);
      onFiled(sent.factory);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ['upgrade-plan'] }),
  });
  const standing = variables?.factory === factory && JSON.stringify(variables.ask) === JSON.stringify(ask);
  return {
    file: (plan: FactoryUpgradePlan) => mutate({ factory, ask, plan: plan.next.digest }),
    drop: reset,
    pending: isPending,
    refused: error !== null && standing ? ({ ask, of: 'filing', error } satisfies Refused) : null,
  };
}

/**
 * The refusal of the add's dry run or of its filing, with its ways out, each of which previews what was refused again.
 * @param props.factory The factory picked.
 * @param props.refused What was refused; null for nothing.
 * @param props.press Previews it again with what a way out changes.
 * @param props.pressing Whether that preview is still out.
 * @param props.line What takes the focus of a press refused again.
 */
function AddRefused({
  factory,
  refused,
  press,
  pressing,
  line,
}: {
  factory: string;
  refused: Refused | null;
  press: (picked: readonly Picked[], from: Refused) => void;
  pressing: boolean;
  line: React.RefObject<HTMLDivElement | null>;
}) {
  const remade = refused && upgradeRemade(refused.ask, (picked) => press(picked, refused), pressing);
  return (
    <UpgradeRefused
      factory={factory}
      refused={refused && remade && { of: refused.of, refusal: refusalOf(refused.error, remade) }}
      line={line}
      notFiled="Not filed"
    />
  );
}

/**
 * The form that previews and files the add: the factory to add it to, the name its workflow takes, each suggested start as a checkbox,
 * what it brings, what it relies on and what runs on the machine, all read from the api's dry run. A change of factory, of name or of
 * start asks a new dry run, and Add files only the plan of the ask shown. A refusal, of the dry run or of the filing, shows its ways out,
 * each a press that previews the add again: it stays drawn until that is answered, and what answers it then takes the focus of the press
 * that went.
 * @param props.onFiled Told the factory the add was filed to, once the factories are read again.
 * @param props.onClose Closes the sheet.
 */
function AddForm({ shape, catalog, item, onFiled, onClose }: Added & { onFiled: (factory: string) => void; onClose: () => void }) {
  const flow = useAddFlow(shape, catalog, item);
  const { factory, ask, preview, pressing } = flow;
  const { line, pressed } = useFocusAfter(pressing);
  const filing = useFiling(factory, ask, onFiled);
  const refused = flow.refused ?? filing.refused;
  const press = (picked: readonly Picked[], from: Refused) => {
    pressed();
    filing.drop();
    flow.press(picked, from);
  };
  const plan = refused?.of === 'preview' || pressing ? undefined : preview.data;
  const current = plan !== undefined && !preview.isPlaceholderData && !preview.isFetching && !flow.edited;
  return (
    <>
      <CutSelect
        label="Factory"
        choices={(flow.names ?? []).map((name) => ({ id: name, label: name }))}
        value={factory}
        onChange={(name) => {
          filing.drop();
          flow.setPicked(name);
        }}
        placeholder={flow.names === undefined ? 'Reading' : flow.names.length === 0 ? 'No factory' : undefined}
      />
      {item.kind === 'workflow' && (
        <CutTextField
          label="Name"
          value={flow.draft}
          onChange={flow.setDraft}
          onBlur={flow.commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') flow.commit();
          }}
          className="min-w-0"
        />
      )}
      {preview.isFetching && !pressing && (
        <div data-add-on-reading>
          <PendingLine at="now">Reading what it changes</PendingLine>
        </div>
      )}
      <AddRefused factory={factory} refused={refused} press={press} pressing={pressing} line={line} />
      <MovingGroup>
        {plan !== undefined && (
          <Moving key="plan" moved="card" className="min-w-0">
            <div
              {...(refused === null ? { ref: line } : {})}
              tabIndex={-1}
              className={focusRing({ className: 'flex min-w-0 flex-col gap-4' })}
              data-upgrade-plan
            >
              <PlanSections plan={plan} isTicked={flow.isTicked} tick={flow.tick} />
            </div>
          </Moving>
        )}
      </MovingGroup>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {current ? <PlanOffer plan={plan} press={() => filing.file(plan)} pending={filing.pending} label="Add" /> : <span />}
        <Button variant="outlined" onPress={onClose}>
          Cancel
        </Button>
      </div>
    </>
  );
}

/**
 * The add filed and still out: the wait, in the form's place, until the daemon has applied it to the factory. Applied, a snackbar says so
 * and the sheet closes; held, what the daemon says of it stands in the wait's place. A factory not in the list, or a list that could not
 * be read again, is still being waited for (`factoryIn`). The catalogs are read again whether the sheet stays open or not
 * (`rereadCatalogs`).
 * @param props.factory The factory it was filed to.
 * @param props.item The item's name.
 * @param props.onClose Closes the sheet.
 */
function Adding({ factory, item, onClose }: { factory: string; item: string; onClose: () => void }) {
  const said = useRef(false);
  const factories = useQuery({ ...factoriesQuery, refetchInterval: APPLY_EVERY_MS });
  const read = factoryIn(factories, factory);
  const apply = read?.apply ?? 'applying';
  useEffect(() => {
    if (apply !== 'applied' || said.current) return;
    said.current = true;
    snackbar(`${factory}: ${item} added`);
    onClose();
  }, [apply, factory, item, onClose]);
  const why = read?.template?.conditions.find((one) => one.type === 'Applied')?.message;
  return (
    <>
      {apply === 'held' ? (
        <div role="alert" data-add-held className="flex min-w-0 flex-col gap-1 text-failure">
          <Title size="small" component="h3">
            Not added
          </Title>
          <Body size="medium" component="p" className="break-words">
            {why}
          </Body>
        </div>
      ) : (
        <div role="status" data-adding className="flex min-w-0 items-center gap-2">
          <Pending />
          <Body size="medium" component="span" className="min-w-0 break-words">
            Adding to {factory}…
          </Body>
        </div>
      )}
      <Button variant="outlined" className="self-end" onPress={onClose}>
        Close
      </Button>
    </>
  );
}

/**
 * The sheet that adds one catalog item to a factory: the form that previews and files it (`AddForm`), then the wait until it is applied
 * (`Adding`). The board decides nothing: a refusal shows the api's words and its ways out. The refusal opens and the plan rises once, and
 * each goes as it is answered; under reduced motion each is drawn at once.
 * @param props.shape The catalog's shape.
 * @param props.catalog The catalog's name.
 * @param props.item The item to add.
 * @param props.onClose Closes the sheet.
 */
export function CatalogAddSheet({ onClose, ...added }: Added & { onClose: () => void }) {
  const [filed, setFiled] = useState<string | null>(null);
  return (
    <SideSheet variant="modal" title={`Add ${added.item.name}`} isOpen onClose={onClose} className={AT_THE_RIGHT}>
      <div className="flex min-w-0 flex-col gap-4" data-catalog-add-sheet>
        {filed === null ? (
          <AddForm {...added} onFiled={setFiled} onClose={onClose} />
        ) : (
          <Adding factory={filed} item={added.item.name} onClose={onClose} />
        )}
      </div>
    </SideSheet>
  );
}
