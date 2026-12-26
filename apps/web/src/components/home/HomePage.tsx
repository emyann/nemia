/**
 * Home, the board's first page: what waits on the person across every factory in a yellow cut frame, then each factory the sidebar lists
 * with how many of its runs are in flight and links to its Inbox and its Runs. It reads what the sidebar reads, the one store-wide list
 * of the runs not finished (`useFactoryLines`), and asks nothing of its own.
 */
import { useQuery } from '@tanstack/react-query';
import {
  AtWorkSign,
  CutFrame,
  FactoryMark,
  MeaningTag,
  Moving,
  MovingGroup,
  RankTag,
  SectionHead,
  TextLink,
  useArrivals,
  useEmptied,
} from '@/components/look';
import { Body, Label, Title } from '@/components/ui/ds';
import { SentWord } from '../gate/SentAsk';
import { WaitReason } from '../run/WaitReason';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { openRunsQuery } from '@/lib/api/runs';
import { storeQuery } from '@/lib/api/store';
import { bellHash, bellRows, type BellRow } from '@/lib/bell';
import { repoName } from '@/lib/factory';
import { rankOn } from '@/lib/rank';
import { useFactoryLines } from '@/lib/useFactoryLines';
import { JOINING } from '@/lib/words';
import { cn } from '@/lib/utils';
import { ACCESS_WORDS } from '@/lib/words';

/** The hairline between a frame's rows. */
const ROW = 'flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-outline-variant px-4 py-3 last:border-b-0';

/** Where a waiting row's reason starts: under its title, past the mark, clear of the frame's cut corner. */
const REASON = 'basis-full pl-10';

/** How far above its foot the last row's yellow edge ends: where the frame's corner, cut 28 pixels, begins. */
const EDGE_END = 'last:[--wait-edge-end:27px]';

/**
 * One run waiting on you: its factory's mark, its title as a link to its run at its gate, its factory and what it waits for, on a line
 * of its own what blocks it, its yellow edge at its left, drawn down where it newly `arrives`. Once its answer is sent it
 * says `sent` with the look's wait before it, and has no yellow, until the run picks it up.
 */
function WaitingRow({ row, names, arrives }: { row: BellRow; names: readonly string[]; arrives: boolean }) {
  return (
    <Moving
      as="li"
      moved="row"
      data-home-waiting={row.run}
      data-wait-edge={row.sent ? undefined : ''}
      data-arrives={arrives ? '' : undefined}
      className={cn(ROW, EDGE_END)}
    >
      <FactoryMark name={row.factory} among={names} />
      <Body size="large" component="span" className="min-w-0 flex-1">
        <TextLink to="/runs/$runId" params={{ runId: row.run }} search={{}} hash={bellHash(row)} title={row.title}>
          {row.title}
        </TextLink>
      </Body>
      <Body size="medium" component="span" colorRole="on-surface-variant" className="font-mono">
        {row.factory}
      </Body>
      {row.sent && (
        <Body size="medium" component="span" colorRole="on-surface-variant">
          <SentWord />
        </Body>
      )}
      {row.waitsFor.map((word, at) => (
        <MeaningTag key={word} hue="yours" data-wait-ring={at === 0 ? '' : undefined}>
          {word}
        </MeaningTag>
      ))}
      {row.blocks.length > 0 && (
        <div className={REASON}>
          <WaitReason blocks={row.blocks} />
        </div>
      )}
    </Moving>
  );
}

/** The runs that wait on you, oldest first, in a yellow frame; a line saying nothing waits where none does, once they are read. */
function WaitingFrame({ names }: { names: readonly string[] }) {
  const runs = useQuery(openRunsQuery());
  const rows = runs.data ? bellRows(runs.data.waiting) : [];
  const emptied = useEmptied(rows.length);
  const arrives = useArrivals(runs.data ? rows.map((row) => row.run) : null);
  return (
    <section aria-label="Waiting on you" className="flex flex-col gap-3">
      <SectionHead count={runs.data && rows.length} word="Waiting on you" tone="yours" />
      {!emptied.drawn ? (
        <CutFrame hue="yours">
          <ul data-home-waiting-list className="m-0 list-none p-0">
            <MovingGroup onExited={emptied.onExited}>
              {rows.map((row) => (
                <WaitingRow key={row.run} row={row} names={names} arrives={arrives(row.run)} />
              ))}
            </MovingGroup>
          </ul>
        </CutFrame>
      ) : (
        runs.data && (
          <Body size="medium" component="p" colorRole="on-surface-variant">
            Nothing waits on you.
          </Body>
        )
      )}
    </section>
  );
}

