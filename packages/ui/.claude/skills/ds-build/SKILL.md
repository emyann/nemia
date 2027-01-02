---
name: ds-build
description: "Use when writing, changing or reviewing any UI in this project, which has a design system: the kit's components, with Material 3 (MD3) as their default design, copied into the ds folder under its ui folder (src/components/ui/ds). Load it before adding a screen, a table, a form or a button, before choosing a colour, type or shape class, and before editing a file in ds/. Gives the rules for the role utilities, the type primitives and state layers, where the project's real values are, and the order in which a project changes a look: token, recipe, class, wrapper, kit edit."
---

# ds-build: building with the kit

**The kit is three layers.** *Behaviour*: React Aria's keyboard, focus and
accessibility, kept as it is. *Philosophy*: a design system's spec as the
defaults, Material 3 today. *Identity*: this project's own look on top, said
in its `DESIGN.md`. The philosophy says that something happens and gives a
default; the identity says what it looks like, or turns it off.
This skill is for building screens on all three: use the components as they
are, and where the project must look different, change the identity, never
the component.

The kit is components on React Aria and Tailwind v4, with Material Design 3
as their default design, copied into this project. Its files are in the project's tree: an edit of one is
allowed, has a price at every update, and is rarely needed. The rule is the
last section.

`<kit>` below is the kit's folder in this project: the `ds` folder under the
`ui` alias of `components.json` (`src/components/ui/ds` in most projects).

| To know                                   | Read                                                                 |
| :---------------------------------------- | :------------------------------------------------------------------- |
| What exists and what it exports           | `<kit>/index.ts`                                                     |
| A component's props, variants and slots   | its file in `<kit>/components/`, doc comment first                   |
| The project's real values                 | `theme/DESIGN.resolved.md` if the project generated a theme, else `<kit>/tokens/DESIGN.resolved.md` |
| Which utilities exist                     | `<kit>/tokens/theme.v4.css`                                          |
| What Material says a component should do  | the `ds-spec` skill (`.claude/skills/ds-spec/SKILL.md`)            |
| How to change the look                    | the `ds-identity` skill (`.claude/skills/ds-identity/SKILL.md`)          |
| How to take a new release of the kit      | the `ds-update` skill (`.claude/skills/ds-update/SKILL.md`)            |

## Read values from the resolved file, never guess them

`DESIGN.resolved.md` is the complete design, generated: every colour role of
both schemes as hex and `hsl()`, the whole type scale, the six corners, the
elevation, motion and state values, how dark is switched, and the generator's
warnings. It is the reference for "what colour is `primary-container` in
dark" or "how big is `title-medium`". Never edit it, and never copy a value
out of it into a class: name the role.

## Use what exists

Import from the barrel, or deep-import one file:

```tsx
import { Button, Card, CardContent, Title } from "@/components/ui/ds";
import Button from "@/components/ui/ds/components/Button";
```

Look in `<kit>/index.ts` before writing a control. The router adapters and the
react-hook-form adapter are not part of the whole-kit install: add
`@ds/next-adapter`, `@ds/react-router-adapter` or
`@ds/react-hook-form-adapter` when the project needs one. Without a router
adapter, `href` on a `Button`, `Chip` or menu item does a full page load.

The kit holds what Material 3's specification describes, and a named group
of components of its own: each of those says "Material 3 does not describe
this component." in its doc comment and cites, beside it, the Material page
of each thing it borrows. A React Aria component that Material 3 does not
describe joins that group when one of the screens the kit measures itself
on needs it, or when a project asks the kit for it: it is built there, from
Material's foundations and the nearest Material component. So does a general
part that neither of them describes, when a project had to write it for want of
one: it holds no word of that project's. If this project writes such a part, ask
the kit for it.
Until then, a component the kit does not have is the project's: it is written
beside the kit, not inside it, on `react-aria-components`, following the rules
below.

