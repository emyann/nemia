import { Body, Button } from 'ui/ds';

/** Loads the page again, from the `index.html` the server has now, which names the scripts it has. */
const reload = () => window.location.reload();

/**
 * What stands in the place of a part whose code did not load (`loadedLater`), as where a release replaced the board's scripts under a tab
 * left open: that it did not, and the press that loads the page again. It never reloads by itself, since the page may hold what a person
 * typed.
 */
export function NotLoaded() {
  return (
    <div role="alert" data-not-loaded className="flex flex-col items-start gap-3 p-4">
      <Body size="medium">This part did not load. Nemia may have been upgraded.</Body>
      <Button variant="outlined" onPress={reload}>
        Reload page
      </Button>
    </div>
  );
}
