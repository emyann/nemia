import { useQuery } from '@tanstack/react-query';
import { PlayIcon } from 'lucide-react';
import { CutPress } from '@/components/look';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { startPlace } from '@/lib/factories';
import { useBar } from '@/lib/useBar';

/** The factory a run is started in from the Runs of `name`: that one when it starts runs, else none yet. */
function startIn(factories: readonly Factory[] | undefined, name: string) {
  const factory = factories?.find((f) => f.name === name);
  return factory && startPlace(factory) ? factory.name : null;
}

/**
 * The Start a run at the right of a factory's Runs head: the page's one filled press (`CutPress`). A press opens the bar on the start of a
 * run in the factory `name`, the one whose Runs the page is, or, where it starts none (the default factory), on the question which. In a
 * head under 30rem (a phone's) it is the play icon alone in the same button, so the row holds beside the menu button, her face and the
 * page's name; the press is named Start a run either way (`aria-label`), and the icon's tip is the browser's own title, since the kit's
 * tooltip stays open on the focus a closed sheet gives back and takes the next Escape from the sheet that is open.
 */
export function RunsStart({ name }: { name: string }) {
  const factories = useQuery(factoriesQuery);
  const { open, show } = useBar();
  const factory = startIn(factories.data, name);
  const expanded = open?.kind === 'start' && open.factory === factory;
  return (
    <CutPress data-runs-start="" aria-label="Start a run" aria-expanded={expanded} onPress={() => show({ kind: 'start', factory })}>
      <span title="Start a run" className="inline-flex @[30rem]/head:hidden">
        <PlayIcon aria-hidden="true" className="size-4.5" />
      </span>
      <span className="hidden @[30rem]/head:inline">Start a run</span>
    </CutPress>
  );
}
