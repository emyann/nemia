---
# Generated from the project's DESIGN.md by the MD3 kit (tokens/generate-theme.mjs).
# Never edit this file: edit the project's DESIGN.md and regenerate.
version: alpha
name: Nemia, Graphite and Yellow
description: Nemia's board between two cyberpunks — a graphite night, nearly black and nine tenths neutral, where acid yellow is your move (what waits on a person, and the one filled action of a view), selection and state are plain ink, and three more meanings carry the only other hues (violet for what of ours is running, red for what failed, grey for what is at rest), data such as a cost being plain ink until it becomes a state, and on it the printed labels of a retro spec sheet with black ink, every card and label under a fine grain.
scheme: dark
colors:
  seed: "#f5e61a"
  primary-key: "#f5e61a"
  secondary-key: "#85878b"
  tertiary-key: "#8a8b8f"
  neutral-key: "#2a2b2c"
  neutral-variant-key: "#34363a"
  error-key: "#e5484d"
  primary: "#f5e61a"
  on-primary: "#141300"
  primary-container: "#4d4800"
  on-primary-container: "#f5e61b"
  secondary: "#c6c7c9"
  on-secondary: "#0e0f10"
  secondary-container: "#2e3033"
  on-secondary-container: "#e4e5e2"
  tertiary: "#c6c7c9"
  on-tertiary: "#0e0f10"
  tertiary-container: "#2e3033"
  on-tertiary-container: "#e4e5e2"
  error: "#ff7676"
  on-error: "#2a0506"
  error-container: "#92011a"
  on-error-container: "#ffdad8"
  background: "#0a0a0b"
  on-background: "#e4e5e2"
  surface: "#0e0f10"
  on-surface: "#e4e5e2"
  surface-variant: "#45474b"
  on-surface-variant: "#c5c6cb"
  surface-dim: "#121314"
  surface-bright: "#38393a"
  surface-container-lowest: "#0d0e0f"
  surface-container-low: "#1b1c1d"
  surface-container: "#1f2021"
  surface-container-high: "#292a2b"
  surface-container-highest: "#343536"
  surface-tint: "#d7ca00"
  outline: "#8f9095"
  outline-variant: "#45474b"
  shadow: "#000000"
  scrim: "#000000"
  inverse-surface: "#a9aaa8"
  inverse-on-surface: "#0d0d0d"
  inverse-primary: "#3a3600"
  primary-fixed: "#f5e61b"
  on-primary-fixed: "#1f1c00"
  primary-fixed-dim: "#d7ca00"
  on-primary-fixed-variant: "#4d4800"
  secondary-fixed: "#e1e2e7"
  on-secondary-fixed: "#191c1f"
  secondary-fixed-dim: "#c5c6cb"
  on-secondary-fixed-variant: "#44474b"
  tertiary-fixed: "#e2e2e6"
  on-tertiary-fixed: "#1a1c1f"
  tertiary-fixed-dim: "#c6c6ca"
  on-tertiary-fixed-variant: "#45474a"
typography:
  display-large:
    fontFamily: Michroma
    fontSize: 57px
    fontWeight: 400
    lineHeight: 64px
    letterSpacing: -0.25px
  display-medium:
    fontFamily: Michroma
    fontSize: 45px
    fontWeight: 400
    lineHeight: 52px
    letterSpacing: 0px
  display-small:
    fontFamily: Michroma
    fontSize: 36px
    fontWeight: 400
    lineHeight: 44px
    letterSpacing: 0px
  headline-large:
    fontFamily: Michroma
    fontSize: 32px
    fontWeight: 400
    lineHeight: 40px
    letterSpacing: 0px
  headline-medium:
    fontFamily: Michroma
    fontSize: 28px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: 0px
  headline-small:
    fontFamily: Michroma
    fontSize: 24px
    fontWeight: 400
    lineHeight: 32px
    letterSpacing: 0px
  title-large:
    fontFamily: Michroma
    fontSize: 22px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  title-medium:
    fontFamily: Barlow
    fontSize: 16px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0px
  title-small:
    fontFamily: Barlow
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  body-large:
    fontFamily: Barlow
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-medium:
    fontFamily: Barlow
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-small:
    fontFamily: Barlow
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-large:
    fontFamily: Chakra Petch
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.06em
  label-medium:
    fontFamily: Chakra Petch
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.06em
  label-small:
    fontFamily: Chakra Petch
    fontSize: 11px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1em
  mono:
    fontFamily: JetBrains Mono
rounded:
  extra-small: 0
  small: 0
  medium: 0
  large: 0
  large-increased: 0
  extra-large: 0
  full: 0
---

## Overview

Two cyberpunks, blended. From the night-city one: a ground that is nearly
black, a graphite with no cast, frames with a cut corner and a hairline,
acid yellow on your move and on nothing else, a violet on whatever
of ours is running, and plain ink for everything a person only selects or reads. From the retro
one: the printed label. An instrument is a flat matte tile, grey,
or red or yellow when it says so, with black ink, a wide machine lettering and a boxed readout, as
stuck on the equipment by whoever built it. Cards and labels carry a fine
grain, as a surface that was printed.

The rule that holds the blend together: hardware is cut, labels are stuck on.
A frame, a button and a tag have hard corners or a cut one. A tile that
carries a number is a sticker, and only a sticker is rounded. What is round by what it draws (a dot that shows a state, a face and the
ring around it, a wait's ring) stays round, and nothing else is. A wait's glyph need not be a ring: it may be the kit's loading indicator,
in the shape Nemia chooses (*Waits*).

The dark scheme is the one written here. The light scheme is derived from the
same keys and is checked by eye, not designed.

## Where we differ from Material

Material's defaults, as the kit holds them (`src/ds/tokens/design-md.mjs`:
`TYPE_DEFAULTS`, `CORNER_DEFAULTS`, the state layers and durations), are the
spec. Each departure below is named with its reason; what is not listed
follows the spec.

- **Corners:** all six radii are 0, where Material has 4 to 28 pixels and a
  pill. The hardware is square or cut, and a cut or a sticker is drawn
  around the kit.
- **The dialog** (*The dialog*): a cut frame around a black screen, its title,
  its words and its fields, over a deck that holds its actions, where Material
  has one rounded surface. Its title is 20 over 26 in the plain face, where
  Material has `headline-small`. Its confirm is filled, in the colour of what
  the decision is, where Material has a text button. It draws no cross: Cancel,
  or Close, is the way out, and Escape. Its corner keeps one cut, and the other
  three wear a tick.
- **Elevation:** a hairline where Material has a two-layer shadow. On a
  ground nearly black a shadow is not seen, and height says no meaning.
- **The FAB:** its top right corner is cut, where Material rounds all four,
  and its words are in capitals, as every filled action's are. It stays at
  elevation 3 under the pointer, where Material raises it to 4: what floats
  has one height (*The floating layer*).
- **The field** of a form, every kind of it (a text, an amount, a select, a
  field that suggests, a date): its label stands above the box, where Material
  floats it into the box's line, so a long label wraps and a filled field reads
  as an empty one does. The box is cut at its top right and its bottom left, and
  38 pixels tall for one line, where Material's is 56: a form is read down, and
  its fields are not its loudest part. It has one look, where Material has two,
  outlined and filled. The kit's own fields draw it, from one recipe
  (`src/parts/field.recipe.ts`).
- **A cap in a budget's row** (the gate's Budgets) is that field at 32 pixels
  with no label over it: the bar beside it and its name to a reader say what it
  is, and a row stays a row.
- **Secondary and tertiary** are written as neutral ink, not derived from
  accent keys. So selection, state and the kit's tonal parts are ink, and
  colour is kept for the four meanings.
- **Background and surface** are written darker than the derived ones, for
  a ground nearly black.
- **Read sizes:** `body-medium` 15/22 and `body-small` 13/18, where Material
  has 14/20 and 12/16. Barlow is read small, and nothing read is under 13.
- **Tracking:** the body roles, `title-medium` and `title-small` are
  untracked, where Material tracks them by 0.5, 0.25 and 0.4 pixels and by
  0.15 and 0.1 pixels. Running text is set as its face was drawn.
- **Labels:** weight 600, tracked 0.06em and 0.1em, in capitals, where
  Material has 500 and 0.1 or 0.5 pixels. They are the look's small caps.
- **State layers:** 10, 14, 18 and 22%, where Material has 8, 10, 10 and
  16%. On graphite, 8% is not seen.
- **Motion:** no departure. Material's durations and easings are kept, and the
  moves Material has no step for have times of their own (*Motion*).
- **Faces:** Michroma, Barlow, Chakra Petch for labels and JetBrains Mono
  for mono, where Material has a brand face and a plain one.
- **The kit's selected and active parts** take the text's ink, `on-surface`,
  through Material's component tokens, where Material draws them in
  `primary`. What is drawn on that ink takes `surface`, the ground the ink
  is read on, so each pair is the text's own turned over. Selection and
  state are ink, so `primary` keeps one meaning: your move.
- **Switch:** a plate that says On or Off in a cell (*The switch*), where
  Material has a pill and a round handle that slides. It is drawn by a recipe,
  so it reads none of Material's switch tokens.