For some compositions a product edits as its own, the kit has a block to start from: a pager, a stepper, a
carousel of content that is read, a public page's header, an application's
frame whose navigation follows its width
(`pager-block`, `stepper-block`, `reading-carousel-block`,
`site-header-block`, `app-shell-block`). `npx shadcn add @ds/pager-block`
copies one into the project's components, outside `<kit>`. It is the
project's from then on: edit it freely, an update of the kit never replaces
it. It imports the kit's components from `<kit>`'s barrel, so it needs the
kit at a release that has them: if it does not type-check, update the kit
first.

What the project's own component follows:

- **Its measures and its look are Material's**, where Material describes the
  component: its sizes, its states, its colour roles and its Do and Don't are
  read on Material's pages with the `ds-spec` skill
  (`.claude/skills/ds-spec/SKILL.md`), which the install brought. Where
  Material describes nothing like it, it follows the rules below and the
  nearest kit component.
- **Its behaviour is React Aria's**: keyboard, focus, selection, overlays and
  the names assistive technology reads. Adobe publishes a skill that holds
  the library's whole documentation; the kit does not ship it. Install it
  with

  ```bash
  npx skills add https://react-aria.adobe.com
  ```

  and refresh it with `npx skills update`. Without it, every page of React
  Aria's documentation is served as markdown at its own address with `.md`
  added (`https://react-aria.adobe.com/Button.md`).

### What comes straight from React Aria

The kit wraps React Aria's components and leaves its hooks and utilities
where they are. Import these from `react-aria-components`, beside the kit's
components: using them is not leaving the kit.

| For                                              | Import                                         | With the kit                                                                                              |
| :----------------------------------------------- | :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| Moving items by drag and drop, by pointer and by keyboard | `useDragAndDrop`, `isFileDropItem`             | Pass its `dragAndDropHooks` to the kit's `GridList` or `Table`: both hand React Aria's props down.          |
| A list of hundreds of rows                       | `Virtualizer`, `ListLayout`, `GridLayout`      | Around the kit's `GridList`. The layout takes sizes in pixels: a row's height is the kit row's.            |
| A list that is edited, or loaded as it is scrolled | `useListData`, `useAsyncList`, `useTreeData` | Their `items` go to the kit's `GridList`, `Table`, `Select` or `ComboBox`.                                 |
| Filtering what a field suggests                  | `useFilter`                                    | The kit's `ComboBox` filters by itself: only for a rule of your own.                                       |
| Text only a screen reader gets                   | `VisuallyHidden`                               | For a status, or a name with no visible text.                                                             |
| A page in another language, or right to left     | `I18nProvider`, `useLocale`                    | Once, around the app: the kit's dates, numbers and directions follow.                                      |

**With react-hook-form**, the kit's adapter (`@ds/react-hook-form-adapter`,
added beside the kit) binds each field, and passes the
form's errors to it. A field you bind yourself with `Controller` takes
`isInvalid` and `errorMessage` from the form's state, and
`validationBehavior="aria"` where the form decides what is valid: the field
is then marked invalid for assistive technology and the browser's own
validation does not stop the submit before the form has run. The adapter's
`Form*` fields set it themselves, and its `FocusAnchor` gives a field of your
own the focus on a refused submit. The adapter's
`FormComboBox` holds the chosen option; for a field whose value is the typed
text, the comment above it shows the binding.

## Colour: role utilities, in pairs

Write colours as the role's utility. Never a hex, never a palette class
(`bg-blue-600`), never an arbitrary value.

    bg-primary text-on-primary                            filled
    bg-secondary-container text-on-secondary-container    tonal
    bg-surface-container-low                              a raised surface
    border-outline-variant                                hairlines
    text-on-surface-variant                               supporting text

- **Pairing.** A `bg-<role>` carries its `text-on-<role>`. The pair on the
  container colours everything inside it, so children do not restate it.
- **Content colour is inherited.** The theme sets `on-surface` as the ambient
  colour in both schemes. `Display`, `Headline`, `Title`, `Body` and `Label`
  assert no colour: pass `colorRole="on-surface-variant"` (or another role)
  only where inheritance is not what is wanted.
- **Surfaces come in tiers**: `surface-container-lowest`, `-low`,
  `surface-container`, `-high`, `-highest`. Pick a tier for depth; do not add
  a border to fake it.
