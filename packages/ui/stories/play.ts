/**
 * What the stories' play functions drive a part with, in Storybook and in `npm run stories` alike: what has the focus, the stops of the
 * Tab key, and the focus put down at the end, since Storybook runs a story's play function as it draws it and its pictures would show
 * what the play left. Each takes the `userEvent` the play function is handed, so its presses show in Storybook's interactions panel.
 * Its keys are events a script sends, which the browser turns into no click: Enter on a link, whose second navigation only the
 * browser's own click makes, is read by the look's browser tests (`test/e2e/keys.ts`).
 */

import { expect, waitFor, within } from 'storybook/test';

/** What of the user a play function is handed these drive: its Tab key. */
type User = { tab: (options?: { shift?: boolean }) => Promise<void> };

/** Whether `element` stands in an open dialog, which keeps the focus inside it. */
const inDialog = (element: Element | null) => (element?.closest('[role="dialog"], [role="alertdialog"]') ?? null) !== null;

/**
 * Takes the focus off what has it, so the story a play function leaves behind is pictured at rest, as it was drawn. What stands in an open
 * dialog is given it back at once: the dialog would do so a frame later, but would take it itself where half a second had passed since it
 * opened just then (React Aria's own dialog), so which of the two had the ring in the picture was a race.
 */
export const atRest = () => {
  const holder = document.activeElement as HTMLElement | null;
  holder?.blur();
  if (inDialog(holder)) holder?.focus();
  resting = true;
};

/** Whether the play's last act was to put the focus down: a press or a key after it is an act of the play's own. */
let resting = false;

/** Says that the story is no longer at rest: the play presses something again, or another story is drawn. */
export const roused = () => {
  resting = false;
};
for (const act of ['pointerdown', 'keydown']) document.addEventListener(act, roused, true);

/**
 * Keeps a story its play left at rest (`atRest`, `settled`) at rest until its picture: waits until every surface that closes has left
 * the page and the focus it gives back has come, then puts that down too. React Aria gives the focus back in an animation frame after a
 * menu, a list or a dialog has left the page, and a frame later still where the press had no pointer, so a play that saw the surface
 * gone could put the focus down first, and whether the ring was in the picture was a race. Does nothing where the play did not end at
 * rest, so a focus a story means to show stays. The preview calls it after every play; a focus that comes back only with an answer of
 * the api is the play's own to wait for.
 */
export async function keptAtRest() {
  if (!resting) return;
  await waitFor(() => {
    if (document.querySelector('[data-exiting]')) throw new Error('a surface is still closing');
  });
  for (let frame = 0; frame < 2; frame += 1) await new Promise((drawn) => requestAnimationFrame(drawn));
  if (document.activeElement !== document.body && !inDialog(document.activeElement)) atRest();
}

/** How many times each element has taken the focus itself, since the page was loaded. */
const taken = new WeakMap<EventTarget, number>();
document.addEventListener('focusin', ({ target }) => {
  if (target) taken.set(target, (taken.get(target) ?? 0) + 1);
});

/**
 * Waits until `dialog` has taken the focus for good, before a play presses anything in it that goes away: an option of a list, a button
 * its answer removes. React Aria's dialog takes the focus as it opens, and again half a second later where it or the page's body has it;
 * what was pressed and is gone at that moment has let the focus go and nothing has it yet, so whether the dialog or the control it goes
 * back to had the ring in the picture was a race. For a dialog that takes the focus itself: one that opens on a field never does.
 * @param dialog The open dialog.
 */
export const takenForGood = (dialog: HTMLElement) =>
  waitFor(() => {
    if ((taken.get(dialog) ?? 0) < 2) throw new Error('the dialog has not taken the focus a second time');
  });

/**
 * What `find` finds, once the page draws it: asked at once, then at each change of the page. It keeps no clock of its own, so a slow
 * machine is waited for, whatever the page still loads; the runner's timeout alone bounds it, and the wait ends with its story.
 * @param root The story's canvas.
 * @param find Reads the page: what is waited for, or null while it is not there.
 */