- **Tag:** it takes the meanings as colours (`yours`, `alive`, `failure`, and
  rest's `grey` and `sage`), and a variant, `ink`, the colour's ink with no
  ground and no border, for a tag whose cut draws its edge. The theme's
  roles have no colour for a session at work. They are a recipe's
  (`apps/web/src/components/look/tag.recipe.ts`).
- **Checkbox, selected:** `--md-comp-checkbox-selected-container-color` is
  `on-surface`, where Material has `primary`;
  `--md-comp-checkbox-selected-icon-color` is `surface`, where Material has
  `on-primary`.
- **Radio, selected:** `--md-comp-radio-button-selected-icon-color` is
  `on-surface`, where Material has `primary`.
- **Slider, active:** `--md-comp-slider-active-track-color` and
  `--md-comp-slider-active-handle-color` are `on-surface`, where Material has
  `primary`; `--md-comp-slider-active-stop-indicator-container-color` is
  `surface`, where Material has `on-primary`.
- **Tabs, primary, active:** `--md-comp-primary-navigation-tab-active-indicator-color`,
  `--md-comp-primary-navigation-tab-with-label-text-active-label-text-color` and
  `--md-comp-primary-navigation-tab-with-icon-active-icon-color` are
  `on-surface`, where Material has `primary`.
- **Button, text:** `--md-comp-button-text-label-text-color` is `on-surface`,
  where Material has `primary`. A text press is no main action: it is ink
  like every action but the one filled.
- **IconButton, selected standard:** `--md-comp-icon-button-standard-selected-icon-color`
  is `on-surface`, where Material has `primary`.
- **The connected button group** (`ChoiceGroup`) hugs its words, where Material
  has it "span the width of the page or surface it's placed on": three short
  words stretched over a page read as a bar of buttons, not as one choice.
  It wraps where its place runs out, where Material keeps one line: at 360
  pixels a sort of five words has nowhere else to go. Its corners are square,
  and the chosen one alone changes shape, by a cut, where Material rounds the
  group's ends and the chosen one whole
  (m3.material.io/components/button-groups/guidelines, read 2026-12-24).
- **The files strip** (`FileStrip`), the kit's carousel in its uncontained
  layout: square plates 104 by 65 pixels, or 160 by 100 where there is the
  room, where Material rounds an item to 28 and lays one per place, and from
  48rem of room a column that scrolls down, where Material's only runs across; no state
  layer and no shadow under the pointer, since a layer over a picture tints
  it. The one shown is cut and in ink (`strip.recipe.ts`).
- **The wipe's line** (`PairCompare`), the kit's slider: a hairline as tall as
  the pictures with an 11-pixel cut square at its middle, and no track, where
  Material has a 16-pixel track and a handle of 4 by 44. It lies over pictures,
  and a track would hide them. An arrow moves it by a fiftieth, a page key by
  a tenth.
- **What the board adds beside the kit,** none of it Material's: the four
  meanings, the cut corner, the sticker, the grain, the scan lines, the
  scroll bar, the navigation's glyphs, the factory mark and the at-work sign.

## Colors

A colour says one thing, on every page. The board has three kinds of colour,
and a part takes its colour from exactly one of them.

1. **Neutrals** draw the page: its surfaces, its text, its lines. Nine
   tenths of any view, and often more.
2. **Ink** draws what a person selects, sets and reads the state of.
3. **The four meanings** are the only hues of state. A part is coloured only
   when it says one of them. Two tints besides say for and against (green
   for, rose against): on a diff, a fence and a measure's move alone (*For and
   against*, below), and they say no state.

### Neutrals: the surface ladder

Two graphite keys (`neutral-key`, `neutral-variant-key`) give every surface
and outline, so none carries a cast. `background` and `surface` are written,
because the board wants a ground that is nearly black, darker than the
derived one.

A surface is chosen by what the part is, never by taste, and a part nested
in another takes the next rung, so two surfaces that touch are never the
same role. In the dark scheme each rung in is lighter. A view is two boxes
deep at most: a frame, and one inset or well inside it. Text never sits in
a box in a box in a box; what would be a third box is a rule or a gap.

| Rung | Role | What takes it |
| :--- | :--- | :--- |
| Ground | `background` | the page, under its scan lines |
| Well | `surface-container-lowest` | what is sunk into a frame: a block of code, a log, a transcript |
| Frame | `surface-container-low` | a cut frame: a card, a framed table, a pane |
| Inset | `surface-container` | a group inside a frame |
| Raised | `surface-container-high` | what floats over the page: a menu, a popover, a sheet, a hovered row; and a field's box |
| Control | `surface-container-highest` | the resting fill of a control: a quiet button, a chip, a tag |

`surface`, `surface-dim`, `surface-bright` and `surface-variant` are the
kit's: the board's own parts write none of them.

Lines are neutral too. `outline-variant` is a hairline: a frame's edge, a
divider, a row's rule, a field's edge at rest, whose ground already sets it
off. `outline` is a line that must be seen: a control's edge. A field with the
focus in it, or its list open, wears an edge of 2 pixels in the focus ring's
ink.

### Neutrals: the two inks of text

- **`on-surface`** is what a person reads: a title, a value, a sentence, a
  card's line, a list's item. It is the default, at 7:1 or more on every
  rung.
- **`on-surface-variant`** is only what stands beside text: a label, a
  unit, a caption, a time, an identifier, a hint. At 4.5:1 or more. A
  sentence is never set in it to make it quieter. One word takes it besides:
  the lowest of a rank, inside its dashed tag (*A rank*), never without the
  dashes.

Emphasis is made by contrast, weight and place, never by a hue: no word is
coloured to be noticed. There is no third ink: what is disabled is
`on-surface` at 38%, on a fill of `on-surface` at 12%, as Material draws it.

An `on-` role is written only on the fill it is named for: `on-yours` on
`yours`, `on-failure-container` on `failure-container`. Text of a meaning's
colour on a neutral surface is the meaning itself (`failure`, `yours`),
never its `on-` role, and a container role is never an ink.

### Ink and the one action

There is one button pair, and no third style.

- **The filled button** is the one main action of a view, and it is
  yellow with black on it (`primary`, `on-primary`), in the look's cut:
  File, Start a run that is opened, Approve, Try again. At most one to a
  view; a page of equal forms, such as a factory's Settings, has none. A
  view is the page, and each thing that opens over it: a dialog, a
  popover's form, a grown form, a side sheet. Where the page's one action
  floats, the FAB is its filled button (*The floating layer*). It is yellow
  because pressing it is your move, which is what yellow says. In a dialog
  alone it takes the colour of what is decided (*The dialog*): yellow for your
  move, the failure colour for what cannot be taken back, and ink, turned over,
  for a plain question.
- **The outlined button** is every other action, in plain ink on an
  `outline` edge: Queue, Remove, Cancel, Send back, and an action repeated
  down a list, such as Start on each card of the inbox, Add in the skill
  picker, Confirm on each policy rule. A list never repeats a filled
  button, and the rail and the machine bar hold none: Pause is outlined.
- **A text action** is a link: plain ink, underlined. It is not a third
  button.

Everything a person selects or sets is ink, never yellow and never violet:

- **Selection** is a neutral fill (`secondary-container`) under plain ink:
  a selected tab, a picked filter chip. A page's sections may be tabs drawn
  as its count chips: the open one in the light grey of a section at rest
  (`inverse-surface`), at zero too, the others in a control's quiet fill
  (`SectionTabs`). A choice of one among a few is said
  louder (*Choices*): a chosen tile is the Raised rung in an ink border, and
  a chosen choice of a group is the ink turned over.
- **State** is ink: a switch that is on, a ticked box, a chosen radio, a
  slider's track, an icon a person can press.
- **Focus** is the kit's ring: 3 pixels of `secondary`, which is ink here,
  2 pixels off the control, drawn at once with no transition, the same on
  every control but the switch, where it stands 6 off to clear the ticks. The
  look's own parts draw the same ring in the same ink.
- **A row that is pressed answers the pointer.** A table's row, a list's
  item and a tab that lead somewhere take the state layer under the
  pointer, as the kit's interactive row does; a row that leads nowhere
  takes none.
- **States** are a layer of the content's own colour over the part: 10%
  under the pointer, 14% focused, 18% pressed, 22% dragged (the reference
  block below). No part mixes an opacity of its own to draw a state.

Yellow outside a part that waits on a person is under three hundredths of
a view: one filled button, and nothing else.

The theme says this whole. `primary` is the yellow, so the kit's filled
button is right as it comes. `secondary` and `tertiary` are ink, so the
kit's selected and tonal parts are neutral as they come. The kit's
checkbox, radio, slider, primary tab, text button and selected standard
icon button take ink through the component tokens the reference block
writes (see *Where we differ from Material*), so yellow is drawn on no kit
part a person only selects or sets. A text action is the look's link.

### The four meanings

A meaning is a colour of the board's own, outside the theme: the board
defines these beside it (`styles/meanings.css`, `--meaning-*`), each value exact
in both schemes, and writes them here. The kit can derive a colour of the
project's own from a `<name>-key` under `colors`; the board names none, and
a meaning is not added there. Each has the four roles Material gives a static colour:
the colour, the ink on it, a container, and the ink on that.

| Meaning | Says | Dark | Light |
| :--- | :--- | :--- | :--- |
| `yours` | it waits on a person | `#f5e61a`, ink `#141300`; container `#4d4800`, ink `#f5e61b` | `#676000`, ink `#ffffff`; container `#f5e61b`, ink `#4d4800` |
| `alive` | a session, or a check's command, runs on this machine | `#c4a8ff`, ink `#0c1416`; container `#45218a`, ink `#e9ddff` | `#7732d9`, ink `#ffffff`; container `#ecdcff`, ink `#5e00c1` |
| `failure` | it failed | `#ff7676`, ink `#2a0506`; container `#92011a`, ink `#ffdad8` | `#b5242f`, ink `#ffffff`; container `#ffdad8`, ink `#92011a` |
| `rest` | it is over, or only counted | `#a9aaa8`, ink `#0d0d0d` | `#2f3031`, ink `#f2f0f1` |

