import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AddOnToMove, CatalogItem, CatalogShape, FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutSelect, CutTextField, Moving, MovingGroup, Pending, PendingLine } from '@/components/look';
import { Body, Button, Checkbox, SideSheet, Tag, Title, snackbar } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { AddOnsToMove, APPLY_EVERY_MS, factoriesQuery, factoryNamesQuery, fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import { factoryIn, rereadCatalogs } from '@/lib/catalogsReread';
import { cronWords } from '@/lib/triggers';
import { catalogAddAsk } from '@/lib/catalogAdd';
import { withMoves } from '@/lib/withMoves';
import { addOnLine, AddOnsOffer, PlanOffer } from '../factory/template/UpgradePreview';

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

/** No add-on to move: what a factory just picked is asked with. */
const NO_MOVES: readonly AddOnToMove[] = [];

/**
 * The dry run of `ask` on `factory` with the add-ons `moves` moved too, read each time it is asked; none until a factory is picked.
 * While a new ask is out, the last plan asked with the same moves stays. The window left and come back to asks nothing again: a refused
 * read asked again loses its refusal, and the add-ons to move would go and come back; the api holds a filing to its plan's digest.
 */
const planQuery = (factory: string, ask: FactoryUpgradeWrite | null, moves: readonly AddOnToMove[]) => ({
  queryKey: ['upgrade-plan', factory, moves, ask] as const,
  queryFn: () => previewUpgrade(factory, withMoves(ask ?? {}, moves)),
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
 * accepting none, offers, so a rename first asks with none, then with the renamed start once that dry run names it. The factory's other
 * add-ons are moved too only once the person asked to preview with them, and for that factory alone.
 */
function useAddFlow(shape: CatalogShape, catalog: string, item: Pick<CatalogItem, 'kind' | 'name'>) {
  const names = useQuery(factoryNamesQuery).data;
  const [factory, setFactory] = useState('');
  const [moves, setMoves] = useState(NO_MOVES);
  const [draft, setDraft] = useState(item.name);
  const [given, setGiven] = useState(item.name);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const ownWorkflow = item.kind === 'workflow';
  const keyOf = (start: Suggested) => startKey(start, ownWorkflow);
  const bare = catalogAddAsk(shape, catalog, item, { name: given, accepted: [] });
  const offered = useQuery(planQuery(factory, bare, moves)).data;
  const accepted = (offered?.suggests ?? []).filter((start) => ticked.includes(keyOf(start))).map((start) => start.name);
  const ask = catalogAddAsk(shape, catalog, item, { name: given, accepted });
  const preview = useQuery({
    ...planQuery(factory, ask, moves),
    placeholderData: (last: FactoryUpgradePlan | undefined, asked) => (asked?.queryKey[2] === moves ? last : undefined),
  });
  const toMove = preview.error instanceof AddOnsToMove ? preview.error.addOns : null;
  const moving = moves.length > 0 && preview.isPending;
  const tick = (start: Suggested, checked: boolean) => {
    const key = keyOf(start);
    setTicked(checked ? [...ticked, key] : ticked.filter((one) => one !== key));
  };
  return {
    names,
    factory,
    setPicked: (name: string) => {
      setFactory(name);
      setMoves(NO_MOVES);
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
    ask: ask === null ? null : withMoves(ask, moves),
    preview,
    toMove: moving ? moves : toMove,
    moving,
    previewWithThem: () => {
      if (toMove !== null) setMoves([...moves, ...toMove]);
    },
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

/**
 * The form that previews and files the add: the factory to add it to, the name its workflow takes, each suggested start as a checkbox,
 * what it brings, what it relies on and what runs on the machine, all read from the api's dry run. A change of factory, of name or of
 * start asks a new dry run, and Add files only the plan of the ask shown. Where the factory's other add-ons must move too, they are
 * named, and one press previews the add with them; the plan then takes the focus of the press that went.
 * @param props.onFiled Told the factory the add was filed to, once the factories are read again.
 * @param props.onClose Closes the sheet.
 */
function AddForm({ shape, catalog, item, onFiled, onClose }: Added & { onFiled: (factory: string) => void; onClose: () => void }) {
  const queryClient = useQueryClient();
  const flow = useAddFlow(shape, catalog, item);
  const { factory, ask, preview, toMove, moving } = flow;
  const { line, pressed } = useFocusAfter(moving);
  const filed = useMutation({
    mutationFn: (plan: FactoryUpgradePlan) => fileUpgrade(factory, { ...ask, plan: plan.next.digest }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['factories'], refetchType: 'all' });
      rereadCatalogs(queryClient, factory);
      onFiled(factory);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ['upgrade-plan'] }),
  });
  const plan = toMove === null ? preview.data : undefined;
  const current = plan !== undefined && !preview.isPlaceholderData && !preview.isFetching && !flow.edited;
  return (
    <>
      <CutSelect
        label="Factory"
        choices={(flow.names ?? []).map((name) => ({ id: name, label: name }))}
        value={factory}
        onChange={flow.setPicked}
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
      {preview.isFetching && !moving && (
        <div data-add-on-reading>
          <PendingLine at="now">Reading what it changes</PendingLine>
        </div>
      )}
      {preview.isError && toMove === null && (
        <div ref={line} tabIndex={-1} className={focusRing()}>
          <Refusal error={preview.error} not="Not previewed" />
        </div>
      )}
      {filed.isError && <Refusal error={filed.error} not="Not filed" />}
      <MovingGroup>
        {toMove !== null && (
          <Moving key="moves" moved="card" className="min-w-0">
            <AddOnsOffer
              addOns={toMove}
              pending={moving}
              press={() => {
                pressed();
                flow.previewWithThem();
              }}
            />
          </Moving>
        )}
        {plan !== undefined && (
          <Moving key="plan" moved="card" className="min-w-0">
            <div ref={line} tabIndex={-1} className={focusRing({ className: 'flex min-w-0 flex-col gap-4' })} data-upgrade-plan>
              <PlanSections plan={plan} isTicked={flow.isTicked} tick={flow.tick} />
            </div>
          </Moving>
        )}
      </MovingGroup>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {current ? <PlanOffer plan={plan} press={() => filed.mutate(plan)} pending={filed.isPending} label="Add" /> : <span />}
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
 * (`Adding`). The board decides nothing: a refusal shows the api's words. The add-ons to move and the plan each rise in once, and fade as
 * they go; under reduced motion each is drawn at once.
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
