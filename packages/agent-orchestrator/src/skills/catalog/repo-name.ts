/**
 * The repository's last segment: the URL's last part after a `/` or a `:`, a trailing `/` and `.git` taken off. What a catalog is
 * kept under where no name is asked and its marketplace gives none: the verifier does not read it (a string's `lastIndexOf` is not
 * modeled), so `contracts/skill-catalog.contract.ts` declares it pure, and the boundary test of the catalog verbs holds what it answers.
 * @param url The repository's URL.
 */
export const repoNameOf = (url: string) => {
  const trimmed = url.endsWith('/') ? url.slice(0, -1) : url;
  const bare = trimmed.endsWith('.git') ? trimmed.slice(0, -4) : trimmed;
  return bare.slice(Math.max(bare.lastIndexOf('/'), bare.lastIndexOf(':')) + 1);
};
