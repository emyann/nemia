/**
 * The calls outside `src/store-files/` that still hand `fs` a path the store keeps, by file, and what each file does there, which is what
 * moves into the layer (`store-paths.test.ts`). The counts only shrink, and no file joins: what a change needs of a kept path is a function
 * of the layer's `paths.store.ts`.
 */
export const STORE_PATHS_BASELINE: Readonly<Record<string, { readonly sites: number; readonly why: string }>> = {};
