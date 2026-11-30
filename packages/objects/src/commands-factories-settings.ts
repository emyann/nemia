/**
 * The harness whose settings a factory gives its runs' sessions, and the settings it may give: what the orchestrator's
 * `SETTINGS_HARNESS` and `SETTABLE` say, held equal to them by its test, spelled here for the help a person reads. A setting is
 * written in the Factory's `harnessSettings` by `nemia apply`. Pure.
 */
export const FACTORY_SETTINGS_HARNESS = 'claude';
export const FACTORY_SETTABLE = ['attribution', 'includeGitInstructions', 'language'] as const;
