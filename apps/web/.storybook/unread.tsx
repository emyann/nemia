/**
 * What a part's reading stories share: a query client that asks the network nothing (`Unread`), so every read the part makes stays out
 * and the part draws what it draws while it waits; and the play that proves it (`saysReading`): the line the waiting state replaced is
 * said once, in a status region over the kit's skeletons, in the story or in what it opened over the page; or, for a wait drawn as the
 * wait's glyph with its words (`saysPending`), in a status that holds the glyph.
 */
import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, waitFor } from 'storybook/test';

/** A read that never settles: what every query of `Unread`'s client asks in place of the network. */
const stillOut = () => new Promise<never>(() => undefined);

/**
 * A query client whose reads are each still out and none reaches the network: a query is off unless it turns itself on, and one that
 * does (`enabled` of its own) asks `stillOut` in place of its own function, which no option of the query can set back.
 */
function unreadClient() {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false, retry: false } } });
  const defaulted = client.defaultQueryOptions.bind(client);
  client.defaultQueryOptions = (options) => ({ ...defaulted(options), queryFn: stillOut });
  return client;
}

/** Holds `children` under a query client whose queries never fetch: each read the part makes is still out. */
export function Unread({ children }: { children: ReactNode }) {
  const [client] = useState(unreadClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** The status region of the page that says `label`, once it is drawn. */
const statusOf = (canvasElement: HTMLElement, label: string) =>
  waitFor(() => {
    const found = [...canvasElement.ownerDocument.body.querySelectorAll('[role="status"]')].find((status) => status.textContent === label);
    if (!found) throw new Error(`no status says ${label}`);
    return found;
  });

/**
 * The play of a reading story: the status region that says `label`, the line the waiting state replaced, holding the kit's skeletons.
 * @param label The line a screen reader hears.
 */
export const saysReading =
  (label: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) =>
    expect((await statusOf(canvasElement, label)).querySelector('[data-slot="skeleton"]')).not.toBeNull();

/**
 * The play of a story whose wait is a line (`PendingLine`): the status region that says `label` and holds the wait's glyph.
 * @param label The words beside the glyph.
 */
export const saysPending =
  (label: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) =>
    expect((await statusOf(canvasElement, label)).querySelector('[data-pending]')).not.toBeNull();
