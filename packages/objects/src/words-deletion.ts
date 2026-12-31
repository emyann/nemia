/** The closed words of a delete: what becomes of the files produced, how far a factory's delete is, and why a transcript stays. */

/** What a delete does with the files the steps produced: they stay, listed as files whose run is gone (`keep`), or go (`delete`). */
export const PRODUCT_FATES = ['keep', 'delete'] as const;

/** Whether the run that left a file is still there: `present`, or `removed`, which left the file behind as it was deleted. */
export const PRODUCT_OWNERS = ['present', 'removed'] as const;

/** One of `PRODUCT_OWNERS`. */
export type ProductOwner = (typeof PRODUCT_OWNERS)[number];

/** How far the delete of a factory is: under way (`removing`), or over, nothing of the factory left (`removed`). */
export const FACTORY_DELETION_STATES = ['removing', 'removed'] as const;

/** One of `FACTORY_DELETION_STATES`. */
export type FactoryDeletionState = (typeof FACTORY_DELETION_STATES)[number];

/**
 * Why a run's delete left a transcript: it is in the person's own harness folder, which Nemia never touches (`UsersOwn`), or in none
 * Nemia knows (`Outside`); a task still kept names its session (`Named`); or whether one does could not be told (`Unsure`).
 */
export const TRANSCRIPT_LEFT = ['UsersOwn', 'Outside', 'Named', 'Unsure'] as const;

/** One of `TRANSCRIPT_LEFT`. */
export type TranscriptLeft = (typeof TRANSCRIPT_LEFT)[number];
