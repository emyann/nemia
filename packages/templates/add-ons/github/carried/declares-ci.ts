/**
 * Whether a tree declares any CI on GitHub, for `pull-request.ts`, beside it as the run freezes the carried folder whole, and for the
 * program `github`, which is built from this file. Pure.
 */

/** A file that declares a GitHub Actions workflow: a `.yml` or `.yaml` directly under `.github/workflows`. */
const WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/;

/**
 * Whether a tree whose files are `paths`, each from the repository's root, declares any CI on GitHub: a workflow file under
 * `.github/workflows`. A tree that declares none will have no context reported on it, so nothing waits on one.
 * @param paths The tree's files, each by its path from the repository's root.
 */
export const declaresCi = (paths: readonly string[]) => paths.some((p) => WORKFLOW_FILE.test(p));
