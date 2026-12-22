import { FRAME_AREA } from '@/lib/classes';
import { FactoryMark, PageName } from '@/components/look';
import { Body, Link } from '@/components/ui/ds';
import { useListedFactories } from '@/lib/useFactoryLines';
import { HerFace, MenuButton } from './Sidebar';
import { useFrameSidebar } from './HerSheet';
import { inboxListOf, pageNameOf, placeHref, runsListOf, seatFactory, seatOf, tokensPageOf, workflowsListOf } from '../nav/nav';
import { RunsStart } from '../factory/FactoryStart';
import { TokensCreate } from '../token/TokensCreate';
import { NewCard } from '../inbox/NewCardSheet';
import { NewWorkflowAction } from '../workflow/NewWorkflow';

/**
 * The factory a page of the head sits in, before the page's name: its mark and its name, a link to its Runs, then a slash.
 * Drawn from a 36rem head (`@container/head`: the head stands above the page's column), where the row has room for it
 * beside the name and the action. As tall as the page's name with its rule beneath (`pb-4.5`, `PageName`), so the name and the
 * factory's line stand centred on one line of text.
 */
function FactoryCrumb({ factory }: { factory: string }) {
  const among = useListedFactories(factory).map((one) => one.name);
  return (
    <span className="hidden min-w-0 shrink items-center gap-2.5 pb-4.5 @xl/head:flex">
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
      <Body component="span" size="medium" aria-hidden="true" className="text-outline">
        /
      </Body>
    </span>
  );
}

/**
 * The page's head, across the top of the page's column, one line as tall as `--frame-top`: on a factory's page the factory first, its
 * mark and name leading to its Runs, and a slash (`FactoryCrumb`); then the page's name (`PageName`, `pageNameOf`), none on an address
 * no route has; and at its right the one filled press of a list page: New card on an Inbox's list (`inboxListOf`), Start a run on a
 * factory's Runs (`runsListOf`), Create token on Settings' Tokens (`tokensPageOf`), New workflow on a Workflows list
 * (`workflowsListOf`). On a narrow screen the menu button that opens the drawer comes first, and Nemia's face beside it
 * (`HerFace`), the sidebar that holds it elsewhere being a drawer there. The row shares the content area's edges
 * (`FRAME_AREA`), while the head's background spans the column. The machine's gauges and the pause stand in the machine bar at the
 * window's foot (`MachineBar`).
 */
export function FrameHeader({ path }: { path: string }) {
  const { narrow } = useFrameSidebar();
  const name = pageNameOf(path);
  const factory = seatFactory(seatOf(path));
  const inbox = inboxListOf(path);
  const runs = runsListOf(path);
  const workflows = workflowsListOf(path);
  const tokens = tokensPageOf(path);
  return (
    <header data-frame-header className="z-20 @container/head h-(--frame-top) shrink-0 bg-background px-6 max-md:px-3">
      <div className={`${FRAME_AREA} flex h-full items-center gap-2 @sm/head:gap-3`}>
        {narrow && <MenuButton />}
        {narrow && <HerFace path={path} />}
        {name && factory !== undefined && <FactoryCrumb factory={factory} />}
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
    </header>
  );
}
