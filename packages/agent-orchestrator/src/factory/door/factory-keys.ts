/**
 * The keys a factory's rows are said under: the factory itself (`factories`), its access mode (`access`), its days (`retention`), its
 * servers (`servers`) and the controller's status of it (`applied`), each a row of a table of its own named by the factory's name — the
 * default factory's too where it has one (its servers) — and published to the process's hub, and said in a refusal, as
 * `/registry/<table>/<name>`. Pure: the key a row of the factory `name` is under, and the name a key says.
 */
import { tableKeyOf } from '../../keyspace/index.ts';

/** The prefix of the keys of the `factories` table: what `<root>/factories/<name>.json` held. */
export const FACTORIES_PREFIX = tableKeyOf('factories', '', '');

/** The prefix of the keys of the `access` table, which only the person writes. */
export const ACCESS_PREFIX = tableKeyOf('access', '', '');

/** The prefix of the keys of the `retention` table, the days a factory keeps its finished runs' folders, which only a person writes. */
export const RETENTION_PREFIX = tableKeyOf('retention', '', '');

/** The prefix of the keys of the `servers` table: what `<root>/factories/<name>/servers.json` held. */
export const SERVERS_PREFIX = tableKeyOf('servers', '', '');

/** The prefix of the keys of the `applied` table: what `<root>/factories/<name>/status.json` held. */
export const APPLIED_PREFIX = tableKeyOf('applied', '', '');

/**
 * The key of the factory `name`'s row.
 * @param name The factory's name.
 */
export const factoryKey = (name: string) => `${FACTORIES_PREFIX}${name}`;

/**
 * The key of the factory `name`'s access mode row.
 * @param name The factory's name.
 */
export const accessKey = (name: string) => `${ACCESS_PREFIX}${name}`;

/**
 * The key of the row of the days the factory `name` set.
 * @param name The factory's name.
 */
export const retentionKey = (name: string) => `${RETENTION_PREFIX}${name}`;

/**
 * The key of the factory `name`'s servers row.
 * @param name The factory's name.
 */
export const serversKey = (name: string) => `${SERVERS_PREFIX}${name}`;

/**
 * The key of the factory `name`'s applied status.
 * @param name The factory's name.
 */
export const appliedKey = (name: string) => `${APPLIED_PREFIX}${name}`;
