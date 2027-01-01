/**
 * Which of a factory's recorded servers a person's own session in its home is given (apps/cli, src/home/own-servers.ts, `ownServersOf`).
 * The client reads the servers the api serves, which hold no Secret's value: a server that a Secret gives a header or a variable of would
 * start without it, so it is left out and the person is told which and why; every other one is given.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A server as the choice reads it: its name, and the keys of Secrets its headers and its environment name. */
export type OwnServerFacts = { readonly name: string; readonly secrets: readonly string[] };

/** The servers the session is given, and those left out. */
export type OwnServers = { readonly given: readonly OwnServerFacts[]; readonly left: readonly OwnServerFacts[] };

/** Whether `servers` holds `server`, by its name and how many Secrets it names: two records are never compared by identity in a law. */
const among = (servers: readonly OwnServerFacts[], server: OwnServerFacts) =>
  servers.some((one) => one.name === server.name && one.secrets.length === server.secrets.length);

const ownServersSpec = spec<(servers: readonly OwnServerFacts[]) => OwnServers>({
  ensures: {
    givenWithoutASecret: {
      description: 'Each server that names no Secret is given',
      condition: ({ input: [servers], output }) => servers.every((s) => s.secrets.length > 0 || among(output.given, s)),
    },
    leftWithASecret: {
      description: 'Each server that names a Secret is left out, and said',
      condition: ({ input: [servers], output }) => servers.every((s) => s.secrets.length === 0 || among(output.left, s)),
    },
    givenNamesNoSecret: {
      description: 'No server given names a Secret, and none is made up',
      condition: ({ input: [servers], output }) => output.given.every((s) => s.secrets.length === 0 && among(servers, s)),
    },
    leftNamesOne: {
      description: 'No server is left out but for a Secret it names, and none is made up',
      condition: ({ input: [servers], output }) => output.left.every((s) => s.secrets.length > 0 && among(servers, s)),
    },
  },
});

/** `ownServersOf`'s type, which the code takes: it then imports nothing of tsverify. */
export type OwnServersOf = Implementation<typeof ownServersSpec>;
