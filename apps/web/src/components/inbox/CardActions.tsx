import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Ellipsis, X } from 'lucide-react';
import { Body, Button, IconButton, Menu, SideSheet, Checkbox, snackbar } from 'ui/ds';
import { CutComboBox, CutPress, Form, PendingButton, PendingIconButton, travelFrom, ReadTrouble } from '@/components/look';
import { Reading, ReadingLines } from 'ui/parts';
import { factoriesQuery } from '@/lib/api/factories';
import { cardBodyQuery, dropCard, queueCard, setCardAfter, setCardFrom, startCard, type InboxEntry } from '@/lib/api/inbox';
import { type Started } from '@/lib/api/workflows';
import { chainOffered, queueable, startedCard, unassigned, type CardRefusal } from '@/lib/inbox';
import { type Picked, pickOf, refusalOf } from '@/lib/refusal';
import { sayWritten } from '@/lib/written';
import { copyAndSay, type CopySaid } from 'ui/parts';
import { FactoryCardStart, UnassignedStart } from '../factory/FactoryCardStart';
import { ContextPicker } from '../agent/ContextPicker';
import { Refused as RefusedBox } from './InboxParts';
import { ResendCard } from './ResendCard';
import { useCardsFound } from './useCardsFound';

/** What a card's action was refused with, told to the card to show: none where the action is tried again. */
type Refused = (refusal: Omit<CardRefusal, 'entry'> | null) => void;

/** Which sheet a card's menu has open beside the page: none, or the one of the action pressed. */
type Sheet = 'start' | 'after' | 'reads' | 'chain' | 'send' | null;

/** What each sheet is called: its title and the name the dialog is given. */
const SHEETS: Record<Exclude<Sheet, null>, (name: string) => string> = {
  start: (name) => `Start ${name}`,
  after: (name) => `Run ${name} after`,
  reads: (name) => `Runs ${name} reads`,
  chain: (name) => `Start the chain of ${name}`,
  send: (name) => `Send ${name} on`,
};

/**
 * What a card's start is, said once for the page: the card is not started, reads, and no record says it ran. A started card has its
 * run's page instead.
 */
const startable = (entry: InboxEntry) => !startedCard(entry) && entry.error === null;

/**
 * The invalidation every write of a card ends with: the inbox is read again, whatever the answer, and the write is out until it has been.
 */
const useRead = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['inbox'] });
};

/** The two ways a card's Start goes: queued where it waits on cards not done, or begun at once with its body as the brief. */
function useStart(entry: InboxEntry, onSheet: (sheet: Sheet) => void, onRefused: Refused) {
  const navigate = useNavigate();
  const read = useRead();
  const queue = useMutation({
    mutationFn: () => queueCard(entry),
    onMutate: () => onRefused(null),
    onSuccess: () => sayWritten('started', entry.name, () => void navigate({ to: '/inbox/$name', params: { name: entry.name } })),
    onError: (error) =>
      onRefused({
        action: 'queue',
        ...refusalOf(error, { command: 'inbox queue', keys: [], holds: ['name'], make: () => queue.mutate() }),
      }),
    onSettled: read,
  });
  const queryClient = useQueryClient();
  const begin = useMutation({
    mutationFn: async (picked: readonly Picked[]) => {
      const brief = await queryClient.fetchQuery(cardBodyQuery(entry.name));
      const workflow = pickOf(picked, 'workflows') ?? entry.workflow;
      if (brief.trim() === '' || workflow === null) return null;
      return startCard(entry, { workflow, brief }, pickOf(picked, 'factory') ?? entry.factory);
    },
    onMutate: () => onRefused(null),
    onSuccess: (started) => {
      if (started === null) return onSheet('start');
      sayWritten('started', entry.name, () => void navigate({ to: '/runs/$runId', params: { runId: started.id } }));
    },
    onError: (error) =>
      onRefused({
        action: 'start',
        ...refusalOf(error, { command: 'start', keys: ['workflows', 'factory'], holds: ['brief'], make: (picked) => begin.mutate(picked) }),
      }),
    onSettled: read,
  });
  return { queue, begin };
}