- **Dark is free.** A role has a value in each scheme. Do not write `dark:`
  variants for colour.

If the project also has stock shadcn components, their `bg-background`,
`bg-card`, `bg-muted`, `border-border` read the same roles through the bridge
file, `<kit>/tokens/bridge-shadcn.css`, where the entry CSS imports it. `bg-primary` and `bg-secondary` are the Material roles.

## Type, shape, elevation, motion

- **Type**: prefer the primitives, `<Title size="medium">`,
  `<Body size="small">`. A role sets how text looks and `component` says
  what it is: any of them draws a heading, `p`, `span`, `div`, `label`, `li`,
  `dt`, `dd`, `legend` or `figcaption` (`<Body component="dd">`,
  `<Title component="p">`). They carry the role's family and follow the theme's
  roles, weight included: a role's weight or family set in `DESIGN.md` is
  the one they draw. A raw `text-title-medium` sets size, line height,
  tracking and weight, and no family: write `font-title-medium` beside it,
  as the kit's own components do, and the text is in the role's family (the
  one `DESIGN.md` writes on it, else its face). The faces themselves remain,
  `font-brand` (display, headline, title) and `font-plain` (body, label). Write no weight class beside a role: it
  would win over the theme's.
  `font-mono` is the project's mono face, the one its `DESIGN.md` names or
  else the system's: write it where the project wants one (an identifier, a
  time, an amount). No kit component uses it.
- **Shape**: `rounded-shape-extra-small`, `-small`, `-medium`, `-large`,
  `-large-increased`, `-extra-large`, `-full`. Never `rounded-lg`: it does not follow the theme.
