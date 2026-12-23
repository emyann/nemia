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
| `theme/theme.css`                 | project | Generated: the 49 colour roles in both schemes, the font hooks             |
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
  only, a key holds in both.
- **`typography`**: at least `fontFamily` on `display-large` and
  `body-large`. The first is the brand face (display, headline, title), the
  second the plain face (body, label), and a role that writes no family keeps
  its face's. A role that writes another family takes it (labels in a squared
  face under running text in a reading face): each family is one more font
  the project loads. No `typography` at all means Roboto.
- **`rounded`**: the six corners. Sharp looks lower them all; `full` stays a
  pill unless the brief wants square buttons.
- **`## Reference CSS`** in the body: elevation (a glow instead of a shadow, a
  hairline, `none`), state layer opacities, easings, durations, and
  `--md3-dark-mode: class` or `system`, and the component tokens a departure
  points at another role (below). `medium-2` times a dialog, a sheet, a drawer
  and a search view as they open, `short-4` as they close; `short-4` times a
  pop-up (a menu, a select's options, a preview card) as it opens, `short-3`
  as it closes; `medium-1` times the tabs' indicator, `short-2` a press and a
  tab's old content as it leaves, then `short-4` the new one: keep every
  duration a component uses at 350 ms or less, `short-2` and `short-4` together
  too, and every easing free of overshoot. That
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
own, is mapped by you onto `seed`, the keys and the 49 roles: see "Colour
names that are not the kit's" in `design-md.md`. The other names may stay in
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
warnings. Record the command once in the project's `package.json`, with the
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
  map it to a name the kit reads, or leave it and say it is ignored;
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
  `<kit>/utils.ts` and `<kit>/motion.ts` scanned: they hold the focus ring's
  classes, and the overlays' and the press's motion.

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

A shape that is not a radius (a cut corner), a pressed shape or none, a
variant of the project's own, another default: `DESIGN.md`'s front matter has
no field for them, and the generator does not read them. They are written
twice, in this order:

1. **In words, in `DESIGN.md`**, under `## Shapes and variants`: one line a
   value, as a person would say it ("Buttons: two opposite corners cut 12 px,
   6 px when pressed. No dip under a press. `quiet`: a grey button for
   secondary actions; in `error` its label turns red."). This is where the
   person, and the next agent, read what the product looks like.
2. **As a recipe, in a file of the project's**, outside the kit's folder and
   outside `theme/` (`identity.tsx`, beside the project's providers), with the
   names declared in a `.d.ts` and the recipe given once at the root:

   ```tsx
   // kit.d.ts: the kit's Button, by the path the project imports it from
   declare module "@/components/ui/ds/components/Button" {
     interface ButtonShapes { cut: true }
     interface ButtonVariants { quiet: true }
   }

   // identity.tsx
   export const button = extendButtonRecipe({
     variants: {
       shape: {
         cut: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel] data-pressed:rounded-tr-[6px] data-pressed:rounded-bl-[6px]",
       },
       variant: {
         quiet: { base: "bg-surface-container-high text-on-surface", stateLayer: "bg-on-surface" },
       },
     },
     compoundVariants: [
       { variant: "quiet", color: "error", class: { base: "text-error", stateLayer: "bg-error" } },
     ],
     defaultVariants: { shape: "cut", press: "none" },
   });

   // the root, beside React Aria's providers
   <ButtonRecipeContext.Provider value={button}>{children}</ButtonRecipeContext.Provider>
   ```

   The rules, which the comment on `extendButtonRecipe` in
   `<kit>/components/Button.tsx` gives whole:
   - A new name is added; a name the recipe has (`round`, `filled`) is
     replaced whole.
   - Write whole class names (Tailwind reads only those) and colours as role
     utilities.
   - A state's effect is inside the value (`data-pressed:`, `data-selected:`,
     `aria-expanded:` while a menu the button opened is open). A shape with no
     pressed corners keeps still.
   - The dip under a press is the `press` axis: `dip` or `none`.
   - Every default is the recipe's: `variant`, `size`, `shape`, `color`,
     `press`.
   - A variant of the project's needs a rule for `color="error"`, as above.
   - A wrong name throws where the recipe is made; a button given a name
     the recipe lacks, or a colour its variant has no rule for, says so as
     an error in the console. Read the console after writing a recipe.

Then look at it: the component's stories under the project's theme, a press
and the keyboard ring included, in both schemes. A shape made of
`border-radius` and `corner-shape` keeps the ring, the outline and the
shadow; say in `DESIGN.md` that browsers without `corner-shape` draw it
rounded.

Nothing checks that the words and the recipe agree: change both together, in
one commit. Today `Button` has a recipe; for another component the look is
written under `## Where we differ from Material` as wanted, and asked of the
kit.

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
