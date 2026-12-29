/**
 * What an MCP server is, drawn wherever one is listed: a remote one's address, or a local one's package at its version, the program of it
 * it starts and a tag that says it runs on this machine (`ServerRuns`); how a local one is started (`ServerStart`); and the chip of where
 * either stands (`ServerStanding`).
 */
import type { ReactNode } from 'react';
import { LOCAL_TRANSPORT, serverTarget } from 'objects';
import { Body, Label, Tag } from 'ui/ds';
import { container } from 'ui/facts/meaning';
import { CutTag } from 'ui/parts';
import { CHIP } from '@/lib/classes';
import type { BuiltinServer, FactoryServer } from '@/lib/api/factories';
import { installDrawn, stateDrawn } from '@/lib/serverState';

/** What a tag and a tile say of a server Nemia installs and starts here. */
export const ON_THIS_MACHINE = 'On this machine';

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
    <Body size="small" component="span" colorRole={quiet ? 'on-surface-variant' : 'on-surface'} className="min-w-0 font-mono break-all" data-server-runs>
      {server.command === undefined ? '' : `${server.command} · `}
      {serverTarget(server)}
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
function StartList({ word, items }: { word: string; items: readonly string[] }): ReactNode {
  if (items.length === 0) return null;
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
  const env = Object.entries(server.env ?? {}).map(([name, value]) => `${name}=${value}`);
  if (!server.args?.length && !env.length) return null;
  return (
    <div data-server-start className="@container">
      <div className="grid grid-cols-1 gap-x-8 gap-y-2 @lg:grid-cols-2">
        <StartList word="Arguments" items={server.args ?? []} />
        <StartList word="Environment" items={env} />
      </div>
    </div>
  );
}
