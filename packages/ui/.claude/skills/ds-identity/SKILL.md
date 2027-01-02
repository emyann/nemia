---
name: ds-identity
description: "Use when this project's design system is to look like the project: when someone says what identity, brand or look they want, or asks for a colour, a font, a weight, corners, a shape, a variant, elevation, motion, what a press does or dark mode; and for anything in DESIGN.md, the theme folder or the project's recipe file. Writes the project's DESIGN.md from a brief, generates the theme from it, writes the recipes for what tokens cannot say, reads the warnings and wires the entry CSS."
---

# ds-identity: the project's look comes from its DESIGN.md

**The kit is three layers.** *Behaviour*: React Aria's keyboard, focus and
accessibility, kept as it is. *Philosophy*: a design system's spec as the
defaults, Material 3 today. *Identity*: this project's own look on top, said
in its `DESIGN.md`. The philosophy says that something happens and gives a
default; the identity says what it looks like, or turns it off.
This skill is the identity's: what the project looks like, and where that is
written. What Material says is the `ds-spec` skill; building screens is
`ds-build`; taking a new release of the kit is `ds-update`.

The project decides its look in one file, `DESIGN.md` at its root. The kit's
generator turns that file into the theme the components read. Nobody edits a
generated file: the next generation writes it again. And a look is not what
a kit file is edited for: that edit is allowed but priced (the `ds-build`
skill, "What a project may change"), and `DESIGN.md` reaches the look for
free.

`<kit>` below is the kit's folder in this project: the `ds` folder under the
`ui` alias of `components.json` (`src/components/ui/ds` in most projects).
Find it once, then read every `<kit>/…` path with it.

| File                              | Whose   | What it is                                                                 |
| :-------------------------------- | :------ | :------------------------------------------------------------------------- |
| `DESIGN.md`                       | project | The look, as decided. The only file edited                                 |
| `theme/theme.css`                 | project | Generated: the 49 colour roles and the project's own colours in both schemes, the font hooks |
| `theme/theme.v4.css`              | project | Generated: the Tailwind mapping with the project's type, corners, motion   |
| `theme/DESIGN.resolved.md`        | project | Generated: the complete DESIGN.md, every value filled in. Read it, never edit it |
| `<kit>/DESIGN.md`                 | kit     | The kit's neutral default, the starting file. Copied, not changed: an update rewrites it |
| `<kit>/tokens/theme.css`          | kit     | The default theme, what the project shows until it generates its own       |
| `<kit>/tokens/theme.v4.css`       | kit     | The default mapping, and the template the generator writes the project's from |
| `<kit>/tokens/generate-theme.mjs` | kit     | The generator's command                                                    |
| `<kit>/tokens/design-md.mjs`      | kit     | The derivation it runs                                                     |

What every name in a DESIGN.md means to the kit, what is ignored and what is
refused is in `design-md.md`, beside this file
(`.claude/skills/ds-identity/design-md.md`). Read it before writing a role, a
type value or the reference block.

If `<kit>/tokens/generate-theme.mjs` is missing, the whole kit was not
installed: run `npx shadcn add @ds/ds` first.

## 1. Start from a file

If the project has no `DESIGN.md` at its root, copy the kit's:

```bash
cp <kit>/DESIGN.md DESIGN.md
```

If it has one, keep it: it is the project's decision. Never overwrite it with
the kit's, and never write the project's look into `<kit>/DESIGN.md`, which an
update replaces.

## 2. Write the brief into it

**Ask for the identity, not only for colours.** Where the brief does not say,
ask the person, in their words and one question at a time: the colours and
the faces; the corners (rounded, square, cut); what a press does (the kit's
buttons dip and square a little: keep it, change it, or none); and any kind
of button or tag of their own that Material does not name. What a token can
say goes in the front matter below. The rest is written in words under
`## Shapes and variants` and becomes recipes ("What tokens cannot say").
Keep Material's default wherever the person has no wish: an identity is a
few decisions, not a redesign.

Turn the brief into tokens in the front matter, and say why in the prose. The
prose is for people and for the next agent; the generator reads only the front
matter and one CSS block.

- **`name`, `description`**: the project's, not the kit's.
- **`scheme`**: `light` or `dark`, the scheme the written colours belong to. A
  brief that is dark by nature (cyberpunk, a terminal, a cinema) writes
  `scheme: dark`; the light scheme is then derived from the keys. Always
  write it: with none, the generator reads it from the file's ground and
  lists that as assumed.
- **`colors`**: write `seed`: with none, the generator reads it from
  `primary` and lists that as assumed. Add `primary-key`, `secondary-key`,
  `tertiary-key` for the brief's main colours, `neutral-key` to tint the
  surfaces. Then write a role (`primary`, `surface`, `on-surface`, …) only
  where an exact colour matters: a written role holds in the written scheme
  only, a key holds in both. A colour with a meaning no Material role has (a
  success, a player's side) is not forced onto one: name it `<name>-key`
  (`success-key`), and the generator writes its four roles in both schemes
  (`bg-success`, `text-on-success`, `bg-success-container`,
  `text-on-success-container`). An error is not one: it is Material's `error`.
  How to name and pin one: "A colour of the project's own" in `design-md.md`.
- **`typography`**: at least `fontFamily` on `display-large` and
  `body-large`. The first is the brand face (display, headline, title), the
  second the plain face (body, label), and a role that writes no family keeps
  its face's. A role that writes another family takes it (labels in a squared
  face under running text in a reading face): each family is one more font
  the project loads. No `typography` at all means Roboto.
- **`rounded`**: the six corners. Sharp looks lower them all; `full` stays a
  pill unless the brief wants square buttons.