export const onceDrawn = <T>(root: HTMLElement, find: () => T | null) =>
  new Promise<T>((done, fail) => {
    const watch = new MutationObserver(() => look());
    const look = () => {
      const found = find();
      if (found === null && root.isConnected) return;
      watch.disconnect();
      if (found === null) fail(new Error('the story ended before the page drew what it waits for'));
      else done(found);
    };
    watch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    look();
  });

/**
 * Puts the focus down once a press has settled, as `atRest` does, and waits until nothing in `root` draws the focus ring: whether the
 * ring of a button pressed by a script is drawn when the picture is taken is the browser's timing, and a person who presses it with the
 * mouse sees none, nor one with the keyboard once its write took the button off and gave it back. In an open dialog the focus stays where
 * the dialog keeps it, and there is nothing to wait for.
 * @param root The story's canvas, read for what still draws the ring.
 */
export async function settled(root: HTMLElement) {
  atRest();
  if (inDialog(document.activeElement)) return;
  await waitFor(() => {
    if (document.activeElement !== document.body || root.querySelector(':focus-visible'))
      throw new Error('the focus is still up: what holds it draws its ring');
  });
}

/** What has the focus, as its marks say it: its `data-` attributes' names, and its text. */
const focused = () => {
  const at = document.activeElement as HTMLElement | null;
  return { marks: at && at !== document.body ? Object.keys(at.dataset) : [], text: at?.textContent ?? '' };
};

/**
 * Presses Tab until what has the focus carries `mark`, a `data-` attribute by its camel-cased name.
 * @param user The user the play function is handed.
 * @param mark The mark, camel-cased as `dataset` names it.
 */
export async function tabTo(user: User, mark: string) {
  for (let i = 0; i < 40; i += 1) {
    await user.tab();
    if (focused().marks.includes(mark)) return;
  }
  throw new Error(`Tab never reached ${mark}`);
}

/**
 * Every stop of the Tab key that carries a mark, in order, from the top of the story until it comes back to the first: each by its
 * marks and text; none where forty presses reach no stop that carries one.
 * @param user The user the play function is handed.
 */
export async function tabStops(user: User) {
  const stops: Array<{ marks: string[]; text: string }> = [];
  for (let i = 0; i < 40; i += 1) {
    await user.tab();
    const stop = focused();
    if (stops.length > 0 && stop.text === stops[0].text && stop.marks.join() === stops[0].marks.join()) return stops;
    if (stop.marks.length > 0) stops.push(stop);
  }
  if (stops.length === 0) return stops;
  throw new Error(`Tab did not come back to its first stop in 40 presses: ${JSON.stringify(stops)}`);
}

/**
 * Opens the kit's tooltip of `trigger` by the keyboard, as a person who tabs to it does: one Tab press puts the page in the keyboard's
 * mode, then the focus is put on `trigger`. Answers the tooltip that describes it (`role="tooltip"`, named by its `aria-describedby`).
 * @param user The user the play function is handed.
 * @param trigger The mark, link or button the tooltip hangs off.
 */
export async function tipOf(user: User, trigger: Element) {
  await user.tab();
  (trigger as HTMLElement).focus();
  return describing(trigger);
}

/**
 * Opens the kit's tooltip of `trigger`, inside a row of the kit's table, as a person who reaches it by the keyboard does: the focus put
 * on its row, then the right arrow pressed, from mark to mark of the row, until it reaches `trigger`. A table's row takes back a focus
 * a script puts on a mark inside it, so no other way reaches one. Answers the tooltip that describes it.
 *
 * The arrows start once the page has drawn a frame after the row took the focus. The Tab press may focus a field at the page's top and
 * scroll the window there, and the row's focus scrolls it back: the browser fires the scroll event of both at its next frame, and a
 * React Aria tooltip closes on any scroll around its trigger, so a tooltip opened before that frame was closed by it
 * and opened by nothing again (RunsPage's Nothing Waits, one CI run in twenty-five). A frame's scroll events fire before its animation
 * frame callbacks.
 * @param user The user the play function is handed.
 * @param row The row of the table that holds `trigger`.
 * @param trigger The mark or link the tooltip hangs off.
 */