/**
 * The one Start of a card, and what stands beside it. A card not started and not queued: Start, which queues it where it waits on cards
 * not yet done (it runs once they are, and when there is room), starts it at once where it names a factory and a workflow and waits on
 * nothing, with its body as the brief, staying on the page with a notice that offers Open, and opens its start where it names either not,
 * or has no body. A
 * card queued shows no Start; its menu takes the start back. A card whose start was refused, or that waits on a card only a person can
 * release, shows Edit, which opens what to change. A card started shows Open run. On the card's own page (`onPage`) the one action is a
 * filled Start; Open run shows only while the run is at work or waits and nothing after it has ended; a refused card shows none (its
 * menu starts it) and Edit is left out, since the page is where it is edited.
 */
function CardPrimary({
  entry,
  stuck,
  onSheet,
  onRefused,
  size = 'xsmall',
  onPage,
}: {
  entry: InboxEntry;
  stuck: boolean;
  onSheet: (sheet: Sheet) => void;
  onRefused: Refused;
  size?: 'xsmall' | 'small';
  onPage: boolean;
}) {
  const { queue, begin } = useStart(entry, onSheet, onRefused);
  const run = entry.startedAs.at(-1);
  if (startedCard(entry) && run !== undefined) {
    if (onPage && entry.phase !== 'working' && entry.phase !== 'waiting') return null;
    return (
      <Button variant="outlined" size={size} href={`/runs/${encodeURIComponent(run)}`}>
        Open run
      </Button>
    );
  }
  if (!startable(entry)) return null;
  if (onPage && stuck) return null;
  if (entry.state === 'refused') {
    if (onPage) return null;
    return (
      <Button variant="outlined" size={size} href={`/inbox/${encodeURIComponent(entry.name)}`}>
        Edit
      </Button>
    );
  }
  if (stuck) {
    return (
      <Button variant="outlined" size={size} onPress={() => onSheet('after')}>
        Edit
      </Button>
    );
  }
  if (entry.state === 'queued') return null;
  const press = () => {
    if (!queueable(entry)) return onSheet('start');
    if (entry.waits !== undefined) return queue.mutate();
    begin.mutate([]);
  };
  const out = queue.isPending || begin.isPending;
  if (onPage)
    return (
      <CutPress pending={out} onPress={press}>
        Start
      </CutPress>
    );
  return (
    <PendingButton variant="outlined" size={size} pending={out} onPress={press}>
      Start
    </PendingButton>
  );
}

/**
 * Say in the kit's snackbar what came of copying a card's name: that it copied, or that it could not, so a person selects it instead.
 * The rest after it says nothing.
 * @param said What the copy says.
 * @param name The card's name.
 */
const sayCopied = (said: CopySaid, name: string) => {
  if (said === 'copied') snackbar(`Copied ${name}`);
  if (said === 'failed') snackbar(`Could not copy ${name}: select it and copy it`);
};

/**
 * A card's menu, behind one button: Start now, ahead of its chain; Cancel start; Start chain…; Edit; Run it after…; Runs it reads…; Copy
 * its name, which says in the snackbar that it copied or could not, since the menu closes as it copies; Send on; Remove: each where it
 * applies to the card. While a Remove or a Cancel start is out the button waits for it and opens nothing. `chain` is the cards of its
 * chain where the page draws it whole.
 */