- **Elevation**: `shadow-elevation-1` to `shadow-elevation-5`.
- **Motion**: `duration-short-1` to `duration-long-4`, `ease-standard`,
  `ease-emphasized` and their `-accelerate` / `-decelerate` forms, and
  `ease-expressive-fast-spatial`, the bounce. Enter with
  `ease-emphasized-decelerate`, exit with `ease-emphasized-accelerate`.
  - **The rule**: every change a person causes moves once, from its cause.
    Nothing lasts past 350 ms with its delay, or loops, and nothing
    overshoots but the parts named next. Under reduced motion everything is
    drawn at once, fades included: write `motion-reduce:transition-none` beside each `transition-*` class.
  - **A few small parts of the kit may bounce**, over `duration-medium-3`
    (`duration-medium-1` for a FAB menu's items, which wait their turn):
    buttons and the switch, the FAB menu, the bottom navigation indicator, and
    chips making room. Only their corners, widths and positions do, each named
    in the transition, never `transition-all`. Colour, opacity and the press
    dip never bounce, nor does anything else: a dialog, a sheet, a surface that
    grows in place, a pop-up, a tab, a rail item, a row, a calendar month.
  - **Four parts may repeat**, to say that something is under way:
    `LoadingIndicator`, the indeterminate `ProgressIndicator`, `Skeleton` and
    the spinner of a loading button or switch. All four are still under
    reduced motion.
  - **A dialog and a modal side sheet grow out of the control that opened
    them** and shrink back into it. The kit finds that control by itself: write
    nothing for it, and open the dialog from the press (`onPress`), since one
    opened more than 300 ms after it only fades in. Lay no entrance of your
    own over a kit overlay.
  - **A swipe closes a bottom sheet and the modal navigation drawer**: the
    sheet by its drag handle, the drawer by touch or pen, anywhere on it. Both
    then call `onClose`. `modalProps={{ isDismissable: false }}` stops it on a
    modal sheet, and a sheet with `showDragHandle={false}` has none. Add no
    drag of your own to either.
  - **A pop-up unrolls from the edge that touches its control** (a menu, a
    popover, a select's options, a docked calendar, a preview card), in
    200 ms, and closes in 150; a context menu from the pointer. A closed one
    stays on the page for those 150 ms: a test waits for it to go. For a
    pop-up of your own on React Aria's `Popover`, add `popUpMotion` from
    `<kit>/motion.ts` to its classes.
  - **A closed snackbar and a cleared badge animate out**, and stay on the page
    for 200 ms: the snackbar as an inert copy with no role
    (`data-slot="snackbar-leaving"`), the badge hidden, as it always is, its
    destination's name already changed. A test finds a snackbar by its role or
    by `data-slot="snackbar"`; one that reads either by its text waits for it
    to go. Clear a badge by its value (no `badge`, or 0), and keep its host.
  - **Rows glide by themselves** when a `GridList` is put in another order, a
    `Table` is sorted or a level of a `Tree` opens or closes: give each row a
    stable `id`, never its index. A closed level's rows fade for 200 ms and are
    `inert` meanwhile: a test waits for them to go before it counts rows. A row
    that is added or deleted, any change of a list, a table or a tree that
    shows more than 50 rows, and one given a `render` of its own are drawn at
    once.
  - **A compact control dips to 97 % while it is pressed** (a button, an icon
    button, a FAB, a chip, a segment), and while the menu it opened is open. A
    row, a table row, a menu item and a tab do not, and a button in a standard
    `ButtonGroup` widens instead. Lay no press effect of your own over
    one. For a compact control of your own on a React Aria button, add
    `pressMotion.all` and `pressArea.own` from `<kit>/motion.ts` to its
    classes, with `relative`; where it has a border, add its width too, as
    `[--press-outline:1px]`; and do not clip it (`overflow-hidden`): its
    `::before` keeps a press at its edge.
  - **Chips make room by themselves** in a `ChipGroup` (filter chips) and a
    `ChipSet` (input chips, a few assist chips): they glide when one is added,
    removed or widens. Give the set its chips as direct children, each with a
    `key`, and not a `div` or a fragment around them. A removed chip fades for
    200 ms and is `inert` meanwhile: a test waits for it to go, and code that
    looks for the next chip to focus passes over it
    (`[data-slot=chip]:not([inert])`). Import nothing from `motion` for it.
  - **A date picker moves by itself**: its months slide the way the person
    went, and its year grid and menus fade in. The old month or view stays on
    the page, inert, for 100 ms: a test finds a day or a year by its role,
    which skips it, or waits for it to go.
  - **A closed FAB menu's items leave one after another**, and stay on the
    page for up to 350 ms, inert: a test that closes the menu waits for them
    to go.
  - **A `GrowSurface` moves by itself**, out of the button or the FAB beside it
    in its `GrowTrigger` and back into it. A folded one stays on the page for
    200 ms: a test waits for it to go. An open one takes no pointer for its
    first 500 ms, so that a double click does not answer it: a test that clicks
    in it waits for that too.
  - **A navigation rail glides by itself** between collapsed and expanded: its
    icons, labels, badges and indicator move with its width when `isExpanded`
    changes on one `NavigationRail`. Two rails swapped for each other do not
    glide. A collapsed rail is 96dp, or 80 with `isNarrow`: give `className` a
    width for the expanded one only.
  - **A `RelativeTime` keeps its words up to date by itself**, each minute: give
    it the instant and no timer, and no `key` that changes.
  - **A `RollingNumber` rolls once when its value changes**, whoever changed it,
    in 250 ms, and draws its first value at once. The old figure stays on the
    page meanwhile, hidden from a screen reader: a test waits for it to go. It
    is for a count that changes now and then, never for a clock.
  - **Tabs move by themselves**: one indicator glides to the selected tab, and
    the content slides the way the person went. The old panel stays on the
    page, inert, for 100 ms: a test that reads a panel by its text waits for
    the old one to go.

## Interaction states

Every pressable shows a state layer: an overlay in the content colour whose
opacity follows the state.

- A setting in a list of settings: `<Switch labelPosition="start"
  supportingText="…">`, the label first and the switch at the row's end.
  A row of filter chips on a phone: `<ChipGroup isScrollable>`. A slider
  whose value is a time or a word: `formatValue`.
- A table, a plan or a row that is only wider than its place: `SideScroll`, a
  box with an arrow for each side that has more. A set of pictures or cards
  that is browsed, each sized and placed by a layout: `Carousel`.
- Something pressed that no kit control holds (an avatar that opens a menu,
  a card pressed whole, a line of a list of your own): `Pressable`, a button
  or with `href` a link around any content, with the state layer and the
  ring. Do not import React Aria's `Button` or `Link` for it.
- Use `StateLayer` from the kit with React Aria's render props (`isHovered`,
  `isFocusVisible`, `isPressed`), or the utilities
  `state-opacity-hover`, `state-opacity-focus`, `state-opacity-pressed`,
  `state-opacity-dragged`.
- Never Tailwind's numeric `opacity-8` for a state: it compiles to a literal
  and the theme cannot move it.
- Focus is `focus-visible`, never plain focus. The ring is `focusRing` from
  `<kit>/utils.ts`; extend it, do not invent another. It is an outline with
  an unpainted 2px gap: never paint the gap, it shows the ground under it.
- Disabled content is `on-surface` at 38 %, disabled containers at 12 %.
- Variants are Tailwind's own (`hover:`, `focus-visible:`, `disabled:`) and
  the data attributes React Aria emits (`data-pressed:`, `data-selected:`,
  `data-entering:`, `data-exiting:`). No Tailwind plugin.

## Classes and parts

- Merge classes with `cn` from `<kit>/utils.ts`, and build styles with its
  `tv`. They know the kit's scales, so a `className` passed by a caller wins
  over the kit's own utility. A second merge function in the project must be
  built from the kit's `twMergeConfig`, or overrides produce two competing
  classes.
- Every kit root carries `data-slot="<component>"`. Target a part by its slot,
  never by a class name.
- Every component is a client component, and a server page may draw it. The
  type primitives and `StateLayer` run on the server alone. From a server
  page, an icon component may be passed to `EmptyState`, `MenuItem` and
  `DialogContent`, and a `renderImage` to `CardContent`; to any other
  component, pass elements and text, or draw it in a client file. A handler
  (`onPress`) always needs a client file.
- Content that is loading and whose shape is known: `Skeleton`, in a
  `SkeletonGroup` that says "Loading" once. Its size is a `className`, and
  so is another corner (`rounded-shape-full` for what stands for a button).
  An action in progress: `LoadingIndicator` or `ProgressIndicator`, whose
  `shape="wavy"` is the expressive form; a very small circle stays flat.
- A short wait whose answer has no shape to draw: `LoadingLine`, the indicator
  with words that say what loads. Content already shown that is read again:
  `BusyRegion` around it all along, with `isBusy` turned on and off. Never
  replace it with a `Skeleton`, nor dim it.
- What failed, or what a person must know, said where it happened and as long as
  it is true: `InlineAlert`, a line, or `variant="contained"`, a box with a
  `title`. It is announced when it arrives; `role="note"` for one that is on the
  page from the start. The passing word on an action that is over is a
  `snackbar`, and an error of one field is the field's `errorMessage`.
- A form is a `Form`: its fields in `FormFields` (up to `columns`, as there is
  room) and `FormSection`, what was refused of the whole in `errorMessage`,
  cleared as it is sent again, and its buttons in `actions`, the **main one
  first**. The form places them: at the start on a page; at the end, the main
  one last, in a dialog, a popover or a modal sheet. Write no row, no order and no
  side by hand. In a surface that is no dialog (a side sheet docked beside the
  page) say `surface` if it must be placed as in one.
- A `Button` or an `IconButton` whose action runs takes `isLoading`: it
  refuses every press, a trigger's around it and the Enter that clicks it from
  a field of its form included, and keeps its look and the focus, whatever its
  `isDisabled` says. Write no wrapper for that. Guard `onSubmit` only where the
  form can be sent without this button: it has a second submit button, or the
  code calls `form.requestSubmit()`. It says "Loading" to a screen reader, or
  the project's words, or its `loadingLabel` ("Saving"). It draws a round arc,
  or the glyph or shapes the project's recipes name (`loadingButton`,
  `loadingIndicator`): never place a `LoadingIndicator` in a button by hand.
  A `Switch` whose change is being saved takes `isLoading` too, and waits the
  same way, with the glyph on its handle.
  What comes of the action is the page's to say: a snackbar, or a
  `role="status"` line.