/** What a factory says under its name: its repositories and template, or that its file does not read, its whole error in a title. */
function FactoryLine({ factory }: { factory: Pick<Factory, 'error' | 'worksOn' | 'template'> }) {
  if (factory.error !== null)
    return (
      <Body size="medium" component="span" className="font-mono text-error" title={factory.error}>
        Its file does not read
      </Body>
    );
  const parts = [...factory.worksOn.map(repoName), ...(factory.template ? [`${factory.template.source} ${factory.template.version}`] : [])];
  return (
    <Body size="medium" component="span" colorRole="on-surface-variant" className="font-mono uppercase">
      {parts.join(' · ')}
    </Body>
  );
}

/** What a factory's open runs are doing: how many are in flight, how many joining, and at rest only where there is neither. */
const atWorkSaid = (signs: { inFlight: number; onParts: number }) =>
  [signs.inFlight > 0 && `${signs.inFlight} in flight`, signs.onParts > 0 && `${signs.onParts} ${JOINING}`].filter(Boolean).join(' · ') ||
  'at rest';

/** Each factory the sidebar lists, in the api's order: its mark, its name, what it holds, its runs in flight, and its two places. */
function FactoriesFrame() {
  const { lines } = useFactoryLines(undefined);
  const { data: read } = useQuery(factoriesQuery);
  const factories = read ?? [];
  return (
    <section aria-label="Factories" className="flex flex-col gap-3">
      <SectionHead count={read && lines.length} word="Factories" tone="rest" />
      <CutFrame>
        <ul data-home-factories className="m-0 list-none p-0">
          {lines.map(({ factory, signs, names }) => {
            const own = factories.find((f) => f.name === factory.name);
            return (
              <li key={factory.name} data-home-factory={factory.name} className={ROW}>
                <FactoryMark name={factory.name} among={names} size={36} />
                <span className="flex min-w-40 flex-1 flex-col gap-1">
                  <Body size="large" component="span" className="font-medium">
                    <TextLink to="/factories/$factory/runs" params={{ factory: factory.name }}>
                      {factory.name}
                    </TextLink>
                  </Body>
                  {own && <FactoryLine factory={own} />}
                </span>
                <span className="flex items-center gap-2">
                  {own && (
                    <RankTag {...rankOn('access', own.access)} data-factory-access={own.access}>
                      Access: {ACCESS_WORDS[own.access]}
                    </RankTag>
                  )}
                  {signs.alive && <AtWorkSign />}
                  <Body size="medium" component="span" colorRole="on-surface-variant">
                    {atWorkSaid(signs)}
                  </Body>
                </span>
                <span className="flex items-center gap-4">
                  <Label size="large" component="span" className="uppercase">
                    <TextLink to="/factories/$factory/inbox" params={{ factory: factory.name }}>
                      Inbox
                    </TextLink>
                  </Label>
                  <Label size="large" component="span" className="uppercase">
                    <TextLink to="/factories/$factory/runs" params={{ factory: factory.name }}>
                      Runs
                    </TextLink>
                  </Label>
                </span>
              </li>
            );
          })}
        </ul>
      </CutFrame>
    </section>
  );
}

/** The empty store: no factory to list, and how to make one from the command line, with the line the api answers (`fileFactory`). */
function NoFactory({ waiting }: { waiting: boolean }) {
  const { data: store } = useQuery(storeQuery);
  return (
    <section aria-label="No factories" className="flex flex-col gap-2" inert={waiting}>
      <Title size="medium" component="h2">
        No factories
      </Title>
      <Body size="medium" component="p" colorRole="on-surface-variant">
        {store ? (
          <>
            Make one with <code>{store.fileFactory}</code>.
          </>
        ) : (
          'Make one from the command line.'
        )}
      </Body>
    </section>
  );
}

/**
 * Home: what waits on you across every factory, then each factory the sidebar lists (`useFactoryLines`); with no factory to list, how to
 * make one. The factories are read before the page is drawn (the route's loader), so `No factories` is never said before its answer.
 * It is inert while the welcome may still be asked (`waiting`), so nobody acts on a page they may be sent from.
 * @param props.waiting Whether the page is inert until the readiness read says whether it stays.
 */
export function HomePage({ waiting = false }: { waiting?: boolean }) {
  const { lines } = useFactoryLines(undefined);
  const names = lines[0]?.names ?? [];
  if (!lines.length) return <NoFactory waiting={waiting} />;
  return (
    <div className="flex flex-col gap-8 pt-5" inert={waiting}>
      <WaitingFrame names={names} />
      <FactoriesFrame />
    </div>
  );
}
