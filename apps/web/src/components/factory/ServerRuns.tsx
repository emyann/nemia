/**
 * What an MCP server is, drawn wherever one is listed: a remote one's address, or a local one's package at its version, the program of it
 * it starts and a tag that says it runs on this machine (`ServerRuns`); how a local one is started (`ServerStart`); and the chip of where
 * either stands (`ServerStanding`).
 */
import { LOCAL_TRANSPORT, serverTarget } from 'objects';
import { Body, Label, Tag } from 'ui/ds';
import { leftOver } from 'ui/facts/diffWords';
import { container } from 'ui/facts/meaning';
import { CutTag, DiffItem } from 'ui/parts';
import { CHIP } from '@/lib/classes';
import type { BuiltinServer, FactoryServer } from '@/lib/api/factories';
import { envLines, lineOf } from '@/lib/serverDraft';
import { installDrawn, stateDrawn } from '@/lib/serverState';

/** What a tag and a tile say of a server Nemia installs and starts here. */
const ON_THIS_MACHINE = 'On this machine';

/** The word over a local server's arguments. */
const ARGUMENTS = 'Arguments';

/** What a server runs from, in one line: its address, or its package at its version after the program it names. */
const runsLine = (server: BuiltinServer) => `${server.command === undefined ? '' : `${server.command} · `}${serverTarget(server)}`;

/** What a local server is started with, each list under its word, a list of none left out. */
const startOf = (server: BuiltinServer) =>
  [
    { word: ARGUMENTS, items: (server.args ?? []).map(lineOf) },
    { word: 'Environment', items: envLines(server.env) },
  ].filter(({ items }) => items.length > 0);

/**
 * Where a server stands, as a chip: a local one's install, else the harness's own word for its state, each in the one meaning it carries.
 * @param props.server The server's state and its install, where it has one.
 */
export function ServerStanding({ server: { state, install } }: { server: Pick<FactoryServer, 'state' | 'install'> }) {
  const { word, hue, title } = install === undefined ? stateDrawn(state) : installDrawn(install.phase);
  return (
    <CutTag edge={hue === 'grey'}>
      <Body
        size="small"
        component="span"
        data-server-state={word}
        title={title}
        className={`${CHIP} ${hue === 'grey' ? 'text-on-surface-variant' : container[hue]}`}
      >
        {word}
      </Body>
    </CutTag>
  );
}

/**
 * The line that says what a server runs from: its address, or its program and package, tagged.
 * @param props.server The server.
 * @param props.quiet Whether it is drawn in the quiet ink, under a name that leads its row.
 */
export function ServerRuns({ server, quiet = false }: { server: BuiltinServer; quiet?: boolean }) {
  const target = (
    <Body
      size="small"
      component="span"
      colorRole={quiet ? 'on-surface-variant' : 'on-surface'}
      className="min-w-0 font-mono break-all"
      data-server-runs
    >
      {runsLine(server)}
    </Body>
  );
  if (server.type !== LOCAL_TRANSPORT) return target;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      {target}
      <Tag variant="outlined" color="neutral" data-server-local>
        {ON_THIS_MACHINE}
      </Tag>
    </span>
  );
}

/** One plain list of a local server's start, under its word. */
function StartList({ word, items }: { word: string; items: readonly string[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label size="medium" component="span" colorRole="on-surface-variant">
        {word}
      </Label>
      <ul aria-label={word} className="flex flex-col gap-1">
        {items.map((item, at) => (
          <li key={`${at} ${item}`}>
            <Body size="small" component="span" className="font-mono break-all">
              {item}
            </Body>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * How a local server is started: its arguments and its environment, one a line, beside each other where there is room; nothing for a
 * server started with neither, a remote one included.
 * @param props.server The server.
 */
export function ServerStart({ server }: { server: BuiltinServer }) {
  const start = startOf(server);
  if (start.length === 0) return null;
  return (
    <div data-server-start className="@container">
      <div className="grid grid-cols-1 gap-x-8 gap-y-2 @lg:grid-cols-2">
        {start.map((list) => (
          <StartList key={list.word} {...list} />
        ))}
      </div>
    </div>
  );
}

/** What a server is compared with, and what a line the other lacks is: one that comes, or one that goes. */
type Against = { server: BuiltinServer; change: 'added' | 'removed' };

/** `text`, marked as `against` says where `left` says the server compared with lacks it. */
const marked = (text: string, left: boolean, against: Against | undefined) =>
  against === undefined || !left ? text : <DiffItem change={against.change}>{text}</DiffItem>;

/** Which of `items` the other's list of that word lacks: arguments as a sequence, since their order counts, the environment as a set. */
const leftOf = (word: string, items: readonly string[], against: Against | undefined) => {
  if (against === undefined) return [];
  const theirs = startOf(against.server).find((list) => list.word === word)?.items ?? [];
  return word === ARGUMENTS ? leftOver(items, theirs).leftA : items.map((item) => !theirs.includes(item));
};

/**
 * All a tile says of a server before it is chosen: what it runs from and, for one that runs on this machine, that it does and everything it
 * is started with. A tile is a label, so its lists are lines of text.
 * @param props.server The server offered.
 * @param props.against The server it replaces, or is replaced by: each line the other lacks is marked, an argument moved or repeated
 *   too. Absent where nothing is replaced.
 */
export function ServerInTile({ server, against }: { server: BuiltinServer; against?: Against }) {
  const runs = marked(runsLine(server), against !== undefined && runsLine(against.server) !== runsLine(server), against);
  if (server.type !== LOCAL_TRANSPORT) return runs;
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span>
        {runs}
        {` · ${ON_THIS_MACHINE}`}
      </span>
      {startOf(server)
        .map((list) => ({ ...list, left: leftOf(list.word, list.items, against) }))
        .map(({ word, items, left }) => (
          <span key={word} className="flex min-w-0 flex-col">
            <Label size="medium" component="span" colorRole="on-surface-variant">
              {word}{' '}
            </Label>
            {items.map((item, at) => (
              <Body key={`${at} ${item}`} size="small" component="span" className="font-mono break-all">
                {marked(item, left[at] === true, against)}{' '}
              </Body>
            ))}
          </span>
        ))}
    </span>
  );
}