- A dialog that holds a form or a list is still a `ModalDialog` with
  `actions`: give it `children` too, and they sit between the headline and
  the two buttons. `type: "submit"` and `form: "<the form's id>"` on the
  confirm make it submit the `Form`, which then has no `actions` of its own; while it `isLoading` the dialog is not
  dismissed.
- Where a dialog's content knows its own buttons (a form in a component of its
  own, a deck of cards), give the `ModalDialog` `actions="content"` and write
  the buttons inside the content, in a `DialogActions`: they are drawn in the
  dialog's foot. A submit button there is outside the form in the page, so it
  names it (`type="submit" form="<the form's id>"`). While the request runs,
  set the `ModalDialog`'s `isPending`, since it cannot see those buttons.
- Closed content that is heavy, or must not run unseen: `<DisclosurePanel
  unmountOnClose>` takes it off the page. Never for the fields of a form: what
  was typed is lost as the section closes, and is not sent.
- Tabs that do not fit their row: `<TabList isScrollable showArrows>` draws an
  arrow at each end and keeps the open tab in view, with `arrowLabels` in the
  page's language. A button beside the tabs is its `beside`, and what stands at
  the row's far end its `end`: wrap the row in nothing.

- **A short form or a question, asked where its button stands**, is a
  `GrowSurface` in a `GrowTrigger`, beside a `Button` of any variant, a FAB or an
  extended FAB. The button grows into it; the page behind has no scrim: it
  can be read, scrolled and pressed. It cannot be typed in, nor its text stay
  selected, while the surface is open, since the focus comes back to the
  surface: beside a search field that must keep working, take a standard
  `SideSheet`. One is open at a time: opening another folds it, unless that
  other was opened from inside it. Which of the four to take:
  - `GrowSurface`: one or two fields, or a short confirmation of what can be
    undone or done again. Not closed by a press outside.
  - `ModalDialog`: a decision that cannot be taken back, or that must stop the
    page.
  - `Popover`: what opens beside a control that stays there.
  - `FabMenu`: two to six actions. One action is never a menu: it is an extended
    FAB, which may grow.

  A FAB keeps its row as the form's head (`head="trigger"`, the default); a
  confirmation has its `title` alone (`head="title"`) and its own Cancel. A
  button with `slot="close"` closes it with no handler, from a server page too.
  A sent form closes it through `isOpen` on the `GrowTrigger`.

