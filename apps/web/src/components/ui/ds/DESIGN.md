---
version: alpha
name: MD3 kit
description: The kit's default theme — Material Design 3 in a neutral slate, a quiet blue-grey primary with a grey secondary and a warm grey tertiary, set in Inter.
scheme: light
colors:
  seed: "#64748b"
  primary-key: "#64748b"
  secondary-key: "#6b7280"
  tertiary-key: "#78716c"
typography:
  display-large:
    fontFamily: Inter
  display-medium:
    fontFamily: Inter
  display-small:
    fontFamily: Inter
  headline-large:
    fontFamily: Inter
  headline-medium:
    fontFamily: Inter
  headline-small:
    fontFamily: Inter
  title-large:
    fontFamily: Inter
  title-medium:
    fontFamily: Inter
  title-small:
    fontFamily: Inter
  body-large:
    fontFamily: Inter
  body-medium:
    fontFamily: Inter
  body-small:
    fontFamily: Inter
  label-large:
    fontFamily: Inter
  label-medium:
    fontFamily: Inter
  label-small:
    fontFamily: Inter
---

## Overview

This is the kit's own DESIGN.md: the source of the theme the kit ships, the
one a project gets before it writes a file of its own. It is neutral on
purpose, so that the components can be judged without a brand on them. Run
`npm run theme:generate` after editing it; the kit writes `tokens/theme.css`,
`tokens/theme.v4.css` and the complete result, `tokens/DESIGN.resolved.md`.
Edit this file, never those.

A project does not edit this file. It copies it to its root when it has no
DESIGN.md of its own, writes its look there and generates its own theme with
`--out` (the `ds-identity` skill, which the install brings).

## Colors

Neutral here means a quiet hue, not the absence of one: a slate, grey with a
little blue in it, derived with Material's tonal-spot scheme in light and
dark.

- **Seed (`seed`):** slate. It gives the neutral surfaces and the outlines
  their faint blue cast.
- **Primary key (`primary-key`):** the same slate. Without it the primary
  palette would take the seed's hue at Material's full chroma and read as a
  plain blue.
- **Secondary key (`secondary-key`):** a cooler grey, for the secondary roles
  and the focus ring.
- **Tertiary key (`tertiary-key`):** a warm stone grey, for the tertiary
  accents.

No role is written by hand: every one of them is derived from the keys, in
both schemes.

## Typography

One family, Inter, on Material's 15-role scale at Material's own sizes,
weights and tracking. The file writes only the family; a DESIGN.md that
writes no type at all gets Roboto from the generator.

## Motion

Every change a person causes moves once, from its cause. Nothing moves by
itself.

- **Short.** Nothing lasts past 350 ms with its delay, loops or overshoots.
- **Still when asked.** Under `prefers-reduced-motion: reduce` everything is
  drawn at once, fades included.
- **Four exceptions, by name.** LoadingIndicator, the indeterminate
  ProgressIndicator, Skeleton and the loading Button's spinner repeat, because
  the movement is what says that something is under way. All four are still
  under reduced motion.

A dialog and a modal side sheet grow out of the control that opened them, over
300 ms (`medium-2`, `emphasized-decelerate`), and shrink back into it over
200 ms (`short-4`, `emphasized-accelerate`). With no such control a basic
dialog fades and zooms in slightly, a full-screen one fades, and a side sheet
slides from its edge. A bottom sheet, a navigation drawer and a search view
keep their own slide or fade, over the same times. A tooltip takes 150 ms.

A pop-up, what opens beside its control (a menu, a select's options, a docked
calendar, a preview card), fades and unrolls from the edge that touches the
control, on whichever side it was placed. It opens in 200 ms (`short-4`,
`emphasized-decelerate`) and closes in 150 ms (`short-3`,
`emphasized-accelerate`). A context menu unrolls from the pointer, or from
under the focused element when a key asked for it. A pop-up is clipped 32 px
outside its box, at rest too: a shadow or a glow that reaches further is cut
there.

One indicator glides to the selected tab in 250 ms (`medium-1`, `standard`).
The old content slides 12 px against the way the person went and fades in
100 ms (`short-2`, `standard-accelerate`), then the new one comes 12 px from
that way in 200 ms (`short-4`, `standard-decelerate`). Right-to-left, both are
mirrored. What is below the tabs does not jump, and nothing plays on first
render.

A compact control (a button, an icon button, a FAB, a FAB menu's item, a chip,
a split button's half, a segment) dips to 97 % while it is pressed, in 100 ms
(`short-2`, `standard`), together with its state layer, and stays dipped while
a menu or a popover it opened is open. A press at its very edge is kept. A
button in a standard group widens instead. A row, a menu item, a tab and a
table row keep their state layer alone.

Where this departs from Material:

- **A basic dialog grows from its control.** Material gives that to a
  full-screen dialog and to a sheet (a container transform), and a basic
  dialog a plain enter and exit.
- **A tab's content fades as it slides.** Material slides it without a fade.
- **A pressed control dips.** Material changes its state layer, its corners and
  a standard group's widths, and scales nothing.
- **Reduced motion drops the fades too.** Material keeps subtle ones.
