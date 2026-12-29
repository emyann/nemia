/**
 * The face of `servers/`: a factory's server record and the names it refuses, re-exported by name.
 */
export {
  factoryServerRefusal,
  isLocalServer,
  maskedHeaders,
  serverFacts,
  serverNameRefusal,
  serverRead,
  splitServers,
  type FactoryServer,
  type FactoryServers,
  type HandedServer,
  type RemoteServer,
  type BuiltinServer,
} from './servers.ts';
