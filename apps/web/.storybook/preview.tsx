/**
 * What every story of the look is drawn in, in Storybook and in `npm run stories` alike: the board's styles, in the theme the toolbar
 * picks (dark, Nemia's default, unless a person switches it: the class it sets on `<html>`, `scheme.ts`), the look's ground, and a router
 * of its own over a history kept in memory, so a link of a story leads somewhere and moves no address but its
 * own. Where that router stands is written on the story's wrapper (`data-at`), and how many times it moved (`data-moves`). A story's
 * parameters say `at`, the address it opens on, and `scrollMark: false`, for a story nothing marks the scrolls of.
 *
 * A page body's queries resolve against a query client made once for each story, which waits before no
 * retry (`clientOfAStory`, `stage.tsx`), so a refused read is said at once; its requests are answered by
 * MSW (`mswLoader`) from the handlers a story names in `parameters.msw`, over fixtures typed by `objects`
 * (`.storybook/fixtures/`). A request none of them answers, to the api or to another origin, never leaves the browser: it is answered
 * with a network error and the story fails after it is drawn, naming it (`strayHandler`, `straysSaid`, `network.ts`). Every story is
 * held to axe in the accessibility addon as `error`, so a violation fails `npm run stories`; a story that fails it today has its a11y
 * test set to warn only, in its own file, a count `test/stories.test.ts` holds to its baseline. A story the holder caught throwing, or
 * one that draws nothing, fails after it is drawn (`afterEach`, `undrawn`), so a broken story is a failing test and not a quiet
 * `data-broken`. A view of a story, the page or what opens over it, that holds more than one filled action fails after it is drawn,
 * its play function's dialogs open (`overFilled`, `filled.ts`). Once Storybook has finished a story, its play function and `afterEach`
 * run, the document's body says which (`data-story-finished`), so a browser test that opens it alone (`test/e2e/stories/built.ts`)
 * presses nothing while the play still moves the focus. A story whose play put the focus down is kept so first (`keptAtRest`, `ui`'s
 * `stories/play.ts`): what a closing menu, list or dialog gives back a frame later is put down too. The stage a story is drawn on is
 * `stage.tsx`, which the design system's producer (`tools/design-system`) bundles too, so its cards draw under the same one.
 */
import type { Preview, ReactRenderer } from '@storybook/react-vite';
import { withThemeByClassName } from '@storybook/addon-themes';
import { mswLoader } from 'msw-storybook-addon/csf3';
import { STORY_FINISHED, type StoryFinishedPayload } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';
import '../src/styles.css';
import { setupWorker } from 'msw/browser';
import { snackbarQueue } from 'ui/ds';
import { undrawn } from './drawn';
import { filledViews, overFilled } from './filled';
import { strayHandler, straysSaid } from './network';
import { SCHEME_CLASSES } from './scheme';
import { Routed } from './stage';
import { keptAtRest, roused } from 'ui/stories/play';

/** The attribute of the document's body that names the story Storybook last finished. */
const FINISHED = 'data-story-finished';

let marking = false;

/** The strays the story being drawn sent, as `strayHandler` records them: emptied before each story. */
const strays: string[] = [];

/**
 * MSW's worker for every story, started quiet and strict: its one handler of its own is the strays' (`strayHandler`), which answers
 * every request, the handlers a story names put before it, and which each story's reset keeps.
 */
async function strayWorker() {
  const worker = setupWorker(strayHandler(location.origin, (request) => strays.push(request)));
  await worker.start({ quiet: true, onUnhandledFrame: 'error' });
  return worker;
}

/**
 * Has the body name each story Storybook finishes, once: its channel is listened to from the first story drawn, since it is set only
 * after this file is read.
 */
function markFinished() {
  if (marking) return;
  marking = true;
  addons.getChannel().on(STORY_FINISHED, ({ storyId }: StoryFinishedPayload) => document.body.setAttribute(FINISHED, storyId));
}

/**
 * Takes away what a story leaves on the page or in the kit's modules for the next one to read: the story files a worker runs share its
 * page (`vitest.config.ts`), as every story of Storybook does. The snackbars still queued, and the kit's announcer, which it makes again
 * at its next call.
 */
function leftBehind() {
  snackbarQueue.clear();
  document.querySelector('[data-slot="announcer"]')?.remove();
}

const preview: Preview = {
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
  loaders: [mswLoader(strayWorker)],
  beforeEach: () => {
    strays.length = 0;
    roused();
    leftBehind();
  },
  afterEach: async ({ canvasElement, id }) => {
    await keptAtRest();
    const broken = canvasElement.querySelector('[data-broken]');
    const drawn = canvasElement.querySelector('[data-story-ground] > *')?.getBoundingClientRect().height ?? 0;
    const faults = undrawn([{ id, broken: broken ? (broken.textContent ?? '') : null, height: drawn }]);
    if (faults.length) throw new Error(`the story did not draw as it should: ${faults.join('; ')}`);
    const stray = straysSaid(strays);
    if (stray) throw new Error(stray);
    const over = overFilled(filledViews(document));
    if (over.length) throw new Error(`a view holds more than one filled action: ${over.join('; ')}`);
  },
  decorators: [
    withThemeByClassName<ReactRenderer>({ themes: { ...SCHEME_CLASSES }, defaultTheme: 'dark', parentSelector: 'html' }),
    (Story, { parameters }) => {
      markFinished();
      return <Routed Story={Story} at={typeof parameters.at === 'string' ? parameters.at : '/'} marked={parameters.scrollMark !== false} />;
    },
  ],
};

export default preview;
