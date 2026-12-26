import { useState } from 'react';
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Body, Button, Tab, TabList, TabPanel, Tabs, Title } from '@/components/ui/ds';
import { CopyId, Glyph, RollingCount } from '@/components/look';
import { Labels, LabelTags } from '../field/Labels';
import { Instant } from '../time/Instant';
import { cardQuery, type InboxCardPage } from '@/lib/api/inbox';
import { factoriesQuery } from '@/lib/api/factories';
import { labelCard } from '@/lib/api/labels';
import { workflowNameOf } from '@/lib/api/workflows';
import { factoryRepoOf, triedShown, type CardRefusal } from '@/lib/inbox';
import { seatFactory } from '../nav/nav';
import { useSeat } from '../nav/useSeat';
import { factoryLevel, inboxLevel, Trail } from '../nav/Trail';
import { CardActions } from './CardActions';
import { CardAside, asideShown } from './CardAside';
import { CardAsks } from './CardAsks';
import { CardFile } from './CardFile';
import { CardFilesTab } from './CardFilesTab';
import { LabelsMissingTag, StateTag, stuckOf } from './InboxCard';
import { Refused, Tried } from './InboxParts';

/** The tick's last try of the card's start, saying the repository its factory wires for the card's workflow. */
function TriedHere({ entry }: { entry: InboxCardPage & { tried: NonNullable<InboxCardPage['tried']> } }) {
  const factories = useQuery(factoriesQuery).data;
  return <Tried entry={{ ...entry, factoryRepo: factoryRepoOf(entry, factories) }} />;
}

/** The card's labels as quiet chips with one Edit labels, which swaps them for the editor until Done. */
function CardLabels({ card }: { card: InboxCardPage }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <div className="space-y-2">
        <Labels
          labels={card.labels}
          edit={(edits) => labelCard(card, edits).then(() => queryClient.invalidateQueries({ queryKey: ['inbox'] }))}
        />
        <Button variant="outlined" size="xsmall" onPress={() => setEditing(false)}>
          Done
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LabelTags labels={card.labels} />
      <Button variant="outlined" size="xsmall" onPress={() => setEditing(true)}>
        Edit labels
      </Button>
    </div>
  );
}

/**
 * The card's head: its title with the inbox glyph on the title's first line, its action and menu, a line of what it is, the runs that
 * need the person, and its labels.
 */
function CardHeader({ card, onRefused }: { card: InboxCardPage; onRefused: (refusal: Omit<CardRefusal, 'entry'> | null) => void }) {
  const title = card.title ?? card.name;
  return (
    <header data-travels={card.name} className="space-y-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <Title size="large" component="h1" className="flex min-w-0 flex-1 items-start gap-3">
          <span aria-hidden className="inline-flex h-[1lh] shrink-0 items-center text-on-surface-variant">
            <Glyph name="inbox" size={20} />
          </span>
          <span className="min-w-0 wrap-anywhere">{title}</span>
        </Title>
        <div className="flex shrink-0 items-center gap-2 pe-2">
          <CardActions entry={card} chain={null} stuck={stuckOf(card)} onRefused={onRefused} onPage />
        </div>
      </div>
      <Body size="small" colorRole="on-surface-variant" component="div" className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StateTag entry={card} />
        {card.workflow && (
          <span data-workflow={card.workflow} title={card.workflow} className="inline-flex items-center gap-1 font-mono">
            <Glyph name="workflows" size={14} />
            {workflowNameOf(card.workflow)}
          </span>
        )}
        {card.filedAt && (
          <span>
            Created <Instant at={card.filedAt} about="When the card was created" />
          </span>
        )}
        <CopyId id={card.name} of="card" wrap />
      </Body>
      <CardAsks asks={card.asks} />
      {card.error === null && <CardLabels card={card} />}
      <LabelsMissingTag entry={card} />
    </header>
  );
}

/**
 * One inbox card, laid out as a workflow's page is: its title and the glyph of the inbox, its one action and its menu, a line of what it
 * is (its state, workflow, when it was created and its name to copy), its labels, then two tabs kept in the address. About holds the
 * card's own file in the file reader, with the runs it started and its chain beside it; Files holds a tree of the card's file and the
 * files attached to it, each opened in the same reader. A card that does not read says why, and shows its source alone.
 * @param props.name The card's name.
 * @param props.tab The tab the address names: none for About.
 * @param props.file The attached file the address names, on the Files tab.
 */
export function CardPage({ name, tab, file }: { name: string; tab?: 'files' | undefined; file?: string | undefined }) {
  const { data: card } = useSuspenseQuery(cardQuery(name));
  const navigate = useNavigate();
  const [refusal, setRefusal] = useState<Omit<CardRefusal, 'entry'> | null>(null);
  return (
    <article aria-label={`Card ${card.name}`} className="space-y-6">
      <CardTrail name={card.name} />
      <CardHeader card={card} onRefused={setRefusal} />

      <Refused refusal={refusal && { ...refusal, entry: card }} onDone={() => setRefusal(null)} />
      {triedShown(card) && <TriedHere entry={card} />}
      {card.error !== null && (
        <div className="space-y-1 border border-failure bg-failure-container px-3 py-2">
          <Body size="medium" className="font-medium text-on-failure-container">
            Not a card, cannot start:
          </Body>
          <Body size="small" className="font-mono whitespace-pre-wrap break-words text-on-failure-container">
            {card.error}
          </Body>
        </div>
      )}

      <Tabs
        selectedKey={tab === 'files' ? 'files' : 'about'}
        onSelectionChange={(key) =>
          void navigate({
            to: '.',
            search: (search: Record<string, unknown>) => ({
              ...search,
              tab: key === 'files' ? ('files' as const) : undefined,
              file: undefined,
            }),
            resetScroll: false,
          })
        }
      >
        <TabList aria-label="Card" isScrollable>
          <Tab id="about">About</Tab>
          <Tab id="files">
            Files
            {card.files.length > 0 && (
              <span className="ml-1.5">
                <RollingCount value={card.files.length} />
              </span>
            )}
          </Tab>
        </TabList>
        <TabPanel id="about">
          <div className={asideShown(card) ? 'grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]' : ''}>
            {asideShown(card) && (
              <div className="min-w-0 @5xl/page:order-2">
                <CardAside card={card} />
              </div>
            )}
            <div className="min-w-0 @5xl/page:order-1">
              <CardFile card={card} />
            </div>
          </div>
        </TabPanel>
        <TabPanel id="files">
          <CardFilesTab
            card={card}
            open={file}
            onOpen={(next) =>
              void navigate({
                to: '.',
                search: (search: Record<string, unknown>) => ({ ...search, tab: 'files' as const, file: next }),
                resetScroll: false,
              })
            }
          />
        </TabPanel>
      </Tabs>
    </article>
  );
}

/**
 * Where a card's page is: its factory where the page sits under one, the Inbox, and the card, by its `name`.
 */
export function CardTrail({ name }: { name: string }) {
  const factory = seatFactory(useSeat());
  return <Trail levels={[...factoryLevel(factory), inboxLevel(factory), { name }]} />;
}