- **`## Reference CSS`** in the body: the corner shape (`--md3-corner-shape`:
  a cut, a notch; `design-md.md` lists the values), elevation (a glow instead of a shadow, a
  hairline, `none`), state layer opacities, easings, durations, and
  `--md3-dark-mode: class` or `system`, and the component tokens a departure
  points at another role (below). `medium-2` times a dialog, a sheet, a drawer
  and a search view as they open, and a snackbar as it rises, `short-4` all of
  them and a cleared badge as they leave; `short-4` times a
  pop-up (a menu, a select's options, a preview card) as it opens, `short-3`
  as it closes; `medium-1` times the tabs' indicator, `short-2` a press and a
  tab's old content, or a calendar's old month or view, as it leaves, then
  `short-4` the new one; `medium-3` times the bounce of a few small parts (a
  button's corners, the switch), and `medium-1` each item of a FAB menu, the
  last after a wait of `short-2`: keep every duration a component uses at
  350 ms or less, `short-2` with `short-4` and `short-2` with `medium-1`
  together too, and every easing free of overshoot but
  `--md-sys-motion-easing-expressive-fast-spatial`, the bounce itself. A look
  that wants no bounce writes a flat curve there
  (`cubic-bezier(0.4, 0, 0.2, 1)`) and edits no component. That
  is the kit's motion rule, and nothing checks it in a project. Reduced motion
  needs nothing here: the kit then draws everything at once. A pop-up is
  clipped 2rem (32 px) outside its box: keep a shadow or a glow within that,
  or it is cut there.
- **`## Where we differ from Material`** in the body: Material gives a project
  a structure (which part does which job, its anatomy, its states, which role
  goes on which surface) and a default look. Keep the first and make the
  second the brief's:
  1. **Follow Material's structure.** Choose parts, states and roles as the
     spec says (the `ds-spec` skill). The kit draws them that way by default.
  2. **Own the values, and the parts Material lacks.** The palette, type,
     corners, elevation and motion are written in this file. A part Material
     does not describe is built in the project beside the kit, from the kit's
     parts, never as CSS laid over a kit part.
  3. **Name every departure, with its reason.** Where a part must take a
     different role than Material gives it (for example, a selected switch in
     the project's text ink, so that `primary` keeps one meaning), point its
     component token at that role in the reference block (`design-md.md`,
     "The body: one reference block", lists the tokens). Then write the
     departure under `## Where we differ from Material`: the part, the token,
     the role and why. A departure the kit has no token for is asked of the
     kit as a general seam whose default is Material's, never as one app's
     look. Until then it is written down as wanted, not patched with CSS.

  One entry a departure:

  ```markdown
  ## Where we differ from Material

  - **Switch, selected track**: `--md-comp-switch-selected-track-color` is
    `on-surface`. `primary` keeps one meaning, the one action of a screen.
  - **Wanted, no token yet: secondary tab indicator** in `on-surface`, for
    the same reason. Asked of the kit.
  ```

  A brief that departs from nothing writes no such section.
- **The prose**: replace the kit's sections with the project's own (Overview,
  Colors, Typography, and whatever the brief needs). Remove what speaks of the
  kit's default.

A DESIGN.md that arrives from elsewhere, or a brief with colour names of its
own, is mapped by you onto `seed`, the keys and the 49 roles, or onto a
`<name>-key` of the project's own where the meaning is not Material's: see
"Colour names that are not the kit's" in `design-md.md`. The other names may stay in
the file. They are ignored and listed as warnings. A file in the format's own
words (no `scheme`, no `seed`, sizes written `title-md` and `rounded.sm`)
generates as it is, with what was assumed listed: take that as a first
drawing, then write `scheme` and `seed` into the file.

## 3. Generate

```bash
npx tsx <kit>/tokens/generate-theme.mjs DESIGN.md --out theme
```

It writes `theme/theme.css`, `theme/theme.v4.css` and
`theme/DESIGN.resolved.md`, and prints one line naming them with the number of
warnings, and the project's own colours when it names any: a name there that is
a misspelt Material key (`primry`) is to be corrected. Record the command once in the project's `package.json`, with the
real path in place of `<kit>`:

```json
{ "scripts": { "theme:generate": "tsx <kit>/tokens/generate-theme.mjs DESIGN.md --out theme" } }
```

Never pass `--out <kit>/tokens`: those are the kit's files and an update
writes over them.

## 4. Read the warnings

Each `warning:` line on stderr is something the file says that is not in the
theme, or a pair that reads badly. They are also in `## Generator warnings`
at the end of `theme/DESIGN.resolved.md`. For each one, decide:

- **an unknown name** (`colors.brand-pink`, `typography.h1`, `rounded.pill`):
  map it to a name the kit reads, make it a colour of the project's own
  (`brand-pink-key`), or leave it and say it is ignored. A `<name>-key` listed
  here has a name that is not free: the line says why, choose another;
- **assumed** (`scheme`, `colors.seed`): the file wrote none and the kit read
  it from the token the line names. Write the key into DESIGN.md, the value
  the line gives or the one the brief means;
- **a value with no variable** (a tracking on a role Material gives none):
  not applied; drop it or accept it. A weight is applied on every role;
- **poor contrast**: a written role under 4.5:1 against its pair. Fix the
  role or write its partner. Do not leave it;
- **the reference block was not read**: fix the heading, the `css` fence or
  the `:root` selector.

Exit code 1 with nothing written means the file was refused: no front matter,
no `scheme` and no `background` or `surface` to read one from, no `seed` and
no `primary`, a colour that is not a hex, or a type value, a
corner, a family or a reference value that is not one value of its kind (a
size with no unit, an easing written as a `var()`). The message names the
token and says what to write.

Then lint both files with the format's own linter:

```bash
npx designmd lint DESIGN.md
npx designmd lint theme/DESIGN.resolved.md
```

Both must end with `"errors": 0`. The linter's `missing-primary` warning on
`DESIGN.md` only says the file writes keys and no `primary` role: the kit
derives it, and the resolved file has it.

## 5. Point the entry CSS at the theme

The whole install writes nothing into the entry CSS, at a first install or
at an update: the theme is whatever that file imports. Replace the kit's two theme imports with the project's (paths
are relative to the entry CSS; here it is `src/index.css`):

```css
@import "tailwindcss";
@import "../theme/theme.css";
@import "../theme/theme.v4.css";

@custom-variant dark (&:where(.dark, .dark *));
```

- Before a theme of its own, the same two lines import
  `<kit>/tokens/theme.css` and `<kit>/tokens/theme.v4.css`. Import one pair,
  never both.
- Every `@import` stays above any other at-rule. Vite drops an `@import` that
  comes after `@custom-variant` or `@source`, silently.
- With `--md3-dark-mode: class` hold one `@custom-variant dark` line, exactly
  as above, and switch by putting `dark` on `<html>`. A project initialised
  by shadcn has `@custom-variant dark (&:is(.dark *));`, which misses the
  element that carries the class: replace it. With `system`, remove the line
  altogether: Tailwind's `dark:` then follows the system setting, as the
  theme does.
- If the project has stock shadcn components (`bg-background`, `bg-card`,
  `border-border`), they read the theme through the bridge, a file imported
  right after `theme.css`: `@import "<kit>/tokens/bridge-shadcn.css";`, with
  the real path. A project with none leaves it out.
- A `:root` or `.dark` block in the entry CSS itself comes after every import
  and wins over it. An install of 0.3.0 or earlier wrote the bridge there
  (references such as `--background: var(--md-sys-color-background)`, lines
  such as `--ring: var(--ring);` inside `@theme`, four `--radius-*` lines):
  delete them and import the bridge file instead. If either block holds a
  `--md-sys-color-*` value, or the file has an `@theme inline` block setting
  `--color-primary` and the like, it is from an older install still and
  overrides the theme: delete those declarations too. The same goes for the
  bridged names under a `@media (prefers-color-scheme: dark)` rule of the
  project's own: the theme owns both schemes.
- Load the font the theme names (see "Fonts go through a hook" in
  `design-md.md`). The theme does not fetch it.
- Tailwind scans markdown: if junk utilities appear, exclude the theme
  folder's `.md` with `@source not "../theme/DESIGN.resolved.md";`.
- If the entry CSS scans the source folder the kit is in, exclude the kit's
  files that are not components, each with `@source not` and the real path
  in place of `<kit>`: `<kit>/tokens`, `<kit>/DESIGN.md`,
  `<kit>/RELEASE.json`, `<kit>/changed.mjs`, `<kit>/LICENSE`, and the
  `releases` folder beside them where an adapter or the preset brought one.
  The theme files still reach the build through the imports. Leave
  `<kit>/utils.ts`, `<kit>/motion.ts` and `<kit>/glide.tsx` scanned: they hold
  the focus ring's classes, and the motion of the overlays, the press and the
  chips.

Build the project, then look at it in both schemes.

### See every component under the theme

The project's own pages show the components it uses. The kit's catalog shows
all of them, and it can draw them under this project's theme without the
theme leaving the browser:

1. Open the catalog. It is served at the root of the address the kit was
   installed from: take the `@ds` entry of `registries` in the project's
   `components.json` and cut it before `r/{name}.json`. Add
   `?path=/story/md3-your-theme--page` to land on the page
   **MD3 / Your theme**. If nothing is served there yet, or to work offline,
   run `npm run storybook` in a checkout of the kit's own repository and open
   the same page.
2. Hand it, by the picker or by dropping the files on the page, either
   `theme/theme.css` and `theme/theme.v4.css` together (from the project's
   `theme/` folder), or the project's `DESIGN.md` alone. One of the two
   stylesheets alone is refused: the theme is both.
3. Open any story. Switch light and dark with the toolbar's **Theme**; the
   toolbar's **Preset** reads "Your theme (handed)" while the theme draws,
   and Preset → Material shows the kit's default again for comparison.

Tell the person what the page says it does not do: it loads no font (a family
the theme names draws only if the machine has it, else the stack behind it),
and it obeys the toolbar for dark whatever `--md3-dark-mode` says. Handed a
`DESIGN.md`, the page lists the generator's warnings, contrast included; read
them as in step 4. Nothing is uploaded: the files are read in the browser and
kept in its storage until "Forget this theme".

## 6. Keep it true

Commit `DESIGN.md` and the three files in `theme/` together. In the project's
CI, run `theme:generate` and fail on a diff of `theme/`, so the theme is
always its DESIGN.md's.

Keep `## Where we differ from Material` in step with the reference block: a
component token written there has its entry, an entry whose token is taken
out goes with it, and a wanted departure the kit has since given a token is
moved onto it.

## What tokens cannot say: the recipe file

**One corner shape for the product is a token**, not a recipe: a cut, a notch
or a bevel is `--md3-corner-shape` in the reference block, and Card, Tag, the
dialogs and the FAB wear it with nothing else written. A button wears it in its
shape `square` alone, since a full corner that is cut is a sliver: make
`square` the default in `extendButtonRecipe` and `extendIconButtonRecipe`. A
table takes its frame's corner from `--table-corner`.

A recipe is for what differs on one component (a tag cut at one corner), and
for a component that does not read the token yet (the fields, chips, menus,
sheets, snackbars and button groups among them). A pressed shape or none, a
variant of the project's own, another default: `DESIGN.md`'s front matter has
no field for them either, and the generator does not read them. They are
written twice, in this order:

1. **In words, in `DESIGN.md`**, under `## Shapes and variants`: one line a
   value, as a person would say it ("Buttons: two opposite corners cut 12 px,
   6 px when pressed. No dip under a press. `quiet`: a grey button for
   secondary actions; in `error` its label turns red."). This is where the
   person, and the next agent, read what the product looks like.
2. **As a recipe, in a file of the project's**, outside the kit's folder and
   outside `theme/` (`identity.tsx`, beside the project's providers), with the
   names declared in a `.d.ts` and all the recipes given once at the root, by
   `RecipesProvider` (`<kit>/recipes-provider.tsx`):

   ```tsx
   // kit.d.ts: the kit's components, by the path the project imports them from
   declare module "@/components/ui/ds/components/Button" {
     interface ButtonShapes { cut: true }
     interface ButtonVariants { quiet: true }
   }
   declare module "@/components/ui/ds/components/IconButton" {
     interface IconButtonShapes { cut: true }
     interface IconButtonVariants { quiet: true }
   }
   // The box of every field: one recipe, one place for its names.
   declare module "@/components/ui/ds/components/field-recipe" {
     interface FieldShapes { cut: true }
     interface FieldVariants { quiet: true }
   }

   // identity.tsx: a client file, since a recipe is a function
   "use client";

   const cut =
     "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel] data-pressed:rounded-tr-[6px] data-pressed:rounded-bl-[6px]";

   const button = extendButtonRecipe({
     variants: {
       shape: { cut },
       variant: {
         quiet: { base: "bg-surface-container-high text-on-surface", stateLayer: "bg-on-surface" },
       },
     },
     compoundVariants: [
       { variant: "quiet", color: "error", class: { base: "text-error", stateLayer: "bg-error" } },
     ],
     defaultVariants: { shape: "cut", press: "none" },
   });

   const iconButton = extendIconButtonRecipe({
     variants: {
       shape: { cut },
       variant: {
         quiet: { base: "bg-surface-container-high", icon: "text-on-surface", stateLayer: "bg-on-surface" },
       },
     },
     compoundVariants: [
       {
         variant: "quiet",
         selection: "selected",
         class: { base: "bg-tertiary", icon: "text-on-tertiary", stateLayer: "bg-on-tertiary" },
       },
       { variant: "quiet", container: "none", class: { base: "bg-transparent" } },
     ],
     defaultVariants: { shape: "cut", press: "none" },
   });

   const field = extendFieldRecipe({
     variants: {
       shape: {
         cut: { container: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]" },
       },
       variant: {
         quiet: {
           container:
             "bg-surface-container-high outline-2 -outline-offset-2 outline-transparent group-data-invalid/tf:outline-error",
         },
       },
     },
     compoundVariants: [
       // The focus, said for each way a field learns of it.
       {
         variant: "quiet",
         kind: ["text", "composite", "segmented"],
         class: { container: "focus-within:outline-primary" },
       },
       {
         variant: "quiet",
         kind: "trigger",
         class: {
           container:
             "outline-solid data-focus-visible:outline-primary group-data-open/tf:outline-primary",
         },
       },
     ],
     defaultVariants: { shape: "cut" },
   });

   // Once, outside the component, never in its render.
   const recipes = { button, iconButton, field };

   export const Identity = ({ children }: { children: React.ReactNode }) => (
     <RecipesProvider recipes={recipes}>{children}</RecipesProvider>
   );

   // the root, beside React Aria's providers
   <Identity>{children}</Identity>
   ```

   The rules, which the comments on `extendButtonRecipe` in
   `<kit>/components/Button.tsx`, `extendIconButtonRecipe` in
   `<kit>/components/IconButton.tsx` and `extendFieldRecipe` in
   `<kit>/components/field-recipe.ts` give whole:
   - A new name is added; a name the recipe has (`round`, `filled`) is
     replaced whole, with the recipe's rules for it: a `filled` of the
     project's says itself what it is in `error`, selected and unselected.
     Only a size keeps its rules (the 48dp target).
   - Write whole class names (Tailwind reads only those) and colours as role
     utilities.
   - A state's effect is inside the value (`data-pressed:`, `data-selected:`,
     `aria-expanded:` while a menu the button opened is open). A shape with no
     pressed corners keeps still.
   - The dip under a press is the `press` axis: `dip` or `none`.
   - Every default is the recipe's: `variant`, `size`, `shape`, `press`, and
     `Button`'s `color`. It reaches the buttons inside the kit's own parts
     too: look at a date picker after changing a default size.
   - A variant of the project's needs a rule for `color="error"`, as above.
   - A connected `ButtonGroup` and a `SplitButton` draw their own corners,
     whatever `Button`'s recipe says. Give each the same constant, or a cut
     button goes back to Material's corners there:
     `extendButtonGroupRecipe({ variants: { shape: { cut: { item: cut } } }, defaultVariants: { shape: "cut" } })`
     and `extendSplitButtonRecipe({ variants: { shape: { cut: { leading: cut, trailing: cut } } }, defaultVariants: { shape: "cut" } })`.
   - A component with no axis is changed through `slots`: a class on a part
     wins over the kit's of the same property and state. A class one of its
     values sets wins over a slot's: change the value.
   - `Checkbox`, `Radio` and `Switch` show the keyboard's focus as their
     state layer, which takes the shape of the part `target`. Never hide it.
   - `field` draws the box of every field (text, number, phone, select, combo
     box, date and time). One field that differs is a rule of it:
     `{ component: "select", class: … }`, which wins over the shared value.
   - A field's variant has the padding and the floating label without writing
     them. It owes its focus, a rule for each way as above, what it is
     invalid, open and disabled, and, if it draws a line the label floats
     onto, the label's background:
     `label: "bg-[var(--md3-field-notch,var(--md-sys-color-surface))]"`.
     Nothing warns of these.
   - A field's shape with a wide corner sets `[--field-inset:2rem]` on
     `container`, so the text and the label start past it.
   - What a component draws beside its box is a recipe of its own, in its
     file: `select` (the menu), `comboBox` (the chips, the menu),
     `numberField`, `phoneField`, `datePicker` (the calendar), `timePicker`
     (the dial), and `pickerDialog` for the pickers' dialog
     (`<kit>/components/picker-dialog-recipe.ts`). So are `imageField`,
     `dropZone`, `searchBar`, `searchView` and `searchViewItem`.
   - A FAB takes no default shape: its corners are `Button`'s shape `fab`
     (`variants: { shape: { fab: cut } }`), which win over corners written in
     a variant `fab`.
   - A card's variant needs a rule for `isDragged: true`, and for
     `elevation: "medium"` and `"high"` where it answers them, or it has the
     one shadow its value gives. It may style the parts of the `CardContent`
     inside it.
   - Where a form's actions stand is data, not a class:
     `extendFormRecipe({ actionsSide: { page: "end" } })`, for `page` and
     `dialog`, each `start` or `end`. The kit's are `start` on a page and `end` in
     a dialog. The order follows the side: the main action is first at the start
     and last at the end.
   - An icon button's variant needs a rule for `selection: "selected"`, or a
     toggle looks the same on and off, and for `container: "none"`, or
     `isContained={false}` changes nothing; a transparent one needs
     `isDisabled: true` too, or it turns grey when disabled. Nothing warns of
     these.
   - An icon button's `square` wears the project's corner shape; `round`, the
     default, never does.
   - A table in a frame with a corner needs that corner as `--table-corner`, or
     the frame cuts its last row's ring:
     `slots: { base: "[--table-corner:var(--md-sys-shape-corner-medium)]" }`. A
     table that resizes takes it on `container`.
   - A tab that is selected and disabled takes your rule for a selected tab:
     follow it with one of `isDisabled: true`.
   - A tag's colour is one entry that works in every variant: it sets
     `--tag-tonal`, `--tag-on-tonal`, `--tag-filled`, `--tag-on-filled`, and,
     where the outline is coloured too, `--tag-outline` and
     `--tag-on-outline`:
     `extendTagRecipe({ variants: { color: { waiting: "[--tag-tonal:#ffe08a] [--tag-on-tonal:#3d2e00] …" } } })`.
     Name it in `TagColors`. Each text colour reads on its ground at 4.5:1.
   - A tag's variant `dashed` reads the outline's two measures, as `outlined`
     does. `stateLayer` is drawn on a link alone (`href`). One cut at a single
     corner wins over the project's corner shape:
     `slots: { base: "rounded-none rounded-tr-[8px] [corner-shape:bevel]" }`.
   - A component whose axis is `selection` has the values `unselected` and
     `selected`: a `selected` of the project's says every part's colour.
   - The shape behind a selected destination is the part `indicator` of
     `bottomNavigation` and `navigationRail`, and `destination` of
     `navigationDrawer`. Give all three the same constant.
   - A side sheet or a floating toolbar has its corners from its form, which
     wins over a slot. Change them with a rule:
     `extendSideSheetRecipe({ compoundVariants: [{ variant: "modal", class: { base: cut } }] })`.
     A bottom sheet's are in its slot `base`: `slots` changes both its forms,
     and a rule is only for the modal one alone.
   - `Dialog` has no key: `dialogContent` is its box (colour, corners,
     elevation, text), `modal` the scrim and the bare panel around it.
     `ContextMenu` has none either: `menu` and `menuItem` draw it.
   - Where your classes clip a part (`overflow-hidden`), put
     `-outline-offset-3` on what takes the focus in it, or the keyboard's ring
     is cut off.
   - For one part of a page, the component's own context
     (`ButtonRecipeContext`, `<Name>RecipeContext`) gives another recipe, and
     wins over the provider.
   - A wrong name throws where the recipe is made; a button given a name
     the recipe lacks, or a colour its variant has no rule for, says so as
     an error in the console. Read the console after writing a recipe.

The components that have a recipe, by the key `RecipesProvider` takes, beside
`field` and the others of the fields (above).
Each is extended with `extend<Name>Recipe`, whose comment, in the component's
file or in the `<Name>View.tsx` beside it, has an example and what its values
may read; `base` is the root. Import it, and declare its names, from the
component's own file.

| Key | File in `<kit>/components/` | Parts beside `base` | Axes |
| :-- | :-- | :-- | :-- |
| `avatar` | `Avatar.tsx` | `image`, `fallback` | none |
| `badge` | `Badge.tsx` | `text` | `color` |
| `bottomNavigation` | `BottomNavigation.tsx` | `list`, `item`, `destination`, `indicator`, `fill`, `stateLayer`, `iconBox`, `icon`, `label` | `selection` |
| `bottomSheet` | `BottomSheet.tsx` | `dragHandle`, `dragHandlePill`, `header`, `content`, `scrim`, `panel` | none |
| `breadcrumbs` | `Breadcrumbs.tsx` | `item`, `link`, `separator` | none |
| `busyRegion` | `BusyRegion.tsx` | `indicator`, `content` | none |
| `button` | `Button.tsx` | `stateLayer`, `content`, `icon`, `label` | `variant`, `size`, `shape`, `color`, `press` |
| `buttonGroup` | `ButtonGroup.tsx` | `item`, `button`, `iconButton` | `size`, `shape`, `press` |
| `card` | `Card.tsx` | `stateLayer`, `content`, `media`, `header`, `headline`, `supportingText`, `actions` | `variant` |
| `carousel` | `Carousel.tsx` | `scroller`, `frame`, `track`, `spacer`, `layer`, `item`, `container`, `content`, `stateLayer` | none |
| `checkbox` | `Checkbox.tsx` | `target`, `stateLayer`, `box`, `icon`, `field`, `error` | `selection` |
| `checkboxGroup` | `Checkbox.tsx` | `label`, `supportingText`, `error` | none |
| `chip` | `Chip.tsx` | `row`, `stateLayer`, `label`, `icon`, `checkIcon`, `trailingIcon`, `action`, `remove`, `partLayer` | `variant` (no new name), `press` |
| `chipGroup` | `Chip.tsx` | `label`, `row`, `strip`, `message` | none |
| `copyText` | `CopyText.tsx` | `text`, `button` | none |
| `dialogContent` | `DialogContent.tsx` | `header`, `icon`, `title`, `supportingText`, `body`, `actions` | none |
| `disclosure` | `Disclosure.tsx` | `group`, `header`, `trigger`, `stateLayer`, `leadingIcon`, `label`, `indicator`, `panel`, `panelContent` | `variant` |
| `divider` | `Divider.tsx` | none | `variant` |
| `emptyState` | `EmptyState.tsx` | `content`, `mediaContainer`, `media`, `textContainer`, `title`, `description`, `actionsContainer` | `size` |
| `fabMenu` | `FabMenu.tsx` | `fab`, `fabStateLayer`, `fabIcons`, `fabIcon`, `closeIcon`, `list`, `row`, `connector`, `item`, `itemStateLayer`, `icon`, `label` | `color`, `size`, `shape`, `motion`, `press` |
| `form` | `Form.tsx` | `section`, `legend`, `fields`, `errorMessage`, `actions` | none, and `actionsSide`, below |
| `gridList` | `GridList.tsx` | `item` | none |
| `growSurface` | `GrowSurface.tsx` | `surface`, `head`, `close`, `title`, `body` | none |
| `iconButton` | `IconButton.tsx` | `stateLayer`, `icon` | `variant`, `size`, `shape`, `press`, `container` |
| `inlineAlert` | `InlineAlert.tsx` | `title`, `content` | `variant`, `color` |
| `link` | `Link.tsx` | none | `color`, `underline` |
| `listItem` | `ListItem.tsx` | `stateLayer`, `leadingElement`, `content`, `headline`, `supportingText`, `trailingElement` | `selection` |
| `loadingButton` | `loading-button.tsx` | none: it holds no class | `icon` and `label`, below |
| `loadingIndicator` | `LoadingIndicator.tsx` | `svg`, `container`, `activeIndicator` | `variant` (no new name), and `shapes`, below |
| `loadingLine` | `LoadingLine.tsx` | `indicator`, `label` | none |
| `menu` | `Menu.tsx` | `header`, `divider` | none |
| `menuItem` | `MenuItem.tsx` | `stateLayer`, `leadingIcon`, `content`, `label`, `supportingText`, `shortcut`, `trailingIcon` | `selection` |
| `meter` | `Meter.tsx` | `header`, `label`, `value`, `track`, `activeIndicator`, `remainingTrack`, `stopIndicator` | `color` |
| `middleTruncate` | `MiddleTruncate.tsx` | `start`, `end` | none |
| `modal` | `Modal.tsx` | `overlay` | none |
| `navigationDrawer` | `NavigationDrawer.tsx` | `inner`, `header`, `footer`, `divider`, `headline`, `list`, `destination`, `stateLayer`, `icon`, `label`, `trailing`, `scrim`, `panel` | `selection` |
| `navigationRail` | `NavigationRail.tsx` | `header`, `headerSpace`, `footer`, `list`, `item`, `destination`, `indicator`, `stateLayer`, `iconBox`, `icon`, `text`, `labelBox`, `labelPlace`, `label`, `badgePlace` | `selection` |
| `popover` | `Popover.tsx` | `content` | none |
| `pressable` | `Pressable.tsx` | `stateLayer` | none |
| `previewCard` | `PreviewTrigger.tsx` | none | none |
| `progressIndicator` | `ProgressIndicator.tsx` | `header`, `label`, `value`, `track`, `activeIndicator`, `remainingTrack`, `stopIndicator`, `circle`, `activeStroke`, `remainingStroke` | none; the default of `shape` (`flat`, `wavy`) |
| `radio` | `Radio.tsx` | `target`, `stateLayer`, `ring`, `dot` | `selection` |
| `radioGroup` | `Radio.tsx` | `label`, `supportingText`, `error` | `orientation` |
| `radioTile` | `RadioTile.tsx` | `target`, `text`, `title`, `description` | none |
| `radioTileGroup` | `RadioTile.tsx` | `tiles` | `layout` |
| `relativeTime` | `RelativeTime.tsx` | none | none |
| `rollingNumber` | `RollingNumber.tsx` | `entering`, `leaving` | none |
| `segmentedButton` | `SegmentedButton.tsx` | `segment`, `stateLayer`, `content`, `icon`, `label` | `selection`, `press` |
| `sideScroll` | `SideScroll.tsx` | `arrows`, `arrow`, `scroller` | none |
| `sideSheet` | `SideSheet.tsx` | `header`, `content`, `footer`, `scrim`, `panel`, `track` | none |
| `skeleton` | `Skeleton.tsx` | none | `shape` |
| `slider` | `Slider.tsx` | `label`, `output`, `track`, `segment`, `stop`, `thumb` | `track` |
| `snackbar` | `Snackbar.tsx` | `region`, `content`, `text`, `action`, `actionStateLayer`, `close`, `closeStateLayer` | none |
| `splitButton` | `SplitButton.tsx` | `leading`, `trailing`, `chevron` | `variant`, `size`, `shape` |
| `switch` | `Switch.tsx` | `track`, `target`, `stateLayer`, `handle`, `icon`, `text`, `label`, `supportingText` | `selection`, `labelPosition` |
| `table` | `Table.tsx` | `container`, `header`, `column`, `columnContent`, `columnResizable`, `columnLabel`, `resizer`, `sortIcon`, `body`, `row`, `cell`, `cellText`, `footer` | `density` |
| `tabs` | `Tabs.tsx` | `row`, `strip`, `arrow`, `beside`, `end`, `list`, `tab`, `stateLayer`, `content`, `labelRow`, `iconBox`, `icon`, `label`, `indicator`, `panel` | `variant`, `selection` |
| `tag` | `Tag.tsx` | `stateLayer`, `icon`, `label` | `variant`, `color` |
| `toolbar` | `Toolbar.tsx` | `group`, `fab` | `color` |
| `tooltip` | `Tooltip.tsx` | `content`, `headline`, `supportingText`, `arrow` | `variant` |
| `topAppBar` | `TopAppBar.tsx` | `row`, `leading`, `inlineTitle`, `stackedTitle`, `title`, `subtitle`, `search`, `actions` | `variant` (no new name) |
| `tree` | `Tree.tsx` | `item`, `row`, `stateLayer`, `chevron`, `chevronIcon`, `spacer`, `icon`, `title`, `trailing` | `density` |

Then look at it: the component's stories under the project's theme, a press
and the keyboard ring included, in both schemes. A shape made of
`border-radius` and `corner-shape` keeps the ring, the outline and the
shadow; say in `DESIGN.md` that browsers without `corner-shape` (Firefox 162,
Safari before 27.3) draw it rounded, at the same size. The kit was not tested
in Safari: look at it there. Look too at the text near a large cut: padding
does not follow the corner's size.

Nothing checks that the words and the recipe agree: change both together, in
one commit. For a component with no recipe the look is written under `## Where we differ from Material` as wanted, and asked of the
kit.

### A FAB menu's recipe

`FabMenu` takes one too, under the provider's key `fabMenu`: what its FAB
becomes as the menu opens, how each item is drawn, and a line between them.
The comment on `extendFabMenuRecipe` in `<kit>/components/FabMenu.tsx` gives
the rules whole.

```tsx
const fabMenu = extendFabMenuRecipe({
  slots: {
    list: "pe-10", // room beside the items for the lines
    // From the middle of the item's edge, across and down to the FAB. It
    // comes with its item, on the same wait, and stays whole until its item
    // has left: it then waits for the item's own wait and fade.
    connector:
      "absolute start-full top-1/2 w-3 h-[calc(1.75rem+var(--fab-menu-index)*3.75rem+0.5rem)] border-t border-e border-outline transition-opacity duration-short-3 ease-standard delay-[calc(var(--md3-duration-short-2)*var(--fab-menu-rank))] motion-reduce:transition-none motion-safe:data-exiting:opacity-0 motion-safe:data-exiting:duration-short-1 motion-safe:data-exiting:delay-[calc(var(--md3-duration-short-2)*var(--fab-menu-rank)+var(--md3-duration-short-3))]",
  },
  variants: {
    shape: {
      round: {
        fab: "rounded-none rounded-tr-[16px] rounded-bl-[16px] [corner-shape:bevel]",
        item: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]",
      },
    },
    motion: {
      grow: {
        fab: "transition-[border-radius,background-color,color] duration-short-4 ease-standard motion-reduce:transition-none",
        item: "transition-opacity duration-short-3 ease-standard delay-[calc(var(--md3-duration-short-2)*var(--fab-menu-rank))] motion-reduce:transition-none motion-safe:data-exiting:opacity-0",
      },
    },
  },
  compoundVariants: [
    // Open: the cut closes and the colour changes.
    {
      state: "open",
      class: {
        fab: "rounded-tr-[0px] rounded-bl-[0px] bg-tertiary text-on-tertiary",
        fabStateLayer: "bg-on-tertiary",
      },
    },
    { enters: true, class: { item: "motion-safe:starting:opacity-0", connector: "motion-safe:starting:opacity-0" } },
  ],
});
```

- **Parts**: the table above has them all. `row` is an item's place, which
  keeps still; `connector` is drawn beside the item only where it has a class,
  and takes no pointer.
- **Values**: `color` (`primary`, `secondary`, `tertiary`, and the project's,
  named in `FabMenuColors`), `size` (the FAB's: `small`, `medium`, `large`),
  `shape` (`round`), `motion` (`grow`, `none`) and `press` (`dip`, `none`).
  A colour says all four of `fab`, `fabStateLayer`, `item` and
  `itemStateLayer`.
- **States**, which only a rule names: `state: "open"` and `"closed"`, and
  `enters: true` for where an item comes from. A menu that is closing is
  `closed` already: its items and connectors carry `data-exiting`. Open, the
  FAB is 56dp unless a `state: "open"` rule gives another width and height.
- **An item's place**: `--fab-menu-index` counts the items between it and the
  FAB (0 for the nearest), for a length; `--fab-menu-rank` goes from 0 to 1,
  for a delay. The connector's height in the example is half a 56dp item, then
  60dp an item (56 and the gap of 4), then the 8dp over the FAB: an item of
  another height or a label that wraps needs its own sum.
- **Motion**: `defaultVariants: { motion: "none" }` opens and closes at once.
  For another curve alone, `slots.base` sets
  `[--md-sys-motion-easing-expressive-fast-spatial:cubic-bezier(…)]`. A
  replaced `grow` is each part's whole transition, the shadow and the dip
  included, and needs its own `enters: true` rule. Keep each delay and its
  duration at 350 ms together: the items stay until the last connector has
  gone.

### A grow surface's recipe

**A grow surface's look goes on `surface`, never on `base`**: its corners,
colour, outline and shadow are what grows out of the trigger. A surface of
another colour also says it to the fields it holds, on `base`:
`[--md3-field-notch:var(--md-sys-color-surface-container)]`.

### A warning

**The kit's inline alert has `error` and `neutral`**, since Material has no role
for a warning. A project that warns adds it in two places. In `DESIGN.md`, a
static colour, `warning-key`, which gives its four roles in both schemes. In the
recipe file, one entry, which works in both variants:

```tsx
const inlineAlert = extendInlineAlertRecipe({
  variants: {
    color: {
      warning:
        "[--alert-ink:var(--md-sys-color-warning)] [--alert-container:var(--md-sys-color-warning-container)] [--alert-on-container:var(--md-sys-color-on-warning-container)]",
    },
  },
});
const recipes = { button, iconButton, inlineAlert };
```

Name it in `InlineAlertColors`. `success` and the like are added the same way.

### The wait of a loading button

**What a `Button`, an `IconButton` and a `Switch` show and say while `isLoading`**
is chosen once; a switch shows it on its handle. Ask whether the project waits with a mark of its own, and in which words
and language. Write both under `## Shapes and variants` ("Waiting: our ring,
\"Working…\"."), then add them to the recipe file:

```tsx
const loadingButton = extendLoadingButtonRecipe({ icon: OurRing, label: "Working…" });
const recipes = { button, iconButton, loadingButton };
```

- `icon` is any icon component that takes a `size` and draws in
  `currentColor`. It wins over the loading indicator's shapes. Left out, a
  loading button draws those shapes where the project chose some, else a round
  arc.
- The kit lays no animation over it: the component turns or fades by itself, and
  is still under reduced motion by itself (`motion-reduce:animate-none`).
- `label` is what a screen reader hears by default, "Loading" where none is
  given. One button's `loadingLabel` wins.

### The loading indicator's shapes

**The loading indicator's shapes** are chosen the same way. Material's
indicator morphs through seven shapes; a project may keep one, or a few in its
own order. Ask which, write it in words under `## Shapes and variants`
("Loading: the sunny shape alone, turning."), then add it to the recipe file:

```tsx
const loadingIndicator = extendLoadingIndicatorRecipe({ shapes: ["sunny"] });
const recipes = { button, iconButton, loadingIndicator };
```

- The seven names, in Material's order: `soft-burst`, `9-sided-cookie`,
  `pentagon`, `pill`, `sunny`, `4-sided-cookie`, `oval`. There is no eighth
  here. A glyph of the project's own is for its loading buttons alone
  (`loadingButton`); in `LoadingIndicator` it is asked of the kit.
- One shape turns without morphing. A shape with many equal sides (`sunny`,
  the cookies) hardly seems to turn at 24 px, nor at the 20 px it has in a
  small button: look at it at the size used.
- Put first the shape that could stand alone: it is what reduced motion
  shows, still, and what Safari turns without morphing.
- One indicator chooses for itself with `shapes={["pill", "oval"]}`.
- The choice reaches every loading `Button`, `IconButton` and `Switch` (`isLoading`)
  under the provider: a link, a toggled `Button`, a FAB and a dialog's actions
  too. The shapes stand in the
  icon's place, at its size (20 px in the two smaller sizes) and in the
  button's own colour. A recipe that changes only the indicator's
  colours gives the buttons Material's seven. `loadingButton`'s `icon` wins over
  them all.
- With no `loadingIndicator` in the recipes, a loading button keeps its round
  arc, while `LoadingIndicator` draws Material's seven. To have the seven in
  the buttons too, give `loadingIndicatorRecipe` itself, from
  `<kit>/components/LoadingIndicator.tsx`.

## After a kit update

Taking the update is the `ds-update` skill. What it leaves to this one: a
project with a theme of its own generates it again (`npm run
theme:generate`), lints both files and reads the diff of `theme/`, which is
what the update changed in its look; and a project with a recipe file reads
the release's notes for a renamed part, axis or value.

## The project's design system in Claude

Claude can hold a design system for a project, and apply it when it designs.
When the person asks for one, or asks why a design does not look like the
project:

- **It is the project's own, built from this project**: the components in
  `<kit>/`, the theme folder and `DESIGN.md`. The kit publishes none, so
  there is none to look for or to install. One shared by the kit would wear
  the kit's neutral look and change with the kit's releases.
- **The look goes one way**: `DESIGN.md`, then the generator (step 3), then
  the design system. A look found while designing is written into
  `DESIGN.md` first (step 2) and generated; the design system is then
  updated from the project. Never copy values from a design back into the
  theme folder.
- **Update it when the project's look or its kit changes**: after step 6,
  and after "Taking a kit update". It does not follow the project by itself,
  and the person chooses when.
- **How it is created and updated is Anthropic's to say, and it moves.**
  Read [Set up your design system](https://support.claude.com/en/articles/14604397) on Anthropic's help centre and
  follow the route it gives for a design system that lives in code. The
  same page says which plans have one.

What the kit gives the one who builds it, and what it leaves to them:

- **From this project**: `<kit>/`, with `<kit>/index.ts` the entry every
  component is exported from, and the version held in `<kit>/RELEASE.json`
  (`version`); the look in `theme/theme.css` and `theme/theme.v4.css`,
  generated from `DESIGN.md`, every value filled in in
  `theme/DESIGN.resolved.md`, and the faces the entry CSS loads.
- **The kit's stories are not in this project**: the registry installs the
  parts, not their stories. They are in the kit's repository at the tag
  `v<version>`, `<version>` from `<kit>/RELEASE.json`. The repository is
  read from the `@ds` entry of `registries` in `components.json`:
  `https://<owner>.github.io/<name>/r/{name}.json` is
  `https://github.com/<owner>/<name>`. A shallow clone of that tag
  (`git clone --depth 1 --branch v<version> …`) holds them as
  `stories/<category>/<Component>.stories.tsx`, titled
  `MD3/<Category>/<Component>`, importing the kit by
  the kit's package name and a path, `<package name>/<path>`, which is
  `<kit>/<path>` here. `stories/blocks/` shows
  blocks the install does not bring; `stories/interactions/` holds
  behaviour tests, not cards. After a kit update, read them at the new tag.
- **The guideline text is the doc comment** over each component
  `<kit>/index.ts` exports: the kit requires one on every exported
  component.
- **The parts are written for React 19.** Those that declare `ref` among
  their props take it as a prop. Where a design system runs its components
  under React 18, such a `ref` is not handed on unless something in between
  does it, and nothing says so.
- **Dark is switched one way**, the one `DESIGN.md`'s `--md3-dark-mode`
  chose (`design-md.md`, "Dark: by class or by the system setting"):
  `class` (or none) writes the dark scheme under `.dark { … }`, `system`
  under `@media (prefers-color-scheme: dark) { :root { … } }`; never both.
  A design system that switches dark by a class or an attribute of its own
  needs those selectors rewritten to match, in its own copy of the CSS,
  never in the theme folder.
- **The elevation values are written for Tailwind**: unless `DESIGN.md`
  writes its own elevations (its `## Reference CSS`), `theme/theme.v4.css`
  writes each of `--md-sys-elevation-1` to `-5` as two shadows, a key one
  coloured `--alpha(var(--md-sys-color-shadow) / 30%)` and an ambient one at
  `15%`; the project's own elevations may use `--alpha()` too. Tailwind
  compiles `--alpha(X / N%)` to
  `color-mix(in oklab, X N%, transparent)`: write that where the values are
  read without Tailwind.
- **The project's own stories become its cards**: a `*.stories.tsx` of the
  project, of its own components or of pages built from the kit, is drawn
  like the kit's.

## What this skill does not change

A look that neither tokens nor a recipe can reach (a field's label position,
a component's anatomy) is an edit of a kit file, allowed and priced: see the
`ds-build` skill, "What a project may change".