export async function tipInRow(user: User & Keys, row: HTMLElement, trigger: Element) {
  await user.tab();
  row.focus();
  await new Promise((drawn) => requestAnimationFrame(drawn));
  for (let i = 0; i < 20 && document.activeElement !== trigger; i += 1) await user.keyboard('{ArrowRight}');
  if (document.activeElement !== trigger) throw new Error(`the right arrow never reached ${trigger.outerHTML.slice(0, 80)}`);
  return describing(trigger);
}

/** What of the user a play function is handed `tipInRow` drives besides: its keys. */
type Keys = { keyboard: (keys: string) => Promise<void> };

/** The tooltip that describes `trigger` (`role="tooltip"`, named by its `aria-describedby`), once it opens. */
const describing = (trigger: Element) =>
  waitFor(() => {
    const tip = document.getElementById(trigger.getAttribute('aria-describedby') ?? '');
    if (tip?.getAttribute('role') !== 'tooltip') throw new Error(`no tooltip describes ${trigger.outerHTML.slice(0, 80)}`);
    return tip;
  });

/**
 * The keyboard's menu key on `element`, as a person presses it: Shift+F10 sent, then the `contextmenu` the browser makes of it, at no
 * pointer (`button` -1, as Chromium sends it), since a script's keys have no default action. That Chromium makes it of its own keys is read
 * by the look's browser tests (`test/e2e/menu-key.test.ts`).
 * @param user The user the play function is handed.
 * @param element What has the focus when the key is pressed.
 */
export async function menuKey(user: { keyboard: (keys: string) => Promise<unknown> }, element: HTMLElement) {
  element.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: -1 }));
}

/**
 * The snackbar the kit's region shows once it comes: what a story's write said as its thing left the page.
 * @param body The document's body, where the region stands.
 */
export const snackbarShown = (body: HTMLElement) =>
  waitFor(() => {
    const shown = body.querySelector<HTMLElement>('[data-slot="snackbar"]');
    if (!shown) throw new Error('no snackbar is shown');
    return shown;
  });

/**
 * The surface called `name` that a button or a FAB grew into, once it takes a pointer: the kit gives it none for its first 500 ms, so
 * that a double click on what it grew from does not answer it.
 * @param name What it is called: its title.
 */
export async function grown(name: string) {
  const surface = await within(document.body).findByRole('dialog', { name });
  await waitFor(() => expect(getComputedStyle(surface).pointerEvents).not.toBe('none'));
  return surface;
}

/** Where `root`'s headings go more than one level deeper than the one before them, each said `h<from> to h<to>`: none, in order. */
export const skippedHeadings = (root: Element) => {
  const levels = [...root.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => Number(heading.tagName.slice(1)));
  return levels.flatMap((level, i) => (i > 0 && level > levels[i - 1] + 1 ? [`h${levels[i - 1]} to h${level}`] : []));
};

/** What of the user a play function is handed `rowOpens` drives: its Tab key, its keys and its pointer's rest. */
type Pointer = User & Keys & { hover: (element: Element) => Promise<void>; unhover: (element: Element) => Promise<void> };

/** Where the story's router stands, as its ground says it (`data-at`). */
export const standing = (root: Element) => root.closest('[data-story-ground]')?.getAttribute('data-at') ?? null;

/**
 * A row of the kit's table that opens something, driven as a person drives it: the pointer rested on it, which React Aria answers with
 * `data-hovered` where the row is interactive (the kit's hover state is CSS's `:hover`, which a script's pointer does not reach), then
 * the focus put on it from the keyboard's mode and Enter pressed. Waits until the story's router stands on `at`, then puts the pointer
 * and the focus down, so the picture is the row at rest. Throws where the row is not the kit's interactive row, does not answer the
 * pointer, or opens elsewhere.
 * @param user The user the play function is handed.
 * @param row The row of the table, a `tr`.
 * @param at The address the row opens, as the story's router writes it.
 */
export async function rowOpens(user: Pointer, row: HTMLElement, at: string) {
  if (!row.hasAttribute('data-interactive')) throw new Error(`the row is not the kit's interactive row: ${row.outerHTML.slice(0, 80)}`);
  await user.hover(row);
  await waitFor(() => {
    if (!row.hasAttribute('data-hovered')) throw new Error('the row does not answer the pointer');
  });
  await user.tab();
  row.focus();
  await user.keyboard('{Enter}');
  await waitFor(() => {
    if (standing(row) !== at) throw new Error(`the row opened ${standing(row)}, not ${at}`);
  });
  await user.unhover(row);
  atRest();
}