`failure` is Material's `error` (`error-key`, `error`), the one static
colour the theme carries, so a kit part that reports an error draws the
board's failure with no mapping. The other three are the board's alone.

Every meaning is a state: what something is doing, or what it asks of a
person. **Data never takes a hue; only what the data means for a person
does,** with two exceptions. One is the for-and-against pair, below, which
tints a diff, a fence's rules and a measure's move by what they mean for a person.
The other is an add-on's own picture, in its box beside the add-on's name: it is a
picture, not a state, and keeps the colours its owner drew it in. A cost, a clock, a count and a try's number are data, drawn in
ink. So money is no meaning: a cost's sticker keeps its shape, rounded
and mono, on the Control rung with plain ink, and takes a colour only
when the cost becomes a state: over its budget it is `failure`, and a
spend that needs a person's word is `yours`. A session's memory is the
same: plain ink, and `failure` from 90% of its limit, which it then names.

- **Yours** is the acid yellow, the seed, and it says your move: what
  waits on a person (the tag "waiting", a count of what waits, a
  gate, the edge of a card that waits) and the one filled action of a
  view. A waiting part is told from an action by its form: a tag, a count
  or an edge is never pressed, and a button always is.
- **Alive** is violet, and says one thing: a session or a check's command
  runs on this machine now, and what is drawn so says the memory it holds
  wherever its row says figures and the machine measures them. Nothing of
  ours runs while a check waits on a condition written elsewhere, or has not
  started, so neither is violet: the first wears the waiting mark (*Glyphs
  and marks*), the second is queued, at rest. It is on a session at work,
  the live step on a rail, a wire carrying live work. A run named in words
  is plain ink; a link drawn between two runs on the runs graph wears the
  meaning of the run it leaves (at work, yours, failed, done) and never
  moves. Selection and focus are ink, never violet. The line under
  a page's name, lit in violet on every page today, says nothing and is
  ink: the name's own colour under the name, a hairline beyond it.
