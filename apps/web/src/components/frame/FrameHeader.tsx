import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearch } from '@tanstack/react-router';
import { FRAME_AREA } from '@/lib/classes';
import { FactoryMark, PageName } from '@/components/look';
import { Body, Link } from 'ui/ds';
import { runObjectQuery } from '@/lib/api/run';
import { titleOf } from '@/lib/factory';
import { cn } from '@/lib/utils';
import { useListedFactories } from '@/lib/useFactoryLines';
import { HerFace, MenuButton } from './Sidebar';
import { useFrameSidebar } from './HerSheet';
import { headOf, inboxListOf, placeHref, runsListOf, seatFactory, seatOf, tokensPageOf, workflowsListOf, type Level } from '../nav/nav';
import { RunsStart } from '../factory/RunsStart';
import { TokensCreate } from '../token/TokensCreate';
import { NewCard } from '../inbox/NewCardSheet';
import { NewWorkflowAction } from '../workflow/NewWorkflow';

/**
 * A level above the page, a link in quiet ink on one line, cut where the row has no room and whole on hover; a place's name is never cut.
 */
function LevelLink({ level, name = level.name }: { level: Level; name?: string }) {
  const href = useRouter().buildLocation(level.to).href;
  return (
    <Link href={href} color="inherit" underline="hover" className="block min-w-0 text-on-surface-variant" data-head-level={level.kind}>
      <Body component="span" size="medium" className="block truncate" title={level.kind === 'place' ? undefined : name}>
        {name}
      </Body>
    </Link>
  );
}

/**
 * A run's level, by its title where the page under it has read the run, by its id until then: it reads what is kept and asks for nothing.
 * Mounted on a run's pages alone.
 */
function RunLevel({ level }: { level: Level }) {
  const { data: run } = useQuery({ ...runObjectQuery(level.name), enabled: false });
  return <LevelLink level={level} name={run === undefined ? level.name : titleOf({ id: level.name, brief: run.spec.brief })} />;
}

/** The factory a page sits in: its mark and its name, a link to its Runs. */
function FactoryCrumb({ factory }: { factory: string }) {
  const among = useListedFactories(factory).map((one) => one.name);
  return (
    <Link
      href={placeHref('runs', factory)}
      color="inherit"
      underline="hover"
      data-head-factory={factory}
      className="flex min-w-0 items-center gap-2 text-on-surface-variant"
    >
      <FactoryMark name={factory} among={among.length > 0 ? among : [factory]} />
      <Body component="span" size="medium" className="truncate">
        {factory}
      </Body>
    </Link>
  );
}

/**
 * The way to a page, before its name: its factory, then the levels above it (`headOf`), each a link, a slash between two, and one after
 * the last where the page's `named` name follows. From a 36rem head (`@container/head`: the head stands above the page's column) it is
 * whole; in a narrower one a place's is not drawn, the name taking the row, and a thing's is its nearest level alone. As tall as the
 * page's name with its rule beneath (`pb-4.5`, `PageName`), so the two stand on one line of text, and at one height on every page.
 */
function WayThere({ factory, levels, named }: { factory: string | undefined; levels: readonly Level[]; named: boolean }) {
  const steps = [
    ...(factory === undefined ? [] : [{ key: 'factory', fixed: false, drawn: <FactoryCrumb factory={factory} /> }]),
    ...levels.map((level) => ({
      key: `${level.kind}:${level.name}`,
      fixed: level.kind === 'place',
      drawn: level.kind === 'run' ? <RunLevel level={level} /> : <LevelLink level={level} />,
    })),
  ];
  if (steps.length === 0) return null;
  return (
    <nav aria-label="Where you are" className={cn('min-w-0 pb-4.5', named && 'hidden @xl/head:block')}>
      <ol className="m-0 flex min-w-0 list-none items-center gap-2.5 p-0">
        {steps.map(({ key, fixed, drawn }, at) => {
          const last = at === steps.length - 1;
          return (
            <li key={key} className={cn('flex min-w-0 items-center gap-2.5', fixed && 'shrink-0', !last && 'hidden @xl/head:flex')}>
              {drawn}
              {(!last || named) && (
                <Body component="span" size="medium" aria-hidden="true" className="text-outline">
                  /
                </Body>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The page's head, across the top of the page's column, one line as tall as `--frame-top`, and the one writer of where a page is: the way
 * there, its factory and the levels above it, each a link (`WayThere`); then, for a place, its name as the page's `h1` (`PageName`,
 * `headOf`), none for a thing, whose page says it, nor on an address no route has; and at its right the one filled press of a list page:
 * New card on an Inbox's list (`inboxListOf`), Start a run on a factory's Runs (`runsListOf`), Create token on Settings' Tokens
 * (`tokensPageOf`), New workflow on a Workflows list (`workflowsListOf`). On a narrow screen the menu button that opens the drawer comes
 * first, and Nemia's face beside it (`HerFace`), the sidebar that holds it elsewhere being a drawer there. The row starts where the page's
 * content does, at the same edge (`FRAME_EDGE`, by the head's own container) and in the same area (`FRAME_AREA`), while the head's
 * background spans the column. The machine's gauges and the pause stand in the machine bar at the window's foot (`MachineBar`).
 */
export function FrameHeader({ path }: { path: string }) {
  const { narrow } = useFrameSidebar();
  const kept = useSearch({
    strict: false,
    shouldThrow: false,
    select: (search: { repo?: string; try?: string }) => ({ repo: search.repo, tries: search.try }),
  });
  const { levels, name } = headOf(path, kept);
  const factory = seatFactory(seatOf(path));
  const inbox = inboxListOf(path);
  const runs = runsListOf(path);
  const workflows = workflowsListOf(path);
  const tokens = tokensPageOf(path);
  return (
    <header data-frame-header className="z-20 @container/head h-(--frame-top) shrink-0 bg-background">
      <div className="h-full px-3 @lg/head:px-6">
        <div data-frame-head-row className={`${FRAME_AREA} flex h-full items-center gap-2 @sm/head:gap-3`}>
          {narrow && <MenuButton />}
          {narrow && <HerFace path={path} />}
          <WayThere factory={factory} levels={levels} named={name !== undefined} />
          {name && <PageName inHead={name.includes(' ')}>{name}</PageName>}
          {inbox && (
            <span className="ml-auto shrink-0 self-end">
              <NewCard factory={inbox.factory} />
            </span>
          )}
          {runs && (
            <span className="ml-auto shrink-0 self-end">
              <RunsStart name={runs.factory} />
            </span>
          )}
          {tokens && (
            <span className="ml-auto shrink-0 self-end">
              <TokensCreate />
            </span>
          )}
          {workflows && (
            <span className="ml-auto shrink-0 self-end">
              <NewWorkflowAction />
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
