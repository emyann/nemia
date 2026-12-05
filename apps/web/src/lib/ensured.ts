import { isCancelledError } from '@tanstack/react-query';

/**
 * What a loader waits for, read again once where the read was cancelled before it answered (the last observer of its query left while it
 * was out, which aborts a read that hands its signal on): any other failure, and a second cancel, is thrown.
 * @param load Starts the read, as `client.ensureQueryData(query)`.
 */
export const ensured = <D>(load: () => Promise<D>) =>
  load().catch((error: unknown) => {
    if (!isCancelledError(error)) throw error;
    return load();
  });