function CardMenu({
  entry,
  chain,
  onSheet,
  onRefused,
  onPage,
}: {
  entry: InboxEntry;
  chain: readonly InboxEntry[] | null;
  onSheet: (sheet: Sheet) => void;
  onRefused: Refused;
  onPage: boolean;
}) {
  const read = useRead();
  const remove = useMutation({
    mutationFn: () => dropCard(entry),
    onMutate: () => onRefused(null),
    onError: (error) => onRefused({ action: 'remove', ...refusalOf(error) }),
    onSettled: read,
  });
  const unqueue = useMutation({
    mutationFn: () => queueCard(entry, { off: true }),
    onMutate: () => onRefused(null),
    onError: (error) => onRefused({ action: 'unqueue', ...refusalOf(error) }),
    onSettled: read,
  });
  const navigate = useNavigate();
  const open = startable(entry);
  const items = [
    ...(open ? [{ id: 'now', label: 'Start now, ahead of its chain', onAction: () => onSheet('start') }] : []),
    ...(open && entry.state === 'queued' ? [{ id: 'cancel', label: 'Cancel start', onAction: () => unqueue.mutate() }] : []),
    ...(open && chain !== null && chain.length > 1 && chainOffered(chain).length > 0
      ? [{ id: 'chain', label: 'Start chain…', onAction: () => onSheet('chain') }]
      : []),
    ...(open && !onPage
      ? [{ id: 'edit', label: 'Edit', onAction: () => void navigate({ to: '/inbox/$name', params: { name: entry.name } }) }]
      : []),
    ...(open ? [{ id: 'after', label: 'Run it after…', onAction: () => onSheet('after') }] : []),
    ...(open ? [{ id: 'reads', label: 'Runs it reads…', onAction: () => onSheet('reads') }] : []),
    { id: 'copy', label: 'Copy its name', onAction: () => copyAndSay(entry.name, (said) => sayCopied(said, entry.name)) },
    ...(startedCard(entry) && entry.error === null ? [{ id: 'send', label: 'Send on', onAction: () => onSheet('send') }] : []),
    ...(entry.file.endsWith('.md') ? [{ id: 'remove', label: 'Remove', onAction: () => remove.mutate() }] : []),
  ];
  return (
    <Menu
      placement="bottom end"
      offset={6}
      triggerButton={
        <PendingIconButton
          pending={remove.isPending || unqueue.isPending}
          variant="standard"
          size="xsmall"
          icon={Ellipsis}
          aria-label={`More actions on ${entry.name}`}
          data-card-menu=""
        />
      }
      items={items}
    />
  );
}

/**
 * The sheet a card's menu opens beside the page, `sheet` of them: its start in the factory it names or one a person picks, the cards it
 * runs after, the runs it reads, the cards of its chain to start, or its sending on. `chain` is the cards of its chain, where the page
 * draws it whole. A start the api took opens the run's page, whose head the card becomes (`travelFrom`).
 */
function CardSheet({
  entry,
  chain,
  sheet,
  onClose,
  onRefused,
}: {
  entry: InboxEntry;
  chain: readonly InboxEntry[] | null;
  sheet: Sheet;
  onClose: () => void;
  onRefused: Refused;
}) {
  const navigate = useNavigate();
  const onStarted = (started: Started) => {
    travelFrom(entry.name, started.id);
    onClose();
    void navigate({ to: '/runs/$runId', params: { runId: started.id } });
  };
  return (
    <SideSheet variant="modal" title={sheet === null ? 'Card' : SHEETS[sheet](entry.name)} isOpen={sheet !== null} onClose={onClose}>
      {sheet === 'start' &&
        (unassigned(entry) ? (
          <UnassignedStart
            entry={entry}
            onStarted={onStarted}
            onRefused={(refusal) => onRefused(refusal === null ? null : { action: 'start', ...refusal })}
          />
        ) : (
          <FactoryCardStart
            entry={entry}
            onStarted={onStarted}
            onRefused={(refusal) => onRefused(refusal === null ? null : { action: 'start', ...refusal })}
          />
        ))}
      {sheet === 'after' && <AfterSheet entry={entry} onRefused={onRefused} />}
      {sheet === 'reads' && <ReadsSheet entry={entry} onRefused={onRefused} />}
      {sheet === 'chain' && chain !== null && <ChainSheet entry={entry} chain={chain} onClose={onClose} onRefused={onRefused} />}
      {sheet === 'send' && <SendSheet entry={entry} onRefused={onRefused} />}
    </SideSheet>
  );
}

