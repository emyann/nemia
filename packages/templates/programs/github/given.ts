/** What the factory names for its landing on GitHub: the settings of the add-on, as the program's hooks read them. */

/** The settings the program reads, each with its type, as the SDK is told them. */
export const SETTINGS = {
  ciCheck: 'string',
  landingWaitsOnCi: 'boolean',
  landingRefresh: 'string',
  landingDerives: 'string',
  landingInstall: 'string',
  landingInstallMemoryRequest: 'string',
  landingParallel: 'boolean',
  pullRequestLabels: 'string',
} as const;

/** The settings as a hook is handed them. */
type Settings = { readonly [K in keyof typeof SETTINGS]: (typeof SETTINGS)[K] extends 'boolean' ? boolean : string };

/** What the factory names, each text trimmed and empty where it names none. */
export type Given = {
  /** The CI context branch protection requires. */
  readonly check: string;
  /** Whether it waits on CI at the merge. */
  readonly waits: boolean;
  /** Its label rules. */
  readonly labels: string;
  /** Its command that derives files of its own. */
  readonly refresh: string;
  /** The paths that command derives. */
  readonly derives: string;
  /** Its command that installs the merged tree's dependencies. */
  readonly install: string;
  /** The memory that install asks of the machine. */
  readonly installMemory: string;
  /** Whether runs that derive nothing land side by side. */
  readonly parallel: boolean;
};

/**
 * The factory's settings as the hooks read them.
 * @param s The settings the hook was handed.
 */
export const givenOf = (s: Settings) =>
  ({
    check: s.ciCheck.trim(),
    waits: s.landingWaitsOnCi,
    labels: s.pullRequestLabels.trim(),
    refresh: s.landingRefresh.trim(),
    derives: s.landingDerives.trim(),
    install: s.landingInstall.trim(),
    installMemory: s.landingInstallMemoryRequest.trim(),
    parallel: s.landingParallel,
  }) satisfies Given;
