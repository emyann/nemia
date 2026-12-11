/**
 * The machine needs a workflow's page declares in its frontmatter (`needs:`), read as the Need Schema reads them: for the store, which
 * reads a folder's page (`workflowNeedsRead`), and for a template's lint, which reads the page of each workflow it holds. Pure.
 */
import { Schema } from 'effect';
import { Need } from 'objects';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { FRONTMATTER } from '../step/step.ts';

/** The needs a page's frontmatter declares, as a Schema reads them. */
const NeedsDeclared = Schema.Struct({ needs: Schema.optionalKey(Schema.Array(Need)) });

/**
 * The machine needs a page's `text` declares in its frontmatter (`needs:`), none where it has no frontmatter or names none; and why they
 * do not read (`why`, the decoder's words), none then. Pure.
 * @param text The page's text, frontmatter and all.
 */
export function needsDeclaredIn(text: string) {
  const block = FRONTMATTER.exec(text.replace(/^\u{FEFF}/u, '').replace(/\r\n/g, '\n'))?.[1];
  if (block === undefined) return { needs: [] };
  try {
    return { needs: Schema.decodeUnknownSync(NeedsDeclared)(frontmatterValues(block) ?? {}).needs ?? [] };
  } catch (err) {
    return { needs: [], why: err instanceof Error ? err.message : String(err) };
  }
}