## Where the focus goes

React Aria returns the focus to what opened an overlay. The rest is the
page's, and a page that leaves it out drops the focus on the document's
body, where the next Tab starts from the top:

- **What was pressed is gone or disabled** (a row deleted, a filter chip
  removed, "Clear" that empties the list it sat in, Next at the last page):
  give the focus to what follows it, to the list, or to the heading of what
  took its place (`tabIndex={-1}`, a ref, `focusRing`).
- **The page changed** (a route, a step, a tab of the app): give the focus
  to the new page's heading, and say its name in a `role="status"` line.
- **Escape in a list inside a dialog or a sheet** clears the list's
  selection and goes no further. A `GridList`, a `Tree` or a `Table` whose
  selection is where the app is, and is never cleared, takes
  `escapeKeyBehavior="none"`, or Escape never closes what is around it.
- **A sticky bar** hides what takes the focus beneath it: give the scrolling
  box `scroll-pt-*` of the bar's height.
- **A snackbar** is drawn over the window's bottom edge: place its region
  above a bottom bar, a FAB or a sheet's actions with `className`.
- Icons are any component taking `{ size, className }`. The kit ships no icon
  library.

## What a project may change

**A project's look is changed in this order**, and the first that reaches
it is the one to use:

1. **A token**, in `DESIGN.md` (the `ds-identity` skill): colours, type,
   corners, elevation, motion, state opacities. Free at every update.
2. **A component token** there, for one part that must take another role.
3. **A value in the component's recipe**, where it exports one: a shape, a
   variant, a default, what a press does. In the project's own file.
4. **A `className`**, or a class on a named part through `classNames`, for
   one instance.
5. **A wrapper** in the project, or a new component beside the kit.
6. **An edit of a kit file**: allowed, priced, rarely needed (below).