/**
 * The cards a card runs after, each with the key that takes it off, and a field that finds another by its words and adds it, each
 * written at once. A change still out shows the cards asked for and takes no other; refused, the card's own are back.
 */
function AfterSheet({ entry, onRefused }: { entry: InboxEntry; onRefused: Refused }) {
  const read = useRead();
  const [text, setText] = useState('');
  const write = useMutation({
    mutationFn: (names: string[]) => setCardAfter(entry, names),
    onMutate: () => onRefused(null),
    onError: (error) => onRefused({ action: 'from', ...refusalOf(error) }),
    onSettled: read,
  });
  const names = write.isPending ? write.variables : (entry.after ?? []);
  const found = useCardsFound(text, [entry.name, ...names]);
  return (
    <div data-after-sheet className="space-y-4">
      <Body size="small">Runs once each is done.</Body>
      <CutComboBox
        label="Run it after"
        text={text}
        onText={setText}
        suggestions={found.suggestions}
        reading={found.reading}
        pending={write.isPending}
        onPick={(id) => {
          setText('');
          write.mutate([...names, id]);
        }}
        onSubmit={(name) => {
          setText('');
          write.mutate([...names, name]);
        }}
        placeholder="Find a card by its words"
      />
      {found.error !== null && <ReadTrouble what="the cards" error={found.error} size="small" />}
      <ul aria-label="Runs after" className="space-y-1">
        {names.map((name) => (
          <li key={name} className="flex items-center gap-2">
            <Body size="medium" component="span" className="font-mono">
              {name}
            </Body>
            <IconButton
              size="xsmall"
              variant="standard"
              icon={X}
              aria-label={`Take ${name} off`}
              isDisabled={write.isPending}
              onPress={() => write.mutate(names.filter((n) => n !== name))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The runs a card reads as context, picked and written at once, as the card's page does. */
function ReadsSheet({ entry, onRefused }: { entry: InboxEntry; onRefused: Refused }) {
  const read = useRead();
  const write = useMutation({
    mutationFn: (runs: string[]) => setCardFrom(entry, runs),
    onMutate: () => onRefused(null),
    onError: (error) => onRefused({ action: 'from', ...refusalOf(error) }),
    onSettled: read,
  });
  const shown = write.isPending ? write.variables : entry.from;
  return <ContextPicker label="Reads as context" selected={shown} onChange={(runs) => write.mutate(runs)} pending={write.isPending} />;
}

/** A started card's sending on, to a workflow its factory offers or none for its factory's card triggers. */
function SendSheet({ entry, onRefused }: { entry: InboxEntry; onRefused: Refused }) {
  const { data: factories, error } = useQuery(factoriesQuery);
  if (!factories && error) return <ReadTrouble what="the workflows" error={error} />;
  if (!factories)
    return (
      <Reading label="Reading workflows…">
        <Body size="medium" component="div">
          <ReadingLines widths={['w-1/2', 'w-2/3', 'w-1/3']} className="gap-3" />
        </Body>
      </Reading>
    );
  const offered = factories.find((f) => f.name === entry.factory)?.workflows ?? [];
  return (
    <ResendCard
      entry={entry}
      workflows={offered}
      onRefused={(refusal) => onRefused(refusal === null ? null : { action: 'resend', ...refusal })}
    />
  );
}

/**
 * The cards of a chain not yet started, each chosen to start: the card asked about and every card it waits on stay chosen, since a card
 * cannot run before them. Start queues each chosen card, so each runs once the cards before it are done and there is room.
 */
function ChainSheet({
  entry,
  chain,
  onClose,
  onRefused,
}: {
  entry: InboxEntry;
  chain: readonly InboxEntry[];
  onClose: () => void;
  onRefused: Refused;
}) {
  const read = useRead();
  const open = chainOffered(chain);
  const must = new Set<string>([entry.name]);
  for (let again = true; again;) {
    again = false;
    for (const card of open) {
      if (must.has(card.name)) continue;
      if (open.some((later) => must.has(later.name) && card.followedBy.includes(later.name))) {
        must.add(card.name);
        again = true;
      }
    }
  }
  const [chosen, setChosen] = useState(() => new Set(open.map((card) => card.name)));
  const start = useMutation({
    mutationFn: async () => {
      for (const card of open) if (chosen.has(card.name)) await queueCard(card);
    },
    onMutate: () => onRefused(null),
    onSuccess: onClose,
    onError: (error) => onRefused({ action: 'queue', ...refusalOf(error) }),
    onSettled: read,
  });
  return (
    <Form
      data-chain-sheet
      label="Start the chain"
      action={{
        label: 'Start the chosen',
        onSend: () => start.mutate(),
        pending: start.isPending,
        isDisabled: open.length === 0,
        onCancel: onClose,
      }}
    >
      <Body size="small">Each runs after the one before; awaited cards stay.</Body>
      <ul aria-label="Cards of the chain" className="space-y-1">
        {open.map((card) => (
          <li key={card.name}>
            <Checkbox
              isSelected={chosen.has(card.name)}
              isDisabled={must.has(card.name)}
              onChange={(on) => setChosen((was) => new Set(on ? [...was, card.name] : [...was].filter((n) => n !== card.name)))}
            >
              {card.title ?? card.name}
            </Checkbox>
          </li>
        ))}
      </ul>
    </Form>
  );
}

/**
 * A card's actions: its one Start (`CardPrimary`), its menu (`CardMenu`) and the sheet each opens, which this holds the open one of.
 * `stuck` is a card that waits on one only a person can release, whose Start is Edit. `onPage` is the card's own page, whose Start is
 * filled and whose menu has no Edit.
 */
export function CardActions({
  entry,
  chain,
  stuck,
  onRefused,
  size,
  onPage = false,
}: {
  entry: InboxEntry;
  chain: readonly InboxEntry[] | null;
  stuck: boolean;
  onRefused: Refused;
  size?: 'xsmall' | 'small';
  onPage?: boolean;
}) {
  const [sheet, setSheet] = useState<Sheet>(null);
  return (
    <>
      <CardPrimary entry={entry} stuck={stuck} onSheet={setSheet} onRefused={onRefused} size={size} onPage={onPage} />
      <CardMenu entry={entry} chain={chain} onSheet={setSheet} onRefused={onRefused} onPage={onPage} />
      <CardSheet entry={entry} chain={chain} sheet={sheet} onClose={() => setSheet(null)} onRefused={onRefused} />
    </>
  );
}

/** A link to a card's page, in the card's title: its name where it has no title. */
export function CardLink({ entry, className }: { entry: InboxEntry; className?: string }) {
  return (
    <Link to="/inbox/$name" params={{ name: entry.name }} className={className}>
      {entry.title ?? entry.file}
    </Link>
  );
}

/**
 * The chain's own Start chain…, at the head of a chain drawn whole: the sheet that chooses which of its cards to queue (`ChainSheet`),
 * asked about the card the chain leads toward (the last of `chain`, the chain's cards); none where the chain has no card to offer
 * (`chainOffered`). A refusal of the api is said in the sheet, in its
 * words.
 */
export function StartChain({ chain }: { chain: readonly InboxEntry[] }) {
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<Omit<CardRefusal, 'entry'> | null>(null);
  const last = chain.at(-1);
  if (last === undefined || chainOffered(chain).length === 0) return null;
  return (
    <>
      <Button variant="outlined" size="xsmall" onPress={() => setOpen(true)}>
        Start chain…
      </Button>
      <SideSheet variant="modal" title={SHEETS.chain(last.name)} isOpen={open} onClose={() => setOpen(false)}>
        {open && (
          <>
            <ChainSheet entry={last} chain={chain} onClose={() => setOpen(false)} onRefused={setRefusal} />
            <RefusedBox refusal={refusal === null ? null : { ...refusal, entry: last }} onDone={() => setRefusal(null)} />
          </>
        )}
      </SideSheet>
    </>
  );
}
