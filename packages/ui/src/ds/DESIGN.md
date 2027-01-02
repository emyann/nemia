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

- **Short.** Nothing lasts past 350 ms with its delay, or loops. Nothing
  overshoots but the small parts below.
- **Small parts may bounce.** Buttons and the switch, the FAB menu, the bottom
  navigation indicator, and chips making room may pass their end by about 9 %
  and come back, on `expressive-fast-spatial` over 350 ms (`medium-3`); a FAB
  menu's items take 250 ms (`medium-1`) each, since they wait their turn. Only
  corners, widths and positions bounce. Colour and opacity never do, nor does
  the press dip, nor do dialogs, sheets, a surface that grows in place,
  pop-ups, tabs, rail items, rows, calendar months or a sheet let go after a
  swipe. A look that wants no bounce writes a flat curve for
  `--md-sys-motion-easing-expressive-fast-spatial` in its reference block, and
  edits no component: the Editorial preset does.
- **One number may roll.** A RollingNumber's figure rolls once, over 250 ms
  (`medium-1`), when its value changes, whoever changed it: a person or what
  the page is told. Its first value is drawn at once.
- **Still when asked.** Under `prefers-reduced-motion: reduce` everything is
  drawn at once, fades included.
- **Four exceptions, by name.** LoadingIndicator, the indeterminate
  ProgressIndicator, Skeleton and the spinner of a loading Button, IconButton
  or Switch repeat, because the movement is what says that something is under
  way. All four are still
  under reduced motion.

A dialog and a modal side sheet grow out of the control that opened them, over
300 ms (`medium-2`, `emphasized-decelerate`), and shrink back into it over
200 ms (`short-4`, `emphasized-accelerate`). With no such control a basic
dialog fades and zooms in slightly, a full-screen one fades, and a side sheet
slides from its edge. A bottom sheet, a navigation drawer and a search view
keep their own slide or fade, over the same times. A tooltip takes 150 ms.

A surface that grows in place (GrowSurface: a short form, a confirmation)
spreads from its trigger's box to its own, over a dialog's times and curves, and
folds back the same way. It changes size and is not scaled, so an outline stays
one pixel wide and a cut corner a cut. The trigger's row rides to the surface's
head, its icon turning into a cross, or the cross fading in where it has none;
the rest fades in over the second half, once the shape holds it, and out over
the first half of the way back. With its trigger out of view it fades. Material
gives this to FABs; here any button may grow, which is a departure.

A bottom sheet and a modal navigation drawer follow a swipe, and go on from
where it let them go at the finger's speed, without a bounce: within 200 ms
(`short-4`) to leave, and 300 ms (`medium-2`) to settle in their place.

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

A date picker's months slide as a tab's content does: the old days 12 px
against the way the person went, then the new ones from that way, in the same
times and mirrored right-to-left. The weekdays stay. Another view of the
calendar (the year grid, the docked month and year menus) only fades: the old
one out in `short-2`, then the new one in, in `short-4`. A range picker's
months scroll.

A compact control (a button, an icon button, a FAB, a FAB menu's item, a chip,
a split button's half, a segment) dips to 97 % while it is pressed, in 100 ms
(`short-2`, `standard`), together with its state layer, and stays dipped while
a menu or a popover it opened is open. A press at its very edge is kept. A
button in a standard group widens instead. A row, a menu item, a tab and a
table row keep their state layer alone.

A FAB menu's items come out from behind the FAB one after another, the nearest
first: each slides up by its own height and fades in, and the furthest sets off
100 ms (`short-2`) after the nearest, so all have ended at 350 ms. They leave
the same way. Meanwhile the FAB turns into the round close button in size and
corners, bouncing, and its icon cross-fades in 200 ms (`short-4`, `standard`).
In a navigation bar, the active indicator grows from behind the icon in width
alone, bouncing, and the one it leaves fades in 200 ms. Neither plays when it
first appears.

Chips make room for each other. When one is added, removed or widens as it is
selected, the others glide to their new place, across rows too, in 350 ms
(`medium-3`, `expressive-fast-spatial`). A removed chip fades out where it was
in 200 ms (`short-4`, `emphasized-accelerate`); a new one is there at once, and
so is a new width. Nothing glides on first render, nor when the page around the
chips moves.

Rows go to their new place too. When a list is put in another order or a table
is sorted, its rows glide there in 300 ms (`medium-2`,
`emphasized-decelerate`), and so do the rows below a level of a tree that opens
or closes. They do not bounce. A closed level's rows fade out where they were in
200 ms (`short-4`, `emphasized-accelerate`); an opened level's are there at once.
Nothing else moves a row: one that is added or deleted changes the list at once.
So does any change of a list, a table or a tree that shows more than 50 rows.

A snackbar rises 8 px into place in 300 ms (`medium-2`,
`emphasized-decelerate`), and drops 8 px as it fades out in 200 ms (`short-4`,
`emphasized-accelerate`), whether it was closed, timed out or was replaced; the
next one does not wait for it. A badge that is cleared shrinks and fades away
in 200 ms (`short-4`, `emphasized-accelerate`) with its last count; a drawer's
count, which is text, only fades. A badge that appears does so at once.

Where this departs from Material:

- **A basic dialog grows from its control.** Material gives that to a
  full-screen dialog and to a sheet (a container transform), and a basic
  dialog a plain enter and exit.
- **A tab's content and a calendar's month fade as they slide.** Material
  slides them without a fade.
- **A pressed control dips.** Material changes its state layer, its corners and
  a standard group's widths, and scales nothing.
- **Only small parts bounce.** Material's expressive scheme springs larger
  parts too.
- **Reduced motion drops the fades too.** Material keeps subtle ones.
