/**
 * What a backticked span of a docs page is, as a path of the repository (`repoPathOf`, apps/docs, src/repo-paths.ts): left as text, a
 * link to it on main, or a path that names nothing, which fails the page's build.
 *
 * The facts are read by the caller, never here: whether the span is written as a path is a pattern's, and what stands there is the
 * checkout's. A path is the repository's by its first folder alone: `CLAUDE.md`, `.mcp.json` or `.claude/skills/` on a page are as often a
 * reader's own repository's, so none of them is judged here, and a page that means Nemia's writes the link itself.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What stands at a path in the checkout. */
export type Stands = 'file' | 'folder' | 'nothing';

/** A span of a page as it is judged. */
export type CitedSpan = {
  /** The span's text as the page writes it, a `:line` after it left out. */
  readonly path: string;
  /** Whether it is written as a path: names between slashes, with no space and no `<placeholder>`. */
  readonly shaped: boolean;
  /** What the checkout holds at the path, read from the repository's root. */
  readonly stands: Stands;
};

/**
 * What a span is: text to leave as it is, a path that names nothing, or a link. `view` is GitHub's own word for the page the link opens,
 * the second part of its address: `blob` shows a file, `tree` lists a folder. The address itself is the caller's to write.
 */
export type RepoPath = { readonly is: 'text' } | { readonly is: 'missing' } | { readonly is: 'link'; readonly view: 'blob' | 'tree' };

/** Whether a span is written as a path from one of the repository's own four folders. */
const ours = ({ path, shaped }: CitedSpan) =>
  shaped && (path.startsWith('apps/') || path.startsWith('packages/') || path.startsWith('docs/') || path.startsWith('tools/'));

const repoPathOfSpec = spec<(cited: CitedSpan) => RepoPath>({
  ensures: {
    onlyOursIsJudged: {
      description: "A span is left as text exactly when it is no path from one of the repository's four folders",
      condition: ({ input: [cited], output }) => (output.is === 'text') === !ours(cited),
    },
    whatIsNotThereIsMissing: {
      description: 'A path of the repository is missing exactly when the checkout holds nothing there',
      condition: ({ input: [cited], output }) => (output.is === 'missing') === (ours(cited) && cited.stands === 'nothing'),
    },
    aLinkOpensWhatStands: {
      description: 'A link to a file shows the file, and a link to a folder lists it',
      condition: ({ input: [cited], output }) => output.is !== 'link' || output.view === (cited.stands === 'file' ? 'blob' : 'tree'),
    },
  },
});

/** `repoPathOf`'s type, which src/repo-paths.ts takes. */
export type RepoPathOf = Implementation<typeof repoPathOfSpec>;