**Check a part against the spec before you restyle it.** Keep Material's
structure (which part does which job, its anatomy, its states, which role
goes on which surface) and make the values the project's own. Material is
the default, not the law: a departure is the identity's right, once it is
named. So before a kit part is drawn any other way than it is:

1. Read its spec (the `ds-spec` skill: its `specs` and `guidelines` pages)
   and say which of Material's tokens the change departs from.
2. If the kit has a component token for it (the `ds-identity` skill lists
   them, and `COMPONENT_TOKENS` in `<kit>/tokens/design-md.mjs`), point the token at the role in `DESIGN.md`'s reference
   block, and write the departure under `## Where we differ from Material`:
   the part, the token, the role and why.
3. If it has none and the component exports a recipe, write the value
   there (below).
4. If it has neither, write the departure there as wanted, and ask the kit
   for a general seam whose default is Material's, never for one app's look.
   Until then it is written down, not patched with CSS.

Never restyle a part quietly: no CSS laid over a kit part's markup, and no
departure that `## Where we differ from Material` does not name.

**A component with a recipe is restyled through it.** A component that exports
`extend<Name>Recipe` has one: look for it in the component's file, never in a
list, since each release opens more. A shape, a variant or a colour of the
project's, another default, a pressed shape or none, the dip under a press, how
a FAB menu opens, and a class on one of its parts are values the project adds with it, in a file of
its own, all given once at the root by `RecipesProvider`
(`<kit>/recipes-provider.tsx`).
A `ContextMenu` is restyled by `menu` and `menuItem`.
A `Dialog` is restyled by `dialogContent` (its box) and `modal` (its scrim).
`Form`'s recipe says also on which side its actions stand, on a page and in a
dialog (`extendFormRecipe`, `actionsSide`); their order follows.
`LoadingIndicator`'s recipe says also which of Material's seven shapes are
drawn (`extendLoadingIndicatorRecipe`), in a loading `Button`,
`IconButton` or `Switch` too, unless the recipe `loadingButton` names an `icon`.
Never copy the component for its look, and never write the same classes on
every instance.
Use the names the project's recipe has (read its file, and its `## Shapes and
variants` in `DESIGN.md`); a name it lacks is an error in the console. How a
recipe is written: the `ds-identity` skill, "What tokens cannot say", and the
comment on each component's `extend<Name>Recipe`.

**Every field's box is one recipe**, `extendFieldRecipe`
(`<kit>/components/field-recipe.ts`), given as `field`: `TextField`,
`NumberField`, `PhoneField`, `Select`, `ComboBox` and the date and time
pickers. Restyle it once, never field by field; one field that differs is a
rule of it (`{ component: "select", class: … }`). What a component draws beside
the box (a select's menu, the calendar) has a recipe of its own, in the
component's file, as `ImageField`, `DropZone` and the search have.

One rule: **an edit of a kit file is allowed, priced and rarely needed.**

- **Allowed.** The kit's files are in the project's tree, and the project may
  edit any of them.
- **Priced.** An update replaces every kit file that differs, edited or not:
  the CLI cannot tell the two apart. So each edit is put back by hand, from
  the diff, at every update, and an edit nobody wrote down is lost there.
  `node <kit>/changed.mjs`, run before the update, lists the kit files the
  project changed; it puts nothing back.
- **Rarely needed.** First try, in order: a token in `DESIGN.md` (the
  `ds-identity` skill), a component token there for a part that must take
  another role, a value in the component's recipe where it exports one, a
  `className` on the component, a class on one of its
  named parts through `classNames` (on a component whose doc comment lists
  its parts: `Avatar`, `Badge`, `BottomNavigation`, `BottomSheet`, `Breadcrumb`, `BusyRegion`, `Card`, `Carousel` and `CarouselItem`, `Checkbox` and its group, `Chip` and `ChipGroup`, `CopyText`, `DialogContent`, `DisclosureTrigger`, `EmptyState`, `FabMenu`, `Form`, `FormSection`, `GrowSurface`, `IconButton`, `ImageField`, `InlineAlert`, `ListItem`, `LoadingIndicator`, `LoadingLine`, `Menu`, `MenuItem`, `Meter`, `MiddleTruncate`, `Modal`, `NavigationDrawer`, `NavigationRail`, `Pressable`, `ProgressIndicator`, `Radio` and its group, `RadioTile` and its group, `RollingNumber`, `Segment`, `SideScroll` and `SideArrows`, `SideSheet`, `Slider`, `Snackbar`, `SplitButton`, `Switch`, `Table`'s `Column` and `Cell`, `Tab`, `TabList`, `Tag`, `Toolbar`, `Tooltip`, `TopAppBar`, `TreeItem`,
  the fields and the search;
  a part's name is a prop, and a release that renames one lists it as a
  break), a wrapper component in the project, a new component beside the
  kit. Edit a kit file last, and write
  the edit down where the project keeps its notes for agents, with the file's
  path.

What an update promises depends on the layer a file is in. There are three,
and the project's identity lives in the first two.

| Layer             | Files                                                                                         | The project may                                              | A kit update                                                  |
| :---------------- | :-------------------------------------------------------------------------------------------- | :----------------------------------------------------------- | :------------------------------------------------------------ |
| **Tokens**        | the project's `DESIGN.md` and its generated `theme/`                                          | change anything, through `DESIGN.md` (the `ds-identity` skill) | never touches them                                            |
| **Style modules** | `<kit>/components/field-styles.ts`, the field container behind every text-like field          | extend it as a recipe (`extendFieldRecipe`), or edit the file for its anatomy | replaces it, keeping slot and variant names; the edit is put back by hand |
| **Behaviour**     | every other kit file: the components, `<kit>/utils.ts`, `<kit>/render-props.ts`, `<kit>/motion.ts`, `<kit>/glide.tsx`, `<kit>/recipe.ts`, `<kit>/recipes-provider.tsx`, `<kit>/icons.tsx` | edit a file, at the price above                              | replaces them, with Material's and accessibility's fixes, keeping no name; the edit is put back by hand |

- **A token change is free.** Colours, type, corners, elevation, motion,
  state opacities, dark mode and the component tokens all come from
  `DESIGN.md`. If a look can be
  reached there, reach it there.
- **A style-module edit costs one merge per update.** A field's shape, colours,
  lines and default are a recipe's, and free. Edit
  `<kit>/components/field-styles.ts` only when the field anatomy itself must
  change (stacked labels instead of floating ones). Its slot and variant names are
  kept across updates; what a slot contains may change. An update replaces
  the file, and the project's edit is put back by hand from the diff.
- **An edit of any other kit file costs one merge per file per update**, and
  an update promises nothing about what is inside it.
- **The kit's own theme files are the wrong place for a look**:
  `<kit>/tokens/theme.css`, `<kit>/tokens/theme.v4.css`,
  `<kit>/tokens/DESIGN.resolved.md`, `<kit>/DESIGN.md`. They are the kit's
  default, an update rewrites them, and a token reaches the same look for
  free: the project's look is its own `DESIGN.md`.
- What tokens cannot reach today: the disabled alphas (38 % and 12 % are
  written into the components), each component's own anatomy, and a part's
  role where the kit has no component token for it yet (ask the kit for
  one, as above).

## Adding and updating

```bash
npx shadcn add @ds/ds       # the whole kit, the first time
npx shadcn add @ds/button    # one component and what it needs
```

`@ds/ds` writes nothing into the project's CSS, and no `add` writes a colour
there or touches `DESIGN.md` or `theme/`.

**Updating is the `ds-update` skill**: load it before taking a release. In
short, from a clean working tree, with each adapter or preset the project
added by name written after `@ds/ds` on all three lines:

```bash
npx shadcn add @ds/ds --dry-run          # what the release would change, file by file; writes nothing
npx shadcn add @ds/ds --diff <path>      # the change itself, in one file the dry run marked ~ overwrite
npx shadcn add @ds/ds --overwrite -y     # take it
```

A plain `add` over an existing install is not an update: it asks about each
kit file that differs, defaulting to No, even under `-y`. A project that
edits kit files runs `node <kit>/changed.mjs` first, which names its edits
before the overwrite removes them.
