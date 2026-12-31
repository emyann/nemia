/**
 * The face of `servers/`: a factory's server record and the names it refuses, re-exported by name.
 */
export {
  factoryServerRefusal,
  headersFacts,
  isLocalServer,
  reachedServer,
  serverFacts,
  serverNameRefusal,
  serverRead,
  serverSecrets,
  type FactoryServer,
  type FactoryServers,
  type HandedServer,
  type RemoteServer,
  type BuiltinServer,
} from './servers.ts';
export { namesIn, secretHarnessWords, stillNamedWords, unheldNamed, unheldServers, unheldWords, type NamedServer } from './named.ts';