/** The box of a field, which holds its label too, and what stands at its end: a control, or the press that opens its list. */
const FIELD_BOX = '[data-slot=text-field-container],[data-slot=combo-box-container]';
const FIELD_END = '[data-slot=trailing-icon],[data-slot=combo-box-trigger]';

/**
 * Reads a field's input against its box, the kit's: it spans the box's whole inner width, less the control at its end where there is one;
 * where there is none, what a pointer meets at the box's right edge, half way down the input, is the input, and a click there focuses it.
 * With a control, a click just before it does.
 * @param user The user the play function is handed.
 * @param input The field's input, inside its box.
 */
export async function fillsItsBox(user: { click: (element: Element) => Promise<void> }, input: HTMLElement) {
  const box = input.closest<HTMLElement>(FIELD_BOX)!;
  const end = box.querySelector<HTMLElement>(FIELD_END);
  const edge = box.getBoundingClientRect();
  const typed = input.getBoundingClientRect();
  const room = end === null ? box.clientWidth : end.getBoundingClientRect().left - edge.left;
  await expect(typed.width).toBeGreaterThanOrEqual(room - (end === null ? 1 : 12));
  const met = document.elementFromPoint((end === null ? edge.right : typed.right) - 4, typed.top + typed.height / 2);
  await expect(met).toBe(input);
  await user.click(met!);
  await expect(input).toHaveFocus();
}

/** What a box that scrolls by whole pixels leaves of a text whose width is none: under half a pixel. */
const PART_OF_A_PIXEL = 0.5;

/** The width the edges of a run graph's box fade over, in pixels, as its mask says it. */
const fadesOver = (box: HTMLElement) =>
  Math.max(...[...getComputedStyle(box).maskImage.matchAll(/([0-9.]+)px/g)].map(([, width]) => Number(width)));

/**
 * That the step waiting on the person is seen on a run's graph wherever its box is cut: the step and its whole name stand inside the
 * box, clear of each edge that fades, with nobody having scrolled it.
 * @param root What holds the one graph.
 * @param step The step that waits.
 */
export async function waitingStepSeen(root: HTMLElement, step: string) {
  const box = root.querySelector<HTMLElement>('[data-scrolls]')!;
  const room = box.getBoundingClientRect();
  const past = box.scrollWidth - box.clientWidth;
  const fade = fadesOver(box);
  const left = room.left + (box.scrollLeft > 1 ? fade : 0) - PART_OF_A_PIXEL;
  const right = room.right - (box.scrollLeft < past - 1 ? fade : 0) + PART_OF_A_PIXEL;
  await expect(box.querySelector(`[data-step="${step}"]`), 'the step waits on the person').toHaveAttribute('data-mark', 'yours');
  for (const part of [`[data-step="${step}"] [data-node]`, `[data-named="${step}"] > *`]) {
    const at = box.querySelector(part)!.getBoundingClientRect();
    await expect(at.left, `${part} starts clear of the edge`).toBeGreaterThanOrEqual(left);
    await expect(at.right, `${part} ends clear of the edge`).toBeLessThanOrEqual(right);
  }
}

/**
 * The boxes around `part`, up to `root`, that cut some of it off: each that hides what overflows it, or is clipped, and ends before the
 * part does.
 * @param part What is to stand whole.
 * @param root Where to stop, itself not read.
 */
export const cutting = (part: Element, root: Element) => {
  const at = part.getBoundingClientRect();
  const found: Element[] = [];
  for (let box = part.parentElement; box !== null && box !== root; box = box.parentElement) {
    const { overflowX, overflowY, clipPath } = getComputedStyle(box);
    if (overflowX === 'visible' && overflowY === 'visible' && clipPath === 'none') continue;
    const edge = box.getBoundingClientRect();
    if (at.left < edge.left || at.right > edge.right || at.top < edge.top || at.bottom > edge.bottom) found.push(box);
  }
  return found;
};
