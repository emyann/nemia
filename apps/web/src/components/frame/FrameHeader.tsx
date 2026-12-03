import { PageName } from '@/components/look';
import { HerFace, MenuButton } from './FrameRail';
import { useFramePane } from './HerSheet';
import { inboxListOf, pageNameOf, runsListOf } from '../nav/nav';
import { RunsStart } from '../factory/FactoryStart';
import { NewCard } from '../inbox/NewCardSheet';

/**
 * The page's head, across the top of the page's column, one line as tall as `--frame-top`: the page's name (`PageName`, `pageNameOf`),
 * none on an address no route has, and at its right the one filled press of a list page: New card on an Inbox's list (`inboxListOf`),
 * Start a run on a factory's Runs (`runsListOf`). On a narrow screen the menu button that opens the drawer comes first, and Nemia's
 * face beside it (`HerFace`), the rail that holds it elsewhere being a drawer there. The machine's gauges and the pause stand in the
 * machine bar at the window's foot (`MachineBar`), the factory switcher in the factory pane (`FactoryPane`).
 */
export function FrameHeader({ path }: { path: string }) {
  const { narrow } = useFramePane();
  const name = pageNameOf(path);
  const inbox = inboxListOf(path);
  const runs = runsListOf(path);
  return (
    <header data-frame-header className="z-20 flex h-(--frame-top) shrink-0 items-center gap-3 bg-background px-6 max-md:px-3">
      {narrow && <MenuButton />}
      {narrow && <HerFace path={path} />}
      {name && <PageName>{name}</PageName>}
      {inbox && (
        <span className="ml-auto self-end">
          <NewCard factory={inbox.factory} />
        </span>
      )}
      {runs && (
        <span className="ml-auto self-end">
          <RunsStart name={runs.factory} />
        </span>
      )}
    </header>
  );
}
