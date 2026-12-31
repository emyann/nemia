/**
 * The face of `servers/`: a factory's server record and the names it refuses, re-exported by name.
 */
export {
  factoryServerRefusal,
  isLocalServer,
  serverFacts,
  serverNameRefusal,
  serverRead,
  type FactoryServer,
  type FactoryServers,
  type HandedServer,
  type RemoteServer,
  type BuiltinServer,
} from './servers.ts';
export { namesIn, secretHarnessWords, stillNamedWords, unheldNamed, unheldServers, unheldWords, type NamedServer } from './named.ts';