- **Pink, on a live link (`#ff2e97`):** the colour of what moves along a
  live link, a packet on a wire, only while it moves: never text, never a
  fill, about 30° from the failure red. It is the board's own variable,
  defined by the first change that draws a moving link (the Floor's or a
  run graph's live wires), and not before.
- **Failure** is kept for what failed, readable on every rung, and for the one
  press that cannot be taken back, in its dialog: the tab and the filled button
  of a *final* dialog, and no other button of the board. A board where nothing
  failed and nothing is being removed does not show it.
- **Rest** is the label's grey, with black ink, for what is at rest: a
  count, a clock, a finished run, a count of the runs in flight. A step that is done
  and a wait on another run are filled in sage, rest's own cool grey,
  its tint and not a fifth meaning, written beside the theme as the four
  are (`--meaning-sage`): `#9aa3ad`, ink `#0c0d0e` dark; `#6b6e72`, ink
  `#ffffff` light. It is no `outline`, which is a line and too light
  under white ink.

### For and against

Two tints say for and against: green for, rose against. Every tool a person
has used draws a diff in them, so they are read without a key. They are no
meaning and no fifth hue of state: a tint never says a run's or a step's state.
The board draws them in three uses, and nowhere else:

1. **A diff:** green for what a change adds, rose for what it removes.
2. **A fence:** green for a rule allowed, rose for a rule denied.
3. **A measure's move:** green for a move that is good for a person, rose for
   one that is bad, judged **by what the move means, never by its direction**.
   A cost or a count of failures going up is rose; a pass rate going up is
   green; a move that is neither good nor bad, such as a count of runs, stays
   ink.

Which way is good is a fact about the figure, not about the page that draws it:
cost up is bad, a pass rate up is good, a count of runs is neither. It is
written once per figure, in one table of the board's `apps/web/src/lib` keyed by the
figure, which every page that draws a move reads; a page never decides it. The
look's `FigureMove` takes that way as `good` beside the way the figure moved,
and judges the tint itself.

Colour is never the only sign: a diff's line has its mark (`+`, `−`), a
fence's count its glyph (a check for allowed, a ban for denied), and a move its
arrow. The tints are written beside the theme as the meanings are
(`styles/meanings.css`, `--diff-*`, keeping the name of their first use: one name
for one colour, see *The names the board writes*), and drawn through the look's
parts alone: the Diff part (`DiffLines`, `DiffItem`, `DiffCount`, `DiffBar`,
`DiffSquares`: an object chip's five squares are the diff's bar), a fence's
`FenceCount` and a measure's `FigureMove`. On a diff, a line's band is the
ground, the words that changed inside it take the stronger band, and the mark
takes the third colour. Text on a band stays `on-surface`; only the mark is ink
of a tint, and a count or a move is drawn in its mark. The rose is kept off the
failure red: a removed line or a denied rule did not fail, and a move against a
person is no failure until a page makes it a state. Ink on a line band reads at
7:1, ink on a word band and a mark on its band and on every rung of the ladder
at 4.5:1, in both schemes. A third hue is refused (`apps/web/test/palette.test.ts`).

| Variable | Is | Dark | Light |
| :--- | :--- | :--- | :--- |
| `--diff-added` | the band of an added line | `#0f2c1c` | `#e3f6e9` |
| `--diff-added-word` | the words added inside a line | `#1f5c38` | `#9fdcb3` |
| `--diff-added-mark` | for: the mark of an added line, and the ink of a diff's or a fence's count and of a measure's move | `#74db9c` | `#126135` |
| `--diff-removed` | the band of a removed line | `#36141c` | `#fbe6ea` |
| `--diff-removed-word` | the words removed inside a line | `#6d2537` | `#f2b8c4` |
| `--diff-removed-mark` | against: the mark of a removed line, and the ink of a diff's or a fence's count and of a measure's move | `#f3a5b6` | `#a3264a` |

### A chart's two inks

A chart draws in the two inks and no hue: data never takes a colour, and a change
is said by the page in ink, as text (a number's sign and its words), never by a
shade of a series. The series of the window now, a bar and a fill are
`on-surface`. A mark that is not a series (a tick, a dashed tick, a whisker, its
cap, a label) is `on-surface-variant`, and what the window before draws as a
series (its grey line, a reach, the parts of a split bar after the first) is
`on-surface-variant` at 45%. A track is `surface-container-high`, a hatch is
`outline-variant`. Series are told apart by their order, their gaps and a label
beside them, never by a hue, and no `--chart-n` variable is written. A figure a
chart draws is always said in text beside it, and a move said there takes the
for-and-against tint by what it means (*For and against*), never the series. Nothing in a chart moves.

### A map of space

What something holds is drawn as blocks, each as large as what it weighs, which
fill their map whole: an empty place would read as free space. A block's look
says what becomes of it, never what it is, and the legend names the three in a
word each:

| Look | Drawn | Says |
| :--- | :--- | :--- |
| Solid | `surface-container-high` | Kept |
| Hatched | the chart's hatch, lines of `outline-variant` 6 pixels apart at 45 degrees, on `surface-container-low` | Leaving |
| Outlined | a yellow cut edge, no fill and no glow, its words in the same ink | Yours |

The look is never the only sign: a block's name to a screen reader, its tooltip
and the list under the map say the same in words. A block shows its name, its
line and its size by its own room, and nothing where it has none. A name a
person gave keeps its own case, in `body-small`. In a narrow box the blocks are
a list of bars. Nothing in a map moves.

Two maps side by side are on one scale: a block of either is as large as what it
holds against a block of the other, and so are their bars. Each takes its share
of the width. One under a quarter of both keeps a quarter of the width, is as
much shorter as the scale asks, and has its list open under it. What nobody has
read yet is a dashed box of `outline` in the place of its map, with no ground,
and the legend names it while it stands there.

### A rank

A value that is one of an ordered few (how trusted, how much effort, how wide
an access) is a rank. It is drawn by fill and tone, never by a hue: data never
takes a colour. More ink is more of what the scale names, never safer or better:
Enforce, a folder worked on and the widest mode are the most ink.

**Two to four levels are a tag**, `RankTag`, on one ladder of four rungs:

| Rung | Drawn | Taken by |
| :--- | :--- | :--- |
| Filled | `on-surface` as the ground, its word in `background` | the highest |
| Tonal | the resting fill of a control | the one under it, of three or four |
| Outlined | an `outline` line, no ground | the third of four |
| Dashed | a dashed `outline` line, no ground, its word in `on-surface-variant` | the lowest |

Three levels leave out the outlined rung, two take the ends, and no two levels
of a scale share a rung. Trust, the access mode and a folder's access are such
scales, each written once with its direction (`packages/ui/src/facts/rank.ts`).

**A longer scale, or one whose length varies, is pips** beside its word, `Level`:
one a level, flat, equal and each cut at its top right, those up to its own
filled, in the ink of the word. An effort
and a permission mode are such scales, read from what the harness and the model
serve; a word its scale does not list, or whose scale is not read, stands alone
with no pip.

**A ranked tile** says its rank too (*Choices*).

**Dashed is the lowest rung, dotted is unknown.** A dotted tag is what the board
cannot read, name or judge yet; it is no rung. This is said of tags alone: a
dashed box that takes a file, and the lines of a graph, are neither.

### An amount against its limit

What is spent or held against a cap is one bar, `LimitBar`: a neutral track, an
ink fill, and a tick at the limit, at four fifths of the track, so there is room
to pass it. The fill turns to the failure hue once it is over the limit, or near
it where the page has a rule that says near; at the limit exactly it is ink. Its
figures stand in words beside it. The kit's `Meter` ends at its limit, so the
board does not use it, and `RuleBar` is a chart's: a figure on an axis, with no
limit to pass and no meter to hear.

A step's budget at a gate is read against what recent runs cost too, so it has
a bar of its own, `BudgetBar`: the fill is what was spent, a thick ink mark the
cap, and two thin quiet ones the median and the p90, each said under its own
mark. Each row has a scale of its own, whose largest amount stands at nine
tenths of the track, so none runs off. The fill turns to the failure hue past
the cap. It moves nothing: a cap typed is drawn at once.

Both are one part, `LimitMeter`, which draws the track, the fill and its hue;
each gives it a scale and marks of its own.

### The names the board writes

One name for one colour. The board's own parts write the meanings
(`yours`, `alive`, `failure`, `rest`, each with its `on-` and
`-container` roles) and Material's neutral roles (the ladder, the two inks,
the two outlines). They write no accent role (`primary`, `secondary`,
`tertiary`): those are the kit's, for its own parts; the board's filled
button is the kit's, or the look's cut one. The names another
library brought (`muted`, `muted-foreground`, `card`, `accent`,
`destructive`, `border`, `foreground`) each repeat one of the above and are
not written in new code.

## Typography

Three jobs, three faces, and a fourth for a label's numerals.

- **Michroma lettering** (display, headline, title-large): wide, thin,
  square, the face of a head-up display, set in capitals on the hardware:
  a page's name, a section's plate.
- **Chakra Petch for what is short** (the three label roles): a button's
  word, a tag's, a rail's name, a table's heading. Squared, with cut
  terminals, at home in capitals.
- **Barlow for what is read** (the three body roles, `title-medium` and
  `title-small`, and so the tabs' words): a sentence, a card's line, a
  value, a list's item. It keeps the squared, instrument cut of the look
  and is drawn for small sizes, which Chakra Petch is not: a display face
  set small and dim is why the board was hard to read.
- **JetBrains Mono for what is typed or copied** (`mono`): an identifier,
  a command, a path, a log. It has a medium weight and tells `&&` from
  `66`, which the face before it did not. It also writes a tile's index and
  its note (*Choices*).

The board sets the fourth beside the kit: a printed label's numerals in
Archivo at its widest and heavy (width 125, weight 800), black ink on the
label's stock.

### Sizes

Text a person reads is never under 13 pixels, and a sentence is 15.

| Role | Size and line | What takes it |
| :--- | :--- | :--- |
| `body-large` | 16 / 24 | a paragraph that is the page's subject: a closeout, an intent |
| `body-medium` | 15 / 22 | the default: a sentence, a card's line, a value |
| `body-small` | 13 / 18 | what stands beside text: a meta line, a caption, a table's cell |
| `label-large` | 14 / 20 | a button's word |
| `label-medium` | 12 / 16 | a tag's word |
| `label-small` | 11 / 16 | a rail's name, a table's heading, a tile's label |

Only a label is under 13 pixels, and a label is a word or two in
capitals, never a sentence. Mono text takes the body role it stands in,
one pixel under it where it runs beside a sentence.

The three label roles are the look's small caps, as printed on a label:
heavier than Material's (weight 600), tracked wide, and set in capitals
where they are written. Each is tracked for what it mostly draws: the
large and the medium by six hundredths of an em; the small by a tenth.
The three body roles and the medium and small titles are not tracked:
running text is set as its face was drawn. Every other size, weight and
tracking of the kit's roles is Material's.

### How text is written

The board's own parts set text through the kit's five type primitives
(`Display`, `Headline`, `Title`, `Body`, `Label`), never through a raw
type class (`text-body-small`). A primitive carries its role's size,
line, weight, tracking and face together, and takes its ink from the
surface it stands on, so the pairing of an `on-` ink with its fill holds
without anyone writing it. The one ink a part states is the quiet one:
`colorRole="on-surface-variant"`, on a label, a unit, a time, a hint,
and never on a sentence.

Words are few. A label, a heading, a state and a button are a word or
two. A short line stays only where it warns or says a format. Eight
concepts are Nemia's own (factory, card, gate, hire, harness, proposal,
program, Nemia) and keep one short sentence each, shown once, on their
own page or empty state. A sentence that says more than its word goes on
hover, as one short sentence; one that only restates its word is
deleted. An error still says what went wrong and what to do next. A
screen reader's name follows the label it mirrors.

`apps/web/test/few-words.test.ts` holds each text of `apps/web/src` to its place: a label
is three words at most, a line ten words or two sentences. A text over
that is listed in the `longText` baseline, one file per source file, which
only shrinks; one that stays is in `KEPT` with why.

The patterns the factory's pages set, which the other areas copy:

- **Loading label:** `Reading <noun>…`, no article: "Reading servers…".
- **Unknown name:** "No factory named {name}."; with a page's own heading, "Unknown factory" and one line that says what to type.
- **The default factory's empty page:** "The default factory has no <noun>." Nothing about why.
- **Empty list:** "No <nouns>", or "None" in a cell. A second short sentence stays only where it gives the next step or a format ("No skills. A skill is a folder with a SKILL.md.").
- **Paragraph under a title or card heading:** deleted. What it said that the title does not goes on the title's hover (a native `title`) as one sentence; a warning stays as one line.
- **Field hint:** kept for a format ("Letters, digits, - and _.", "name=value, separated by commas.") or a warning; one that restates its label goes.
- **Done line:** "<Past>. <What follows, five words at most>." ("Recorded. New runs use it.")
- **Add buttons** stay three words ("Add a skill"); each dialog's title matches its button.
- **Radio tile description** that restates its title is deleted.
- **A state or a switch:** one word or two, its meaning on hover ("Memory files", hover "Loads its memory files into sessions.").
- **The concept sentences** (factory, hire, proposal, program, and the welcome's harness, card and gate) are ten words or fewer, so `KEPT` stays empty. Harness: "A harness is the coding agent every session runs on." (the harness question, on the welcome and in Setup). Factory: "Where your workflows run, with the agents it hires." Hire: "A hire is the agent chosen to do a step." Card: "A card says what you want done." (the first card). Gate: "A gate waits on you: approve, or send it back." (the first card's gate hint). The runs area copies the card and gate words.
- **A folder** is the word for a volume on the welcome, as on the factory's Folders card.
- **An absence says only the absence:** "No session yet.", "Not filed yet.", "No run named {name}." It never says why nothing is drawn.
- **A field's hint is shown once:** in the placeholder or in the supporting text, never both; the placeholder is the short one.
- **A state's hover is the state and its one move,** each in five words or fewer: "Past its budget. Raise the cap to go on."
- **A column heading stays a word.** What it measures goes on its hover.

### File names, counts and marks

Three small rules hold for every page.

- **A file name too long for its place is cut in its middle**, keeping its extension and the six characters before it, whole; the
  head gives way first, with an ellipsis, and the full name is on hover (`FileName`, `nameCut`; on a chip with its size, `FileLabel`). A name with no extension keeps its last
  six characters; a dot file has no extension.
- **A count beside a label sits on the label's line, in the label's face**, with tabular figures: not mono, and not the kit's badge.
  There is no count where there is nothing to count.
- **A mark beside a title is centred on the title's first line**, at its cap height, however many lines the title takes: the mark's
  box is one line of the title tall and holds the mark in its middle.

### A file in its frame

A step's files are looked at in one frame, one at a time (`FilesFrame`): cut
at its top right, a tick at each other corner, 16 by 9 and at most 70% of the
window tall. Under it stands the step's sentence, after New or Removed where a
gate asks about the file; then, in mono, the file's place, its whole name, its
size or its lines and a link to a picture's full size. A
strip of plates follows, and a chip for each file that cannot be shown. From
48rem of room the strip is a column to the right of the frame, as tall as it,
that scrolls down.

The same frame stands in the step's panel and at its gate right after the head.
The icon button at the end of the line under it opens the viewer's sheet, where
the step's files are listed in a tree, by folder, each with its size. There a
picture or a pair keeps the frame, over a strip of the pictures alone, and any
other file opens in the board's one file reader, as an agent's, a skill's and a
workflow's does. Where the sheet is narrow, the tree is a picker above the file.
The frame stands too wherever a closeout's view or a gate's places the files,
under the title the view gives, as wide as the page's main view or the gate. A
gate whose author wrote it a view shows what the view places: no frame where it
places no files.

- **Nothing is drawn over a picture**: no scan line, glow, tint or state layer.
  A pair's line and its two tags are the only things that lie on one.
- **The frame draws a preview**, light enough for a slow road, and says the
  original's size. Full size under it opens the original in a new tab; a pair
  has Full before and Full after, and its two previews are made at one size.
- **A picture is whole**, never cropped and never enlarged. A plate is a
  thumbnail and may crop.
- **The picture shown is read first**, then the one to come: the next one, or at
  a gate the one an answer goes on to, so going on waits for nothing. No other
  is read whole, nor one an arrow held down only passes. A plate reads a small
  picture of its own, once it has stayed near view. A picture still read holds the frame with
  a block that says "Reading picture…" in its middle. A reader with no script
  is shown the picture at once, and a pair side by side.
- **A pair is one thing**, compared by Wipe, Side or Blink. Two sizes are drawn
  at one scale from one top left corner, and both sizes are said.
- **A text shows its first forty lines, a log its last forty**, and each says
  how many are left out. Opened wide, either is whole in the file reader.
- **Pictures come first, then texts, then chips.** JSON is a chip in the panel and
  at a gate, and is read in the viewer.
- **The files a step did not name are chips**, a name and a size each.
- **The plate shown is said in ink and by its cut**, never in yellow. The
  others are dim: a picture at 55%, words in the supporting ink.

## Shape

Every corner of the kit is square: all six radii are 0. A cut corner and a
rounded sticker are not radii; the board draws them around the kit's
components. The board writes no radius of its own but three: a sticker's
corner, 14 px (`rounded-sticker`), her face's press target (`rounded-face`),
and `rounded-full` on what is round by what it draws, a dot that shows a
state, a face and its ring, a wait's ring. A wait's glyph drawn as one of
the kit's shapes keeps that shape's own outline. Each of those is named, with its
reason, in `apps/web/test/corners.test.ts`, which refuses every other radius.

One shape for one kind of thing, on every page. A cut is always the top
right corner, on a button, a frame and a tag alike, and a field's alone is at
two:

- what is pressed to act, the filled button, has a cut corner;
- what holds content, a frame, has a cut corner and a hairline;
- what is stuck on, a tag, has a cut corner; a sticker that carries a
  number is rounded, and only a sticker is;
- what is typed into, a field, has its top right and its bottom left corners
  cut by 12 pixels, its edge drawn along both;
- what is set (a switch, a box, a tab, an outlined button) is square, but for the one chosen among a few and a switch that is
  on, which are cut (*Choices*, *The switch*).

The items of a FAB menu alone are cut twice: at the top right, and by a small
notch at the bottom left, under their number (*The floating layer*).

A dialog alone has two more marks. Its tab's right edge leans, 16 pixels over
its 40, and four lines lean beside it: the one slant of the board, which says
what is decided and is drawn nowhere else. A ground that is hatched is another
thing, a chart's or a map's (*A map of space*). And its three
corners that are not cut each wear a tick in ink, 4 pixels outside the edge.

The cuts of what floats are drawn as a bevelled corner (`corner-shape`), not as
a clip: a dialog's, 18 pixels, and its screen's, 11, the FAB's, 16, the plate's
it grows into, 12, and a FAB menu's items', 12 and 8. The kit grows a surface
from its button's own corner, which a clip would hide, and the FAB's cut
closes to the plate's as it grows. A browser with no `corner-shape` draws
them all square. A question grown from an outlined button is square, as the
button is.

A view of square controls alone reads as a form, not as Nemia: the cut on
its one action and on its frames is what carries the look once colour is
spent sparingly.

## Choices

A choice of one among a few takes one of two parts, by what it does.

- **A quick choice among peers** (a filter, a view, a sort, a range) is a
  connected group, `ChoiceGroup`. The chosen one is filled with ink, its
  words in `background`, with a check before its word, or in its icon's place,
  and a 10 pixel cut on its top right corner. The others lie flat on
  `surface-container-highest`, 2 pixels apart. The group hugs its words
  everywhere, and wraps.
- **A choice with consequences** (trust, a source, a mode, a gate's question)
  is tiles, `RadioTileGroup`, or `CheckTileGroup` where it takes several.
  Each has its name and one line that says what it means, true to what the
  code does; a name that says it all has no line.

**When neither fits.** More than five peers take a menu, or chips where
several may be picked. A step's tries stay a group at any count, since a try
is a number, and so do the chips of its page, since each is a door to one view. A list of things to pick from, each with its own line, stays
tiles, stacked, at any length.

**The tile's look.** The chosen tile alone is framed, so a page of twenty
tiles shows one frame a question. It is said by ink and by shape, never by
yellow, which stays the page's one action:

- its ground is the Raised rung and its border is ink;
- its top right corner takes a 12 pixel cut, and each other corner a small
  tick, 3 pixels outside the tile. While the focus ring is drawn, the ticks
  give way to it;
- an ink rail, 4 pixels, runs down its left edge while the tiles are stacked.
  Side by side there is none.

Every tile opens with a small mono index: a number for a setting, which a
screen reader does not say, and for a question's option the letter it is
answered by, on the board and at the terminal, which it does. It is outlined,
and turned over to ink once chosen; where several may be chosen a check takes
its place. A word or two may follow its name, mono and quiet: a question's
option says `Its pick` for the pick of whoever asks. Once the question is
answered its tiles are only read: the one chosen keeps the frame, and says
`chosen` there too. A question's two ways out are no answers it offers, so they are two
small radios under its tiles, with no letter. A tile's line is read, so it is
`on-surface`; only a disabled tile's is quieter.

Where the choice is a rank (*A rank*), the tile says which level it is. Of three
or more, pips stand in the index's place; of two, nothing does, since the names
say it. At rest the edge is as firm as the rank: `outline` for the highest,
`outline-variant` between, dashed for the lowest. The chosen tile's edge is the
ink border, whatever its rank.

**Side by side or stacked.** All the tiles of a choice stand in one row, or
all in one column. They go side by side once each has about 14rem of its own
place: 28rem for two, 42 for three, 56 for four. Five or more are stacked, and
so are a question's options.

## The switch

A switch is a plate that says On or Off, in the mono face, in a cell of its
own. The part is the kit's `Switch`, or `PendingSwitch` where its change may
still be out; the look is one recipe (`look/switch.recipe.ts`).

- **The label inside,** for a short name, alone or beside others: a plate 36
  pixels tall, the cell at its left, then the label on one line. It is pressed
  48 pixels high.
- **The label outside,** for a settings row with a line that explains it: the
  words at the left, the cell alone at the right, 52 by 34. The whole row is
  pressed.

Off, it is square in an `outline-variant` hairline. On, the cell is turned
over to ink with its word in `background`, the line is ink, the top right
corner is cut and each other corner takes a small tick, 4 pixels outside,
which the focus ring clears. It is ink and never yellow: a switch is a state,
not a move that waits.

The word is drawn and never read out: a screen reader hears the switch's name
and its own state. At 11 pixels it is under the 13 px floor of *Sizes*, as a
factory mark's letters are: the cut, the ticks and the ink say the same.

## Glyphs and marks

The navigation's glyphs, a factory's mark and the sign of a session at work are the board's own, drawn beside the kit, which holds
lucide's icons and none of them.

- **Glyphs** sit on a grid of 24 with a stroke of 1.5, square ends and mitred joins, where lucide's have round ends and round
  corners: a board where every corner is square or cut. They take the ink of the line they stand in, and are never a colour.
- **The mark** is a factory's initial in Michroma, in capitals, on a tile whose top right corner is cut. At rest the tile is the
  Control rung; open it is turned over, as the kit's selected parts are, `on-surface` under `background`. Two factories shown
  together with one initial take their first two letters. Its letters, 11 and 9 px on the small tile, are under the 13 px floor of
  *Sizes*: it is decoration, never read alone, as the factory's name always stands beside it or in its link's label.
- **The waiting mark** is a step whose check waits on a condition written elsewhere (`half`, `markPaint`): its node's own
  shape outlined in sage at 1.6, its left half filled in sage. It has no glow, no pulse and no growth, since nothing of ours runs. A
  node drawn by two chevrons has no half to fill: its left one is sage at the full stroke, its right one a quiet hairline. Its chip is
  outlined and says "waits on" and the condition. The bar of a join's part whose run only waits on a condition is drawn the same:
  outlined in sage, its left half filled.
- **The at-work sign** is a square of 6 px in `alive`, the size of the kit's small badge, and does not move. It is square since only
  a sticker is rounded: it is the look's own mark, while a dot that shows a state elsewhere on the board is round by what it draws.
- **Code in the file reader** takes the highlighter's light and dark themes (a token's colour is one of two variables, picked by the
  board's theme), not the four meanings: a colour that says what a word of code is, never what a person should do.
- **In light** nothing is drawn again: every colour of the glyphs and the mark is a role that turns with the scheme, held in light by
  the theme's guards. The story of the mark in each state is pictured in dark alone.

## The sidebar

One sidebar, 272 px docked and a rail of marks 64 px folded, on every page (`components/frame/Sidebar.tsx`). It is built of the kit's
parts: `ListItem` for a line, `Menu` for the account, `NavigationDrawer` for the drawer on a narrow screen, `Badge` for a count.

- **Lines are 36 px tall, 32 px for a place of the open factory, and 48 px in the drawer.** The kit's list item is 56 px, which
  holds six factories on a window; the sidebar holds a dozen. It is a departure from the design system, taken for the density of
  a list a person scans, and the drawer keeps a finger's 48 px.
- **The + that creates a factory** ends the Factories caption's row, 32 px docked and 48 px in the drawer, outside the list, so it
  never scrolls away; folded, it is a mark over the factories' own. It is lit on its page, as a line is.
- **Ink on neutral.** A line rests on the surface, and the open one is turned over as the kit's selected parts are. The only colour is
  a count in the kit's primary, the yellow of what asks something of the person, and the at-work sign.
- **Text is 13 px or more**, the floor of *Sizes*; the role line under her name is drawn, never a link.

## What the kit owes this look

Two things asked of the kit (the design system repository), the first since a
theme change alone cannot say it:

1. **Static colours**, as Material's theme builder gives them: a named
   colour of the project's own that the generator turns into its four
   roles in both schemes. The four meanings are written by hand beside the
   theme until then.
2. **A carousel with one tab stop.** Each item is a tab stop its props cannot
   change, so Tab passes every plate of a long files strip. Where the strip is
   a row, Up and Down leave it at once until then; where it is a column, they
   step along it.

## Elevation

No shadow, and no colour: height says no meaning. What is raised takes the
ladder's Raised rung and a hairline that grows plainer as it rises, from
`outline-variant` to `outline` to the text's ink.

## Where a page starts

Every page starts at the left edge of its frame, under its name in the head, at
every width. The head's words, the tabs and the page share that one edge, 24
pixels from the column's side, and 12 in a narrow column.

A page's span says how wide its content may grow, never where it starts. A page
grows to 128rem, and one that is read or filled in to 48rem. The room past that
stays empty at its right.

No page centres a block of its own: an empty state, a form and a card start at
the edge too, as wide as their words need. These are no blocks of a page, and
may be centred in their own box: a glyph or a mark, a toast or a legend over a
canvas, a picture in its viewer, the words inside an agent's card.

A page says its name once. The head says where you are: the way there, each
level a link, and then, for a place (Roles, Runs, Settings), its name. What has
a title of its own (a run, a card, an agent, a workflow) keeps it on the page,
beside its state and its actions, whole at every width, and the head shows the
way there alone. In a narrow head a place shows its name alone, and a thing the
nearest level above it.

## The floating layer

One thing floats over a page: its one main action, where the page is a list
that scrolls and the action adds to it. It is a FAB with its words beside its
icon, 16 pixels from the right and the bottom of the page's column, over the
machine bar and beside a docked sheet, at every width. The layer leaves room
under the page, so the last of it is read clear of the FAB. One action is
never a menu.

Two actions that both add to the page are a FAB menu, and the board has one,
drawn by its recipe (`fabMenuCutRecipe`) on every page. Its button is its icon
alone, named to a screen reader. Its items stand over it, each a plate on the
grown plate's neutral ground: a number, 01 nearest the button, which a screen
reader does not say, then its icon and its words in capitals. A hairline trace
joins each to the button. The number's cell turns yellow under the pointer,
since to press the item is your move. Open, the button is a square in ink with
the cross that closes it, since closing is not. Each opens a dialog, since
the menu folds as an item is pressed. A viewer who may do one of the two is
given the plain FAB with its words.

What floats has one elevation, level 3, an `outline` hairline: at rest, under
the pointer and grown.

**Which surface a form takes.**

| The form or the question | Where it is asked |
| --- | --- |
| One or two fields, or a question about what can be done again | in place: the FAB or the button grows into it |
| A decision that cannot be taken back, a long form, or one that must read or look something up before it can be sent | a dialog |

What grows has no scrim and no blur: the page behind is read and scrolled. It
folds back by Escape, by Cancel and, on a form, by the cross its icon turned
into. A press outside does not close it, so what was typed is not lost to a
stray press. One is open at a time. While what it sent is out it stays, and a
refusal is said in it.

**The dialog.** The board has one, the look's `CutDialog`, for every question,
form and reading that stops the page. A frame on the Frame rung, cut at its top
right, holds a black screen 7 pixels inside its edge: the title, then a
question's words or a form's fields, which scroll where the window is short
while the title and the deck stay. Under it is the deck: at its left a tab with
a mark, at its right the buttons, `Cancel` first and the action last. With
nothing to send, `Close` stands there alone.

The tab says what the decision is before a word is read, and the action is
filled in its colour:

| Kind | It is | Colour | Mark |
| --- | --- | --- | --- |
| final | a decision that cannot be taken back: a removal | failure | a warning |
| yours | your move: a gate's answer, and every form | yellow | a shield, or the glyph of what it adds |
| plain | any other question, and words to read; the kind of a dialog that names none | ink | an i, or the glyph of what is read |

The tab is not read out, so a final dialog's title says it cannot be undone
("Remove github for good?"), and a screen reader is told it is an alert. The
tab fills while the action is under the pointer or has the keyboard's focus.

A dialog is 520 pixels wide for a question or a short form, 640 for a longer
one, 736 for a gate and 920 for a table, and never nearer than 16 pixels to the
window's sides. Narrow, the lines beside the tab go first, then the buttons
wrap in their order, the action last; no button is ever cut.

Escape, `Cancel` and a press outside close it, with two exceptions: a press
outside never closes a final one, nor one the person has written or answered
in, even where that field is folded away since, so nothing is lost to a stray
press. While a send that must not be left is out, nothing closes it.

**How a form is laid out.** The look's `Form` draws every form of labelled
fields in one order: the fields, what the last send was refused for, then the
action's row, so a refusal stands where the person pressed. The row holds the
form's one filled button, `Discard changes` once there is something to throw
away, `Cancel` where the form stands in what closes, and a quiet line on what a
send does. `Cancel` is off only while a send is out. Where the buttons stand
depends on the surface the form is in, never on the form:

- **A page's form, or one inline in a page:** the action under the fields, at the
  left, `Cancel` after it.
- **A dialog:** the buttons in its deck, `Cancel` first and the action last, the
  quiet line after the tab.
- **A popover, a side sheet, a floating surface (the grown surface):**
  the buttons at the right, `Cancel` first and the action last, as Material's
  dialogs place them.

The surface tells `Form` which it is, so no form says it. `Discard changes` stands
between the two, and in a floating surface the quiet line stands at the left.
Where one row does not hold them, the line goes over the buttons, and the
buttons wrap in their order. The button is outlined, not filled, where the page
holds another filled press, or where the send writes nothing yet. Parts stand
20 px apart and fields 16. Fields stand in one column where the form is narrow and in two or three where
it has the room, by its own width and not the page's; one given `wide`, for a
long line or a long text, takes the whole row. A form whose fields write as they are typed
has no button.

## Motion

Every change a person causes moves once, from its cause. A thing that opens
grows out of the press that opened it, a thing that changes place travels
there, and what stood around it closes the gap. Two things alone move with no
press: a step that newly waits on the person, and a count that changed.

**What moves, where it starts, and for how long.**

| The change | How it moves | Time | Easing |
| --- | --- | --- | --- |
| A dialog or a side sheet opens | out of its press, in the press's colour for the first quarter | 300 | emphasized decelerate |
| A dialog has settled: its second beat | its mark drops from before the title into the tab, passing its place by 3 pixels, or from 120 pixels above it, fading in, where the title is more than 200 away; the tab's outline is drawn and its lines slide in; the ticks step out | 320 at most, its delays included | emphasized decelerate, then standard |
| A dialog's action is under the pointer, or has the focus | its tab fills with its colour | 150 | linear |
| It closes | back into its press | 200 | emphasized accelerate |
| A FAB or a button grows into its form or its question | from its own box, corners and colour, where it stands | 300 | emphasized decelerate |
| It folds back | into the FAB or the button | 200 | emphasized accelerate |
| A FAB menu opens or closes | its trace is drawn up from the button while its items slide 16 pixels in from the right, the nearest first, and they go back the same way; the button turns to ink as its icon fades into the cross | 350 at most, its delays included | emphasized decelerate |
| A menu or a list of options | unrolls from its control | 200, and 150 to close | the kit's |
| A card becomes the run it started | from the card's box to the run's head | 300 | emphasized |
| A card or a row comes | up 8 pixels, fading in | 180 | standard decelerate |
| It goes, and its gap closes | fades, then the others travel | 110, then 180 | standard accelerate, then decelerate |
| A row of what waits is folded or opened | its cards and its short rows change over in one place, and what is under them travels | 110 to go, 180 to come | standard accelerate, and decelerate |
| Scan, Scan again or Stop is pressed on the Storage page | what the block or the line says changes over in one place | 110 to go, 180 to come | standard accelerate, and decelerate |
| A page changes | up 8 pixels, or 12 along its tabs, the way the person went | 200 | standard decelerate |
| A tab inside a page | the line glides and the panel slides | 250 | the kit's |
| A chip of a step's page or panel is pressed | its view slides 12 pixels in, the way the person went along the chips | 200 | standard decelerate |
| List or Graph is picked over the runs in flight | the view slides 12 pixels in, the way the person went | 200 | standard decelerate |
| The runs graph is zoomed by its buttons, or a run the keyboard reaches is out of sight | the view moves to its place | 200 | linear |
| Fit is pressed on the runs graph | the view goes to the whole graph | 280 | linear |
| A run or a count is pressed on the runs graph | the view goes to what it lights, and the rest dims | 280, and 200 to dim | linear, and the kit's |
| What was lit on the runs graph is let go | the rest comes back, the view still | 200 | the kit's |
| The parts to come of a run are opened or closed | their box grows down, or back, and what stands under it travels with it | 280 | linear |
| The runs graph's minimap or its words about the wheel come or go | fades, moving nothing | 200 | the kit's |
| A level of a tree opens or closes | its rows come or fade, and the rows below travel | 300, and 200 to fade | emphasized decelerate |
| A chip comes, goes or grows | the chips beside it make room | 350, and 200 to fade | a small bounce |
| A press | dips to 97 % while it is held | 100 | standard |
| A switch is turned | its cut opens and its ticks step out as its colours turn over; turned off, they go back | 300, and 150 for the colours | a small bounce |
| The drawer is swiped away | follows the finger, then goes the rest of the way | 200 at most | emphasized accelerate |
| A snackbar or a badge goes | fades | 200 | the kit's |
| An arrow beside what scrolls sideways is pressed | the content slides the way it points | 200 | standard decelerate |
| A tab its strip cuts is opened | the strip slides until the tab is whole | 200 | standard decelerate |
| A count changes | the old figure rolls out, the new one in | 160 | standard decelerate |
| A choice is made | the chosen one's cut opens from its corner as its ground turns over; on a tile the ticks step out and the rail is drawn down; the one left goes back | 200 | standard |
| A step newly waits on you | its yellow edge is drawn down, and one ring leaves its words | 240 and 320 | standard decelerate |

Times are milliseconds. The press's yellow shows only where the press was the
yellow one, the gate and New card. It is gone by 75, so no sheet reads as
yellow. A FAB's yellow turns to the plate's grey as the plate grows.

**What never moves.** A value that ticks: a clock, a cost, tokens. The figures
of the Stats pages. The frame: the sidebar, the head and the machine bar,
though a count they hold may roll. A whole new page of results (a pager, a sort
or a filter): the rows of a table or a grid list never travel. What a page
shows as it is first read. A picture, and the swap of a pair in Blink: a fade
over either is a tint. Nothing loops, tilts, drifts behind the page or follows
the scroll. A small bounce is a matter of judgement, by Material 3's motion
guidance.

**How much.** One press moves its cause and its result, two things at most,
besides a gap that closes. No move runs past 350 ms, its delay included. A
dialog alone has a second beat: its frame settles, and that sets off its
mark, its tab and its ticks, each within 350 ms of it, about 620 in all. Its
buttons and its fields take the person from the first frame.

**Reduced motion.** A person who asked their system for reduced motion sees
nothing move, fades included: the change is drawn at once.

**The exceptions, by name.** Three signs that an agent is at work repeat: the
ring on a graph's step at work, the shimmer on a conversation's running line,
and the agents' faces. The kit's loaders repeat too, for the same reason: a
wait's glyph, the skeletons, and the line over a page on its way or content
read again (*Waits*). A new loop is refused (`apps/web/test/motion.test.ts`). The docs' landing page tells its story
with a motion of its own.

**Where it is written.** In the look and the kit, never in a page: a page names
the part. Motion, the library, is reached through `Moving`, the look's
`MotionRoot` and the kit itself. The kit's curve for its small parts, which bounces, is the
kit's own, and no other curve of the theme passes its end. The kit's rows are
held still by a recipe that `MotionRoot` gives.
The rest is CSS or the browser's own `element.animate`. The board's own times
are `--look-*`, in `packages/ui/styles/moving.css`; the others are Material's.

**What a change says.** A change to the board names each motion it adds and
where it starts, or says that nothing moves and why. Its story shows the part
moving and at rest.

## Waits

Whatever a person waits for shows that it is working. There are seven kinds of
wait, and each is drawn one way.

| The wait | What it shows | The part |
| --- | --- | --- |
| A first read | the shape of what is coming, and no count, no zero and no "nothing" until the read is in | `Reading` |
| A re-read of content already shown | the old content, in its own ink, under a thin line | `Rereading` |
| A press still out | its control keeps its look and the focus, draws the wait's glyph and takes no second press | the kit's `Button` and `IconButton` with `isLoading` (a menu's own button too), `CutPress`, `CutIconPress`, `PendingSwitch`, and `pending` on `SelectField`, `SuggestField` and `RadioTile` |
| A short read: one answered in a line, or one that asks a harness or git | the wait's glyph with its words | `PendingLine` |
| A picture still loading | its place, held | `Picture` |
| A result that arrives later | the thing asked for stands in its place at once, with the wait's glyph and a word for what is under way | `Pending` |
| A page on its way | the page before stays, under a thin line along its top | `ProgressLine`, in the frame |

**One glyph.** The wait's glyph is set in one file (`src/parts/Pending.tsx`), so
every wait drawn small is the same. It is a ring today. It may be the kit's
loading indicator, in a shape or a few that Nemia chooses.

**Until it is read again.** A press waits until the page holds what it
changed, read again where the answer does not say it, so the old row never stands pressable for a moment. Where several
presses stand together, the one pressed waits and the others are off. A menu
closes on its action, so the menu's own button waits for it.

**The value asked for.** A select, a switch or a tile still out shows what was
picked, and a refusal puts the old value back. What keeps a person safe shows
what the api last answered instead: Watch or Enforce, Allow bare and a
catalog's trust never read as set before they are.

**Held back.** A skeleton and a line show only once the wait has taken 400 ms,
so what answers sooner draws nothing. A press shows its wait at once.

**In ink.** The glyph takes the ink of what holds it, and the line is
`on-surface`: never `primary`, which means a move that waits on the person.

**Never dimmed.** Content being read again keeps its ink, since text at 60 % of
it falls under 4.5:1.

**Old content says what it is of.** While another range, search or page is read,
the words beside the old content (a range's name, a count, the words searched)
stay those it was read with, never those just asked. A "nothing" or a "None" is
said only of what is asked now, once it is read; a read that failed is said as
failed.

**What it says.** "Reading", the noun, and an ellipsis: "Reading path…", with no
article. A screen reader hears the same words, or "Working…" for a press.

## Scroll bars

A scroll bar is the look's wherever something scrolls: the page, the
sidebar, a panel, a table, a block of code. It is an 8-pixel square lane
with no arrows, and the ground shows through it. At rest no thumb is seen.
While the thing scrolls its thumb is drawn 4 pixels wide in `outline`, and
fades once it stops. Under the pointer the thumb takes the lane's whole
width in `on-surface-variant`, and `on-surface` while it is held. The inks
are neutral roles: a scroll bar says none of the four meanings.

The lane keeps its room wherever something overflows, so nothing moves when
a thumb comes or goes; beside the page it shows the plain ground, not the
scan lines. A table in a cut frame scrolls sideways alone, its thumb
starting past the frame's cut.

**What holds more sideways than it shows has an arrow to each side**, since a
bar that fades is easily missed. The two stand in a row above the box, one at
each end, or under a graph and the files strip. Where a section's head stands over the box they
share its line, together at its right with what they say between them, and
nothing in the head moves as they come or go; in a narrow column they take the
next line. A row of whole cards under such a head draws no bar. There are none where all is shown. The one that
leads nowhere is dimmed by its ink and edge, still readable, and keeps the
focus. A press moves the box by what it shows, less 48 pixels that stay in
view. A row of whole items says which are in view, `2–3 of 5`, and moves by
them. A wheel, a swipe, the arrow keys and the bar move it too. Three things
take no arrows: code, one line beside its copy button or a block of it, a graph
in a row or a card, and a box that scrolls both ways.

**A strip of tabs that does not fit has its two arrows on its own line**, one
at each end, so it grows no taller. There are none where only the empty end of
the last tab is hidden. A press brings the next tab whole and opens none. The
open tab is always in view: at once as the strip is first drawn or changes
size, until the person moves it.

The rule is the board's (`apps/web/src/styles.css`), not the theme's: the kit's
generator gives a scroll bar no token. What stays the system's: the list a
native select opens, drawn in the page's scheme, and the bar of a browser
that knows neither the parts nor `scrollbar-color`.

## Grain

A grain says one thing: this was printed. It is the stock of a label, and
the matte of a frame. It is never decoration, so its weight follows what
the surface is for, in three settings and no other.

| Setting | Weight | What wears it |
| :--- | :--- | :--- |
| `label` | full, ink specks in both schemes | what is stuck on: a sticker, a stat tile, a plate |
| `quiet` | a third of the frame's former weight | a cut frame that holds something to read: a card, a framed table, a pane |
| none | no grain | everything else: the ground (it has its scan lines), a well, an inset, what is raised, a control, a tag, a button |

- **A frame is quiet by default.** Its grain is felt as a matte surface
  and is not seen as specks at reading distance: the far end of the grain
  (the speck at its strongest 2%) moves a frame's ground by less than a
  twentieth of the contrast its text has on it.
- **Grain never doubles.** A frame inside a frame takes none, and nothing
  on the Inset, Well, Raised or Control rungs takes any, so the ladder is
  told by tone alone and the grain marks only its first rung.
- **The full grain is a label's.** A label is small, carries a number or a
  word in heavy ink, and is where the look wants the printed stock to
  show.

No image carries it. A grain is a tile of noise the browser draws, 220
pixels wide and repeated, in one colour whose specks come and go. The
grain follows the cut: nothing of it shows in a cut corner, and the ring
and the glow that follow the cut stay over it.

The rule is the board's (`apps/web/src/components/look/grain.css`), not the theme's:
the kit's generator gives a grain no token. A part of the look wears one by
naming it (`data-grain="label"`, `data-grain="quiet"`). Text on a grain is
measured against its far end, the speck at its strongest 2%.

## Reference CSS

```css
:root {
  --md3-dark-mode: system;
  --md3-corner-shape: round;
  --md-sys-elevation-1: 0 0 0 1px --alpha(var(--md-sys-color-outline-variant) / 100%);
  --md-sys-elevation-2: 0 0 0 1px --alpha(var(--md-sys-color-outline) / 70%);
  --md-sys-elevation-3: 0 0 0 1px --alpha(var(--md-sys-color-outline) / 100%);
  --md-sys-elevation-4: 0 0 0 1px --alpha(var(--md-sys-color-on-surface-variant) / 70%);
  --md-sys-elevation-5: 0 0 0 1px --alpha(var(--md-sys-color-on-surface) / 85%);
  --md-sys-state-hover-state-layer-opacity: 10%;
  --md-sys-state-focus-state-layer-opacity: 14%;
  --md-sys-state-pressed-state-layer-opacity: 18%;
  --md-sys-state-dragged-state-layer-opacity: 22%;
  --md-sys-motion-easing-standard: cubic-bezier(0.2, 0, 0, 1);
  --md-sys-motion-easing-standard-accelerate: cubic-bezier(0.3, 0, 1, 1);
  --md-sys-motion-easing-standard-decelerate: cubic-bezier(0, 0, 0, 1);
  --md-sys-motion-easing-emphasized: cubic-bezier(0.2, 0, 0, 1);
  --md-sys-motion-easing-emphasized-accelerate: cubic-bezier(0.3, 0, 0.8, 0.15);
  --md-sys-motion-easing-emphasized-decelerate: cubic-bezier(0.05, 0.7, 0.1, 1);
  --md-sys-motion-easing-expressive-fast-spatial: cubic-bezier(0.42, 1.67, 0.21, 0.9);
  --md3-duration-short-1: 50ms;
  --md3-duration-short-2: 100ms;
  --md3-duration-short-3: 150ms;
  --md3-duration-short-4: 200ms;
  --md3-duration-medium-1: 250ms;
  --md3-duration-medium-2: 300ms;
  --md3-duration-medium-3: 350ms;
  --md3-duration-medium-4: 400ms;
  --md3-duration-long-1: 450ms;
  --md3-duration-long-2: 500ms;
  --md3-duration-long-3: 550ms;
  --md3-duration-long-4: 600ms;
  --md-comp-checkbox-selected-container-color: var(--md-sys-color-on-surface);
  --md-comp-checkbox-selected-icon-color: var(--md-sys-color-surface);
  --md-comp-radio-button-selected-icon-color: var(--md-sys-color-on-surface);
  --md-comp-slider-active-track-color: var(--md-sys-color-on-surface);
  --md-comp-slider-active-handle-color: var(--md-sys-color-on-surface);
  --md-comp-slider-active-stop-indicator-container-color: var(--md-sys-color-surface);
  --md-comp-primary-navigation-tab-active-indicator-color: var(--md-sys-color-on-surface);
  --md-comp-primary-navigation-tab-with-label-text-active-label-text-color: var(--md-sys-color-on-surface);
  --md-comp-primary-navigation-tab-with-icon-active-icon-color: var(--md-sys-color-on-surface);
  --md-comp-button-text-label-text-color: var(--md-sys-color-on-surface);
  --md-comp-icon-button-standard-selected-icon-color: var(--md-sys-color-on-surface);
}
```

## Resolved schemes

Generated by the MD3 kit. The front matter above carries the complete
dark scheme; the light scheme is derived from the key colours. Both are
below, each role as the hex the kit derived and the `hsl()` string the
theme's `--md-sys-color-<role>` variable carries. Dark applies when
the system asks for it (`prefers-color-scheme: dark`); no class switches it.

| Role | Light | Dark |
| :--- | :--- | :--- |
| `primary` | `#676000` `hsl(56 100% 20%)` | `#f5e61a` `hsl(56 92% 53%)` |
| `on-primary` | `#ffffff` `hsl(0 0% 100%)` | `#141300` `hsl(57 100% 4%)` |
| `primary-container` | `#f5e61b` `hsl(56 92% 53%)` | `#4d4800` `hsl(56 100% 15%)` |
| `on-primary-container` | `#4d4800` `hsl(56 100% 15%)` | `#f5e61b` `hsl(56 92% 53%)` |
| `secondary` | `#5c5e62` `hsl(220 3% 37%)` | `#c6c7c9` `hsl(220 3% 78%)` |
| `on-secondary` | `#ffffff` `hsl(0 0% 100%)` | `#0e0f10` `hsl(210 7% 6%)` |
| `secondary-container` | `#e1e2e7` `hsl(230 11% 89%)` | `#2e3033` `hsl(216 5% 19%)` |
| `on-secondary-container` | `#44474b` `hsl(214 5% 28%)` | `#e4e5e2` `hsl(80 5% 89%)` |
| `tertiary` | `#5d5e62` `hsl(228 3% 37%)` | `#c6c7c9` `hsl(220 3% 78%)` |
| `on-tertiary` | `#ffffff` `hsl(0 0% 100%)` | `#0e0f10` `hsl(210 7% 6%)` |
| `tertiary-container` | `#e2e2e6` `hsl(240 7% 89%)` | `#2e3033` `hsl(216 5% 19%)` |
| `on-tertiary-container` | `#45474a` `hsl(216 3% 28%)` | `#e4e5e2` `hsl(80 5% 89%)` |
| `error` | `#b5242f` `hsl(355 67% 43%)` | `#ff7676` `hsl(0 100% 73%)` |
| `on-error` | `#ffffff` `hsl(0 0% 100%)` | `#2a0506` `hsl(358 79% 9%)` |
| `error-container` | `#ffdad8` `hsl(3 100% 92%)` | `#92011a` `hsl(350 99% 29%)` |
| `on-error-container` | `#92011a` `hsl(350 99% 29%)` | `#ffdad8` `hsl(3 100% 92%)` |
| `background` | `#faf9fa` `hsl(300 9% 98%)` | `#0a0a0b` `hsl(240 5% 4%)` |
| `on-background` | `#1b1c1d` `hsl(210 4% 11%)` | `#e4e5e2` `hsl(80 5% 89%)` |
| `surface` | `#faf9fa` `hsl(300 9% 98%)` | `#0e0f10` `hsl(210 7% 6%)` |
| `on-surface` | `#1b1c1d` `hsl(210 4% 11%)` | `#e4e5e2` `hsl(80 5% 89%)` |
| `surface-variant` | `#e2e2e7` `hsl(240 9% 90%)` | `#45474b` `hsl(220 4% 28%)` |
| `on-surface-variant` | `#45474b` `hsl(220 4% 28%)` | `#c5c6cb` `hsl(230 5% 78%)` |
| `surface-dim` | `#dbdadb` `hsl(300 1% 86%)` | `#121314` `hsl(210 5% 7%)` |
| `surface-bright` | `#faf9fa` `hsl(300 9% 98%)` | `#38393a` `hsl(210 2% 22%)` |
| `surface-container-lowest` | `#ffffff` `hsl(0 0% 100%)` | `#0d0e0f` `hsl(210 7% 5%)` |
| `surface-container-low` | `#f4f3f4` `hsl(300 4% 95%)` | `#1b1c1d` `hsl(210 4% 11%)` |
| `surface-container` | `#efedee` `hsl(330 6% 93%)` | `#1f2021` `hsl(210 3% 13%)` |
| `surface-container-high` | `#e9e8e9` `hsl(300 2% 91%)` | `#292a2b` `hsl(210 2% 16%)` |
| `surface-container-highest` | `#e3e2e3` `hsl(300 2% 89%)` | `#343536` `hsl(210 2% 21%)` |
| `surface-tint` | `#676000` `hsl(56 100% 20%)` | `#d7ca00` `hsl(56 100% 42%)` |
| `outline` | `#75777b` `hsl(220 3% 47%)` | `#8f9095` `hsl(230 3% 57%)` |
| `outline-variant` | `#c5c6cb` `hsl(230 5% 78%)` | `#45474b` `hsl(220 4% 28%)` |
| `shadow` | `#000000` `hsl(0 0% 0%)` | `#000000` `hsl(0 0% 0%)` |
| `scrim` | `#000000` `hsl(0 0% 0%)` | `#000000` `hsl(0 0% 0%)` |
| `inverse-surface` | `#2f3031` `hsl(210 2% 19%)` | `#a9aaa8` `hsl(90 1% 66%)` |
| `inverse-on-surface` | `#f2f0f1` `hsl(330 7% 95%)` | `#0d0d0d` `hsl(0 0% 5%)` |
| `inverse-primary` | `#d7ca00` `hsl(56 100% 42%)` | `#3a3600` `hsl(56 100% 11%)` |
| `primary-fixed` | `#f5e61b` `hsl(56 92% 53%)` | `#f5e61b` `hsl(56 92% 53%)` |
| `on-primary-fixed` | `#1f1c00` `hsl(54 100% 6%)` | `#1f1c00` `hsl(54 100% 6%)` |
| `primary-fixed-dim` | `#d7ca00` `hsl(56 100% 42%)` | `#d7ca00` `hsl(56 100% 42%)` |
| `on-primary-fixed-variant` | `#4d4800` `hsl(56 100% 15%)` | `#4d4800` `hsl(56 100% 15%)` |
| `secondary-fixed` | `#e1e2e7` `hsl(230 11% 89%)` | `#e1e2e7` `hsl(230 11% 89%)` |
| `on-secondary-fixed` | `#191c1f` `hsl(210 11% 11%)` | `#191c1f` `hsl(210 11% 11%)` |
| `secondary-fixed-dim` | `#c5c6cb` `hsl(230 5% 78%)` | `#c5c6cb` `hsl(230 5% 78%)` |
| `on-secondary-fixed-variant` | `#44474b` `hsl(214 5% 28%)` | `#44474b` `hsl(214 5% 28%)` |
| `tertiary-fixed` | `#e2e2e6` `hsl(240 7% 89%)` | `#e2e2e6` `hsl(240 7% 89%)` |
| `on-tertiary-fixed` | `#1a1c1f` `hsl(216 9% 11%)` | `#1a1c1f` `hsl(216 9% 11%)` |
| `tertiary-fixed-dim` | `#c6c6ca` `hsl(240 4% 78%)` | `#c6c6ca` `hsl(240 4% 78%)` |
| `on-tertiary-fixed-variant` | `#45474a` `hsl(216 3% 28%)` | `#45474a` `hsl(216 3% 28%)` |
