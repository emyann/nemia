# apps/web — the board

The board owns what a person sees and clicks. It reaches the api over HTTP alone: it imports no package of ours but `objects`
and `ui`, names no store path, and builds no command of its own — a command or a store folder it shows is text the api answered, or what `objects` derives from an act the api answered
(`actLine`, `actRequest`).

The board is Vite, React, TanStack Router and Query, React Flow, Recharts 3 (pinned exactly, with the `react-is` of React 19, which the root's `overrides` pins for it), and shadcn's components on React Aria (`aria-nova`). Its node tests
(`test/*.test.ts`) load `src/` as Node does; its e2e (`test/e2e/`) drives the built app in Chromium.

Two component families draw from one palette. shadcn's is down to its alert (`src/components/ui/alert.tsx`), which waits on the kit's
inline alert; it is retired, and no file gains an import of it, nor a control drawn by hand (`test/stories.test.ts`), and `test/destinations.ts` says where each
of its parts moves. The design system kit (Material Design 3 on React Aria) is the board's one system, which it moves to a component at a time. It is
`packages/ui`'s, imported as `ui/ds`, with the look's `DESIGN.md`, the theme generated from it and the four meanings beside it, which
`src/styles.css` imports as `ui/styles.css`: read `packages/ui/CLAUDE.md` before you change one of them; and
no file of the board names a colour of shadcn's (`test/shadcn-names.test.ts`).

The traps of the board's tools — what Chromium, Playwright, React Flow, React Aria, the React Compiler, the e2e runner and the kit's
class merge do, which no test refuses — are *The board's traps*, at the end of this file, read by whoever changes the board before
they write. How a session reaches shadcn and the kit's skills is *shadcn and the kit's skills*, and the look's parts are *The look's parts*.

## shadcn and the kit's skills

How a session reaches the board's components and the design system kit's skills. The paths of this section are from the workspace's
root.

1. **Move your shell into `apps/web` first**: `cd apps/web` from the workspace's root, where a session moves before its first
   command. The board's components are shadcn's on React Aria, and shadcn's skill reads the project as it loads, by a command that answers only where
   `components.json` is: from the root it refuses with `monorepo_root`, and the skill is not loaded.
2. **Then load `shadcn` with the Skill tool**, before you read or write a component, and go back to the root (`cd ../..`) once it has
   answered: the checks run from there.
3. **Where your fence refuses `cd apps/web` and that skill** (a step that designs or reviews), move nowhere: read
   `.claude/skills/shadcn/SKILL.md` with Read, and, for the facts its command would have printed, `apps/web/components.json` and the
   files of `apps/web/src/components/ui`.
4. **Its CLI runs from `apps/web`**, or from the root with `-c apps/web`. Its rules know radix and base, not React Aria: on the board
   the reference is what `npx shadcn view <component> -c apps/web` prints, never what you remember: the board's pinned CLI's read
   of the registry's item for its style, which writes nothing, and the one form of the CLI a step that designs or reviews may run.
5. **The kit's four skills are `packages/ui`'s** (`packages/ui/.claude/skills`), and the project they speak of is that folder: which one says
   what, and the paths and commands each names, are `packages/ui/CLAUDE.md`, *The kit*. A fenced step runs none of the commands
   `ds-identity`, `ds-build` and `ds-update` name: it reads what they say and the files they point at.
6. **For a part the kit ships, the reference is `ds-build` and the part's own file** under `packages/ui/src/ds/components`,
   its doc comment first. `shadcn` stays the reference for the board's shadcn components (`apps/web/src/components/ui/*.tsx`) and for
   the CLI that installs either family.

## The design system kit

- The kit, its skills, the theme and how each is changed are `packages/ui`'s (`packages/ui/CLAUDE.md`). The board writes no look of the
  kit's here: a part is imported by `ui/ds` or `ui/ds/components/<Part>`, never by a path into the package.
- The board imports no `bridge-shadcn.css`: it names shadcn's roles itself. CI's build job refuses a `src/routeTree.gen.ts` whose
  committed bytes are not what `npm run build` writes.
- A face the `packages/ui/DESIGN.md` names is loaded by
  `src/styles.css` from its npm package, under the exact family the package registers (`Michroma`, `Barlow`, `Chakra Petch`, `JetBrains Mono`),
  and given to the theme's hook (`--font-michroma`); the label face (`Archivo Variable`, `--font-label`) is the board's own.
  The symbols none of the five has are drawn from two faces served with them, declared under each family by
  `src/components/look/symbols.css`: Noto Sans Math for `← → ↓ ↗ ≥ ✓ ⧉`, and the symbols subset of Noto Sans Symbols 2 for `✕ ✗`, which
  Noto Sans Math lacks. Each rule's `unicode-range` is its face's characters alone, one rule per face `styles.css` loads, its
  descriptors exact: a character the board adds that its faces lack joins every rule of the symbol face that has it, so no reader's
  system font draws it.
- The kit's corners (`rounded-shape-*`) follow `packages/ui/DESIGN.md`; the board writes no radius but `rounded-sticker`, `rounded-face` and `rounded-full` on what is round by what it draws, each kept in `test/corners.test.ts`, which refuses any other.
- Classes merge through `cn` of `src/lib/utils.ts`, which is the kit's own.
- A scroll bar is drawn by `src/styles.css` from `data-scroll-bar`, which `markScrolls` (`packages/ui/src/parts/useScrollMark.ts`) writes on what scrolls.
- `GrowTrigger` and `GrowSurface`, a button or a FAB that grows into a surface where it stands, come from the kit's door. The board's
  FAB and grown plate are recipes of the look's (`look/grow.recipe.ts`), cut by `corner-shape: bevel` and not by the look's clip, since the
  kit grows the surface from its button's computed corners, ground and shadow; no other file may write a `corner-shape`
  (`test/look.test.ts`). A grown surface takes no pointer for its first 500 ms and stays 200 ms as it folds: a story opens it by `grown`
  (`packages/ui/stories/play.ts`).
- An add-on's picture is drawn by `AddOnMark` (`components/library/AddOnMark.tsx`) alone, from the api (`iconOf`, `lib/api/addOns.ts`): one 44 px
  box, the picture in its own colours, or the step glyph where there is none or it does not load.
- The shadcn skill's CLI runs from `apps/web` (where `components.json` is), and `@/` is declared once, in `tsconfig.json`'s `paths`;
  Vite reads it from there (`resolve.tsconfigPaths` in `vite.config.ts`).

## The ladder

Where a part lives, and whether it owes a story. Four rungs, each drawing with those below it (`rungOf`, `.storybook/ladder.ts`, proved
by `contracts/story-ladder.contract.ts`):

- **The kit**, `packages/ui/src/ds`: the design system's own primitives. A generic part it lacks is asked for upstream.
- **The package's parts**, `packages/ui/src/parts` and what they read, `src/facts`: Nemia's own parts that reach more than one
  surface. A part goes there when a surface beside the board draws it too: what draws a closeout's view, and what that is drawn with. It
  is taken by `ui/parts` and `ui/facts/<name>`, and its story stands beside it (`packages/ui/CLAUDE.md`, *The parts*).
- **The look**, `src/components/look`: Nemia's own parts, drawn from their props alone, which ask the api and the router nothing and name no
  workflow, step or agent. A feature's part that is so drawn and that three or more files, from two or more features, import belongs
  here: judged export by export, its stories and tests not counted. A part that only draws a link to a route asks the router nothing.
- **A feature**, every other folder of `src/components`: what may read the api. A shared part that reads it stays in its feature.

shadcn's `components/ui/*` and `components/ai-elements` are vendored, and no rung to build on.

- **Storybook's sidebar shows the building blocks alone**, the look's stories and the kit's own Storybook. Every other story is taken off it
  by its folder (`shelved`, which `.storybook/main.ts` wraps Storybook's indexers with, gives it `!dev` as its last tag), so no story file
  says whether it is shown. It still runs, with its play, axe and its approved picture, and opens by its address
  (`iframe.html?id=<story id>`). `test/e2e/shelf.test.ts` holds it on the static build.
- **A part of the look always owes a story. A feature owes one unless it only composes parts and holds no state** (`owesAStory`), read from
  its source (`composesOnly`, `test/composes.ts`): it calls no hook but `useId`, `useMemo`, `useCallback`, `useNavigate` and `useRouter`, and
  never chooses what to draw (an `if`, or JSX on a side of `? :`, `&&`, `||` or `??` or in a `switch`); a chosen word or class is no such
  choice. A story beside a feature that owes none is refused (`composed`).
- **A story is a state, a size or a variant, never a data example**: the same drawing over other data is a row of a test. A file of more
  than ten stories is refused (`crowded`, every story of it an entry); a data example in a smaller file is review's to see.
- **No story is named by our team's workflows, steps or agents** (`teamNamed`, the names read from `packages/templates/sdlc`), with no
  baseline: name it by the state it shows, and draw it on a made-up workflow, as `GraphMark`'s are.

`test/stories.test.ts` holds the last three, `composed` and `crowded` each against its baseline, which only shrinks. `composed` owes
nothing. `crowded` owes eight files, each story of them a state, a size or a variant of its own:

- `look/GraphMark`: three sizes, a run or a workflow, what starts it and its hand-offs.
- `look/CutFrame`: a hue, a cut, a ground or a table form each, many opened by a browser test.
- `look/Chart`: five charts, each but the sparkline wide and narrow, with its edge cases (empty, long names, many rows, past its range).
- `gate/ProposalCard`: eight phases, two widths, the read and two presses.
- `inbox/InboxCard`: eight states, its sizes, and the list at three widths.
- `library/AddLibrarySkill`: three ways to add a skill, each with its answers.
- `look/FileView`: a kind of file each, read and as source.
- `settings/ServerRelease`: the stages of an upgrade.

## The look's parts

The look's own parts, for a cut, a plate, a tile or a rail, are in `apps/web/src/components/look`, taken through its door (`@/components/look`), never from a part's own file; those a closeout's view is drawn with too are the package's, taken through `ui/parts` (its `index.ts` lists them). `CutFrame` for a card
or a table in a cut frame (a table wears `FRAMED_TABLE` and its rows `FRAMED_ROW`, in a `SideScroll` given the frame's `cut`), `SideScroll` (`ui/parts`) for whatever may be wider than its room, an arrow to each side above it while it is (`counted`, with
each whole item marked `data-side-item`, for a row of cards; `head`, what stands at the start of the arrows' line and never moves as they come or go), and `SideArrows` (`ui/parts`) for that row alone, after a box that scrolls itself
(`GraphMark` draws it with `arrows`, for a graph that stands on its own, never in a row or a card), `StripTabList` for a page's
tabs that size to their labels, in place of the kit's `TabList` with `isScrollable` (an arrow at each end of the tabs' own line where they do not fit, the open tab always in view;
`SectionTabs`, below, wraps and takes none), on `SideEnds` (`ui/parts`), that one line for a box that scrolls itself and must grow no taller: no box of the board scrolls sideways by a bar alone but code (one line or a block) and what scrolls both ways, `TableAtCut` in place of
`SideScroll` for the box of a table that ends its frame (nothing under it, the runs in flight, the tokens), which keeps its scroll bar past the
cut and paints the hover, pressed and focus states of the interactive row at its foot in the kit's colours on a layer in the cut's
shape, where the kit's ground would fill the cut corner square, `CutTag` for a tag
with a cut corner, which takes off the border, ring and outline of what it holds and draws its own edge with `edge` (an outlined tag,
a hairline) and its own focus ring in its cut, `CutBubble` for the agent's words in a cut bubble, `CutCover` for the press over a cut
frame that is one button whole, `CutIconPress` for the kit's tonal
icon button in a cut (a composer's send), `CutButton` for the filled cut button that is a link to a route and `CutPress` for the one that is pressed,
`CutCue` for a cue in a small cut frame beside a face or in a header, the kit's `Tag` for a tag in a meaning's colour (`color="alive"`, a hue of `ui/facts/meaning`, which the look adds to its recipe with the variant `ink`, `look/tag.recipe.ts`), `FromBadge` for where a thing is from, in a word, `LinkedTag` for a tag that links to the definition or the factory it names and `PlainTag` for the same as text, `StateChip` for the small mono box of a state, its colours the caller's, `FormField`, `SelectField` and `SuggestField` for a form's text field (a line, or a growing box with `area`; `lead` ahead of its value, `end` a small button inside it), a select and a field that suggests, each the kit's, with `hideLabel` or `pending` where the kit has none, and `AmountField` of `ui/parts` for a number (`strayFields`, `test/stories.ts`, refuses the kit's own fields elsewhere, and React Aria's in the look), `CutSearch` for the search bar (chips, suggestions, `/` to focus it), `SectionHead` for a section's head with its count tag, `SectionTabs` for a page's sections as tabs in one place, each tab the section's count chip, with room right after the tabs (`beside`) and at the row's right (`end`), `MotionRoot`, `MovingGroup`, `Moving`, `useEmptied`, `PageFade` and `SlideAlong` for what comes and goes (`MovingGroup`, `Moving` and `useEmptied` from `ui/parts`, `packages/ui/src/parts/Moving.tsx`, the others `look/MotionRoot.tsx`, the two files of the components that import Motion: a card or row that comes or goes, a list's empty form drawn once the last has gone, a page's content rising in, or sliding along the frame's tabs, under a still frame, a view sliding in along the strip whose choice opened it; the rule is `packages/ui/DESIGN.md`, *Motion*), `travelFrom` and `Travelled` for a card that becomes the head of the run it started (`data-travels` names the card, `look/Travelled.tsx`), `useArrivals` for whether a key has newly come to a list that waits on the person, which the caller writes as `data-arrives` on what wears `data-wait-edge` or `data-wait-ring` (`look/arriving.css`), `FloatingAction` for a page's one main action, a FAB that floats over its column, drawn from anywhere in the page into the floating layer the root route puts at the column's foot (`FloatingColumn`; `packages/ui/DESIGN.md`, *The floating layer*), or the kit's `FabMenu` in its place where the page has two actions (the Roles page's `AddAccess`), `CutField` for a box that holds what is typed and is no field of a form (the composer, the search bar, the stats' agents), whose edge lights round its cut when the focus is in it and which keeps what it holds inside its diagonals; `Plate` for a section's heading and `PageName` for
a page's name; `Sticker` for a tile that carries a number and `StatTile` for one over its breakdown; `BreakdownRows` for a breakdown's rows and
`BreakdownButton` for a figure that opens its own, `BreakdownPreview` for one hung off a focusable trigger of your own; `GraphMark` for any small graph, a workflow's shape alone or a run of it painted by its marks, at `xs`, `s` and `m`: at `m` each lane says its route's word or the field it hands on, with the count of a list on a run, and a node that acts on a list says under its name what it made; at `s` and `xs` that count is a figure at the node's upper right; a join, two chevrons pointing back, says how many of its parts are done, under its name at `m` with the first part that needs the person linked and a bar for each part on the lane before it, and as `3/5` at `s` and `xs` (`JoinMark.tsx`, whose `JoinCount` and `PartNeeds` say the same anywhere else; what is said of a part is `lib/joinSays.ts`, proved by `contracts/join-says.contract.ts`); and a node whose list was empty is drawn off (what is said is `lib/laneSays.ts`, proved by `contracts/lane-says.contract.ts`, and `lib/sentWords.ts`) (a workflow's takes `starts`, a bolt or a clock at its left, `named`, each step's agent under its name at `m`, and `wrap`, a press that opens the step: `pressStep`; a run's takes `picked`, the step whose handoffs are drawn as arcs with a packet chip each, whose rule is `handoffsOf`, `lib/handoffs.ts`: three of its laws proved by `contracts/hand-offs.contract.ts`, four tested by `test/handoffs.test.ts` (`handoffsTestedSpec`), and `fit`, to draw at the largest of m, s and xs its box holds; `MarkOutline` is one node's outline alone, for a table or a legend); `MarkLegend` for the legend of those marks behind an (i);
`Run` for a run at any of its five sizes, from its mark in a sentence to its opened panel (`RunMeta`, `RunClock` and
`RunCost` for its parts a table draws alone, `RunMemory` for what its sessions hold of the machine, `QuietLabels` for a run's labels said quietly, `HoldLine` for a held run's hold under
its row's words, `AssigneeLine` for who has a run in hand, after the hold's, `RunMark` for another run named in a run's words);
`ConditionLine` for a condition a step waits on, wherever one is drawn (its name, its writer's state as a tag in the status's tone, its subject
as a link, the whole message on demand, and the command that writes it by hand where the api offers one; `still` in a tooltip, with nothing to press; `ConditionTag` and `ConditionSubject` for its tag and its link where the rest is laid out in columns); `Reading`
for what a page or a part draws while its first read is out, the kit's `SkeletonGroup` named by the line it replaces around the kit's
`Skeleton`s in the shape of what is coming, held back a moment so a fast read draws nothing (`reading.css`), and `ReadingLines` for its
lines of text; `Rereading` around content already shown while it is read again, which keeps its ink under a `ProgressLine`, the thin line in
ink that the root route also draws over the page while the next one is read (`packages/ui/DESIGN.md`, *Waits*, says which wait takes which part);
`Pending` for a wait still out drawn small, the one file that sets the glyph of every wait, in the ink of what holds it: a tag's glyph while
a fix or an upgrade is at work, or a button's while its press is out: the kit's `Button` and `IconButton` by `isLoading`, whose glyph and words `look/pending.recipe.ts`
gives, and `CutPress` and `CutIconPress` by `pending`: each refuses a second press by the pointer, the keyboard and its form, and keeps its look and the
focus (the kit's own way, and `packages/ui/src/parts/pressOut.ts` for `CutPress`), so a caller gives `isDisabled` for its other reasons alone. A press handed down by a trigger is refused too (a
`Menu`'s, a `FileTrigger`'s), so a menu whose action is out takes one of them as its `triggerButton`. The other controls make the same
promise with the same prop: `PendingSwitch` (the kit's `Switch`, a plate that says On or Off by `look/switch.recipe.ts`: its label inside for a short name, `labelPosition="start"` with a line for a settings row), `SelectField`, `SuggestField`, and `RadioTileGroup` with the `RadioTile` asked for;
promise with `pending`: `PendingSwitch` (the kit's `Switch`, a plate that says On or Off by `look/switch.recipe.ts`: its label inside for a short name, `labelPosition="start"` with a line for a settings row), `SelectField`, `SuggestField`, and `RadioTileGroup` with the `RadioTile` asked for;
`PendingLine` for the same glyph with its words in one
status line, `at="late"` for a read, held back, and `at="now"` for what a press asked; `Picture` for an image, whose place is held until it
loads or fails, said with a `label` and silent without; `SuggestField` and `CutSearch` take `reading` while what they suggest is for an
earlier text;
`ScanLines` for the ground of a page (`CutFrame`'s `lines` draws them on a plate); `Pager` and `TextLink`; `CopyPress` of `ui/parts`, the one control that copies, and
`CopyText` beside it for a text drawn with that control, an id, a command or a code; `HeldTooltip` in place of the kit's `Tooltip` inside a
`TooltipTrigger` whose trigger is no kit control, drawn only where its trigger stands, once it has stood still two frames (a scroll that
follows the focus would close it) and, with `repeats`, only while the text it says again is cut;
`ChoiceGroup` and `Choice` for a quick choice of one among a few peers, a filter, a view, a sort or a range (the kit's connected
`ButtonGroup`, its look a variant of the button's recipe in `choice.recipe.ts`, given to that group alone; a null `value` is a choice
not made yet, as an answer the person still owes);
`RadioTileGroup` and `RadioTile` for a choice of one with consequences, each a tile with its title and its line;
`CheckTileGroup` and `CheckTile` for several, their twin (a ranked `RadioTile` takes its `rank`: pips in place of its index, an edge as
firm as its level; either group `layout="row"`, side by side once each tile has its 14rem and stacked under it, or `"column"`, always
stacked; a question's option takes its `letter`, and a tile a `note` after its title);
`StillTile` for an option only read, framed where it was `chosen` (which of the two a choice takes, and the tile's look, are
`packages/ui/DESIGN.md`, *Choices*; the two that are pressed draw what `StillTile.tsx` draws);
`RollingCount` for any count that changes, which rolls once, and `CountBadge` for one on the kit's badge;
`FileView` for any file a page holds, the app's one file reader, handed one `content` in the form the file opens as (`fileFormOf`,
`packages/ui/src/facts/fileForms.ts`, proved by `packages/ui/contracts/file-form.contract.ts`: a picture is drawn from its preview over a link to its full size, a file whose bytes
read as text is read — markdown with Read and Source, any other text as its source, highlighted by its extension through
`packages/ui/src/facts/highlight.ts`, the one highlighter, which the transcript's code block shares — and anything else is said by its type and size with
a Download link; a file that could not be read says why, `unread`), under a header (its glyph, its name cut in its middle by `FileName`,
a kind word, its `about` parts and line count, the page's `actions`, and Read/Source for markdown only);
for markdown, in Read a Keys table of only the keys the file sets, each `FileKey` typed by `lib/fileKeys.ts` so a kind, chips, a file
link or text is drawn, a list past 12 folded behind its count, a key's meaning on hover, then the body the page hands it as `read`;
in Source the file as written by `fileLines` and `frontmatterLines`, `packages/ui/src/facts/fileLines.ts`, proved by
`packages/ui/contracts/frontmatter-lines.contract.ts`), which names no workflow or agent: a page builds its rows (`cardKeysOf`, `stepFileKeys`,
`agentFileKeys`, `skillFileKeys`, `pageFileKeys`);
`FilesFrame` for a list of files shown one at a time in one frame, over a strip of them all or, from the container's `@3xl`, beside it, from props alone (a picture whole, a pair
compared, a text by its first forty lines, a log by its last; its caller holds which file is shown, hands the one `read` of the text
shown and draws its `markdown`; its arrows and B work while the focus is in it, so a sheet that opens on it gives it `takesFocus`;
`action` stands at the end of its line, and a chip opens in the page or in a tab, `opens`), and its four parts where one is wanted
alone: `TickedFrame` for the frame, cut with three ticks, what fills it `absolute inset-0`;
`PairCompare` for a before and an after by Wipe, Side or Blink;
`PairMark` for the mark of a pair;
`FileStrip` for the strip, inside a `@container/files`, a row with an arrow to each side under it, or a column from `@3xl`, whose plates load their pictures only once near and whose number tag carries a
check or a cross where the file is `answered`, so no picture is covered (what they decide is `packages/ui/src/facts/filesFrame.ts`, proved by
`packages/ui/contracts/files-frame.contract.ts`);
`FileName` for a file's name too long for its place, cut in its middle with its extension and the six characters before it whole and the
full name on hover (`nameCut`, `packages/ui/contracts/file-form.contract.ts`), and `FileLabel` for the same on a chip with its size, which a reader
that cannot see it hears once and whole;
`FileTree` for a folder's files as a dense tree on the kit's `Tree`, handed its rows whole (`FileTreeRow`: id, name, glyph, one word,
depth, and `opens: false` on a folder, whose press folds it and which the picker leaves out; its `foot` stands under the tree and the
picker), every level open and the open file selected, which folds into a File picker (the kit's `Select`) where the container around it,
a page's column or a sheet's body, is below its `@3xl` (the workflow page's Files tab draws it, `workflowFilesTree`,
`lib/workflowFiles.ts`, so does a card's, `inbox/CardFilesTab.tsx`, and so does the viewer's sheet, `runFileRows`, `lib/runFiles.ts`);
`MarkdownEditor` for a markdown file with frontmatter edited, on CodeMirror 6 themed to the kit's roles (the problems of a check on
their lines, the frontmatter on its own ground, a changed line barred, a pattern boxed, Write and Read): its door export is a `lazy`
wrapper (`look/MarkdownEditor.tsx`), and `look/MarkdownEditorView.tsx` is the one file the app ships that imports `@codemirror/*` (a
story may, to drive the editor), reached only by `import()`, so Home's first load and the step page name no editor chunk
(`test/e2e/pages/008-home-files.ts`, `477-step-edit.ts`);
it names no workflow, and the check is its caller's;
`Sparkline` and `CompareBars` for a series (a number card's two weeks, the window before in grey; bars now against the window before, a
dashed tick for it), `SplitBar` for one bar split by its parts, `RuleBar` for a figure on a 6 px track with a tick, and `RangeBar` for a
median to the slowest tenth on a fixed axis: the charts of the Stats boards (an amount against its cap is `LimitBar`'s, never
`RuleBar`'s), in two inks and no hue (`packages/ui/DESIGN.md`, *A chart's two inks*), drawing nothing that moves, from the figures and words their
caller hands them (`look/Chart.tsx`, the one file of `src` that imports Recharts, whose series each set `isAnimationActive={false}`;
`SplitBar`, `RuleBar` and `RangeBar` are plain CSS, the first by flex and the other two at percent widths, so a table's row carries no
chart; `RuleBar` and `RangeBar` place a figure by `shareOf` and `spanOf`, in whole thousandths of the axis, and `Sparkline` a day by
`sparkPoint`, all of `lib/chart.ts`, proved by `contracts/chart-scale.contract.ts` for whole figures alone, in a unit of the caller's
own, cents or milliseconds);
`SpaceMap` for what something holds as blocks sized by what they weigh, solid, hatched or a yellow outline by what becomes of each (`kept`,
`leaves`, `yours`), which is a list of bars in a box under its `@xl` and folds that list under the map from there; handed two `sides` it draws both on one
scale (`spaceSides`, `lib/spaceMap.ts`, proved by `contracts/space-sides.contract.ts`), and a side with no map draws what it is given
`instead`; and `SpaceLegend` for the three looks' words, with one for a dashed box where there is one (`packages/ui/DESIGN.md`, *A map of space*; `spaceMap`, `lib/spaceMap.ts`, its edges proved by `contracts/space-map.contract.ts` and
the whole map held by `test/space-map.test.ts`);
`RankTag` for a value of a scale of two to four levels, a cut tag on the ladder of four rungs, `Level` for one of a longer or varying
scale, flat pips before its word (`rungOf` and `levelOf`, `packages/ui/src/facts/rank.ts`, which holds the fixed scales and their direction, proved by
`packages/ui/contracts/rank.contract.ts`; `packages/ui/DESIGN.md`, *A rank*; an effort or a permission mode is drawn by `agent/RankWord.tsx`, which reads its
scale from the key form and the models and draws `Level`, so no page works one out, and a story that draws it holds `scales` or `Scaled`
of `.storybook/scales.tsx`), and `LimitBar` for an amount against its limit, a step's spend and memory, its tick at four fifths and room
past it (a step's budget at a gate, with its median and p90, is `BudgetBar`'s, `packages/ui/src/parts/BudgetBar.tsx`; both draw the one track and fill, `LimitMeter` of `ui/parts`) (`limitFillOf`, `lib/limitBar.ts`, proved by `contracts/limit-bar.contract.ts` for whole figures: dollars go in as millionths,
`millionthsOf`);
`Glyph` for one of the navigation's glyphs by its `GlyphName` (with `folder`, `schema`, braces for a schema file, `picture`, `doc` and
`code` for a file's row, `template` and `program` for those two kinds, `packet`, a page with a folded corner, for a handoff's chip, and
`trigger` and `schedule`, the one bolt and the one clock for what starts a workflow: the Automation tab, the graph, its legend, a
workflow's card and its page), `FactoryMark` for a factory's mark, 24 pixels in the sidebar, 36 in a row of Home, 56 on the identity
sheet (its letters from `markLetters`, `lib/factoryMark.ts`, proved by `contracts/factory-mark.contract.ts`) and `AtWorkSign` for the
square that says a session or a check's command is at work;
`Trace` for
what an agent did, a line a step (`TraceLine`, with `TraceIcon`, `TraceTitle` and `TraceDescription`; `TraceCollapsible`, its
`TraceCollapsibleTrigger` and `TraceCollapsibleContent`, for a step that opens), and `Marker` for a quiet line across a conversation, and `DiffLines` for a diff (green for what was added, rose for what was removed, the words that
changed inside a line on a stronger band, the mark in a column of its own, both line numbers, lines that wrap; its rows are `DiffRow`s, from
`packages/ui/src/facts/diffRows.ts` for a file's unified diff and `fieldChanges` of `objects` for a proposal's fields), with `DiffItem` for one item of a list beside the list it replaces, `DiffCount` for its `+n −n` and
`DiffBar` for its bar and `DiffSquares` for its five squares (`squaresOf`, `packages/ui/src/facts/diffSquares.ts`, proved by `packages/ui/contracts/diff-squares.contract.ts`); `FenceCount` for a fence's rules counted, a check and the allowed in green, a ban and the denied in rose, and `FigureMove` for a measure's move, its arrow and words green or rose by the way that is good for the figure (`good`), ink when neither (`packages/ui/DESIGN.md`, *For and against*); `ObjectChip` for one object a proposal touches (its kind's glyph, name, counts and squares, NEW or REMOVED, WIDENS yellow while the proposal waits and grey after, NARROWS), `WidensMark` for that WIDENS mark on its own (the chip, the proposal's page and its chat draw this one), `OutcomeTag` for a proposal's phase as a cut tag (applied ✓ in sage, declined ✕ in a hairline outline, failed ! in the failure hue), `CutTag`'s `edge` for a tag with no ground, its line along its whole cut: `"solid"` and `"dashed"` for a rank's two lowest rungs (`RankTag`), the tag's `ink` variant for ink with no ground, and the `step` glyph;
`ReadTrouble` for the line that says why a read failed, `Unread` for a side panel's body while its run is read or could not be,
`RunGone` in place of a run the store no longer has, `FailureBox` (`ui/parts`) for every failure said in a box, its `title`, the words `said` verbatim and what stands under them
(`tight` inside a panel), the one file that writes its edge over its ground (`test/look.test.ts`), and `Refusal`, drawn by it, for the api's refusal of an ask, in its words (one with ways out is
`RefusalBox`'s, below);
`SentAsk` for an ask sent and not picked up yet, on its step's own surface, and `SentWord` for its one word in a row or a card;
`RouteLink` for a link to a route in the ink of the text around it, its underline the caller's (`TextLink` brings its own), and `ToChip`
for a way to one view of a step, a link or a press by the `ChipWay` it is handed (`linksOf` makes the links);
`Instant` for a moment, `Actor` for who made a write, `Decision` for whose decision an answer was, beside who gave it (its own, on another's word, or not said),
with `WhoseDecision` (`look/WhoseDecision.tsx`, held by `useWhose`) the link beside each answer's press that says so, a fix's included, and `AgentFace` for an agent's face, drawn from the name it is given;
`StatusChip` for a step's state in a word, `TrustTag` for a catalog's trust label, `BuiltinTag` for a definition Nemia comes with, and
`FactoryTags` for the factories a row names, `FactoryTag` for one;
`FrameGrid` for the one grid every page's column lays out on, `Pane` for a part of a tab under a small heading, with `Note` for its quiet
line, `Facts` for labels and their values, a row each, and `Fold` for a line that opens to what it holds, drawn only while open;
`CutDialog` for every dialog of the board (`packages/ui/DESIGN.md`, *The dialog*; no other file imports the kit's `Dialog`, `Modal` or
`ModalDialog`, `test/look.test.ts`): its `kind` is `final`, `yours` or `plain`, a form's always `yours`; a question gives its
`action`, and what sends itself from inside, an answer or a gate, draws its presses with `InDeck`, which puts them in the deck by a
portal, and in place anywhere else; each names its form by `form`, since it stands outside it,
and an answer no field shows for good is told to the dialog by `useGiven`, so that a press outside does not lose it;
`Form` for a form of labelled fields, on React Aria's: its fields, what the last send was refused for, then its one action, in that order
(`packages/ui/DESIGN.md`, *How a form is laid out*); with no `action` it draws no press and sends nothing, for fields that write as they are typed. Its action's `onCancel` draws Cancel, for a
form in what closes. Where the buttons stand is the surface's: at the left in a page, the press first; in a `CutDialog`, its deck; at the right in any
other React Aria dialog (the kit's popover, modal side sheet and grown surface) and in `FormsFloat`, which `BarPanel` draws around a
bar's body, Cancel first and the press last. A story that draws such a form alone takes the decorator `floating` (`.storybook/floating.tsx`). A sheet that
files an upgrade's plan is no `Form`, since its refusal is a `RefusalBox`: its foot is `SheetOffer` (`factory/template/UpgradePreview.tsx`), in the same order. Its action's
`quiet` outlines the press, for a page whose filled press is another's. A form drawn by hand is refused unless
`OWN_FORMS` (`apps/web/test/destinations.ts`) lists its file with why: a composer, one line, a gate's answer. In it
`FormFields` for a grid of up to three columns by the form's own room, `FormSection` for a part under its legend, and `FormField` for a text
field, a line or a growing `area`, with its hint. React Aria hands a form's props to any form under it, through a dialog too, so a
dialog with a form of its own is opened from outside a `Form`, and its `refusal` never holds a `RefusalBox` (below);
`AmountField` for an amount typed (dollars, a count, a number), `ListFilter` for the filter over a whole list, with `NothingMatches` for
what it says when it keeps none, and `OpenWide` for the press that opens a file in the
viewer. Each is shown in its stories beside it
(`<Part>.stories.tsx`): `npm run storybook`, from `apps/web`, serves them to a person on port 6007, and a step looks at them
through `storybook dev` on a port of its own (*Build and e2e*). A new part of the look gets its stories in the same change, and its name
here.

**A write the api refused is drawn by `RefusalBox`** (`src/components/remedy`), from what `refusalOf` (`src/lib/refusal.ts`) reads of the
error: its words, and its ways out by `LazyBlocked`, never `Blocked` itself. The page that holds the refused call hands `refusalOf` how to
make it again (`Remake`): which of the command's arguments it can change (`keys`) and which it gives by itself (`holds`), and,
where the command has words for them, what the call gave (`given`), so the line drawn above the press is the whole call. Its `make` is
handed every argument the way out changes, a value the fix says as well as one the person gave, so the page's own mutation or query draws
the answer; one that names any other argument is typed, never sent short. A page that keeps the refusal drawn until that answer comes says
its call is `out`: the press made waits, and the others with it. A press of no command reads nothing again. The box goes
beside its form and never in it: a way out is a form of its own, and a press in it would submit both.

## Build and e2e

- `public/` holds the install files (manifest, favicon, icons), which the build copies into `dist/` unchanged. The PNGs are drawn from
  `icons/icon.svg` by `npm run icons` and never edited by hand. `public/favicon.svg` is the same mark, cropped and simplified by hand: redraw it with `icons/icon.svg`, which
  `npm run icons` does not do. `test/manifest.test.ts` holds them. There is no service worker, on purpose:
  the board shows a live store, and a cached shell would show it stale.
- `npm run build` regenerates `src/routeTree.gen.ts`: a new route file fails `typecheck` until a build has run once.
- `npm run e2e -- --pages <the pages the change touches>` runs its assertions in the dark theme, `--photos` too when pictures are due,
  which pictures them in dark alone, and `--light` beside it when a light picture is asked for on purpose (`themesOf`, `e2e/pages.ts`);
  `ci` shards every page on the round's commit. It runs none of the look's browser tests: add `--look` (`npm run e2e -- --look
  --pages <…>`, or `--look` alone) when the change touches a part of the look, a story, `test/e2e/stories/` or a runner file beside the
  pages (`visit.ts`, `checks.ts`, `contrast.ts`). A run ends by naming its slowest pages and each worker's time, and refuses none of
  it; a whole run's own time past `E2E_BOUND_MS` is said, never refused: it is the machine's, by the workers it gave (`pastTool`,
  `e2e/timing.ts`).
- `npm run e2e -- --shard <i> --of <n>` visits shard `i` of `n`, dealt from the pages that exist round-robin in their order (`shardOf`,
  `e2e/pages.ts`): a run of some pages like `--pages`, so no whole run. CI runs the e2e in four shards (`.github/workflows/ci.yml`),
  each saying its slowest pages in its own log; a shard runs no look test,
  and CI's `e2e-look` job runs them once (`--look`, refused beside `--shard`), its `e2e-stories` job every story beside it.
- `npm run e2e -- --photos --contrast` visits light, then dark, and writes each picture's text pairs beside it (`e2e/contrast.ts`); `node test/e2e/contrast-report.ts
  <dir>` makes `contrast.md` and `look.html` there and exits 1 on a pair under 4.5:1. A measure, never a check of every run.
- `npm run e2e` hands its pages to workers one at a time (`queueOf`, `e2e/workers.ts`), each a process with its own seeded store, api,
  `vite preview` and Chromium (`e2e/worker.ts`); `--workers <n>` sets how many, else the machine does (`workersFor`), and either way free memory caps it: `--workers` can lower the
  count, never raise it past what free memory holds, and a run given fewer than it asked says so before it starts them.
- A run of the e2e builds the app once, and not at all where `dist/` is already the build of the sources as they stand (`takes`,
  `e2e/built.ts`: the board's files but its tests, `objects`' and `ui`'s, the lockfile and `tsconfig.base.json`, by content); `rm -rf dist`
  makes it build. CI's shards build none: they pass `--built`, and take the board the `build` job made and stamped, a run told so
  refusing a `dist/` that is not of its sources. A worker stops at its first failing page, and its seat starts another on a fresh store for the pages left
  (`startsAgain`, `e2e/workers.ts`), so one run names every failing page of its batch, five at most, and their names together at its end:
  read them all before running again. The round's `ci` shards visit every page in five minutes and name the ones a change broke,
  where walking them all on one machine takes an hour.
- Once per machine, install each Playwright's browser through the checkout's own `node_modules`, never from an `npx` download (an install
  deletes the builds of every Playwright it does not see): `npx playwright install chromium` for the e2e, and
  `node node_modules/@playwright/mcp/cli.js install-browser chromium` for the steps' `browser_*` tools.
- `npm test` runs `test/*.test.ts`, never `test/e2e/*.test.ts` (those launch Chromium): `npm run e2e -- --look`, and a whole `npm run
  e2e`, build Storybook static once, then run them, two files at a time (`LOOK_TESTS`, `e2e/look.ts`), and a whole run then every
  story (`npm run stories`, `Plan.stories`, `e2e/pages.ts`), `--look` none; `--pages` and `--shard` run none. A web test that needs
  no browser sits in `test/`.
- The stories are where a step builds and judges a visual change: write or extend the story first, then the part; which part owes one,
  and which of them Storybook's sidebar shows, is *The ladder*. They draw under one decorator (`.storybook/preview.tsx`: the look's ground, a router of the story's own in
  memory, `data-at` where it stands, a query client of its own that retries nothing but a read whose query names its own `retry`, asked
  again with no wait, MSW's loader, axe as `error`, and a story the
  holder caught throwing failed after it draws). Storybook's addons are the docs, the accessibility panel, the Vitest addon, the theme switch and MSW;
  the ds kit's own published Storybook is composed beside ours (`refs`), loaded from its site in a person's browser, and no check runs
  its stories. `npm run storybook`, from `apps/web` or the root, is a person's, on port 6007; its toolbar switches the theme, dark by
  default (`@storybook/addon-themes`, the class on `<html>` of `.storybook/scheme.ts`), the board's dark rules copied under that class
  by a PostCSS transform in Storybook's toolchain alone (`.storybook/schemeBuild.ts`), so the board's own build draws what it draws.
- `npm run stories`, from `apps/web`, runs every story through Vitest in Playwright's Chromium (`vitest.config.ts`, the project
  `storybook`): each a smoke test that it renders, its play function, axe, and its approved picture. Every story has one, in the dark
  theme alone, `test/approved/<story id>.png` (`.storybook/approved.ts`): light has no picture, and is held by the palette guard
  (`test/palette.test.ts`), the theme's contrast pairs (`packages/ui/test/theme-contrast.test.ts`) and the rendered contrast measure
  (`test/e2e/contrast.ts`), which CI's e2e takes of the Runs page alone, in both schemes (`contrastHolds`, `test/e2e/runs-contrast.ts`), and a
  session of every pictured page (`--photos --contrast`). `.storybook/compare.ts` compares the story's ground against its
  picture, strictly (pixelmatch's 0.1, anti-aliasing ignored, no other pixel), on a clock that stands still, in reduced motion, the pointer moved off and a read
  still out drawn at once. It compares only in the pinned place, Ubuntu 24.04 on x64 with the lockfile's Chromium
  (`test/e2e/stories/pinned.ts`, which `npm run stories` runs), as CI's `e2e-stories` job (`runs-on: ubuntu-24.04`) and the steps' server both
  are; anywhere else it says so and compares nothing, but under CI, where it refuses. What a run does with the pictures, and
  why it is refused, exit 2, is `storiesRunOf`'s (`e2e/stories/storiesRun.ts`, proved by `contracts/stories-run.contract.ts`). A story that differs fails, its reference, actual and diff left under `.vitest/attachments/approved/`
  (uploaded by `e2e-stories` on a failure). A look that moves on purpose is redrawn in place, in the pinned place only:
  `npm run stories -- --update <file>.stories.tsx…` redraws the approved pictures of the story files named where they stand
  (`UPDATE_SNAPSHOT=all`, given to no other run): one that differs is written over, a missing one added, and one that
  matches keeps its bytes. It is refused under CI, off the pinned place and with no story file named.
  **A run of the nemia factory redraws in place too**: it commits what the command writes under `test/approved/` and says in its closeout each
  picture changed, added or removed, and why, and a person accepts each one modified or removed after review, before the landing.
  `test/approved.test.ts` refuses a story with no picture, and a picture of no story. A whole `npm run e2e` runs it after the look's
  tests (`LOOK_RUNS`, `e2e/look.ts`), `--look` never; CI runs it in its `e2e-stories` job, beside `e2e-look`; `npm test` never does. One file:
  `npm run stories -- <file>.stories.tsx`. It runs one story file at a time on a machine whose memory is
  shared, two at most where `STORIES_WORKERS=<n>` asks more; one a core under CI (`CI` set), or as many as is asked; an ask no whole
  number is refused as the config loads (`storiesWorkersOf`, `.storybook/workers.ts`, proved by `contracts/stories-workers.contract.ts`),
  the bound said on the runner's first line. The files one worker runs share its page (`isolate: false`): a story puts back what it
  changes of the page or of a module, and `compare.ts` gives the clock back after each file. Vitest runs a setup file again only under an
  address that carries the time, so a clock left stopped leaves every file from a page's third on uncompared, and passing. A run in which
  a story passed uncompared fails, naming its file, and each run ends on how many story files were compared (`.storybook/everyCompared.ts`);
  `test/e2e/redraw.test.ts` holds both. A story whose dialog is open puts the focus down by `atRest` or `settled`
  (`packages/ui/stories/play.ts`), not by a blur, which races what the dialog does with the focus. What a closing menu, list
  or dialog gives back a frame later the preview puts down after every play that ended at rest (`keptAtRest`, there too); a play waits
  itself for a focus that comes only with the api's answer. One that presses in a dialog what then goes away (an option, a button its
  answer removes) waits first for the dialog to have taken the focus for good (`takenForGood`, there too). A story axe fails today says `a11y: { test: 'todo' }` itself, and the
  count only shrinks.
- A page body's stories (`Pages/`, the runs page's `components/run/RunsPage.stories.tsx` the pattern) answer its reads through MSW
  (`parameters.msw`), with handlers over fixtures typed by `objects`' own types (`.storybook/fixtures/`), so a key the api renames
  fails the typecheck there; no file of `src` gains a seam for a story. MSW's worker, `.storybook/public/mockServiceWorker.js`, is
  written by `npx msw init .storybook/public --no-save` and served to Storybook alone. No story reaches the network: a request no
  handler of its story answers, to the api or to another origin, is answered with a network error by the preview's fallback and fails
  the story after it draws, naming each (`strayHandler`, `straysSaid`, `.storybook/network.ts`, which strays proved by
  `contracts/story-stray.contract.ts`): answer it with a handler in the story's `parameters.msw`. A handler's address starts at `/api/`,
  never `*/api/`, which answers the next story file's `src/lib/api/` modules too. A story that draws a wait holds its read by `holding`
  (`packages/ui/stories/held.ts`), which lets go of it once the story is over.
- A story that reads the api, through MSW handlers or with none, is tagged `network` (Storybook's `tags`, at its meta or on itself), and
  one that opens a layer over the whole window at rest `overlay`: the design system's producer (`tools/design-system/README.md`)
  draws a card for the stories of the look and the shared parts alone, neither tag in one: there it refuses a story with handlers and no
  tag, and its CI job names a story that waits on the api untagged.
  The stories' stage (`.storybook/stage.tsx`: the ground, the router, the query client) is the producer's `NemiaRoot` too.
- `test/stories.test.ts` holds the stories (`test/stories.ts`, the rules): a title opens with `Look/`, `Frame/`, `Store/`,
  `Factory/`, `Run/` or `Pages/`, by where the part sits, with no exception; and, each against the baseline, whose
  lists only shrink, a component or page body of `src/components` that owes a story and has none beside it (`storyless`), a story beside a
  feature that owes none (`composed`), each story of a file of more than ten (`crowded`; *The ladder*), a story
  given no args, each name a file takes from shadcn's `components/ui/*` or React Aria outside the kit and the look
  (`<file>#<module>:<name>`), each control a file draws by hand (a raw `<button>`, `<input>`, `<select>` or `<textarea>`, or an
  import of `lib/classes.ts`'s control strings, `handDrawn`; an input whose literal `type` is `checkbox` or `radio` is keyed by it, the kit
  drawing each with its own part), and the `todo` stories. `test/rulebook.test.ts` holds the rules of `packages/ui/DESIGN.md` the pages do not
  yet obey to four more lists of the same baseline: a kit accent role the board's parts write (`accentRole`), a `money` class or variable,
  which no cost writes any more (`money`, kept empty so the word cannot come back), a raw type class where the kit's primitive belongs (`rawType`) and a surface role of the kit's (`kitSurface`, kept empty as `money` is). `test/few-words.test.ts` holds each text of `src` to its place's length (`lengthVerdict` in `test/text.ts`, proved by
  `contracts/text-length.contract.ts`) against the `longText` list, with `KEPT` for a long text that stays, each with why. A
  primitive's size stepped at a breakpoint, its type class beside its family under one variant as the kit's `Typography.tsx` writes it
  (`@lg/page:text-display-small @lg/page:font-display-small`), is no `rawType` entry. The four most-read pages' own view, every file of
  `src/components` and `src/routes` their routes' imports reach (`READ_PAGES`, walked by `test/reach.ts`, the walk the stories'
  hand-over shares), holds no raw type class at all, listed or not; the walk stops at the files that open a view of their own over the
  page (`OVER`, each with why: `run/RunMenu.tsx`, `run/ApproveModal.tsx`), whose dialogs and popovers keep their type for a later card.
  `expectTwoDeep` (`test/e2e/checks.ts`), asserted by those four pages' e2e files, refuses a text three boxes deep (`packages/ui/DESIGN.md`: a view is
  two boxes deep at most), naming each and the boxes it sits in. The
  baseline is a folder, `test/baseline/<list>/<path under src>.txt`, a file per list and source file holding that file's entries one a line (`shardOf`,
  `test/baseline.ts`, proved by `contracts/baseline-shard.contract.ts`), so that a cut deletes a file and two runs' cuts never meet in one
  file, which git merges clean. A file you mend is cut from its list in the same change: its line, or the file where it is the last
  (never left empty); the test refuses a list that keeps it, an entry in another file's place, an empty file and any other file there. `test/destinations.ts` maps each name and control to where it moves (a part of the
  kit, of the look, the frame's own state, plain markup, an ask of the kit, or exempt: `RouterProvider` alone), and the test refuses a
  key taken that it does not map and a key it maps that nothing takes (`mapGaps`, proved by `contracts/destinations.contract.ts`).
- One component system: the ds kit. shadcn's `components/ui/*` is retired, a page at a time, and React Aria is imported only inside
  the kit or a part of the look. A generic part the kit lacks is asked for upstream (french-tech-homies/design-system); one that is
  Nemia's alone is a part of the look, with its stories.
- `node test/e2e/stories/changed.ts --base main-worktree/HEAD`, from `apps/web`, prints what a change did to the look, as JSON: the
  stories it reaches, the bare parts, and the approved pictures its own commits added, changed and removed, each by its story's id. It
  leaves out a picture put back to the base's bytes, and reads commits: commit a redrawn picture first. It copies no picture: git holds
  each one, on the branch, and its before, at the merge base, so a step hands none on. A changed part that owes a story (*The ladder*) and
  that no story reaches (found by its imports, `storiesTouched`, `e2e/stories/touched.ts`, proved by
  `contracts/touched-stories.contract.ts`) is refused, exit 1, named. `--changed <path>…` names the paths instead of git.
  `--targets <dir> --out <dir>` sets each `target-<story id>[-dark].png` of the first beside its story's approved picture, one height,
  captioned, as `match-<id>.png` in the second (`e2e/stories/targets.ts`), which a step does hand on, once the matches an earlier pass
  wrote there are removed; a target of the light theme, `-light`, is refused.
- What a person does to a part — a press, the keyboard, the focus, where a link leads, what a press opens — is its story's play
  function (`play`, its helpers `packages/ui/stories/play.ts`), run by `npm run stories`. What needs the browser's own input or reads pixels
  stays a browser test under `test/e2e/` (`at-rest.test.ts`, `cuts.test.ts`, `bars.test.ts`, `motion.test.ts`, `secondary.test.ts`, `menu-key.test.ts`, `no-script.test.ts`, `plain-view.test.ts`; `shelf.test.ts` reads the build's index alone), each story opened
  alone in Storybook's static build at `iframe.html?id=<id>` (`openStory`, `e2e/stories/built.ts`), which `--look` builds once and names
  in `LOOK_STORYBOOK`, and a test run alone builds itself: the pixels (`e2e/pixels.ts`), Enter on a link, which the browser turns into a
  click and a play function's keys never do (`e2e/keys.ts`), CSS's `:hover`, reduced motion and the dark theme. `node
  test/e2e/look-photos.ts` pictures every story and the look's close-ups in dark, for a person, and in light first with `--light`.
- **A step looks at its visual work through `storybook dev`**, from `apps/web`: `npx storybook dev -p <a port of its own> --no-open
  --ci` (never 6007, the person's, nor a port another run holds), kept by its pid in the step's own files, and each story read at
  `http://localhost:<port>/iframe.html?id=<story id>`; an edit shows in under a second. It holds about 2.5 GB while it runs, which
  counts against the step's memory limit: stop it, by that pid, before a Vitest run, a build, the e2e or the typecheck.
- `npm run board:serve` (`e2e/serve.ts`) builds outside the workspace and serves one board a workspace, on a seeded store of its own
  (`e2e/served.ts`, the worker's serving code too), for what needs the api and the whole board; it prints its address, its api's, and
  on a third line the person's token its store keeps, `token <token>`, which a browser pastes on the board's token page: every api route
  asks for one, loopback too; `npm run board:stop` ends its holder, which else ends by itself.
- Every api route asks for a token, so each browser context the e2e opens on a worker's seat is given the seed's (`SEAT_TOKEN`) as the
  board's cookie before a page loads (`seated`, `e2e/served.ts`; `visitAll` does it for every page), and a request made from Node presents
  it as its bearer (`bearer`); a context meant to meet the token page is opened bare. A holder that ends before it serves leaves
  `hold.log` in its folder, and the refusal quotes its last lines and its path.

## Writing an e2e page

- A page is a file of its own, `test/e2e/pages/NNN-<name>.ts`, default-exporting a `PageSpec` named `<name>`, plus the line `<name>` at the
  end of `pages/NAMES`; touch nothing else. Pages are numbered in tens and handed out in file-name order. Shared helpers go in
  `board.ts` or `canvas.ts`, runner state in `world.ts`, the seed in `seed.ts`.
- Every page is visited in dark; `--photos --light` visits it in light, then dark, in one store: a fixture a second page's close would show is
  taken back before the close.
- A page run against the old code proves only its first failing assertion: to prove each new one, skip the earlier ones in a throwaway
  edit, run, and put the page back.
- The store is in `/tmp`, which a boot can empty under a running check: when a failure says the store is gone (`storeGone`), run again.
- Anything a check runs that can fail says why last, on stdout too (`exitOn`, `headlineOf` in `visit.ts`).

- Each worker seeds its own store; a page reads only the seed and what it writes itself, takes its write back, and passes alone
  (`--pages <name>`) or after any other page. A worker whose store is not its seed at its end fails, naming the files (`leftOver`,
  `apps/web/test/e2e/print.ts`); a file the api writes as it serves goes in `UNPRINTED` there, with why.
- A page's own pictures are taken only under `--photos` (`photograph` does nothing otherwise, `photographing` in
  `world.ts`): a page asserts nothing through a picture, and leaves no state a picture's zoom would have reset.
- Name a page's own pictures `<name>-<what>-<theme>.png`; `<name>-<theme>.png` is the runner's: a run that pictures the page overwrites
  it, and a run that does not leaves an earlier run's where it is.
- The watch counts every 4xx against a page: a refusal made on purpose gets a page of its own whose watch expects exactly it.
- A stream the page closes before the api has answered it is a failed request the watch counts too, only the frame's own streams being
  let go: a page that leaves a conversation's stream open on its way out is counted against, not the frame's feed.
- A run added to the seed shifts every count asserted about the store (the Factory's tally, the Runs rows and headings): run the e2e to
  its end. A test about the pages reads the pages that exist, never a hard-coded last page.
- An expectation about a time of day decides as `clockWord` does (same calendar day or not) and writes its time with `timeOfDay`
  (`packages/ui/src/facts/timeOfDay.ts`) in the browser's time zone, never a hard-coded form (`030-quota.ts`). `expectTexts` trims, so a
  padded time is compared trimmed or by its `textContent`.
- Wait with `idle(page)` (`checks.ts`), never `networkidle`: the feed stream never ends. A page that edits the store by hand where the
  board must see it says so on the feed, `fed(run, step?, word)` (`board.ts`); the board polls once a minute while it follows the feed.
- A page that changes what the e2e's `claude` answers the quota with reloads with `reloadForQuota(page, state)` (`board.ts`): it waits for
  the state the change makes, never a time compared across processes, nor a longer timeout: each change makes a state other than the last.
- A wait or a duration in the harness or a test reads `performance.now()`, never `Date.now()`: the owner's wall clock steps (`idle` in
  `checks.ts`). An age a page asserts is written mid-minute, never on the minute the board floors to (`290-daemon.ts`).
- A page that holds a read with `route` routes before its `goto`: the feed's replay reads the run again right after the load.
- A page whose state changes at its end waits for what it reads again before its last assertion, or its picture is taken mid-read.
- A diamond's glance is the kit's rich tooltip (`step/StepGlance.tsx`), opened by the pointer and by the focus, never a preview card; a press
  on the diamond opens its step in the frame's bar (`?bar=step:<run>/<step>`), which `059-runs-preview.ts` reads.
- A task's journal is rows of the store's `task_events` table, which are also the feed: write them through the helpers of `e2e/world.ts`
  (`taskJournalWritten`, `taskJournalAppended`, `taskJournalDropped`), never a file. A row written by hand and its take-back move the feed: the api keeps a run judged at
  rest until a line for its tasks reaches the feed (`informerRead` in the orchestrator's `rest/informer.verb.ts`, which also keeps a moving run within the pass that judged it;
  `130-say.ts`).
- A record or journal written by hand is decoded as the tick's and the runtime's are (`StepRecordSchema` in the orchestrator's
  `record.store.ts`, `event-schema.ts`): write each key as they write it — a key they leave out is absent, never `null`
  (`340-agent-try.ts`).
- A package program the e2e runs from a string (`PASS` in `apps/web/test/e2e/world.ts`) is read by no typecheck: after changing what a
  package's program requires, run `npm run e2e -- --pages runs`, which seeds through it.
- `npm run e2e -- --pages` runs none of `test/e2e/*.test.ts`: a change to a part of the look, its stories, `test/e2e/stories/`, or the
  runner's `visit.ts`, `checks.ts` or `contrast.ts` runs `npm run e2e -- --look` (with `--pages` when pages are due too).
- A story of a part lays out with inline styles, never a class of its own, and a node test imports a part by its own file: the look's door
  loads the kit's folder, which Node refuses. A feature with a state to prove in a browser has its stories beside it, out of the sidebar
  (*The ladder*; `apps/web/src/components/<noun>/<Name>.stories.tsx`, `run/WaitingCard`'s): both hosts read every folder under `components/` but `ui/` and `ai-elements/`.

## Where a thing is written

- A factory's setting is drawn and edited by `components/setting` alone: `SettingEdit`, its row, on the settings page and, through
  `StepSettings`, on a step's page and its edit page. It is saved by `saveSetting` (`lib/saveSetting.ts`): the setting is read again,
  then a proposal of that one setting is filed at the version read and approved in the same press, but where somebody else approves, or
  where the api says it widens access: then it waits, and the row links to it.
- How long a factory keeps its finished runs' folders and transcripts is edited by `components/factory/SetRetention.tsx` alone, whose Save waits
  for the api's dry run of exactly the values shown (`retentionPreviewQuery`); what a clock asks is `clockAsk` (`lib/retentionEdit.ts`,
  proved by `contracts/retention-edit.contract.ts`).
- Editing a step's file (`components/workflow/WorkflowStepEdit.tsx`, at `…/<step>/edit`) checks nothing on the board: each pause in typing asks the api's dry run of the workflow's write (`checkStepFile`, `lib/api/workflows.ts`: every step sent as its file, this one's text in place, at the version read), and a 422's causes are the problems (`problemOf`); a factory's own workflow is written by the namespace's save (`PUT /api/namespaces/<f>/workflows/<name>`: a proposal filed and approved in one call), or, where the api's read says someone else approves (`savesApproved: false`), by a proposal's filing, checked by `POST …/proposals?dryRun=All` and answered with no parsed keys, so Read is off there. Which press the page draws is `editPress`. What Save offers is `saveOffer` and where each problem is drawn is `problemsPlaced` (`lib/stepEdit.ts`, proved by `contracts/step-edit.contract.ts`, whose sort `lib/byLine.ts` is assumed there and held by `test/step-edit.test.ts`); a problem's `Write <fix>` writes the cause's own `fix` over the word at its line and column (`fixWritten`, the word read by `objects`' `wordAt`, as the api placed it) and asks the check again, and is off while a check is out, since its line and column are of the text last checked; which origins open editable is `EDIT_WAYS`.
- A form's view (a step's in the builder, an agent's) is checked by the dry run of the form's own save (`useDraftCheck`), and what its box says is `viewStandOf` (`lib/viewCheck.ts`, proved by `contracts/view-check.contract.ts`): it never holds Save, and the board judges no view itself. A clean answer holds each step's output schema, which the view is drawn from before it is saved: `ViewPreview` (`components/closeout`) alone draws a preview, on both forms, on a proposal's page and in the chat, by `ui/parts`, from `useViewPreview` (which drawing stands is `previewStandOf`, `lib/viewPreview.ts`, proved by `contracts/preview-stand.contract.ts`). Previews are asked one at a time for the whole tab (`lib/api/oneAtATime.ts`), none while it is hidden and none of a person the roles bar. Inside a form, a key is stopped on its way down: React Aria keeps an amount's Enter from rising, and the browser then sends the form.

- How a file a step handed on is shown has one writer, `packages/ui/src/facts/filesShown.ts`: whether it is framed, a chip or a line (`fileShown`, proved by
  `packages/ui/contracts/files-shown.contract.ts`), in what order, which one an address names and what the count says. The step's panel and its gate
  draw it with the package's `Files`; the text shown is read by `useFileRead`, and which run the address names is
  `useViewedRun`. In the viewer's sheet (`ViewedFile`) what a file opens as is `runFileOpens` (`lib/runFiles.ts`, proved by
  `contracts/run-file.contract.ts`): a picture or a pair in the files frame, any other in `FileView`, beside a tree of them all
  (`runFileRows`). A gate's changed file opens in the same sheet, its address `?view=.gate/<step>/<path>` (`lib/viewAddress.ts`, proved by
  `contracts/view-address.contract.ts`), its files the gate's own list and those it was answered on (`gateFilesOf`, `lib/gateAnswered.ts`).
  A picture a branch of the run changed opens there too, at `?view=.changed/<branch>:<path>`, its files that branch's `pictures` of the run's
  record (`branchPictures`, `lib/branchPictures.ts`), which `BranchPictures` draws under Changed on the run's page. Where a file opens, over the page or in a new tab, is
  `useViewer` (`lib/useViewer.ts`), and the button is `OpenWide` (`packages/ui/src/parts/OpenWide.tsx`), for a step's files, a gate's and a branch's alike.
- What the store takes is the Storage page's (`/storage`, `components/storage/`), off the read `storageQuery`: its blocks, its words and its
  line of days are `lib/storage.ts` (the line proved by `contracts/retention-line.contract.ts`). What is beside the store is the scan's,
  `scanQuery`, which the api keeps and the browser does not: what is drawn, pressed and said of it is `scanShown` (`lib/storageScan.ts`, proved
  by `contracts/scan-shown.contract.ts`), drawn by `StorageScan.tsx`. Each fate is the read's, and no row has a press.
  Whether a factory it names still exists is read from what the sidebar already asked (`factoriesQuery`, never enabled there).
- The files of every run are the Files page's (`/files`, `components/files/`), off the api's list of products alone: what its filters ask,
  what a row lets a person do and what the totals say are `lib/files.ts` (proved by `contracts/file-acts.contract.ts`), and a removal tells every cache
  through `fileRemoved` (`lib/fileRemoved.ts`). A file opens in the viewer's sheet at `?view=.product/<name>`, drawn by `ListedFile`,
  which reads that one file and never its run, since the run may be gone.
- An agent's file is read by `AgentFile` (`components/agent/AgentFile.tsx`), on its own page and in a factory; a skill the board does not
  write is read in `FileView` on its page, from the `source` the api serves.
- A loader's read is taken by the readers that mount just after it (`askOnMount`, `lib/api/mounted.ts`, proved by
  `contracts/mount-read.contract.ts`), on the factories, the open runs and the readiness. Home waits on readiness through `homeEntry`
  alone (`lib/welcome.ts`, `lib/useHomeEntry.ts`): it is drawn at once, and inert only while the welcome may still be asked.
- A read the board polls (`polled`, `lib/feed.ts`) hands its `queryFn`'s `signal` to its call (`call`, `runs.listAll`, `runs.list`, `runs.show`), so a read a newer one replaces is aborted, and an aborted call rejects with the signal's reason, no refusal (`test/replaced-read.test.ts`). A loader that waits on such a read reads it again once where it was cancelled (`ensured`, `lib/ensured.ts`). `transcriptQuery` keeps no signal, on purpose, and nor do the reads the feed invalidates but does not poll (the inbox, a step's tries, the pause). The factories are read every 2 s only while one of them is applying a change (`apply`, `lib/api/factoryApply.ts`), since no line of the feed says a clean merge is done. The e2e's watch lets an aborted fetch through (`test/e2e/checks.ts`).
- The feed's status has one copy and one writer, `moveFeed` in `lib/feed.ts`, which asks `feedMove` (`lib/feedMove.ts`, proved by
  `contracts/feed-move.contract.ts`); `useFeed` reads it by `useSyncExternalStore`, and the polls and the footer's words read tables over
  it (`FEED_READS`, `FEED_WORDS`). What each pause state offers is `PAUSE_OFFERS` (`lib/pause.ts`), read by `PauseButton`.
- The machine's wall in a word (Walled, Missing, Bare) and what the person's switch does have one writer, `wallShown` (`lib/wall.ts`,
  proved by `contracts/wall-shown.contract.ts`), and one table of how a word is drawn, `WALL_WORDS`: Setup's row reads both
  (`components/setup/WallRow.tsx`), and the standing mark in the machine bar (`components/frame/WallMark.tsx`) is drawn at Bare alone.
- A failed read has one writer: a page draws it with `ReadTrouble` (`components/look/ReadTrouble.tsx`), and a string or a frame of its
  own takes `troubleLine` or `troubleOf` (`lib/api/read.ts`, its words `troubleWords`, proved by `contracts/read-trouble.contract.ts`),
  by the kind of failure: the api's words where it refused, the answer's message where it answered what the board does not read, and
  that Nemia's api did not answer, why, and to reload where nothing answered. No line spells a checkout's command, nor words a failed
  read by hand, nor follows `<what> could not be read: ` with an error's bare `message` (`test/structure.test.ts`, which sees a
  bare message only after those words): a person on an install has no `npm run`.
- A time of day in words has one writer, `timeOfDay` (`packages/ui/src/facts/timeOfDay.ts`): 12-hour (`1:11 PM`), date-fns's `h:mm a` under `zoneOf`,
  which is the one place a zone becomes date-fns's context and gives none where there is none, the browser's own. Every date word is
  date-fns's default English, wherever the browser is. `clockWord`, `whenWords` and `fireWord` each decide their day
  (`isSameDay`, `isSameYear`) and take the time from it; `agoWords` decides no day and takes no zone, a distance having neither.
- A whole instant has one writer, `packages/ui/src/facts/instant.ts`: text on a page is `instantWords` (`7:08 PM` today, `9 Oct 5:30 PM`, `31 Dec 2025,
  4:10 PM`: a comma after a year alone), a `title` is `instantWhole` (`12 Oct 2026, 7:08:53 PM`), the Timeline's cell is
  `timeToTheSecond`; a component draws one with `Instant` (`packages/ui/src/parts/Instant.tsx`). date-fns is imported only in the four files that
  write a moment (`packages/ui/src/facts/timeOfDay.ts`, `packages/ui/src/facts/instant.ts`, `lib/runWords.ts`, `lib/quota.ts`); a fifth that needs it joins the list with
  its reason.
- A time on the runs page is `whenWords`, and how long ago something was, in a table's column, is `agoWords` (`3 minutes ago`, `4 months
  ago`, `just now` under a minute; date-fns's `formatDistanceStrict`, which writes no `about`), the board's only writer of how long ago
  (the quota's age, the daemon's line and the queue's ghosts too), the whole instant staying on hover (`instantWhole`); a date's parts
  are `dateParts`. A schedule's far fire is `instantWords` (`14 Oct 12:00 PM`, `1 Jan 2027, 4:00 AM`); `whenWords` keeps dropping the
  time in another year.
- How long something took has one writer, `durationWords(ms, grain)` (`lib/duration.ts`): to the second (`45s`, `12m 04s`, `1h 05m`,
  `1d 2h`) for a try, a turn, a run's clock and Facts; to the minute (`under 1m`, `3m`, `1h 30m`) for a breakdown's rows, a wait, the
  strip, a step card, the quota's keep and the pause's `cut in`.
- An amount of money has one writer, `dollars` (`packages/ui/src/facts/money.ts`), by the package's rule: `$0.004` under a cent, `$12.50`, `-$0.13`, `—`
  for none; a budget as its author writes it is `budgetWord` (`$16`, `$2.50`). How a run ended, its word, sentence and hue, is `ENDED`.
- What this browser keeps (the open runs, the chat's unsent message) goes through `lib/stored.ts`
  (`readStored`, `store`, `forgetStored`), never `localStorage` by hand. A copy control's copied or failed moment, 1500 ms, is `useCopy`
  (`packages/ui/src/parts/useCopy.ts`), and a menu's item copies by `copyAndTell` (`lib/written.ts`), which says it in the snackbar; a media query is `useMedia` (`lib/useMedia.ts`), which `useIsMobile` and `useReducedMotion`
  read; a frame's size is `useFrameSize`, never a ResizeObserver by hand.
- A page lays out by its column, never by the window: the frame's `<main data-frame-page>` is the named container `@container/page`
  (`routes/__root.tsx`), narrower than the window beside her docked sheet. A page's or a part's layout variant is `@<size>/page:` by the
  window's step less the docked sidebar (`sm`→`@md`, `md`→`@lg`, `lg`→`@3xl`, `xl`→`@5xl`), a `max-` one written as its complement (Tailwind
  writes no named `@max-`); a window breakpoint stays only where `KEPT` says why (the bar, a portaled sheet), held by
  `test/page-room.test.ts`.
- An approval is `useApprove` (`lib/useApprove.ts`) wherever a person approves, the card's and the gate's confirm alike. A run's wait on runs, or its hold, is drawn by `components/run/RunWait.tsx`, what its setup or teardown still owes, with Skip, by
  `components/run/RunOwes.tsx` in the header (which rows, and when Skip is offered: `lib/runOwes.ts`, proved by `contracts/run-owes.contract.ts`; their words: `lib/words.ts`),
  that a run was torn down by its `where` receipt (`Receipts`), a proposal's
  phase tag by the look's `OutcomeTag` and its Widens mark by `WidensMark`. The run's page is `RunOverview` (`components/run/RunPage.tsx`), at one height: its
  header, one framed ask (`RunAsk`), the join it waits at with each part that needs the person (`RunJoin`), `GraphMark` at M, a row for each step that did work (`StepRows`) beside the panel at rest (`RunAtRest`), and receipts that
  are links to `?receipt=<name>`, each opening a side sheet (`Receipts`). What it says of the run alone, off the record — the result line's source (what a node sent only until a later one makes something, and never a node that sent nothing; the runs list's row reads the same source, `nowOf`), which
  nodes are rows and which fold, a row's fact, whether its spend shows past about 70% of its cap, and what a wait took — is `lib/runOverview.ts`, proved by
  `contracts/run-overview.contract.ts`, whose `spendShown` laws are proved (inputs capped at 1e12 cents) and whose two fold laws of `rowsOf` the verifier leaves bounded, held by `test/run-overview.test.ts`.
- Violet says that a session or a check's command runs on this machine now. What a checking step is on is the api's word
  (`checking`: `command`, `start` or `condition`), which `stepState` (`lib/status.ts`) turns into `checking`, `queued` or
  `waiting-on-condition`; never read it from a check's name. `working` (`lib/atWork.ts`) says whether a step is at work.
- The steps at work by an agent in the runs not finished have one writer, `stepsAtWorkOf` (`lib/atWork.ts`), which a
  factory agent's page reads; what that page says an agent is doing is `activityOf`, proved by `contracts/agent-activity.contract.ts`, which
  assumes the sort (`lib/longestFirst.ts`) that tsverify does not read, held on real rows by `test/agent-page.test.ts`.
- A class string two features share is `lib/classes.ts`'s, never a feature component's export. Its control strings (the buttons,
  `TEXTAREA`, `POPOVER`) are retiring for the kit's parts and no file gains an import of one; a canvas's frame (`FLOOR_BOX`) stays.
- A followed stream's event is decoded by `streamDataOf` (`lib/api/stream.ts`); one that does not decode is an `UnreadAnswer`, which
  `follow` says as its could-not-be-read line while the stream goes on.
- No export of `src` is dead: `test/dead-exports.test.ts` refuses a name no other file of `src`, `test`, `.storybook` or `contracts`
  imports. Unexport a name used only in its own file, delete one used nowhere; the vendored folders, stories, `main.tsx`,
  `routeTree.gen.ts`, a route's `Route` and the look's door are exempt.
- A colour says one thing, one of four meanings: `yours` (waits on a person), `alive`, `rest` (grey, and sage for done) and `failure`.
  `packages/ui/styles/meanings.css` writes each beside the theme, light at its root and dark under the media query (`--meaning-*`, `bg-yours`), at the
  values of `packages/ui/DESIGN.md`'s table, which `test/meanings.test.ts` holds, with contrast; `failure` is Material's error. A cost is no meaning:
  it is drawn in ink, `failure` past its budget, and its sticker takes the look's `ink` tone (`Sticker`'s `hue: 'ink'`), the Control rung
  under plain ink. `packages/ui/src/facts/meaning.ts` holds the drawn forms, each class a whole literal, and a tag in one is the kit's `Tag` in the hue as its `color` (`look/tag.recipe.ts`, drawn only under `MotionRoot`). The two
  tints of for and against, green for and rose against (`--diff-*`, `bg-diff-added`), are no meaning: grounds under ink and the ink of a
  count, on a diff, a fence's rules and a measure's move judged by what it means for a person, never its direction, written beside the
  meanings at `packages/ui/DESIGN.md`'s table (*For and against*), held by `test/meanings.test.ts` with contrast, and drawn only by the look's `Diff`
  part (`DiffLines`, `DiffItem`, `DiffCount`, `DiffBar`, `DiffSquares`) and its `ForAgainst` part (`FenceCount`, `FigureMove`): `test/palette.test.ts` keeps each raw colour with its reason, refuses a third
  hue, and refuses a tint named in any other file.
- A view, the page and each thing that opens over it, holds at most one filled action, the look's `CutPress` or `CutButton`, or the page's FAB; every
  other action is the kit's outlined button, and a text action is the look's `TextLink` (`packages/ui/DESIGN.md`, *Ink and the one action*). A
  button of the kit's drawn filled, as words alone or in a variant it cannot read is refused where it is written, with no
  baseline (`buttonForms`, `test/stories.ts`, held by `test/one-action.test.ts`), and a story whose view holds two filled actions
  fails after it is drawn, its play's dialogs open (`overFilled` and `filledViews`, `.storybook/filled.ts`, proved by
  `contracts/one-filled.contract.ts`).
- A cut corner is a shape of its own under unclipped content: `packages/ui/src/parts/cut.ts`, `look/CutFrame.tsx`, `look/CutButton.tsx`. Its
  geometry (`cutShape`, `cutRing`, `cutPoints`, `cutEdge` and `cutHold`) is taken from `./cut` by a part of the look alone, and no
  file outside the look writes a cut, a clip path or a polygon (`test/look.test.ts`): it takes the part that draws one. A part that
  draws an edge draws it as a shape along the whole cut, and one that holds a control at its corner keeps it inside its diagonals.
  The copy control is `packages/ui/src/parts/CopyPress.tsx`.
- The look's own parts are `src/components/look`, taken through its door (`index.ts`) by every file outside it; each has its stories
  beside it (`<Part>.stories.tsx`), one a state. A breakdown is drawn once, by `look/Breakdown.tsx`: `BreakdownRows` for its rows and
  its foot, `BreakdownPreview` for the kit's rich tooltip over a focusable trigger the caller gives — the look's `StatTile` hangs its
  sticker there; the Finished table has its Time (`RunClock`) and Cost (`RunCost`, the run's tokens by kind,
  `tokensBreakdown`) columns and the in-flight row says both on the third line of its left block, both of `look/RunFigures.tsx`, so the
  card and the rows say one thing.
- A run is drawn by one part, `Run` (`look/Run.tsx`, its recipe `look/run.recipe.ts`), at five sizes: `xs` its mark in a sentence, `sm`
  a line (the one size that draws the step now as a chip), or two with `stacked`, `action` at the end of the second (the waiting row folded, `run/WaitingRow.tsx`), `md` the runs table's row (`layout="row"`, two columns: its left block holds
  the title, the meta line and the clock glyph with the time at work and the cost, the note beside the title; its right cell holds
  `GraphMark` at S, as wide as the widest graph of the list, `nowColumnWidth`) or a card, `lg` the waiting card (GraphMark at S), `xl`
  the opened panel with its graph at M, its steps named with their agents, and its facts. From md up the graph names the step now, and a step that waits on a condition gives its `ConditionLine` in place of words (`nowOf`'s `wait`). What each size says is `says` (`lib/runSays.ts`, proved by `contracts/run-says.contract.ts`), each
  saying all the one under it does; each slot carries the things it says as `data-run-says`, which `test/parts.test.ts` reads against it.
- What a run's Time says has one writer, `runClock` (`lib/factory.ts`): a card says a sentence, a row's third line the time at work alone
  and `not started` for a run nothing of which is filed (`place: 'row'`). The breakdown under it is `clockBreakdown`
  (`lib/breakdown.ts`), whose head is verbatim the words the tile or the cell shows, whose sessions and checks add up to it, and
  whose foot is the wall time all its rows add up to; Stats' Time per run opens the same rows over its mean.
- A write that changes a run calls `runsMoved` (`lib/runWrites.ts`), once, given the run where it has one, which reads the run's record
  (`exact`) with the list: never `['runs']` nor `['runs', id]` by hand (`test/run-writes.test.ts`); a key that stands for every key
  under it is said by `filterOf` (`lib/feed.ts`), which the feed invalidates through. `['runs-finished']` stands for every page of the finished
  runs' RunList read (`status.state=finished`), each factory's and from whichever token (`filterOf`, `polled`, `runsMoved`).
- Both conversations follow their stream through the one `follow` of `lib/follow.ts`, each handing it a `Follower`: a step's is
  `lib/following.ts`, her chat's `lib/chatFollowing.ts`.
- Both conversations are drawn by the one family of `components/conversation/` on the one turn shape of `lib/conversation.ts`, each
  mapping its own events onto that shape through an adapter of its own: her chat's is `chatItems` (`lib/chatFollowing.ts`), a step's
  session's is `sessionItems` (`lib/sessionItems.ts`, beside the fold it reads, `lib/transcript.ts`). A family part writes every data
  mark under the prefix its caller names (`mark`), never a `data-chat-` of its own and never a prefix quoted at the call — hers names
  `chat`, a step's session `session`, and `test/conversation.test.ts` reads both forms off every `.tsx` of the folder — and what is one
  conversation's alone stays in that conversation's folder: hers is `components/nemia/chat/` (her kept message, her asks), a step's session's
  is `components/step/session/` (its page, its brief, its told turns, its closeout, its bands, its composer). The session's page
  (`SessionPage.tsx`) and the step's (`StepPage.tsx`) both stand on `components/step/StepRead.tsx`, which reads the run and the step
  and says a run gone or a load failed; the step's page draws no talk. That page (`StepWhole`, its regions in `step/whole/`) is a head,
  a plate of chips, a main view and a side section: the chip shown is in the address (`?chip=`, `lib/chipAddress.ts`), what each one
  holds is `lib/stepChips.ts`, and the gate's state stands over both columns (`gate/GateHeld.tsx`), so its questions are answered in
  the main view and its one press is in the side section. The panel beside a run (`StepInspector`, in `StepBar`) is the same regions in one
  column, both over `step/whole/useWhole.ts`: its chip is its own state, keyed by run and step, never the address's, so each region is
  handed where a press on a view leads (`ChipWay`, `look/ToChip.tsx`), links on the page and a press in the panel, and what opens
  the step's page at a field it cut (`opens`), null on the page. A step's state is said once, by its head: the main view draws only what the
  head does not say (`newsOf`, `lib/stepNews.ts`), and no band where that is nothing; the way to the session is the side section's one
  press. Who asked for each field of a closeout is a view of its own (`WholeFields`, opened by *Its fields* beside the full report), its groups
  `fieldGroupsOf`'s (`lib/fieldGroups.ts`, proved by `contracts/field-groups.contract.ts`) of the closeout's `owners`, never worked out from
  the workflow as it is now; not offered where the run did not keep them. An answer the api took changes the tag and the edge at once, before the next read, on the page and in the panel (`step/useAnswered.ts`). A condition and a wait have a chip of their own first (`nodeChipsOf`), `route` or
  `conditions`, read from the graph and the served checks by `lib/nodeFacts.ts` (proved by `contracts/node-facts.contract.ts`), never from
  a message, and drawn by `step/whole/RouteTaken.tsx` and `Conditions.tsx` on `Columns.tsx` beside them. A `Composer` whose `onSend` returns
  a promise holds the words, read-only, until it settles, and keeps them where it is refused; hers returns none, so Enter sends on, and
  the words on their way are drawn in the talk (`lib/chatSending.ts`), and those that did not go are kept, each on its own
  (`lib/chatOutbox.ts`).
- The frame is a row over the machine bar (`components/frame/MachineBar.tsx`, `--frame-foot` tall: the gauges, the version, the
  pause): the one sidebar (`components/frame/Sidebar.tsx`: her face, Home and Waiting, every factory under a + that opens the
  New factory page, `/new-factory`, the open factory's places, Library, Files, Storage and Stats, the account), the page's column, then the one side sheet; the shell is as tall as the window (`h-svh`) and the
  page's column (`main[data-frame-page]`) is its one scroller, between a head and the bar that never scroll, so the window has no scroll
  lane for a menu's lock to take and nothing moves when one opens; a full-window height subtracts `--frame-top` and `--frame-foot`
  (`staleFrameHeights`, `lib/footer.ts`). A page takes the grid (`FrameGrid`, `--frame-gutter`, `--frame-measure`, edges `FRAME_EDGE`) by
  its route's `staticData.frame` (`wide`, `reading`, `bleed`); the grid is the frame's one content area (`FRAME_AREA`), fluid up to `--frame-max` (128rem), from the column's left edge at every width; a span says how wide a page may grow, never where it starts, and the head's row and the tabs strip share its edges. `test/left-edge.test.ts` refuses a centred block in the source but those its `KEPT` list gives a reason for, and `test/e2e/pages/208-left-edge.ts` visits every route, a new one owing it an address, for its left edge and its one `h1`. What the head says of a page — the levels above it, each a link, and a place's name, its `h1` — is `headOf` (`components/nav/nav.ts`), read from the path and the `?repo=` and `?try=` it keeps; a thing's page (a run, a card, a definition) writes its own title as its `h1`, and no page writes the way to it. Where a page sits — the store's level under a line of the sidebar, or a
  factory's under a place of it — is `seatOf` (`components/nav/nav.ts`), read from the path alone, and a page body reads its place through `usePagePlace`; a page's
  factory is a segment of its path, never `?factory=`, which `factoryRedirect` (`lib/factoryAddress.ts`, in the root's `beforeLoad`)
  sends to its path, and `test/factory-address.test.ts` refuses in any other file. A page both levels draw is one body under
  `components/<noun>/` (`RunsPage`, `InboxPage`, `WorkflowPage`, `AgentPage`, …), its two route files thin. A factory's bare address,
  `/factories/<name>`, has no page: its loader sends it to that factory's Runs (`routes/factories.$factory.tsx`), keeping the search; a name no
  factory has draws `NoSuchFactory`. A factory's Runs list is headed by one filled press, Start a run (`RunsStart`, in `FrameHeader`), which opens
  the start in the side sheet (`?bar=start:<name>`). Settings' Tokens is headed by one filled press, Create token (`TokensCreate`, in
  `FrameHeader`), which opens the new-token form in the side sheet (`?bar=token-new`); a token's row opens it there (`?bar=token:<name>`),
  its Retire in the sheet.
- How a part moves — `motionOf` and the look's tokens in Motion's units, `MOTION` — is `packages/ui/src/facts/motion.ts`, proved by `packages/ui/contracts/motion.contract.ts`,
  held equal to `packages/ui/styles/moving.css` and the theme by `test/motion.test.ts`, read by `ui`'s `Moving.tsx` and the look's `MotionRoot.tsx` alone
  (`test/look.test.ts` refuses `motion` imported anywhere else
  but `lib/motionFeatures.ts`, which loads Motion's features by a dynamic import, away from Home's first load). The way a page comes (`pageWayOf`), what has newly arrived (`arrivedOf`, `lib/arrivals.ts`) and whether a
  card that left is still a run's start (`leftStands`, `lib/travel.ts`) are proved beside it.
- How the frame stands around its one side sheet — what it shows (what the address's `?bar=` names, else Nemia's chat), the sidebar
  folded to its rail by the sheet under 1600, folded by the menu button or Ctrl+B, docked, or the drawer on a narrow screen — is `frameFold` (`lib/frameFold.ts`,
  proved by `contracts/frame-fold.contract.ts`), read through `useFrameFold`; only the person's fold is written to the `sidebar_state`
  cookie; the sheet is `components/frame/FrameSheet.tsx`, a bar's panel in it
  `components/frame/BarPanel.tsx`, her face `components/nemia/NemiaRailFace.tsx`, her sheet's state and panel
  `components/frame/HerSheet.tsx`, and her presence for both `useNemiaPresence`.
- What blocks a thing and the fixes of it (objects' Blocker and Remedy) are drawn by one part, `components/remedy/Blocked.tsx`, given the
  blocker and where it is pressed (`BlockedPress`), none for a record; it knows no run, so whatever is refused with a blocker takes it. It is
  taken through `LazyBlocked.tsx`, never directly: deriving a request reads objects' whole table of commands, which Home must not load
  (`test/e2e/pages/008-home-files.ts`). How a fix stands is `fixStandOf`'s and where a second press starts `pressFrom`'s, both proved; a
  stopped step mounts it in its answer row (`components/gate/StepFixes.tsx`).
- A step waiting at its gate is answered through one component, `components/gate/Gate.tsx`, in each `place` that draws it: `sheet` (the
  Approve modal, whole), `page` (the run's page, whose head has the run's title), `chat` (Nemia's chat, whole) and `part` (the step's
  part, which says the head, what is handed on and the earlier answer itself). It is a frame around one view (`GateContent.tsx`), the closeout's
  `gateView` drawn by `ViewNode`; `SECTIONS` says how much of the frame a place draws and which parts of the view, cut by `lib/gateView.ts`,
  so no page composes a gate. The step's page draws the same view less its questions beside its main view (`GateAsked.tsx`). A new thing to show
  at a gate is a part of the catalog, never a section here. What its press says is `pressOf` (`lib/gatePress.ts`, proved by `contracts/gate-press.contract.ts`). What a step asks around
  its gate (`stepAsks`) is drawn by `packages/ui/src/parts/Asks.tsx` everywhere, its case by `askStandsOf` (`packages/ui/src/facts/askStands.ts`).
  The role a gate names, who holds it and Hand on are `components/gate/GateRole.tsx`, whose press writes by `bindRole` (`lib/api/roles.ts`);
  when a hold ends is asked by `components/role/EndsField.tsx` and said by `components/role/HoldEnd.tsx`, at the gate and on the Roles page alike.
- The files a gate asks a yes for are drawn and answered by the package's `Files`, in every place, under the package's own heading (`Asked`): what is
  left, which file comes next, what the press waits on and sends, and whether the viewer may answer are `packages/ui/src/facts/gateOwed.ts`, proved by
  `packages/ui/contracts/gate-owed.contract.ts`. The answers are drafts in the page (`lib/useFileAnswers.ts`), each held to the content it was given
  for, and only the gate's press sends them, whole: a decline whose words are still being written leaves its file unanswered; a viewer who may not answer is drawn the files with no answer, press or words. Open wide takes the file shown to the viewer's sheet, which moves the page's search alone, so the drafts stay; no answer is given there.
- The files a gate only shows (`gate.files.unasked`) are drawn by the package's `Unasked`, under the asked ones at the gate, where a press
  declines one, and on the run's page by `NotAccepted` (`components/run/NotAccepted.tsx`, its steps by `lib/unaccepted.ts`), with no press but the
  command that declines one; `BranchPictures` leaves those pictures out.
- The files an answered gate asked for are drawn by `GateAnswered` (`components/gate/GateAnswered.tsx`), on the step's page alone, in the same frame,
  each with its last answer, who gave it and when, and nothing to press: they are the try's `filesAnswered`, folded by `lib/gateAnswered.ts`
  (`lastOfEach`, proved by `contracts/gate-answered.contract.ts`). A gate that asks draws its view; an earlier try, its own answers.
- A plate of the files strip reads `thumb`, the small picture the api makes of a file (`?as=thumbnail`, `packages/ui/src/facts/servedPicture.ts`), and only once
  it has stayed near view. `FilesFrame` draws previews (`?as=preview`, each of a pair naming the other so both are made at one size), whose
  own size an `<img>` reports as the original's, and links the originals (`full`); it reads the picture shown once it has stayed too, then holds that of the file to come hidden
  (`data-ahead`; the gate says which by `onward`): a test that finds a pair or
  a picture in the frame means the one outside it.
- A step her message links to (`/runs/<run>?step=<step>`, read by `broughtOf` in `lib/stepLink.ts`) is drawn under her words by
  `components/nemia/chat/ChatBrought.tsx` from the run's page's own parts, never a copy: `Gate`, Decide's `AnswerRow`, `Continue`,
  `SentAsk`. Which one is `broughtPart` (`lib/brought.ts`, proved by `contracts/brought.contract.ts`), off the run's page's own reads.
- A proposal her message links to (`/factories/<factory>/proposals/<name>`, read by `proposalLinkOf` in `lib/proposalLink.ts`, held to
  the link `nemia.md` teaches by `tools/guards/test/proposal-link.test.ts`) is drawn under her words by `components/nemia/chat/ChatProposal.tsx`
  from the proposal page's own part, `components/gate/ProposalCard.tsx`, never a copy, in its `form` (`page`, or `chat` at 440 px: the title, each object folded, the decision and a link to the whole diff). The part lays out by its own width, `@container/proposal`: two columns from 960 px, else a stack in the order its `data-proposal-section` blocks name (head, text, changes, decision, diffs, facts). Its Status box is `statusBoxOf`'s (`lib/proposalStatus.ts`, proved by `contracts/proposal-status.contract.ts`); its Approve, Decline and Propose undo are objects' `PROPOSAL_OFFERS`, and what each object changes is read once by `useProposalFields`. Her action ask, the chat event kind `proposal`, is `ChatActions`.
- A person's word for a step's state has one writer, `PERSON` in `lib/words.ts`, a total `Record<StepState, PersonWords>`: its rail word
  (on the chip, the rail and the card's tag), what it means on hover, and the words of its wait for a state that waits on a person. The
  run's own waits (`RUN_WAITS`) and how a run ended (`ENDED`) sit beside it. Where the board's word differs from the code's, it is
  translated there alone: `status.ts` reads the codes, `runWords.ts` and `stepPart.ts` compose.
  **A state the board names is one word** (`working`, `waiting`, `retry`, `pending`, `cancelled`), as a modern app names it, and the
  sentence goes in its meaning, on hover: a step's rail, a run's end (`ENDED`), a card's state (`CARD_WORDS`), a proposal's phase
  (`PROPOSAL_WORDS`), where a run stands (`STANDING`: the run's header and the start form), the chat's tag over an ask
  (`ASKING`) and a hold's run that was cancelled (`NOW_WORDS.calledOff`) alike; a count (`3 waiting on you`) is a line, not a state. A yellow tag that says what to do (`approve <step>`, `past budget`, `try it again`) is an action, not a
  state, and keeps its words. `test/structure.test.ts` refuses a state of more than one word, a state's phrase from before it was one
  word (`waits on you`, `called off`) spelled as a word of its own, a retired phrasing (`waits for you`, `check refused`, `not signed`)
  and a runtime word (`journal`, `engine`, `WF_MAX_RUNS`) on hover.
- A value two files under `lib/api/` need sits in a sibling that imports no sibling: the word a route kept on Hono reads for a workflow's
  origin (`sourceOf`) and a card entry copied (`cardEntryOf`) sit in `library.ts`, which `workflows.ts`, `agents.ts`, `skills.ts` and
  `inbox.ts` all read.
- A kind of `objects` (the Run, the Card, the Factory, the McpServer, the Schedule, the Hire, the Volume, the Workflow, the Agent, the
  Skill) is read through `lib/api/objects.ts`, never a schema of the board's: its client is made from `objects`' `Api`, and each call
  rejects with `ReadRefusal`, `WriteRefusal` or `UnreadAnswer` (`lib/api/read.ts`), which a caller reads by their `status`, Status `reason` and `causes`, and an unread answer by its `place`, never by their words. The inbox's entry is made of a `Card` in one place (`entryOf`,
- `lib/api/inbox.ts`), and the pages' view of a factory of a `Factory` and its `FactoryCommands` in one place (`factoryViewOf`,
  `lib/api/factories.ts`), which `factoriesQuery` reads together; a factory's triggers (its schedules are its triggers of the time kind) are read by `factoryTriggersQuery`, on its Settings and its workflow pages, its MCP servers on its MCP place alone, `/factories/<name>/mcp`, once per visit (`OPENED`, `routes/factories.$factory_.mcp.tsx`; `factoryServersQuery`), and the sidebar asks the open factory's cards in play of the api (`factoryInboxQuery`), never every card; a factory's
  Inbox asks one page of its own namespace's cards (`inboxPageQuery` with its factory, paged and counted by the api), and the reads that take every page are the Inbox's chains (`chainsQuery`), the sidebar's cards in play (`factoryInboxQuery`) and a label's cards in play
  (`inboxSelectedQuery`), each over cards still in play alone.
  A hire is written to its `Hire`, named
  `<workflow>.<step>`; a server's header is plain, or names a key of a Secret, drawn and typed as a variable of a local server is (`EnvFields`, `lib/serverDraft.ts`).
  A definition is seen as the board's view of its kind in one place each — `workflowViewOf` (`lib/api/workflows.ts`), `agentViewOf`
  (`agents.ts`), `skillRowOf` and `skillDetailOf` (`skills.ts`) — read in `default` where the board has no factory, else in the factory's
  namespace; the Agents and Skills pages read each origin whole (`?origin=`), shadowed or not, and a page's `$from` is the origin, `factory`
  among its words; a factory's own workflow is written from its step's editor as a proposal, its agents and skills offering no write and saying its way (`FACTORY_WAY`, `lib/factories.ts`). A save of
  the builder sends each step as its file writes it (`writtenStepOf`). A step's page, a start and a card's `from:` read
  the factory's tree as `repo` (`sourceOf`), and an address naming `repo` finds a workflow of the factory's (`fromMatches`).
  `test/structure.test.ts` refuses a `*.gen.ts` under `src/lib/api` and a Schema of `src` named as a kind of `objects`.
- Every answer of the api is read through the objects' client (`call` of `lib/api/objects.ts`, with `read` or `write`), its type
  `objects`' own: no file of `src` but that one calls `fetch`, and no `Schema.Struct` of `src` has the keys of a struct `objects`
  answers (`clientBreaks`, `test/api-files.test.ts`). Where `objects` carries a part as JSON (a pass's phases, the stats' totals) the
  board decodes the keys it draws from that part, saying beside it why the copy stays. The streams stay
  `EventSource`s of the same paths, each event's data decoded by `objects`' schema of it (`STEP_STREAM_SCHEMAS`,
  `CHAT_STREAM_SCHEMAS`). A file imports each read from its own file under `lib/api/`: there is no barrel.

## Invariants no test holds

- The React Compiler compiles `src` at build (`@rolldown/plugin-babel` after the router's plugin, which splits the routes it must see,
  and before `react()`, in `vite.config.ts`); the node tests load `src` uncompiled, so only the build and the e2e test the compiled app.
  A function it skips is logged at build as `React Compiler skipped <file>:<line>: <why>`: read the build's output. A memo lists what its
  body reads, and an array rebuilt on every refetch is kept stable by its reader.
- A link to a route is `routeLink` (`components/nav/routeLink.tsx`), under the root's `RouterProvider`: Enter on a React Aria link is two
  clicks, and each would navigate.
- A suspense query keeps what it showed when a read fails: a page that must say a thing is gone reads the query's `error`, and a query
  whose 404 is an answer does not retry it (`readGone`, `retryUnlessGone` in `lib/api/gone.ts`, for a run's, a fact's and a proposal's read alike).
- A query keyed by the state it answers for is not invalidated by a write: a write invalidates the run's record alone (`exact: true`).
  A run's step sub-resources (its tries and told, `lib/api/run.ts`) are keyed by `stepStamp` (`lib/lifecyclePath.ts`) and never named by
  a step's event on the feed; a run's event, a removal and a write (`runsMoved` given the run) read every stamp of them by prefix.
  A run is drawn from its view (`lib/runView.ts`): `useRunView` on a route whose loader read it (`loadRun`), `useRunRead` where none
  did (a bar, a preview, a try), undefined until the object, the lines and the timeline are in: three reads, whatever the number of steps.
  Its steps are closed rows (`StepView.read` false: no tries, no closeout, no brief; `current` says its try, round and one-line sign-off).
  A step's tries and told are read only by `useStepsRead(run, view, names)` for the steps a surface names (the asks' waiting steps, the
  result's final steps) and `useStepView` for a step opened (it and its givers, `giversOf`): the view they return is
  undefined until those reads are in, so the surface draws the look's `Reading` meanwhile. A packet's counts are null for a giver not read.
  A step's pictures load lazily (`loading="lazy"`).
- `refetchInterval` is read again only when the query changes: `useFeed` reads the active polled queries once whenever the feed's stream
  goes down or opens again after a drop (`pace` in `lib/feed.ts`), never on the first open: the page's first reads were just made.
- An `EventSource` is closed on the `error` fired as the response ends, or after a grace (`follow`), never on the last event.
- Send what the current choice takes, not what hidden state holds (`afterFor`).
- A form keyed on an agent's version is thrown away with its draft when a write beside the agent moves the version (`keptAfterCopy`,
  `formKeyOf` in `lib/agents.ts`).
- A step's state is read from the codes the api carries (`phase`, `reason`, a check's `verdict`), never from its sentence (`message`),
  which is shown as it comes. A reason the api adds is in `objects`' words the board reads (`STEP_REASONS`), and the compiler refuses the
  board until `STATE_OF` (`lib/status.ts`) draws it: add its state there and its row in `STEP_FACTS`
  (`lib/status.ts`: who it waits on, where the result box stands, what `offersOf` offers, whether a say is open), its drawing
  (`stateDrawn`, whose hue gives the chip's class and the minimap's fill), and its words in `PERSON` (`lib/words.ts`:
  rail, meaning, and the words of its wait if the api lists it as waiting on a person), in the same change; the compiler refuses a state
  `PERSON` lacks. A card's kind is its phase's (`kindOf`), except a failed step that waits on a person (a failed check), which is a gate.
- A part of a closeout's view is told facts, never where it stands: `ViewContext` (`packages/ui/src/facts/viewContext.ts`), built for a step's
  closeout and its gate by `useViewContext` (`viewContextOf`, `lib/viewContext.ts`), for an approval read after the gate by `Approved`
  (`gate/Gate.tsx`, over `readContextOf`), and for a form's questions outside a gate by `formContextOf` (`lib/viewContext.ts`). What a person answers at a gate (`HeldAnswers`) reaches the closeout of the step whose gate is held, at its current
  try, with what writes it, so the closeout and the gate hold one answer and the gate's one press sends it; any other closeout is only read.
  `does.readAll` opens the whole of a field, and is null only where what is drawn is the whole already. What draws a view is its container, `@container/view`: a part's
  bare classes are for little room and `@3xl/view:` for more, and what it cuts goes through `Cut` (`packages/ui/src/parts/Cut.tsx`), which cuts
  nothing where `readAll` is null. A size container lends no width to a parent that fits its content, so the step's page gives its own.
- The answers in progress at a gate are one draft (`useGateDraft`), keyed by run, step and the current try; a write that sends them must
  `forget` them, or an approval taken back would open on the old answers.
- A page that must agree with a verb's refusal reads the package's decision (`Decidable.awaiting`), never the list's `toDecide`.
- A read or a write decodes its answer with `objects`' schema (`call`, `lib/api/objects.ts`): every key it declares required, an unknown
  key dropped; a write says with its `may` words what to look at before sending it again, and an answer that does not decode is an
  `UnreadAnswer`, never a refusal. A schema the board still keeps gives its type (`typeof XSchema.Type`), never a type written beside it.
- `Schema.Union` takes the first member that decodes and drops the keys it does not know: put a member that owns more keys before one it
  extends (`objects`' `StepArtifact`, `RunDecision`), and prove the order with an answer the wrong order strips.
- The frame's root reaches only what every page draws. A bar's body (`OpenBar`, the gauges and the start's included), her chat (`HerPanel`), the start form
  (`FactoryStart`), the forms the head's presses open (`NewCardForm`, `NewWorkflowForm`), the page that asks for a token (`main.tsx`) and the file viewer's body
  (`ViewedFile`, in the sheet `ViewerSheet` opens at once) are `lazy`, each under the shape of what is coming. What the frame itself draws or opens on a press is loaded by
  `loadedLater` (`components/frame`), which draws `NotLoaded`, a press that loads the page again, where its code does not come: a tab left open across a
  release asks for scripts the server no longer has, and a bare `lazy` there takes the whole board down (`test/e2e/pages/009-part-gone.ts`). Also, a route's loader, `validateSearch` and pending component take nothing from a page's module (`lib/routeLoads.ts`
  holds the loaders), nor does anything else a route file writes outside its component, which stays in the entry: a page's list of kinds is in `lib`
  (`blocks.ts`, `receipts.ts`). A module is dropped from the entry where none of its exports is used, since `package.json`'s `sideEffects` names the only
  files that act by being imported: name there a new one that does. The first load is two scripts, the installed packages and the board's own code
  (`FIRST_LOAD`, `vite.config.ts`), so a release that changes the board alone sends the second; `trimmed.ts` leaves out of it a served field's description and
  React Aria's strings in every language but English. `node tools/store-measure/entry.ts` says what it holds, by package and by page. The router's plugin splits `pendingComponent` too (`vite.config.ts`), and a PostCSS plugin there ships each font face as woff2
  alone. `test/e2e/pages/008-home-files.ts` refuses a run page's chunk among Home's preloads, the words of a part Home does not draw
  in its scripts, and a woff in the stylesheet.

- What a place draws of a read is `readShown` (`lib/readShown.ts`, proved by `contracts/read-shown.contract.ts`): nothing, trouble, reading,
  rereading or content, where an earlier answer is kept while the next is read (`placeholderData`) and "nothing" may be said. The words
  beside kept content come from the answer held, not from what was just asked: a stats body takes its range from `useStatsView`'s `held`
  (`lib/useStatsView.ts`), and `CheckOutput` keeps the page and the search its lines were read with. The audit's Who and the welcome's
  folder field ask once their text has settled (`lib/useSettled.ts`).

## Node tests of `src`

- `assert.deepEqual(x, [])` from `node:assert/strict` narrows `x` to `never[]` after it: assert on its length, or compare a copy.
- No directory import in a module a test reads (`./api` is a folder Node refuses): a helper a test reads uses file imports only.

## The board's traps

What no test of the board refuses, and the next author pays for again: what its tools do. Those of an e2e page are in *Writing an
e2e page*.

- The board's route files carry a `$` (`runs.$runId.tsx`), TanStack's mark of a parameter. A read-only step has `git diff` and
  `git grep` refused for any spelling of one: name the file by a pathspec with `?` where the `$` is, single-quoted
  (`'apps/web/src/routes/runs.?runId.tsx'`), since git matches a pathspec as a glob.

### The kit, the look and the colours

- A component the kit lacks is written beside it, under the board's own rules.
- A named container variant (`@lg/page:`) matches nothing outside its container: a part drawn in her sheet, or in a sheet the kit
  portals over the window, takes its narrow layout, and a sheet's own width stays the window's (`sm:`, kept in `page-room.test.ts`).
- A flex item whose basis is `auto` asks for its whole max-content width, its longest unwrapped line included: give a line that is cut
  or wraps by design `contain-inline-size`, so the item asks only for what must read whole.
- Adding a component of `apps/web/src/components/ui` or `apps/web/src/components/ai-elements` again overwrites the edits that put it on
  React Aria (the sidebar's `ul` menu, `showCloseButton={false}`, shiki's fine-grained build), and brings back comments the guards refuse.
- A kit dialog or modal sheet grows out of its press by a transform, so what it holds is drawn small as it opens and
  `getBoundingClientRect` says no place of its own: what scrolls a body as it opens reads `laidOutIn` (`packages/ui/src/facts/laidOut.ts`).
- A kit pop-up stays for the moment it takes to roll up: what it holds is kept until it has gone, never emptied as it closes
  (`QuestionPopover`), and it hands the focus back a frame after, so an e2e waits for the focus on its button before it presses that again.
- The kit's morph takes the press's own ground and the panel's first painted element, and a cut has neither (a `CutPress` is transparent, a
  `CutFrame`'s first paint is its edge): `CutDialog` bevels the panel itself by a recipe, and what grows from the yellow press, a sheet or a
  dialog (`fromYours`), wears `from-yours`, which sets the colour by the kit's own name (`packages/ui/styles/moving.css`). A kit update that renames one is caught by
  `test/e2e/motion.test.ts`.
- The kit has no adapter for TanStack Router: an `href` on one of its buttons, chips or menu items loads the page whole.
- `npx shadcn@latest add <component>` installs no `react-aria-components`: the board already depends on it, and a registry whose
  components sit on it says so in no install the CLI runs, so a fresh dependency of a component you add is yours to add.
- A weight the board wants on a role's text sits on the element that carries the role, never on a parent, which the role overrides. The
  guard that refuses a weight written beside a role reads one quoted class string at a time (`dressed`, `apps/web/test/type.test.ts`),
  so a `font-bold` on a parent of a `text-label-large` is refused by nothing and loses its weight all the same.
- A colour means one of four things on the board (`yours`, `alive`, `rest`, `failure`): a use that means none of them is rest or
  plain ink; a caution is failure for a write refused, yours drawn light for what a person weighs, rest for a note. Selection, state
  and focus are ink: the theme's `secondary` and `tertiary` are, and the focus ring is the kit's `ring`, which the theme declares from
  `secondary`. Every ring is `focusRing()` (a hand-written one is refused, `apps/web/test/rings.test.ts`); where an ancestor holds the focus
  (a React Flow node) or a descendant does (a stretched link), the trigger goes through it: `focusRing({ className: 'in-focus-visible:outline-solid' })`,
  `'has-[[data-card-link]:focus-visible]:outline-solid'`.
- Classes merge through `cn`, the kit's own, which knows its scales: a `leading-*` written before a role in one merge is dropped, so write
  it after.
- A ground on a child of a cut frame (the kit's `Card`, a table `Row`) paints the cut over, so it is given none (`bg-transparent`), and
  no clip goes on what holds content or takes the focus. The kit paints an interactive row's hover, pressed and focus states as its
  ground too: a table that ends its frame takes `TableAtCut`, which paints them for the row at its foot on a layer of its own in the
  cut's shape.
- A kit `Cell truncate` shows its children again in a tooltip: a cut cell that holds a link cuts the link itself (`block truncate`, a
  `title`), never the cell.
- A foot's button needs `ml-auto` only once the foot wraps: two children under `justify-between` stand apart on one line without it, so
  its proof draws the card narrow.
- The grain is `apps/web/src/components/look/grain.css`, each tile written once and percent-encoded whole — the build's minifier refuses a
  raw `<svg` in a custom property — and worn by a part that writes `data-grain`: `label` whole on a label, `quiet`, a third of the
  frame's former weight (the owner's pick of 2026-11-25), on a cut frame's ground layer, clipped with it, and none on a frame inside
  another, which `CutFrame` knows from a context it provides, so grain never doubles (`test/parts.test.ts`).
- Text dimmed by an `opacity` falls under 4.5:1: sink a card into the page (`bg-background`) or use the muted ink instead.
- A text that stands on `ScanLines` is `unmeasured` by the contrast measure, its ground being an image, and an unmeasured text is never
  refused: a page of the look measures through `contrastHolds` (`apps/web/test/e2e/runs-contrast.ts`), which flattens the ground first. A
  grain is the one image it reads: a tile of one colour, measured plain and at its far 2% (`GRAIN_TAIL`, a row said `grained`), and a cut
  frame's ground is read from its `data-cut-ground` layer, no ancestor of its content (`readerIn`, `apps/web/test/e2e/contrast.ts`). A
  text given a `background-image` is unmeasured too (`PageName` in `look/Plate.tsx`).

### The browser: Playwright, React Flow and React Aria

- A form of one text field whose only button turns to `type="button"` while it waits, as React Aria's `isPending`
  turns it, is still submitted by Enter in the field: the kit's `isLoading` and `usePressOut` keep the type and cancel the click the browser makes of that Enter.
- A pending `CutPress` is `aria-disabled`, not disabled: a story asserts `toHaveAttribute('aria-disabled', 'true')`, since `toBeDisabled` reads
  the native attribute alone.
- A straight SVG edge path fails `toBeVisible()`: count edge paths instead.
- Drag with `page.mouse` (down, `move(…, { steps: 12 })`, up), never `dragTo`: React Flow moves a node from the second pointer move, and
  a handle has `pointer-events: none` until a drag starts (`drawEdge` in `canvas.ts`). In the browser tools, synthesize mouse events a few
  milliseconds apart from `browser_evaluate`.
- Press a node the canvas clips at a point the canvas shows, never at its
  own middle: Playwright scrolls a middle out of view into it through React Flow's wrapper, which React Flow scrolls back on its `scroll`
  event, and a press that straddles the two lands on another node or on none.
- React Flow sets `pointer-events: none` on a node neither draggable nor selectable, and a click on it lands on the pane: a node that is
  pressed gives them back in its `style`.
- The runs graph (`run/RunsGraphCanvas.tsx`) computes every shape and measures none: a link's ends come from the zoom in the render that draws the
  run it ends on (`lib/runsGraphPlaces.ts`), so nothing asks React Flow to read a node again. A new line on `Run`'s card at md is counted in
  `CARD_WORDS` there, or the card is cut by its place. The `Run` in a place is `inert`, since the whole place is one button: a control or a
  tooltip put in it is never reached, and the action of a picked run stands beside it. A press is ended by `pointercancel` once the view moves under
  it (`callOffPress`), or React Aria picks the run a drag began on. Under 920 px of room the minimap stands beside the legend, under the graph. Under 580 px a
  picked run's card is as wide as the room and at its own size, inside its place, its steps at XS (`pickedWideOf`, `Run`'s `tight`).
- React Flow drops the handles of a node handed to it anew with no `measured`, and every edge on it with its button, until it measures the node
  again: a canvas whose edges are pressed hands each node its size back (`BuilderCanvas` in `WorkflowBuilder.tsx`).
- React Flow's `nodeTypes` and `edgeTypes` are module constants, and each `ReactFlow` has an `id` of its own, which scopes its marker
  ids; `defaultMarkerColor={null}` lets the stylesheet colour a marker.
- Chromium writes a console error, `Failed to load resource`, for every 4xx: a page expecting one refusal allows that line too.
- Playwright reports neither `requestfinished` nor `requestfailed` for a request a navigation leaves behind (`track` in `checks.ts`).
- `hasText` reads `textContent`, which puts no space between elements: put `{' '}` between a label and what follows it.
- A React Aria switch, checkbox or radio is clicked through its `<label>`; a sheet is closed with its
  Close button, not Escape.
- Playwright presses what has kept its box for two frames, and a part does between two moves (a panel that grows, a sheet that slides out,
  a read that comes in above or beside it): the press is then let go beside the button and does nothing. A helper that presses, or opens
  what is pressed next, waits for the part to be at rest first (`atRest`, `apps/web/test/e2e/checks.ts`; the helpers of
  `apps/web/test/e2e/board.ts` do, or say in their doc why not). A tab's panel is one: it stands still 12 pixels off its place while the
  old one leaves, then slides in, so a pointer rested on a small figure of it is left beside it (`openRunsTab`).
- A full-page screenshot can lay the page out a pixel wide for a moment, and a canvas's frame then measures 0 tall: watch a
  frame's size on both axes (`useFrameSize`) before aiming a view at it.
- A line that `truncate`s in a node holds about thirty characters: say the short form there, the whole sentence in its `title`, and prove
  it is read whole with `expectUncut`.
- A box the browser lays between two pixels is drawn from the next whole one, and `boundingBox` carries float noise: a test that reads a
  pixel beside an edge rounds past it (`edgesOf` in `apps/web/test/e2e/pixels.ts`).
- A table cell's `scrollWidth` does not grow with a `nowrap` text that runs out of it: measure the text's right edge against the cell's
  own room (`expectRoom` in `apps/web/test/e2e/pages/052-runs-pages.ts`).
- The kit's `xsmall` icon button answers 8 pixels beyond its box, and of two targets that overlap the later in the document wins: in a
  40-pixel row a copy control answers from 24 above its centre to 16 below (`finger` in `apps/web/test/e2e/pages/050-runs.ts`).
- Beside an id, the copy control's glyph is the look's own, 12 pixels whatever size the kit hands it, and its button is pulled in around it
  (`packages/ui/src/parts/CopyPress.tsx`): its target reaches what stands 4 pixels over it, so a card's title is raised (`relative z-10`) to keep its box,
  and a row in flight keeps 16 pixels between its title and its id.
- The window never scrolls: an e2e scrolls and measures `main[data-frame-page]` (`scrollFrame`, `frameScrolled`, `widthPast` of
  `test/e2e/board.ts`), never `window.scrollY` or `documentElement.scrollWidth`; `widthPast` reads two frames on,
  since a window just resized still holds its old layout, the sidebar docked; React Aria's overlays lock the root, which has no lane.
- The e2e's Chromium hides every scroll bar, so no bar takes room or is in a picture: a bar is asserted and pictured in a browser from
  `launch('classic')` (bars that take room) or `launch('overlay')` (bars that float), `apps/web/test/e2e/visit.ts`.
- The theme sets `scrollbar-color` on the root, which in Chromium hides every `::-webkit-scrollbar` rule: the board's `:root` reverts it
  to the base layer (`revert-layer`), whose rules draw the bar. The window's bar takes its parts from `body`, and no selector on the
  root's attribute reaches it: the thumb reads an inherited property (`--bar-ink`). A bar already laid out keeps its track under a style
  added later.

### Motion

- A recipe for the whole board is given to the kit in `MotionRoot` (`RECIPES`, `look/MotionRoot.tsx`, by the kit's `RecipesProvider`), which
  the root route and every story's stage hold. `ChoiceGroup` gives its own, `choiceRecipe` (`packages/ui/src/parts/choice.recipe.ts`), to its buttons
  by `ButtonRecipeContext`, which wins over `MotionRoot`'s for what is under it, and `SectionTabs` gives `chipTabsRecipe` and `StripTabList` `stripTabsRecipe` (`look/tabs.recipe.ts`) to their tabs by `TabsRecipeContext`. `MotionRoot` draws a FAB and what grows in place (`look/grow.recipe.ts`) every switch (`look/switch.recipe.ts`) and every field of a form, the kit's own in the look's cut (`ui/parts`, `packages/ui/src/parts/field.recipe.ts`), gives the tag the meanings' colours (`look/tag.recipe.ts`), turns a fold's chevron by its own fold alone (the kit's turns by any open fold around it), and holds a table's and a grid list's rows
  by `ButtonRecipeContext`, which wins over `MotionRoot`'s for what is under it, and `SectionTabs` gives `chipTabsRecipe` and `StripTabList` `stripTabsRecipe` (`look/tabs.recipe.ts`) to their tabs by `TabsRecipeContext`. `MotionRoot` draws a FAB and what grows in place (`look/grow.recipe.ts`) and every switch (`look/switch.recipe.ts`), gives a loading button its glyph and its words (`look/pending.recipe.ts`), turns a fold's chevron by its own fold alone (the kit's turns by any open fold around it), and holds a table's and a grid list's rows
  by `ButtonRecipeContext`, which wins over `MotionRoot`'s for what is under it, and `SectionTabs` gives `chipTabsRecipe` and `StripTabList` `stripTabsRecipe` (`look/tabs.recipe.ts`) to their tabs by `TabsRecipeContext`. `MotionRoot` draws a FAB and what grows in place (`look/grow.recipe.ts`) and every switch (`look/switch.recipe.ts`), gives the tag the meanings' colours (`look/tag.recipe.ts`), turns a fold's chevron by its own fold alone (the kit's turns by any open fold around it), and holds a table's and a grid list's rows
  still, since the kit travels them to another order; a tree's rows travel, and a level that closes keeps them, `inert`, for 200 ms.
- The kit's one bouncing curve, `--md-sys-motion-easing-expressive-fast-spatial`, is the kit's own value: `packages/ui/DESIGN.md`'s reference block
  does not write it, and `test/motion.test.ts` refuses any other curve of the theme that overshoots. On the board only a `ChipGroup`'s
  chips making room show it: every corner is 0, so a button's corners have nowhere to go, and the switch's handle is not drawn.
- A kit `Row` given to `Moving` takes `render` with a plain `tr` (`InboxRow`): the kit's own row is a Motion element too, and two on one
  element cut the leaving row's fade short in about one press of seven. `test/motion.test.ts` refuses one without it.
- The kit's rows are put at their old place and let go within one frame: a test that reads what a person sees reads after the paint
  (`painted`, `test/e2e/motion.test.ts`), not in `requestAnimationFrame`.
- Draw with `m` under `LazyMotion` (`MotionRoot`), never `motion.*`: the lean parts are about 5 kB and the features (`domMax`) load after the first page. A `Moving` under neither `MotionRoot` nor a view's own `MovingRoot` (`packages/ui/src/parts/Moving.tsx`) opens nothing: what comes stays where its motion starts, out of sight.
- Motion takes seconds and numbers, never a CSS variable: `MOTION` copies the look's own times (`--look-go`, `--look-come`) and the theme's `short-4`, and `test/motion.test.ts` refuses a copy that drifts. The same test refuses a duration past 350 ms and any loop it does not name.
- `reducedMotion="user"` still fades opacity, so it is not the switch: `motionOf` is, and under reduced motion nothing moves, fades included.
- A leaving item is `inert`, `aria-hidden` and `data-leaving` from the moment it leaves, so a test or a person reaches only what stays. The longest motion (110 + 180 ms) stays under `idle`'s QUIET_MS (500 ms, `test/e2e/checks.ts`).
- A card's travel is `element.animate` from the card's box, kept in the window as it was pressed, not Motion's `layoutId`: the two pages are
  never drawn together, and a redirect stands between them. The start stands for 3 s, and is taken by its own run alone.
- An arrival is worked out from the ids at the read before (`useArrivals`), never from an item mounting: a list that was empty mounts anew.
  Hand it null while the read is out, or the first read arrives whole, and key what waits by its step or run, never by what it asks. The mark
  goes once the edge and the ring have played, since a part mounted again under it would play them again.
- A count that starts at 0 while its read is out says what nobody knows yet, and would roll as the page opens: `SectionHead` and `Plate` take
  no `count` until the read is in (`HomePage`).
- A table row cannot fold below its content: the Inbox's list rows only fade (`folds={false}`) and the table closes at once. Rows in a cut frame fold their height, since a layout transform would draw them past the frame's edge.
- An empty form is drawn by `useEmptied`, once the last item's exit has played; a list whose view changes (a page, a filter) is drawn again at once, which is what its `view` key does.

### React, Query and the compiler

- The React Compiler skips a function with an optional call inside a `try`: write `.then(ok, fail)` (`copyAndSay` in `packages/ui/src/parts/useCopy.ts`). It skips an
  arrow written as a parameter's default: declare it at module level (`asIs` in `StepForm.tsx`).
- React Aria's `DisclosurePanel` keeps and lays out what it holds while closed: draw a fold's content only while open.
- Call `requestAnimationFrame` as `(f) => requestAnimationFrame(f)`, never off another object.
- A component that draws a `routeLink` renders under `RouterContextProvider` over a memory-history router in a node test, and the markup
  spells React's props (`readOnly=""`); in a browser its Enter navigates only under React Aria's `RouterProvider`, the root's.
- A node test that renders a component imports `./tsx.ts` first, then the component by `await import(…)`.
